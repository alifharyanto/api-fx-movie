'use strict';

const { getStream, fetchUpstream, proxyToken } = require('./stream-api');

function normalizeDownloadPlatform(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'mobile' || val === 'android' || val === 'ios') return 'mobile';
  if (val === 'desktop' || val === 'windows' || val === 'electron') return 'desktop';
  return null;
}

function parseXmlAttrs(attrString) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)=(["'])(.*?)\2/g;
  let m;
  while ((m = re.exec(attrString || '')) !== null) {
    attrs[m[1]] = m[3];
  }
  return attrs;
}

function parseIsoDurationSeconds(iso) {
  if (!iso || typeof iso !== 'string') return 0;
  const m = iso.match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const s = Number(m[3] || 0);
  return h * 3600 + min * 60 + s;
}

function readTagText(xml, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : '';
}

function expandDashTemplate(template, vars) {
  return String(template || '')
    .replace(/\$RepresentationID\$/g, String(vars.repId ?? ''))
    .replace(/\$Bandwidth\$/g, String(vars.bandwidth ?? ''))
    .replace(/\$Time(?:%0(\d+)d)?\$/g, (_, pad) => {
      const s = String(vars.time ?? 0);
      return pad ? s.padStart(Number(pad), '0') : s;
    })
    .replace(/\$Number(?:%0(\d+)d)?\$/g, (_, pad) => {
      const s = String(vars.number ?? 1);
      return pad ? s.padStart(Number(pad), '0') : s;
    })
    .replace(/\$\$/g, '$');
}

function makeToProxy(baseUrl, origin, headers) {
  const token = proxyToken(origin, headers);
  const prefix = `/api/proxy/${token}`;
  return (rawRef) => {
    const trimmed = String(rawRef || '').trim();
    if (!trimmed) return '';
    try {
      const target = new URL(trimmed, baseUrl);
      if (target.origin === origin) {
        return `${prefix}${target.pathname}${target.search}`;
      }
      return `/api?url=${encodeURIComponent(target.href)}&headers=${encodeURIComponent(JSON.stringify(headers || {}))}`;
    } catch {
      return '';
    }
  };
}

function parseAdaptationSetSegments(adaptXml, repXml, adaptBaseUrl, mpdDurationSec, toProxy) {
  const adaptAttrs = parseXmlAttrs((adaptXml.match(/<AdaptationSet\s+([^>]*)>/i) || [])[1] || '');
  const repAttrs = parseXmlAttrs((repXml.match(/<Representation\s+([^>]*)>/i) || [])[1] || '');
  const repBaseRaw = readTagText(repXml, 'BaseURL');
  const adaptBaseRaw = readTagText(adaptXml.split(/<Representation\b/i)[0], 'BaseURL');
  let effectiveBase = adaptBaseUrl;
  if (adaptBaseRaw) {
    try { effectiveBase = new URL(adaptBaseRaw, effectiveBase).href; } catch {}
  }
  if (repBaseRaw) {
    try { effectiveBase = new URL(repBaseRaw, effectiveBase).href; } catch {}
  }

  const vars = {
    repId: repAttrs.id || '',
    bandwidth: repAttrs.bandwidth || ''
  };

  // 1. SegmentTemplate (Representation overrides AdaptationSet)
  const repTplMatch = repXml.match(/<SegmentTemplate\b([^>]*)(?:\/>|>([\s\S]*?)<\/SegmentTemplate>)/i);
  const adaptTplMatch = adaptXml.split(/<Representation\b/i)[0].match(/<SegmentTemplate\b([^>]*)(?:\/>|>([\s\S]*?)<\/SegmentTemplate>)/i);
  const tplMatch = repTplMatch || adaptTplMatch;

  if (tplMatch) {
    const tplAttrs = {
      ...parseXmlAttrs(adaptTplMatch?.[1] || ''),
      ...parseXmlAttrs(repTplMatch?.[1] || '')
    };
    const tplInner = repTplMatch?.[2] || adaptTplMatch?.[2] || '';
    const initTemplate = tplAttrs.initialization || '';
    const mediaTemplate = tplAttrs.media || '';
    const startNumber = Number(tplAttrs.startNumber || 1);
    const timescale = Number(tplAttrs.timescale || 1) || 1;
    const initUrl = initTemplate ? toProxy(new URL(expandDashTemplate(initTemplate, vars), effectiveBase).href) : null;

    const segments = [];
    const timelineMatch = tplInner.match(/<SegmentTimeline\b[^>]*>([\s\S]*?)<\/SegmentTimeline>/i);
    if (timelineMatch && mediaTemplate) {
      const sTags = timelineMatch[1].match(/<S\b[^>]*\/?>/gi) || [];
      let currentTime = 0;
      let segNum = startNumber;
      for (const sTag of sTags) {
        const sAttrs = parseXmlAttrs(sTag);
        if (sAttrs.t !== undefined) currentTime = Number(sAttrs.t);
        const dur = Number(sAttrs.d || 0);
        const repeat = Number(sAttrs.r || 0);
        const count = repeat >= 0 ? repeat + 1 : Math.max(1, Math.ceil(((mpdDurationSec * timescale) - currentTime) / Math.max(1, dur)));
        for (let i = 0; i < count; i += 1) {
          const ref = expandDashTemplate(mediaTemplate, { ...vars, number: segNum, time: currentTime });
          segments.push(toProxy(new URL(ref, effectiveBase).href));
          currentTime += dur;
          segNum += 1;
          if (segments.length >= 6000) break;
        }
        if (segments.length >= 6000) break;
      }
    } else if (mediaTemplate && Number(tplAttrs.duration) > 0 && mpdDurationSec > 0) {
      const segDurSec = Number(tplAttrs.duration) / timescale;
      const totalCount = Math.min(6000, Math.ceil(mpdDurationSec / segDurSec));
      for (let i = 0; i < totalCount; i += 1) {
        const num = startNumber + i;
        const time = Math.round(i * Number(tplAttrs.duration));
        const ref = expandDashTemplate(mediaTemplate, { ...vars, number: num, time });
        segments.push(toProxy(new URL(ref, effectiveBase).href));
      }
    }

    return {
      initUrl,
      segments,
      totalSegments: segments.length,
      mimeType: repAttrs.mimeType || adaptAttrs.mimeType || '',
      codecs: repAttrs.codecs || adaptAttrs.codecs || '',
      height: Number(repAttrs.height || 0),
      width: Number(repAttrs.width || 0),
      bandwidth: Number(repAttrs.bandwidth || 0),
      id: repAttrs.id || '0'
    };
  }

  // 2. SegmentList
  const listMatch = repXml.match(/<SegmentList\b[^>]*>([\s\S]*?)<\/SegmentList>/i);
  if (listMatch) {
    const inner = listMatch[1];
    const initMatch = inner.match(/<Initialization\b([^>]*)\/?>/i);
    const initSrc = initMatch ? parseXmlAttrs(initMatch[1]).sourceURL : '';
    const initUrl = initSrc ? toProxy(new URL(initSrc, effectiveBase).href) : null;
    const segUrls = [];
    const segRe = /<SegmentURL\b([^>]*)\/?>/gi;
    let sm;
    while ((sm = segRe.exec(inner)) !== null) {
      const media = parseXmlAttrs(sm[1]).media;
      if (media) segUrls.push(toProxy(new URL(media, effectiveBase).href));
    }
    return {
      initUrl,
      segments: segUrls,
      totalSegments: segUrls.length,
      mimeType: repAttrs.mimeType || adaptAttrs.mimeType || '',
      codecs: repAttrs.codecs || adaptAttrs.codecs || '',
      height: Number(repAttrs.height || 0),
      width: Number(repAttrs.width || 0),
      bandwidth: Number(repAttrs.bandwidth || 0),
      id: repAttrs.id || '0'
    };
  }

  // 3. Single-file BaseURL fallback
  return {
    initUrl: null,
    segments: [toProxy(effectiveBase)],
    totalSegments: 1,
    mimeType: repAttrs.mimeType || adaptAttrs.mimeType || '',
    codecs: repAttrs.codecs || adaptAttrs.codecs || '',
    height: Number(repAttrs.height || 0),
    width: Number(repAttrs.width || 0),
    bandwidth: Number(repAttrs.bandwidth || 0),
    id: repAttrs.id || '0'
  };
}

function parseQualityPreference(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  const num = Number(clean.replace(/p$/i, ''));
  if (Number.isFinite(num) && num >= 144 && num <= 2160) return num;
  return 720; // Default hemat kuota & tajam untuk offline
}

function pickClosestQuality(list, prefHeight) {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => (b.height || b.bandwidth) - (a.height || a.bandwidth));
  const exact = sorted.find((q) => q.height === prefHeight);
  if (exact) return exact;
  const under = sorted.find((q) => q.height > 0 && q.height <= prefHeight);
  return under || sorted[sorted.length - 1];
}

async function fetchText(url, headers = {}) {
  const res = await fetchUpstream(url, 0, headers);
  if (res.statusCode >= 400) {
    throw new Error(`Manifest upstream error (${res.statusCode})`);
  }
  const chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function parseDashPlan(mpdXml, mpdUrl, headers, requestedQuality, preferredLang) {
  if (/<ContentProtection\b/i.test(mpdXml)) {
    const err = new Error('Tayangan ini dilindungi DRM sehingga tidak dapat diunduh offline.');
    err.code = 'DRM_PROTECTED';
    err.statusCode = 422;
    throw err;
  }

  const mpdOrigin = new URL(mpdUrl).origin;
  const toProxy = makeToProxy(mpdUrl, mpdOrigin, headers);
  const mpdAttrs = parseXmlAttrs((mpdXml.match(/<MPD\s+([^>]*)>/i) || [])[1] || '');
  const mpdDurationSec = parseIsoDurationSeconds(mpdAttrs.mediaPresentationDuration);
  const rootBaseRaw = readTagText(mpdXml.split(/<Period\b/i)[0], 'BaseURL');
  let rootBaseUrl = mpdUrl;
  if (rootBaseRaw) {
    try { rootBaseUrl = new URL(rootBaseRaw, mpdUrl).href; } catch {}
  }

  const adaptBlocks = mpdXml.match(/<AdaptationSet\b[^>]*>[\s\S]*?<\/AdaptationSet>/gi) || [];
  const videoCandidates = [];
  const audioCandidates = [];

  for (const adaptXml of adaptBlocks) {
    const adaptAttrs = parseXmlAttrs((adaptXml.match(/<AdaptationSet\s+([^>]*)>/i) || [])[1] || '');
    const contentType = String(adaptAttrs.contentType || '').toLowerCase();
    const mimeType = String(adaptAttrs.mimeType || '').toLowerCase();
    const isVideo = contentType === 'video' || mimeType.startsWith('video/') || /\bheight=/.test(adaptXml);
    const isAudio = contentType === 'audio' || mimeType.startsWith('audio/');
    const repBlocks = adaptXml.match(/<Representation\b[^>]*>[\s\S]*?<\/Representation>/gi) || [];

    for (const repXml of repBlocks) {
      const parsed = parseAdaptationSetSegments(adaptXml, repXml, rootBaseUrl, mpdDurationSec, toProxy);
      if (isVideo) {
        videoCandidates.push(parsed);
      } else if (isAudio) {
        audioCandidates.push({
          ...parsed,
          lang: adaptAttrs.lang || 'id',
          label: adaptAttrs.lang ? `${adaptAttrs.lang.toUpperCase()}` : 'Audio'
        });
      }
    }
  }

  const prefHeight = parseQualityPreference(requestedQuality);
  const chosenVideo = pickClosestQuality(videoCandidates, prefHeight);
  if (!chosenVideo || chosenVideo.segments.length === 0) {
    const err = new Error('Daftar segmen video DASH tidak ditemukan.');
    err.code = 'MANIFEST_PARSE_FAILED';
    err.statusCode = 422;
    throw err;
  }

  const normPrefLang = String(preferredLang || 'id').toLowerCase();
  const chosenAudio =
    audioCandidates.find((a) => String(a.lang || '').toLowerCase().startsWith(normPrefLang)) ||
    audioCandidates[0] ||
    null;

  return {
    streamType: 'dash',
    drmProtected: false,
    durationSec: Math.round(mpdDurationSec),
    selectedQuality: {
      id: chosenVideo.id,
      height: chosenVideo.height,
      width: chosenVideo.width,
      bitrate: Math.round((chosenVideo.bandwidth || 0) / 1000),
      codecs: chosenVideo.codecs
    },
    availableQualities: videoCandidates
      .map((v) => ({
        id: v.id,
        height: v.height,
        bitrate: Math.round((v.bandwidth || 0) / 1000),
        codecs: v.codecs
      }))
      .sort((a, b) => (b.height || b.bitrate) - (a.height || a.bitrate)),
    audioTrack: chosenAudio
      ? { id: chosenAudio.id, lang: chosenAudio.lang, label: chosenAudio.label }
      : null,
    availableAudioTracks: audioCandidates.map((a) => ({
      id: a.id,
      lang: a.lang,
      label: a.label
    })),
    video: {
      initUrl: chosenVideo.initUrl,
      segments: chosenVideo.segments,
      totalSegments: chosenVideo.totalSegments,
      mimeType: chosenVideo.mimeType || 'video/mp4',
      codecs: chosenVideo.codecs || ''
    },
    audio: chosenAudio
      ? {
          initUrl: chosenAudio.initUrl,
          segments: chosenAudio.segments,
          totalSegments: chosenAudio.totalSegments,
          mimeType: chosenAudio.mimeType || 'audio/mp4',
          codecs: chosenAudio.codecs || '',
          lang: chosenAudio.lang || 'id'
        }
      : null
  };
}

async function parseHlsPlan(playlistUrl, headers, requestedQuality) {
  const raw = await fetchText(playlistUrl, headers);
  if (/#EXT-X-KEY:.*METHOD=(?!NONE)/i.test(raw)) {
    const err = new Error('Stream HLS terenkripsi sehingga tidak dapat diunduh offline.');
    err.code = 'DRM_PROTECTED';
    err.statusCode = 422;
    throw err;
  }

  let mediaUrl = playlistUrl;
  let mediaText = raw;
  const availableQualities = [];
  let selectedQuality = { id: 'default', height: 0, bitrate: 0, codecs: '' };

  if (/#EXT-X-STREAM-INF/i.test(raw)) {
    const lines = raw.split(/\r?\n/);
    const variants = [];
    for (let i = 0; i < lines.length; i += 1) {
      if (!lines[i].startsWith('#EXT-X-STREAM-INF:')) continue;
      const info = lines[i].slice('#EXT-X-STREAM-INF:'.length);
      const nextLine = (lines[i + 1] || '').trim();
      if (!nextLine || nextLine.startsWith('#')) continue;
      const resMatch = info.match(/RESOLUTION=(\d+)x(\d+)/i);
      const bwMatch = info.match(/BANDWIDTH=(\d+)/i);
      const height = resMatch ? Number(resMatch[2]) : 0;
      const bandwidth = bwMatch ? Number(bwMatch[1]) : 0;
      variants.push({
        id: String(variants.length),
        height,
        bitrate: Math.round(bandwidth / 1000),
        bandwidth,
        url: new URL(nextLine, playlistUrl).href
      });
    }
    if (variants.length > 0) {
      variants.sort((a, b) => (b.height || b.bandwidth) - (a.height || a.bandwidth));
      const prefHeight = parseQualityPreference(requestedQuality);
      const chosen = pickClosestQuality(variants, prefHeight);
      mediaUrl = chosen.url;
      mediaText = await fetchText(mediaUrl, headers);
      selectedQuality = { id: chosen.id, height: chosen.height, bitrate: chosen.bitrate, codecs: '' };
      variants.forEach((v) => availableQualities.push({ id: v.id, height: v.height, bitrate: v.bitrate }));
    }
  }

  const origin = new URL(mediaUrl).origin;
  const toProxy = makeToProxy(mediaUrl, origin, headers);
  const mapMatch = mediaText.match(/#EXT-X-MAP:URI="([^"]+)"/i);
  const initUrl = mapMatch ? toProxy(new URL(mapMatch[1], mediaUrl).href) : null;
  const segments = [];
  let durationSec = 0;
  for (const line of mediaText.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('#EXTINF:')) {
      durationSec += Number((t.slice(8).split(',')[0] || 0));
      continue;
    }
    if (t.startsWith('#')) continue;
    segments.push(toProxy(new URL(t, mediaUrl).href));
  }

  return {
    streamType: 'hls',
    drmProtected: false,
    durationSec: Math.round(durationSec),
    selectedQuality,
    availableQualities,
    audioTrack: null,
    availableAudioTracks: [],
    video: {
      initUrl,
      segments,
      totalSegments: segments.length
    },
    audio: null
  };
}

async function buildDownloadPlan({ id, season, episode, platform, quality, lang }) {
  const normalizedPlatform = normalizeDownloadPlatform(platform);
  if (!normalizedPlatform) {
    const err = new Error('Fitur unduhan offline hanya tersedia di aplikasi FX Movie Desktop dan Android/Mobile.');
    err.code = 'DOWNLOAD_NOT_SUPPORTED_ON_WEB';
    err.statusCode = 403;
    throw err;
  }

  const stream = await getStream(id, season, episode);
  const headers = stream.headers || {};
  const isDash = stream.type === 'dash' || /\.mpd(?:\?|$)/i.test(stream.url);
  const parsed = isDash
    ? parseDashPlan(await fetchText(stream.url, headers), stream.url, headers, quality, lang)
    : await parseHlsPlan(stream.url, headers, quality);

  const subtitles = (stream.captions || [])
    .filter((c) => c?.url)
    .map((c, idx) => ({
      id: c.id || String(idx),
      language: c.language || `Subtitle ${idx + 1}`,
      languageCode: c.languageCode || '',
      type: c.type || 'vtt',
      proxyUrl: `/api?url=${encodeURIComponent(c.url)}`
    }));

  const mediaKey = season ? `tv:${id}:s${season}e${episode || 1}` : `movie:${id}`;

  return {
    allowed: true,
    platform: normalizedPlatform,
    mediaKey,
    storageFormat: 'fx-offline-segments',
    expiresHintSec: 7200,
    manifestProxyUrl: `/api?url=${encodeURIComponent(stream.url)}&headers=${encodeURIComponent(JSON.stringify(headers))}`,
    ...parsed,
    subtitles
  };
}

module.exports = {
  normalizeDownloadPlatform,
  buildDownloadPlan
};
