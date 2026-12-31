'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const REFERER = 'https://vidlink.pro/';
const ORIGIN  = 'https://vidlink.pro';
const UA      = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';

// ── WASM singleton (survives warm invocations) ────────────────────────────────
let wasmReady = false;
let bootPromise = null;
let wasmQueue = Promise.resolve();

function withWasmGlobals(action) {
  const run = wasmQueue.then(async () => {
    const names = ['window', 'self', 'document', 'location'];
    const saved = new Map(names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
    try {
      globalThis.window = globalThis;
      globalThis.self = globalThis;
      globalThis.location = {
        protocol: 'https:',
        hostname: 'vidlink.pro',
        host: 'vidlink.pro',
        origin: ORIGIN,
        href: `${ORIGIN}/`
      };
      globalThis.window.location = globalThis.location;
      globalThis.document = {
        createElement: () => ({}),
        querySelector: () => null,
        getElementById: () => null,
        body: { appendChild: () => {} }
      };
      return await action();
    } finally {
      for (const [name, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      }
    }
  });
  wasmQueue = run.catch(() => {});
  return run;
}

function bootWasm() {
  if (bootPromise) return bootPromise;
  bootPromise = withWasmGlobals(async () => {
    const sodium = require('libsodium-wrappers');
    await sodium.ready;
    globalThis.sodium = sodium;

    const apiAssets = path.join(process.cwd(), 'api');
    eval(fs.readFileSync(path.join(apiAssets, 'script.js'), 'utf8'));

    const go = new Dm();
    const wasmBuf = fs.readFileSync(path.join(apiAssets, 'fu.wasm'));
    const { instance } = await WebAssembly.instantiate(wasmBuf, go.importObject);
    go.run(instance);

    await new Promise(r => setTimeout(r, 500));
    if (typeof globalThis.getAdv !== 'function') throw new Error('getAdv not found after WASM boot');
    wasmReady = true;
  });
  return bootPromise;
}

// ── Availability cache (prevents hammering upstream resolver) ────────────────
const availabilityCache = new Map();
const AVAIL_TTL_TRUE_MS = 10 * 60 * 1000;
const AVAIL_TTL_FALSE_MS = 5 * 60 * 1000;

function getCachedAvailability(key) {
  const entry = availabilityCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    availabilityCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedAvailability(key, payload) {
  const ttl = payload.available ? AVAIL_TTL_TRUE_MS : AVAIL_TTL_FALSE_MS;
  availabilityCache.set(key, { payload, expiresAt: Date.now() + ttl });
  if (availabilityCache.size > 500) {
    const oldest = availabilityCache.keys().next().value;
    if (oldest) availabilityCache.delete(oldest);
  }
}

async function checkStreamAvailable(id, season, episode) {
  const cacheKey = season ? `tv:${id}:${season}:${episode || 1}` : `movie:${id}`;
  const cached = getCachedAvailability(cacheKey);
  if (cached) return { ...cached, cached: true };

  try {
    const stream = await getStream(id, season, episode);
    const payload = {
      available: Boolean(stream && stream.url),
      type: stream?.type || '',
      resolutions: Array.isArray(stream?.resolutions) ? stream.resolutions : []
    };
    setCachedAvailability(cacheKey, payload);
    return { ...payload, cached: false };
  } catch (err) {
    const msg = String(err?.message || '');
    const isNotFound = /404|no mpd|not found|no stream|returned null/i.test(msg);
    const payload = {
      available: false,
      reason: isNotFound ? 'not_found' : 'unavailable',
      error: msg
    };
    if (isNotFound) setCachedAvailability(cacheKey, payload);
    return { ...payload, cached: false };
  }
}

// ── Stream URL resolver ───────────────────────────────────────────────────────
async function getStream(id, season, episode) {
  await bootWasm();
  const token = await withWasmGlobals(() => globalThis.getAdv(String(id)));
  if (!token) throw new Error('getAdv returned null');

  const apiUrl = season
    ? `https://vidlink.pro/api/b/tv/${token}/${season}/${episode || 1}?multiLang=0`
    : `https://vidlink.pro/api/b/movie/${token}?multiLang=0`;
  const pageReferer = season
    ? `https://vidlink.pro/tv/${id}/${season}/${episode || 1}`
    : `https://vidlink.pro/movie/${id}`;

  const res = await fetch(apiUrl, {
    headers: {
      Accept: '*/*',
      'Accept-Language': 'id-ID,id;q=0.9,en-GB;q=0.8,en;q=0.7,en-US;q=0.6',
      Referer: pageReferer,
      Origin: ORIGIN,
      'User-Agent': UA,
      'x-playback-environment': 'dash-hevc'
    }
  });
  if (!res.ok) throw new Error(`vidlink API returned ${res.status}`);
  const data = await res.json();
  const stream = data?.stream;
  const playlist = stream?.playlist || data?.playlist;
  const qualities = stream?.qualities;
  const mpdQuality = qualities && typeof qualities === 'object'
    ? Object.values(qualities).find(item => item?.url && /\.mpd(?:\?|$)/i.test(item.url))
    : null;
  const url = typeof playlist === 'string' && playlist
    ? playlist
    : mpdQuality?.url;
  if (!url) {
    const fields = Object.keys(stream || {}).join(', ') || Object.keys(data || {}).join(', ') || 'none';
    const qualityInfo = qualities && typeof qualities === 'object'
      ? Object.entries(qualities).map(([name, item]) => {
          let path = '';
          try { path = item?.url ? new URL(item.url).pathname : ''; } catch {}
          return `${name}:${item?.type || 'unknown'}:${item?.codecName || 'unknown'}:${item?.resourceId || 'no-resource'}:${path}`;
        }).join('|')
      : 'none';
    throw new Error(`Vidlink response has no MPD playlist (deliveryType: ${stream?.deliveryType || 'unknown'}; fields: ${fields}; qualities: ${qualityInfo})`);
  }
  return {
    url,
    type: stream?.deliveryType || stream?.type || (url.includes('.mpd') ? 'dash' : ''),
    headers: stream?.playlistHeaders || data?.playlistHeaders || {},
    captions: stream?.captions || [],
    resolutions: stream?.playbackMetadata?.resolutions || Object.keys(qualities || {})
  };
}

// ── Upstream fetcher with keep-alive pooling & redirect support ───────────────
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 64 });
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });

function fetchUpstream(url, redirects = 0, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('too many redirects'));
    const isHttps = url.startsWith('https');
    (isHttps ? https : http).get(url, {
      agent: isHttps ? httpsAgent : httpAgent,
      headers: { Referer: REFERER, Origin: ORIGIN, 'User-Agent': UA, Accept: '*/*', ...extraHeaders }
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const loc = res.headers.location;
        return resolve(fetchUpstream(loc.startsWith('http') ? loc : new URL(loc, url).href, redirects + 1, extraHeaders));
      }
      resolve(res);
    }).on('error', reject);
  });
}

function proxyToken(origin, headers) {
  return Buffer.from(JSON.stringify({ origin, headers })).toString('base64url');
}

function rewriteMpd(body, url, headers) {
  const origin = new URL(url).origin;
  const token = proxyToken(origin, headers);
  const proxyRoot = `/api/proxy/${token}`;
  const toProxy = value => {
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith('data:')) return value;
    const target = new URL(trimmed, url);
    if (target.origin !== origin) return value;
    return proxyRoot + target.pathname + target.search;
  };
  return body
    .replace(/(<BaseURL(?:\s+[^>]*)?>)([\s\S]*?)(<\/BaseURL>)/gi, (_, open, value, close) => open + toProxy(value) + close)
    .replace(/\b(media|initialization|sourceURL|index)=(['"])(.*?)\2/gi, (_, name, quote, value) => `${name}=${quote}${toProxy(value)}${quote}`);
}

// ── Vercel serverless handler ─────────────────────────────────────────────────
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, If-Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const { searchParams } = new URL(req.url, 'http://localhost');
  const q = Object.fromEntries(searchParams);

  // DASH segment proxy: /api/proxy/<token>/<upstream path>
  const proxyMatch = req.url.match(/^\/api\/proxy\/([^/?]+)(\/[^?]*)?/);
  if (proxyMatch) {
    try {
      const config = JSON.parse(Buffer.from(proxyMatch[1], 'base64url').toString('utf8'));
      const incoming = new URL(req.url, 'http://localhost');
      const target = new URL(proxyMatch[2] || '/', config.origin);
      target.search = incoming.search;
      const requestHeaders = { ...(config.headers || {}) };
      if (req.headers?.range) requestHeaders.Range = req.headers.range;
      if (req.headers?.['if-range']) requestHeaders['If-Range'] = req.headers['if-range'];
      const upstream = await fetchUpstream(target.href, 0, requestHeaders);
      res.statusCode = upstream.statusCode;
      if (upstream.headers['content-type']) res.setHeader('Content-Type', upstream.headers['content-type']);
      if (upstream.headers['content-length']) res.setHeader('Content-Length', upstream.headers['content-length']);
      if (upstream.headers['content-range']) res.setHeader('Content-Range', upstream.headers['content-range']);
      if (upstream.headers['accept-ranges']) res.setHeader('Accept-Ranges', upstream.headers['accept-ranges']);
      upstream.pipe(res);
    } catch (err) {
      res.statusCode = 502;
      res.end(err.message);
    }
    return;
  }

  // Proxy mode: /api?url=...
  if (q.url) {
    const url = q.url;
    let upstreamHeaders = {};
    try { upstreamHeaders = q.headers ? JSON.parse(q.headers) : {}; } catch {}
    if (req.headers?.range) upstreamHeaders.Range = req.headers.range;
    if (req.headers?.['if-range']) upstreamHeaders['If-Range'] = req.headers['if-range'];
    try {
      const upstream = await fetchUpstream(url, 0, upstreamHeaders);
      const ct = (upstream.headers['content-type'] || '').toLowerCase();
      const isMpd = ct.includes('dash+xml') || ct.includes('mpd') || /\.mpd(\?|$)/i.test(url.split('?')[0]);

      if (isMpd) {
        const chunks = [];
        for await (const chunk of upstream) chunks.push(chunk);
        const body = Buffer.concat(chunks).toString('utf8');
        res.setHeader('Content-Type', 'application/dash+xml');
        res.setHeader('Cache-Control', 'no-store');
        return res.end(rewriteMpd(body, url, upstreamHeaders));
      } else {
        res.setHeader('Content-Type', ct || 'application/octet-stream');
        if (upstream.headers['content-length']) res.setHeader('Content-Length', upstream.headers['content-length']);
        if (upstream.headers['content-range']) res.setHeader('Content-Range', upstream.headers['content-range']);
        if (upstream.headers['accept-ranges']) res.setHeader('Accept-Ranges', upstream.headers['accept-ranges']);
        res.statusCode = upstream.statusCode;
        upstream.pipe(res);
      }
    } catch (err) {
      res.statusCode = 502;
      res.end(err.message);
    }
    return;
  }

  // Stream lookup: /api?id=550  or  /api?id=456&s=1&e=2  (or &check=1 for availability)
  if (!q.id) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'missing id' }));
  }

  res.setHeader('Content-Type', 'application/json');
  if (q.check === '1' || q.check === 'true') {
    const status = await checkStreamAvailable(q.id, q.s, q.e);
    res.statusCode = 200;
    return res.end(JSON.stringify(status));
  }

  try {
    const stream = await getStream(q.id, q.s, q.e);
    res.end(JSON.stringify(stream));
  } catch (err) {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: err.message }));
  }
};

module.exports.getStream = getStream;
module.exports.fetchUpstream = fetchUpstream;
module.exports.proxyToken = proxyToken;
