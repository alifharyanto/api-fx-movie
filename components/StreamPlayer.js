'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const TMDB_KEY = process.env.NEXT_PUBLIC_TMDB_API_KEY || '3a73619bbb8fc6d47742d1b5b2b707b5';
const PROGRESS_STORAGE_KEY = 'fx_movie_embed_progress_v1';
const VOLUME_STORAGE_KEY = 'fx_movie_embed_volume_v1';
const RATING_STORAGE_KEY = 'fx_movie_embed_ratings_v1';
const SPEED_STOPS = [0.5, 0.75, 1, 1.25, 1.5];

const TEXT = {
  id: {
    loading: 'Menyiapkan tayangan...',
    connecting: 'Menghubungkan ke server FX Movie...',
    errorTitle: 'Tayangan Tidak Dapat Diputar',
    retry: 'Coba Lagi',
    back: 'Kembali',
    resumedFrom: 'Dilanjutkan dari',
    restart: 'Mulai dari awal',
    unmute: 'Aktifkan Suara',
    auto: 'Otomatis',
    off: 'Mati',
    speed: 'Kecepatan',
    quality: 'Kualitas',
    audioAndSubs: 'Audio & Subtitle',
    audioTitle: 'Audio',
    subtitlesTitle: 'Subtitle',
    cancel: 'Batal',
    apply: 'Terapkan',
    normal: 'Normal',
    classificationPrefix: 'KLASIFIKASI',
    defaultAudio: 'Asli [Original]',
    lockedHint: 'Layar Terkunci · Ketuk untuk membuka',
    watchCredits: 'Tonton Kredit',
    nextEpisode: 'Episode Berikutnya',
    usageTitle: 'FX Movie Player',
    usageMovie: 'Film:',
    usageTv: 'Serial:',
    usageParams: 'Opsional: &t=120 &title=Judul &rating=13+ &advisory=kekerasan,bahasa%20kasar &lang=id|en &sub=id|en|off'
  },
  en: {
    loading: 'Preparing stream...',
    connecting: 'Connecting to FX Movie server...',
    errorTitle: 'Unable to Play Stream',
    retry: 'Try Again',
    back: 'Back',
    resumedFrom: 'Resumed from',
    restart: 'Start over',
    unmute: 'Tap to Unmute',
    auto: 'Auto',
    off: 'Off',
    speed: 'Speed',
    quality: 'Quality',
    audioAndSubs: 'Audio & Subtitles',
    audioTitle: 'Audio',
    subtitlesTitle: 'Subtitles',
    cancel: 'Cancel',
    apply: 'Apply',
    normal: 'Normal',
    classificationPrefix: 'RATED',
    defaultAudio: 'Original',
    lockedHint: 'Screen Locked · Tap to unlock',
    watchCredits: 'Watch Credits',
    nextEpisode: 'Next Episode',
    usageTitle: 'FX Movie Player',
    usageMovie: 'Movie:',
    usageTv: 'TV Episode:',
    usageParams: 'Optional: &t=120 &title=Title &rating=13+ &advisory=violence,language &lang=id|en &sub=id|en|off'
  }
};

const LANGUAGE_LABELS_ID = {
  id: 'Indonesia',
  ind: 'Indonesia',
  en: 'Inggris',
  eng: 'Inggris',
  ko: 'Korea',
  kor: 'Korea',
  ja: 'Jepang',
  jpn: 'Jepang',
  zh: 'Mandarin',
  zho: 'Mandarin',
  cmn: 'Mandarin',
  es: 'Spanyol',
  spa: 'Spanyol',
  fr: 'Prancis',
  fra: 'Prancis',
  de: 'Jerman',
  deu: 'Jerman',
  hi: 'Hindi',
  hin: 'Hindi',
  th: 'Thailand',
  tha: 'Thailand',
  tl: 'Tagalog',
  tgl: 'Tagalog',
  ms: 'Melayu',
  msa: 'Melayu',
  ar: 'Arab',
  ara: 'Arab',
  pt: 'Portugis',
  por: 'Portugis',
  it: 'Italia',
  ita: 'Italia',
  ru: 'Rusia',
  rus: 'Rusia',
  tr: 'Turki',
  tur: 'Turki',
  vi: 'Vietnam',
  vie: 'Vietnam'
};

const LANGUAGE_LABELS_EN = {
  id: 'Indonesian',
  ind: 'Indonesian',
  en: 'English',
  eng: 'English',
  ko: 'Korean',
  kor: 'Korean',
  ja: 'Japanese',
  jpn: 'Japanese',
  zh: 'Mandarin',
  zho: 'Mandarin',
  cmn: 'Mandarin',
  es: 'Spanish',
  spa: 'Spanish',
  fr: 'French',
  fra: 'French',
  de: 'German',
  deu: 'German',
  hi: 'Hindi',
  hin: 'Hindi',
  th: 'Thai',
  tha: 'Thai',
  tl: 'Tagalog',
  tgl: 'Tagalog',
  ms: 'Malay',
  msa: 'Malay',
  ar: 'Arabic',
  ara: 'Arabic',
  pt: 'Portuguese',
  por: 'Portuguese',
  it: 'Italian',
  ita: 'Italian',
  ru: 'Russian',
  rus: 'Russian',
  tr: 'Turkish',
  tur: 'Turkish',
  vi: 'Vietnamese',
  vie: 'Vietnamese'
};

function getReadableLanguageName(rawCode, fallbackName, uiLang = 'id') {
  const code = String(rawCode || '').trim().toLowerCase().split(/[-_]/)[0];
  const map = uiLang === 'en' ? LANGUAGE_LABELS_EN : LANGUAGE_LABELS_ID;
  if (code && map[code]) return map[code];
  if (code) {
    try {
      const display = new Intl.DisplayNames([uiLang === 'en' ? 'en' : 'id'], { type: 'language' }).of(code);
      if (display && display.toLowerCase() !== code) return display;
    } catch {}
  }
  const cleanName = String(fallbackName || '').trim();
  if (cleanName) {
    const lower = cleanName.toLowerCase();
    if (lower === 'id' || lower === 'ind' || lower.includes('indo')) return map.id;
    if (lower === 'en' || lower === 'eng') return map.en;
    return cleanName;
  }
  return uiLang === 'en' ? 'Original' : 'Indonesia';
}

function formatAudioLabel(rawCode, rawName, isDefault, uiLang = 'id') {
  const base = getReadableLanguageName(rawCode, rawName, uiLang);
  if (isDefault && !/\(default\)/i.test(base)) {
    return `${base} (Default)`;
  }
  return base;
}

function normalizeUserRating(raw) {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'dislike' || val === 'like' || val === 'love') return val;
  return null;
}

function normalizeAgeRating(raw) {
  const c = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!c) return '';
  if (['D21', '21+', '21', 'NC-17', 'NC17', 'R21', '19', '18+', '18', 'TV-MA', 'TVMA', 'D', 'D17', 'R', 'M18', '17+'].includes(c)) {
    return '18+';
  }
  if (['16+', '16', '15', '15+', 'MA15+', 'TV-14', 'TV14'].includes(c)) {
    return '16+';
  }
  if (['13+', '13', 'PG-13', 'PG13', '12', '12+', '12A', 'R13'].includes(c)) {
    return '13+';
  }
  if (['7+', '7', 'PG', 'TV-PG', 'TVPG', 'TV-Y7', 'TVY7'].includes(c)) {
    return '7+';
  }
  if (['SU', 'G', 'TV-G', 'TVG', 'TV-Y', 'TVY', 'ALL', 'U', '0+'].includes(c)) {
    return 'SU';
  }
  return '';
}

function extractCertificationFromTmdb(data, isTv) {
  const priority = ['ID', 'KR', 'US', 'GB', 'SG'];
  if (isTv) {
    const list = data?.content_ratings?.results;
    if (Array.isArray(list)) {
      for (const cc of priority) {
        const hit = list.find((item) => item?.iso_3166_1 === cc && item?.rating);
        const norm = hit ? normalizeAgeRating(hit.rating) : '';
        if (norm) return norm;
      }
      for (const item of list) {
        const norm = normalizeAgeRating(item?.rating);
        if (norm) return norm;
      }
    }
  } else {
    const list = data?.release_dates?.results;
    if (Array.isArray(list)) {
      for (const cc of priority) {
        const hit = list.find((item) => item?.iso_3166_1 === cc && Array.isArray(item?.release_dates));
        if (hit) {
          for (const rel of hit.release_dates) {
            const norm = normalizeAgeRating(rel?.certification);
            if (norm) return norm;
          }
        }
      }
      for (const item of list) {
        for (const rel of item?.release_dates || []) {
          const norm = normalizeAgeRating(rel?.certification);
          if (norm) return norm;
        }
      }
    }
  }
  if (data?.adult) return '18+';
  const genreIds = (data?.genres || []).map((g) => g.id);
  if (genreIds.includes(27)) return '18+'; // Horror
  if (genreIds.includes(80) || genreIds.includes(53) || genreIds.includes(10752)) return '16+';
  if (genreIds.includes(28) || genreIds.includes(12) || genreIds.includes(878)) return '13+';
  return '13+';
}

function buildContentAdvisory(genres, rating, lang) {
  const isEn = lang === 'en';
  const ids = new Set((genres || []).map((g) => g.id));
  const tags = [];

  if (ids.has(27)) tags.push(isEn ? 'horror' : 'horor');
  if (ids.has(28) || ids.has(10759) || ids.has(10752) || ids.has(10768)) {
    tags.push(isEn ? 'violence' : 'kekerasan');
  }
  if (ids.has(53) || ids.has(9648)) tags.push(isEn ? 'suspense' : 'ketegangan');
  if (ids.has(80)) tags.push(isEn ? 'crime' : 'kriminalitas');
  if (rating === '18+') {
    if (!tags.includes(isEn ? 'violence' : 'kekerasan')) tags.push(isEn ? 'mature themes' : 'tema dewasa');
    tags.push(isEn ? 'strong language' : 'bahasa kasar');
  } else if (rating === '16+' || rating === '13+') {
    tags.push(isEn ? 'inappropriate language' : 'bahasa kurang pantas');
  } else if (rating === '7+') {
    tags.push(isEn ? 'mild action' : 'aksi ringan');
  } else if (tags.length === 0) {
    tags.push(isEn ? 'suitable for all ages' : 'ramah semua usia');
  }
  return Array.from(new Set(tags)).slice(0, 3).join(', ');
}

function formatTime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getMediaKey(params) {
  if (!params?.id) return null;
  return params.season ? `tv:${params.id}:s${params.season}e${params.episode || '1'}` : `movie:${params.id}`;
}

function readJsonMap(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveProgressEntry(key, payload) {
  if (!key) return;
  try {
    const map = readJsonMap(PROGRESS_STORAGE_KEY);
    map[key] = payload;
    const entries = Object.entries(map).sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries.slice(0, 120))));
  } catch {}
}

function clearProgressEntry(key) {
  if (!key) return;
  try {
    const map = readJsonMap(PROGRESS_STORAGE_KEY);
    delete map[key];
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function getSavedProgress(key) {
  if (!key) return null;
  const entry = readJsonMap(PROGRESS_STORAGE_KEY)[key];
  if (!entry || !Number.isFinite(entry.watched) || entry.watched < 5) return null;
  if (Number.isFinite(entry.duration) && entry.duration > 30 && entry.watched / entry.duration >= 0.96) return null;
  return entry;
}

function readSavedVolume() {
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    const val = raw === null ? 1 : Number(raw);
    if (Number.isFinite(val) && val >= 0 && val <= 1) return val;
  } catch {}
  return 1;
}

function writeSavedVolume(vol) {
  try {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(vol));
  } catch {}
}

function readSavedRating(mediaKey) {
  if (!mediaKey) return null;
  return readJsonMap(RATING_STORAGE_KEY)[mediaKey] || null;
}

function writeSavedRating(mediaKey, val) {
  if (!mediaKey) return;
  try {
    const map = readJsonMap(RATING_STORAGE_KEY);
    if (val) map[mediaKey] = val;
    else delete map[mediaKey];
    window.localStorage.setItem(RATING_STORAGE_KEY, JSON.stringify(map));
  } catch {}
}

function emitPlayerEvent(eventName, payload = {}) {
  const message = {
    type: 'PLAYER_EVENT',
    data: { event: eventName, ...payload }
  };
  try {
    if (window.parent && window.parent !== window) window.parent.postMessage(message, '*');
  } catch {}
  try {
    if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }
  } catch {}
}

function pickPreferredCaptionIndex(list, pref) {
  if (!Array.isArray(list) || list.length === 0) return -1;
  const p = String(pref || '').trim().toLowerCase();
  if (!p || p === 'off' || p === 'none') return -1;
  const exact = list.findIndex((c) => {
    const code = String(c.languageCode || c.lang || '').toLowerCase();
    const label = String(c.language || c.label || '').toLowerCase();
    return code === p || code.startsWith(`${p}-`) || label === p;
  });
  if (exact >= 0) return exact;
  if (p === 'id') return list.findIndex((c) => /indo|bahasa|\bid\b/i.test(`${c.language || ''} ${c.languageCode || ''}`));
  if (p === 'en') return list.findIndex((c) => /english|\ben\b/i.test(`${c.language || ''} ${c.languageCode || ''}`));
  return -1;
}

function convertToVtt(rawText, typeHint) {
  let text = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r/g, '');
  if (/^WEBVTT/i.test(text.trimStart())) return text;
  if ((typeHint || '').toLowerCase() === 'srt' || /,\d{3}\s+-->/.test(text)) {
    text = text.replace(/^\d+\s*$/gm, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return `WEBVTT\n\n${text.trim()}\n`;
  }
  return `WEBVTT\n\n${text.trim()}\n`;
}

// ── Crisp inline Netflix-style SVG icons ─────────────────────────────────────
function IconBack() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M7.5 4.2v15.6a.8.8 0 0 0 1.22.68l12.4-7.8a.8.8 0 0 0 0-1.36L8.72 3.52a.8.8 0 0 0-1.22.68z" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <rect x="5.5" y="4" width="4.5" height="16" rx="1" />
      <rect x="14" y="4" width="4.5" height="16" rx="1" />
    </svg>
  );
}

function IconBack10() {
  return (
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 13.5A12.5 12.5 0 1 1 8.5 25" />
      <path d="M8.5 7.5v6.5h6.5" />
      <text x="20" y="24.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="11.5" fontWeight="700">10</text>
    </svg>
  );
}

function IconForward10() {
  return (
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M30.5 13.5A12.5 12.5 0 1 0 31.5 25" />
      <path d="M31.5 7.5v6.5H25" />
      <text x="20" y="24.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="11.5" fontWeight="700">10</text>
    </svg>
  );
}

function IconThumbsDown({ filled }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3z" />
      <path d="M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
    </svg>
  );
}

function IconThumbsUp({ filled }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z" />
      <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
    </svg>
  );
}

function IconDoubleThumbsUp({ filled }) {
  return (
    <svg viewBox="0 0 26 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 9.5V6a2.3 2.3 0 0 0-2.3-2.3L5.8 10.5V19h8.2a1.6 1.6 0 0 0 1.6-1.3l1.1-6.7a1.6 1.6 0 0 0-1.6-1.8H11z" />
      <path d="M19.5 18.8h1.8a1.6 1.6 0 0 0 1.6-1.3l1-6.2a1.5 1.5 0 0 0-1.5-1.7h-3.1V6.8a2 2 0 0 0-2-2" />
      <path d="M5.8 19H3.6A1.6 1.6 0 0 1 2 17.4v-5.3a1.6 1.6 0 0 1 1.6-1.6h2.2" />
    </svg>
  );
}

function IconCast() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 16.1A5 5 0 0 1 5.9 20M2 12.05A9 9 0 0 1 9.95 20M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" />
      <line x1="2" y1="20" x2="2.01" y2="20" />
    </svg>
  );
}

function IconLock({ locked }) {
  if (locked) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="11" width="18" height="11" rx="2" />
        <path d="M7 11V7a5 5 0 0 1 9.9-1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function IconSpeed() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 14l4-4" />
      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    </svg>
  );
}

function IconQuality() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="5" width="20" height="14" rx="2.5" />
      <path d="M7 9.5v5M10.5 9.5v5M7 12h3.5M14 9.5v5h2a2.5 2.5 0 0 0 0-5h-2z" />
    </svg>
  );
}

function IconAudioSub() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <line x1="7" y1="8.5" x2="17" y2="8.5" />
      <line x1="7" y1="12.5" x2="13" y2="12.5" />
    </svg>
  );
}

function IconSun() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function IconVolume({ muted, level }) {
  if (muted || level <= 0.01) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5L6 9H2v6h4l5 4V5z" />
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </svg>
    );
  }
  if (level < 0.5) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5L6 9H2v6h4l5 4V5z" />
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5L6 9H2v6h4l5 4V5z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

export default function StreamPlayer({
  id: initialId,
  season: initialSeason,
  episode: initialEpisode,
  startAt: initialStartAt,
  title: initialTitle,
  rating: initialRating,
  advisory: initialAdvisory,
  lang: initialLang,
  sub: initialSub,
  platform: initialPlatform,
  userRating: initialUserRating,
  autoplay: initialAutoplay = true,
  muted: initialMuted = false
} = {}) {
  const shellRef = useRef(null);
  const videoRef = useRef(null);
  const progressWrapRef = useRef(null);
  const speedWrapRef = useRef(null);
  const brightnessBarRef = useRef(null);
  const brightnessFillRef = useRef(null);
  const volumeBarRef = useRef(null);
  const volumeFillRef = useRef(null);
  const lastBrightnessEmitRef = useRef(0);
  const controlsVisibleRef = useRef(true);
  const userRatingRef = useRef(null);
  const lastUiTimeUpdateRef = useRef(0);
  const dashRef = useRef(null);
  const hlsRef = useRef(null);
  const trackRef = useRef(null);
  const blobRef = useRef(null);
  const hideTimerRef = useRef(null);
  const pulseTimerRef = useRef(null);
  const ratingIntroTimerRef = useRef(null);
  const ratingIntroShownRef = useRef(false);
  const lockHintTimerRef = useRef(null);
  const lastTapRef = useRef({ time: 0, side: '' });
  const manualHideUntilRef = useRef(0);
  const lastMousePosRef = useRef({ x: -1, y: -1 });
  const lastSaveRef = useRef(0);
  const lastEventTimeRef = useRef(0);
  const resumeAppliedRef = useRef(false);
  const targetStartRef = useRef(0);
  const isDraggingRef = useRef(false);
  const isSpeedDraggingRef = useRef(false);
  const isVerticalDragRef = useRef(false);
  const authRef = useRef({ apiBase: '', token: '' });
  const playingRef = useRef(false);
  const modalOpenRef = useRef(false);

  const [params, setParams] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadingText, setLoadingText] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  const [backdrop, setBackdrop] = useState('');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaSubtitle, setMediaSubtitle] = useState('');
  const [originalLanguage, setOriginalLanguage] = useState('id');
  const [contentRating, setContentRating] = useState('');
  const [contentAdvisory, setContentAdvisory] = useState('');
  const [showRatingIntro, setShowRatingIntro] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [showRemaining, setShowRemaining] = useState(true);
  const [volume, setVolume] = useState(1);
  const [brightness, setBrightness] = useState(1);
  const [muted, setMuted] = useState(false);
  const [autoplayBlockedMuted, setAutoplayBlockedMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [showUnlockBtn, setShowUnlockBtn] = useState(false);
  const [userRating, setUserRating] = useState(null); // 'dislike' | 'like' | 'love' | null

  const [dragging, setDragging] = useState(false);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [pulse, setPulse] = useState(null);

  // Fullscreen overlays matching screenshots 3 & 4 (+ quality modal)
  const [activeModal, setActiveModal] = useState(null); // null | 'audioSub' | 'speed' | 'quality'
  const [representations, setRepresentations] = useState([]);
  const [selectedQuality, setSelectedQuality] = useState('auto');
  const [draftQuality, setDraftQuality] = useState('auto');
  const [captions, setCaptions] = useState([]);
  const [activeCueLines, setActiveCueLines] = useState([]);
  const [selectedSubtitle, setSelectedSubtitle] = useState('off');
  const [draftSubtitle, setDraftSubtitle] = useState('off');
  const [audioTracks, setAudioTracks] = useState([]);
  const [selectedAudio, setSelectedAudio] = useState('default');
  const [draftAudio, setDraftAudio] = useState('default');
  const [engineType, setEngineType] = useState('');

  // State khusus Netflix "Next Episode" (hanya serial/drakor/anime)
  const [nextEpisodeInfo, setNextEpisodeInfo] = useState(null); // { season, episode, name } | null
  const [nextEpDismissed, setNextEpDismissed] = useState(false);
  const [nextEpCountdown, setNextEpCountdown] = useState(null); // null | 0..8 detik saat ended
  const nextEpTimerRef = useRef(null);

  playingRef.current = playing;
  modalOpenRef.current = Boolean(activeModal);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const id = initialId ? String(initialId) : query.get('id');
    const season = initialSeason ? String(initialSeason) : query.get('s') || query.get('season');
    const episode = initialEpisode ? String(initialEpisode) : query.get('e') || query.get('episode') || '1';
    const rawStart =
      initialStartAt !== undefined
        ? Number(initialStartAt)
        : Number(query.get('t') || query.get('startAt') || query.get('start') || 0);
    const langParam = (initialLang || query.get('lang') || 'id').toLowerCase().startsWith('en') ? 'en' : 'id';
    const subParam = initialSub || query.get('sub') || '';
    const titleParam = initialTitle || query.get('title') || '';
    const ratingParam = initialRating || query.get('rating') || '';
    const advisoryParam = initialAdvisory || query.get('advisory') || '';
    const rawPlatform = String(initialPlatform || query.get('platform') || query.get('platfrom') || 'desktop-web')
      .trim()
      .toLowerCase();
    const platformParam = rawPlatform === 'mobile' || rawPlatform === 'android' || rawPlatform === 'ios' ? 'mobile' : rawPlatform === 'desktop' ? 'desktop' : 'desktop-web';
    const userRatingParam = normalizeUserRating(initialUserRating || query.get('userRating') || query.get('myRating'));
    const autoplayParam = query.has('autoplay') ? query.get('autoplay') !== '0' && query.get('autoplay') !== 'false' : Boolean(initialAutoplay);
    const mutedParam = query.has('muted') ? query.get('muted') === '1' || query.get('muted') === 'true' : Boolean(initialMuted);

    setVolume(readSavedVolume());
    setMuted(mutedParam);
    setParams({
      id: id ? String(id).trim() : null,
      season: season ? String(season).trim() : null,
      episode: String(episode || '1').trim(),
      startAt: Number.isFinite(rawStart) && rawStart > 0 ? rawStart : 0,
      lang: langParam,
      sub: subParam,
      title: titleParam,
      rating: ratingParam,
      advisory: advisoryParam,
      platform: platformParam,
      userRating: userRatingParam,
      autoplay: autoplayParam,
      muted: mutedParam
    });
  }, [initialId, initialSeason, initialEpisode, initialStartAt, initialTitle, initialRating, initialAdvisory, initialLang, initialSub, initialPlatform, initialUserRating, initialAutoplay, initialMuted]);

  const t = TEXT[params?.lang === 'en' ? 'en' : 'id'];
  const isMobilePlatform = params?.platform === 'mobile';
  const mediaKey = useMemo(() => getMediaKey(params), [params]);

  useEffect(() => {
    if (params?.userRating !== undefined && params.userRating !== null) {
      userRatingRef.current = params.userRating;
      setUserRating(params.userRating);
      writeSavedRating(mediaKey, params.userRating);
    } else {
      const saved = readSavedRating(mediaKey);
      userRatingRef.current = saved;
      setUserRating(saved);
    }
  }, [mediaKey, params?.userRating]);

  const eventBasePayload = useCallback(() => {
    if (!params?.id) return {};
    const payload = {
      mtmdbId: Number(params.id) || params.id,
      mediaType: params.season ? 'tv' : 'movie'
    };
    if (params.season) {
      payload.season = Number(params.season) || 1;
      payload.episode = Number(params.episode) || 1;
    }
    if (mediaTitle) payload.title = mediaTitle;
    return payload;
  }, [params, mediaTitle]);

  // Single source of truth untuk visibilitas overlay agar ref & state tidak pernah desync
  const setOverlayVisible = useCallback((nextVisible) => {
    const next = Boolean(nextVisible);
    if (controlsVisibleRef.current !== next) {
      controlsVisibleRef.current = next;
      setControlsVisible(next);
    }
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearHideTimer();
    if (playingRef.current && !modalOpenRef.current && !isDraggingRef.current && !isVerticalDragRef.current) {
      hideTimerRef.current = setTimeout(() => {
        if (playingRef.current && !modalOpenRef.current && !isDraggingRef.current && !isVerticalDragRef.current) {
          setOverlayVisible(false);
        }
      }, 4000);
    }
  }, [clearHideTimer, setOverlayVisible]);

  const hideControlsNow = useCallback(() => {
    clearHideTimer();
    manualHideUntilRef.current = Date.now() + 800;
    setOverlayVisible(false);
  }, [clearHideTimer, setOverlayVisible]);

  const showControls = useCallback(
    (autoHide = true) => {
      setOverlayVisible(true);
      if (autoHide) {
        scheduleAutoHide();
      } else {
        clearHideTimer();
      }
    },
    [setOverlayVisible, scheduleAutoHide, clearHideTimer]
  );

  const triggerPulse = useCallback((kind) => {
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    setPulse({ key: Date.now(), kind });
    pulseTimerRef.current = setTimeout(() => setPulse(null), 580);
  }, []);

  const triggerRatingIntroOnce = useCallback(() => {
    if (ratingIntroShownRef.current) return;
    ratingIntroShownRef.current = true;
    setShowRatingIntro(true);
    if (ratingIntroTimerRef.current) clearTimeout(ratingIntroTimerRef.current);
    ratingIntroTimerRef.current = setTimeout(() => {
      setShowRatingIntro(false);
    }, 6100);
  }, []);

  const persistProgress = useCallback(
    (force = false) => {
      const video = videoRef.current;
      if (!video || !mediaKey || !params?.id) return;
      // Jangan pernah timpa posisi tersimpan saat video belum selesai resume
      if (!resumeAppliedRef.current) return;
      const cur = video.currentTime;
      const dur = video.duration;
      if (!Number.isFinite(cur) || cur <= 1) return;
      const now = Date.now();
      if (!force && now - lastSaveRef.current < 1800) return;
      lastSaveRef.current = now;

      if (Number.isFinite(dur) && dur > 30 && cur / dur >= 0.97) {
        clearProgressEntry(mediaKey);
        return;
      }

      saveProgressEntry(mediaKey, {
        id: params.id,
        mediaType: params.season ? 'tv' : 'movie',
        season: params.season || undefined,
        episode: params.season ? params.episode || '1' : undefined,
        watched: cur,
        duration: Number.isFinite(dur) ? dur : 0,
        updatedAt: now
      });
    },
    [mediaKey, params]
  );

  // Fetch TMDB metadata + real certification + content advisory
  useEffect(() => {
    if (!params?.id) return;
    if (params.title) setMediaTitle(params.title);
    if (params.rating) setContentRating(normalizeAgeRating(params.rating) || params.rating);
    if (params.advisory) setContentAdvisory(params.advisory);
    setMediaSubtitle(params.season ? `S${params.season}:E${params.episode}` : '');

    const isTv = Boolean(params.season);
    const mediaType = isTv ? 'tv' : 'movie';
    const langCode = params.lang === 'en' ? 'en-US' : 'id-ID';
    const append = isTv ? 'content_ratings' : 'release_dates';

    fetch(`https://api.themoviedb.org/3/${mediaType}/${params.id}?api_key=${TMDB_KEY}&language=${langCode}&append_to_response=${append}`)
      .then((r) => r.json())
      .then((data) => {
        const image = data.backdrop_path || data.poster_path;
        if (image) setBackdrop(`https://image.tmdb.org/t/p/w1280${image}`);
        if (!params.title) setMediaTitle(data.title || data.name || '');
        if (typeof data.original_language === 'string' && data.original_language.trim()) {
          setOriginalLanguage(data.original_language.trim().toLowerCase());
        }

        const cert = params.rating
          ? normalizeAgeRating(params.rating) || params.rating
          : extractCertificationFromTmdb(data, isTv);
        setContentRating(cert || '13+');

        if (!params.advisory) {
          setContentAdvisory(buildContentAdvisory(data.genres, cert || '13+', params.lang));
        }
      })
      .catch(() => {
        if (!params.rating) setContentRating('13+');
        if (!params.advisory) {
          setContentAdvisory(params.lang === 'en' ? 'action, mild language' : 'aksi, bahasa kurang pantas');
        }
      });

    if (isTv) {
      setNextEpisodeInfo(null);
      setNextEpDismissed(false);
      setNextEpCountdown(null);
      if (nextEpTimerRef.current) {
        clearInterval(nextEpTimerRef.current);
        nextEpTimerRef.current = null;
      }

      const curSeason = Math.max(1, Number(params.season) || 1);
      const curEp = Math.max(1, Number(params.episode) || 1);

      fetch(
        `https://api.themoviedb.org/3/tv/${params.id}/season/${curSeason}/episode/${curEp}?api_key=${TMDB_KEY}&language=${langCode}`
      )
        .then((r) => r.json())
        .then((ep) => {
          const label = `S${curSeason}:E${curEp}`;
          setMediaSubtitle(ep?.name ? `${label} · ${ep.name}` : label);
        })
        .catch(() => {});

      // Cari episode berikutnya secara nyata di TMDB (jika episode terakhir season, cek Season+1 Ep 1)
      fetch(`https://api.themoviedb.org/3/tv/${params.id}/season/${curSeason}?api_key=${TMDB_KEY}&language=${langCode}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((seasonData) => {
          const eps = Array.isArray(seasonData?.episodes) ? seasonData.episodes : [];
          const nextInSeason = eps.find((item) => Number(item?.episode_number) === curEp + 1);
          if (nextInSeason) {
            setNextEpisodeInfo({
              season: curSeason,
              episode: curEp + 1,
              name: nextInSeason.name || ''
            });
            return;
          }
          return fetch(
            `https://api.themoviedb.org/3/tv/${params.id}/season/${curSeason + 1}?api_key=${TMDB_KEY}&language=${langCode}`
          )
            .then((r) => (r.ok ? r.json() : null))
            .then((nextSeasonData) => {
              const nextEps = Array.isArray(nextSeasonData?.episodes) ? nextSeasonData.episodes : [];
              const firstNext = nextEps.find((item) => Number(item?.episode_number) === 1);
              if (firstNext) {
                setNextEpisodeInfo({
                  season: curSeason + 1,
                  episode: 1,
                  name: firstNext.name || ''
                });
              } else {
                setNextEpisodeInfo(null);
              }
            });
        })
        .catch(() => {
          setNextEpisodeInfo(null);
        });
    } else {
      setNextEpisodeInfo(null);
      setNextEpDismissed(false);
      setNextEpCountdown(null);
    }
  }, [params]);

  const applySubtitle = useCallback(
    async (indexOrOff, captionListOverride) => {
      const video = videoRef.current;
      if (trackRef.current) {
        trackRef.current.remove();
        trackRef.current = null;
      }
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current);
        blobRef.current = null;
      }
      setSelectedSubtitle(String(indexOrOff));
      setActiveCueLines([]);
      if (indexOrOff === 'off' || !video) return;

      const sourceList = (captionListOverride || captions).filter((c) => c?.url);
      const caption = sourceList[Number(indexOrOff)];
      if (!caption?.url) return;

      try {
        const response = await fetch(`/api?url=${encodeURIComponent(caption.url)}`);
        if (!response.ok) throw new Error(`Subtitle ${response.status}`);
        const vttText = convertToVtt(await response.text(), caption.type);
        const blobUrl = URL.createObjectURL(new Blob([vttText], { type: 'text/vtt' }));
        const track = document.createElement('track');
        track.kind = 'subtitles';
        track.label = caption.language || 'Subtitle';
        track.srclang = caption.languageCode || 'und';
        track.src = blobUrl;
        track.default = true;
        video.appendChild(track);
        // Gunakan mode 'hidden' agar browser tetap memproses cuechange, lalu kita render overlay transparan custom
        track.track.mode = 'hidden';
        const syncCues = () => {
          const active = track.track?.activeCues;
          if (!active || active.length === 0) {
            setActiveCueLines([]);
            return;
          }
          const lines = [];
          for (let i = 0; i < active.length; i += 1) {
            const raw = String(active[i]?.text || '')
              .replace(/<[^>]+>/g, '')
              .trim();
            if (raw) {
              raw.split(/\n+/).forEach((ln) => {
                const trimmed = ln.trim();
                if (trimmed) lines.push(trimmed);
              });
            }
          }
          setActiveCueLines(lines);
        };
        track.track.addEventListener('cuechange', syncCues);
        track.addEventListener('load', syncCues);
        trackRef.current = track;
        blobRef.current = blobUrl;
      } catch {
        setSelectedSubtitle('off');
        setActiveCueLines([]);
      }
    },
    [captions]
  );

  const attemptStartPlayback = useCallback(async (video, shouldAutoplay, preferMuted) => {
    if (!video || !shouldAutoplay) return;
    video.volume = readSavedVolume();
    video.muted = preferMuted;
    setMuted(preferMuted);

    try {
      await video.play();
      setAutoplayBlockedMuted(false);
    } catch (err) {
      if (err?.name === 'NotAllowedError' && !preferMuted) {
        video.muted = true;
        setMuted(true);
        setAutoplayBlockedMuted(true);
        video.play().catch(() => {});
      }
    }
  }, []);

  // Main stream loader
  useEffect(() => {
    if (!params?.id) return;
    let cancelled = false;

    const cleanupPlayers = () => {
      try {
        dashRef.current?.reset();
      } catch {}
      dashRef.current = null;
      try {
        hlsRef.current?.destroy();
      } catch {}
      hlsRef.current = null;
      if (trackRef.current) {
        trackRef.current.remove();
        trackRef.current = null;
      }
      if (blobRef.current) {
        URL.revokeObjectURL(blobRef.current);
        blobRef.current = null;
      }
    };

    cleanupPlayers();
    setLoading(true);
    setLoadingText(TEXT[params.lang].connecting);
    setError('');
    setReady(false);
    setBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setRepresentations([]);
    setSelectedQuality('auto');
    setAudioTracks([]);
    setSelectedAudio('default');
    setCaptions([]);
    setActiveCueLines([]);
    setSelectedSubtitle('off');
    setAutoplayBlockedMuted(false);
    setShowRatingIntro(false);
    ratingIntroShownRef.current = false;
    resumeAppliedRef.current = false;

    const saved = getSavedProgress(mediaKey);
    const startSec = params.startAt > 0 ? params.startAt : saved?.watched || 0;
    targetStartRef.current = startSec;

    const query = params.season
      ? `id=${encodeURIComponent(params.id)}&s=${encodeURIComponent(params.season)}&e=${encodeURIComponent(params.episode)}`
      : `id=${encodeURIComponent(params.id)}`;

    const applyResumeOnce = (video) => {
      if (resumeAppliedRef.current) return;
      resumeAppliedRef.current = true;
      const target = targetStartRef.current;
      if (video && Number.isFinite(target) && target >= 3) {
        try {
          const maxSafe = Number.isFinite(video.duration) && video.duration > 10 ? video.duration - 5 : target;
          const clamped = Math.max(0, Math.min(target, maxSafe));
          if (clamped >= 3 && Math.abs((video.currentTime || 0) - clamped) > 2) {
            video.currentTime = clamped;
          }
          setCurrentTime(clamped);
        } catch {}
      }
    };

    const bootStream = async () => {
      const response = await fetch(`/api?${query}`);
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error || `Request failed (${response.status})`);
      if (cancelled) return;

      const availableCaptions = (data.captions || []).filter((c) => c?.url);
      setCaptions(availableCaptions);
      setLoadingText(TEXT[params.lang].loading);

      const video = videoRef.current;
      if (!video) return;

      const headers = data.headers || {};
      const source = `/api?url=${encodeURIComponent(data.url)}&headers=${encodeURIComponent(JSON.stringify(headers))}`;

      const maybeAutoSubtitle = () => {
        if (!params.sub) return;
        const idx = pickPreferredCaptionIndex(availableCaptions, params.sub);
        if (idx >= 0) void applySubtitle(idx, availableCaptions);
      };

      const onStreamReady = () => {
        applyResumeOnce(video);
        maybeAutoSubtitle();
        setReady(true);
        setLoading(false);
        // Sembunyikan kontrol saat start agar intro klasifikasi 6 detik tampil bersih
        setOverlayVisible(false);
        emitPlayerEvent('ready', {
          currentTime: video.currentTime || targetStartRef.current || 0,
          duration: video.duration || 0,
          ...eventBasePayload()
        });
        void attemptStartPlayback(video, params.autoplay, params.muted);
      };

      const isDash = data.type === 'dash' || /\.mpd(?:\?|$)/i.test(data.url);
      if (isDash) {
        setEngineType('dash');
        const dashMod = await import('dashjs');
        const dashjs = dashMod?.default?.MediaPlayer ? dashMod.default : dashMod;
        if (cancelled) return;
        if (!dashjs?.MediaPlayer) throw new Error('DASH engine unavailable');

        const player = dashjs.MediaPlayer().create();
        dashRef.current = player;
        player.updateSettings({
          streaming: {
            abr: { autoSwitchBitrate: { video: true } },
            buffer: { fastSwitchEnabled: true }
          }
        });

        player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
          if (cancelled) return;
          try {
            const reps = player.getRepresentationsByType('video') || [];
            setRepresentations(
              reps
                .map((rep) => ({
                  id: String(rep.id),
                  height: rep.height || 0,
                  bitrate: rep.bitrateInKbit || 0
                }))
                .sort((a, b) => (b.height || b.bitrate) - (a.height || a.bitrate))
            );
          } catch {}

          try {
            const tracks = player.getTracksFor('audio') || [];
            if (tracks.length > 0) {
              const cur = player.getCurrentTrackFor('audio');
              const curId = cur ? String(cur.id ?? '0') : '';
              setAudioTracks(
                tracks.map((tr, i) => {
                  const idStr = String(tr.id ?? i);
                  const isDefault =
                    (curId && idStr === curId) ||
                    (!curId && i === 0) ||
                    Boolean(Array.isArray(tr.roles) && tr.roles.includes('main'));
                  return {
                    id: idStr,
                    lang: tr.lang || '',
                    label: formatAudioLabel(tr.lang, '', isDefault, params.lang),
                    raw: tr
                  };
                })
              );
              if (cur) setSelectedAudio(curId);
              else setSelectedAudio(String(tracks[0].id ?? '0'));
            }
          } catch {}

          onStreamReady();
        });

        player.on(dashjs.MediaPlayer.events.ERROR, (event) => {
          if (cancelled) return;
          const detail = event?.error;
          const msg = typeof detail === 'string' ? detail : detail?.message || event?.message || 'DASH playback error';
          setError(msg);
          setLoading(false);
          emitPlayerEvent('error', { message: msg, ...eventBasePayload() });
        });

        player.initialize(video, source, false, targetStartRef.current >= 3 ? targetStartRef.current : undefined);
        return;
      }

      const hlsMod = await import('hls.js');
      const Hls = hlsMod?.default || hlsMod;
      if (cancelled) return;

      if (Hls?.isSupported?.()) {
        setEngineType('hls');
        const hls = new Hls({
          enableWorker: true,
          startPosition: targetStartRef.current >= 3 ? targetStartRef.current : -1
        });
        hlsRef.current = hls;
        hls.loadSource(source);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
          try {
            const levels = (hls.levels || []).map((lvl, idx) => ({
              id: String(idx),
              height: lvl.height || 0,
              bitrate: Math.round((lvl.bitrate || 0) / 1000)
            }));
            setRepresentations(levels.sort((a, b) => (b.height || b.bitrate) - (a.height || a.bitrate)));
          } catch {}

          try {
            if (Array.isArray(hls.audioTracks) && hls.audioTracks.length > 0) {
              const activeIdx = hls.audioTrack >= 0 ? hls.audioTrack : 0;
              setAudioTracks(
                hls.audioTracks.map((tr, idx) => {
                  const isDefault = idx === activeIdx || Boolean(tr.default);
                  return {
                    id: String(idx),
                    lang: tr.lang || '',
                    label: formatAudioLabel(tr.lang, tr.name, isDefault, params.lang)
                  };
                })
              );
              setSelectedAudio(String(activeIdx));
            }
          } catch {}

          onStreamReady();
        });

        hls.on(Hls.Events.ERROR, (_, event) => {
          if (cancelled || !event?.fatal) return;
          const msg = event.details || 'HLS playback error';
          setError(msg);
          setLoading(false);
          emitPlayerEvent('error', { message: msg, ...eventBasePayload() });
        });
        return;
      }

      setEngineType('native');
      video.src = source;
      video.addEventListener('loadedmetadata', () => {
        if (cancelled) return;
        onStreamReady();
      }, { once: true });
    };

    bootStream().catch((err) => {
      if (!cancelled) {
        const msg = err?.message || 'Stream error';
        setError(msg);
        setLoading(false);
        emitPlayerEvent('error', { message: msg, ...eventBasePayload() });
      }
    });

    return () => {
      cancelled = true;
      if (ratingIntroTimerRef.current) clearTimeout(ratingIntroTimerRef.current);
      persistProgress(true);
      cleanupPlayers();
    };
  }, [params, reloadNonce, mediaKey]);

  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(fs);
      emitPlayerEvent('fullscreen', { active: fs, ...eventBasePayload() });
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [eventBasePayload]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') persistProgress(true);
    };
    const onBeforeUnload = () => persistProgress(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [persistProgress]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !ready) return;
    if (video.paused || video.ended) {
      video.play().catch(() => {});
      showControls(true);
    } else {
      video.pause();
      showControls(false);
    }
  }, [ready, showControls]);

  const seekBy = useCallback(
    (delta) => {
      const video = videoRef.current;
      if (!video || !ready) return;
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const next = Math.max(0, dur > 0 ? Math.min(dur, video.currentTime + delta) : video.currentTime + delta);
      video.currentTime = next;
      setCurrentTime(next);
      persistProgress(true);
      triggerPulse(delta < 0 ? 'back' : 'forward');
      showControls(true);
    },
    [ready, persistProgress, showControls, triggerPulse]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      const restored = volume > 0.05 ? volume : 1;
      video.muted = false;
      video.volume = restored;
      setMuted(false);
      setVolume(restored);
      setAutoplayBlockedMuted(false);
      writeSavedVolume(restored);
    } else {
      video.muted = true;
      setMuted(true);
      setAutoplayBlockedMuted(false);
    }
    showControls(true);
  }, [volume, showControls]);

  const changeVolume = useCallback(
    (nextVol) => {
      const video = videoRef.current;
      if (!video) return;
      const clamped = Math.max(0, Math.min(1, Number(nextVol)));
      video.volume = clamped;
      video.muted = clamped <= 0.01;
      setVolume(clamped);
      setMuted(clamped <= 0.01);
      if (clamped > 0.01) setAutoplayBlockedMuted(false);
      writeSavedVolume(clamped);
      showControls(true);
    },
    [showControls]
  );

  // Khusus platform=mobile: update bar langsung di DOM (60/120fps tanpa lag React) + throttle bridge postMessage
  const changeBrightness = useCallback(
    (nextVal, forceEmit = false) => {
      const clamped = Math.max(0.05, Math.min(1, Number(nextVal)));
      if (brightnessFillRef.current) {
        brightnessFillRef.current.style.height = `${Math.round(clamped * 100)}%`;
      }
      const now = Date.now();
      if (forceEmit || now - lastBrightnessEmitRef.current >= 40) {
        lastBrightnessEmitRef.current = now;
        setBrightness(clamped);
        emitPlayerEvent('brightness', { value: Number(clamped.toFixed(2)), ...eventBasePayload() });
      }
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    },
    [eventBasePayload]
  );

  const computeVerticalRatio = (el, clientY) => {
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return null;
    return Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
  };

  const toggleFullscreen = useCallback(async () => {
    const el = shellRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      emitPlayerEvent('fullscreen', { active: !isFullscreen, ...eventBasePayload() });
    }
    showControls(true);
  }, [isFullscreen, eventBasePayload, showControls]);

  const handleBack = useCallback(() => {
    persistProgress(true);
    emitPlayerEvent('back', {
      currentTime: videoRef.current?.currentTime || 0,
      duration: videoRef.current?.duration || 0,
      ...eventBasePayload()
    });
    if (window.parent === window && !window.ReactNativeWebView && window.history.length > 1) {
      window.history.back();
    }
  }, [persistProgress, eventBasePayload]);

  const handleRate = useCallback(
    (choice, e) => {
      e?.stopPropagation?.();
      const next = userRatingRef.current === choice ? null : choice;
      userRatingRef.current = next;
      setUserRating(next);
      emitPlayerEvent('rating', { rating: next, ...eventBasePayload() });
      setTimeout(() => writeSavedRating(mediaKey, next), 0);

      // Hanya kirim HTTP langsung jika dibuka standalone (bukan di dalam iframe/WebView app)
      const isEmbedded = (window.parent && window.parent !== window) || Boolean(window.ReactNativeWebView);
      if (!isEmbedded) {
        const { apiBase, token } = authRef.current;
        const numericId = Number(params?.id);
        if (apiBase && token && Number.isInteger(numericId) && numericId > 0) {
          fetch(`${apiBase.replace(/\/+$/, '')}/movies/me/ratings`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              mediaType: params?.season ? 'tv' : 'movie',
              id: numericId,
              rating: next
            })
          }).catch(() => {});
        }
      }

      scheduleAutoHide();
    },
    [mediaKey, params, eventBasePayload, scheduleAutoHide]
  );

  const handleCast = useCallback(() => {
    const video = videoRef.current;
    if (video?.remote?.prompt) {
      video.remote.prompt().catch(() => {});
    }
    emitPlayerEvent('cast', { ...eventBasePayload() });
  }, [eventBasePayload]);

  const applyQuality = useCallback(
    (value) => {
      setSelectedQuality(value);
      if (engineType === 'dash' && dashRef.current) {
        if (value === 'auto') {
          dashRef.current.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: true } } } });
        } else {
          dashRef.current.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: false } } } });
          dashRef.current.setRepresentationForTypeById('video', value, true);
        }
      } else if (engineType === 'hls' && hlsRef.current) {
        hlsRef.current.currentLevel = value === 'auto' ? -1 : Number(value);
      }
    },
    [engineType]
  );

  const applyAudio = useCallback(
    (id) => {
      setSelectedAudio(id);
      if (id === 'default') return;
      if (engineType === 'dash' && dashRef.current) {
        const found = audioTracks.find((tr) => tr.id === id);
        if (found?.raw) {
          try {
            dashRef.current.setCurrentTrack(found.raw);
          } catch {}
        }
      } else if (engineType === 'hls' && hlsRef.current) {
        hlsRef.current.audioTrack = Number(id);
      }
    },
    [engineType, audioTracks]
  );

  const applySpeed = useCallback((rate) => {
    const video = videoRef.current;
    if (video) video.playbackRate = rate;
    setPlaybackRate(rate);
  }, []);

  // Open modals with draft states (Screenshot 3 Apply/Cancel pattern)
  const openAudioSubModal = () => {
    setDraftAudio(selectedAudio);
    setDraftSubtitle(selectedSubtitle);
    setActiveModal('audioSub');
  };

  const openQualityModal = () => {
    setDraftQuality(selectedQuality);
    setActiveModal('quality');
  };

  const openSpeedModal = () => {
    setActiveModal('speed');
  };

  const closeModal = () => {
    setActiveModal(null);
    showControls(true);
  };

  const commitAudioSub = () => {
    if (draftAudio !== selectedAudio) applyAudio(draftAudio);
    if (draftSubtitle !== selectedSubtitle) void applySubtitle(draftSubtitle);
    closeModal();
  };

  const commitQuality = () => {
    if (draftQuality !== selectedQuality) applyQuality(draftQuality);
    closeModal();
  };

  // Speed slider pointer drag (Screenshot 4)
  const pickSpeedFromClientX = (clientX) => {
    const el = speedWrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const idx = Math.round(ratio * (SPEED_STOPS.length - 1));
    applySpeed(SPEED_STOPS[idx]);
  };

  // Incoming commands from parent app
  useEffect(() => {
    const onMessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.type !== 'PLAYER_COMMAND') return;
      const video = videoRef.current;
      if (!video) return;
      switch (msg.action) {
        case 'play':
          video.play().catch(() => {});
          break;
        case 'pause':
          video.pause();
          break;
        case 'toggle':
          togglePlay();
          break;
        case 'seek':
          if (Number.isFinite(Number(msg.value))) {
            video.currentTime = Math.max(0, Number(msg.value));
            setCurrentTime(video.currentTime);
            persistProgress(true);
          }
          break;
        case 'setMuted':
          video.muted = Boolean(msg.value);
          setMuted(Boolean(msg.value));
          break;
        case 'setVolume':
          changeVolume(Number(msg.value));
          break;
        case 'setBrightness':
          if (Number.isFinite(Number(msg.value))) {
            setBrightness(Math.max(0.05, Math.min(1, Number(msg.value))));
          }
          break;
        case 'setSpeed':
          applySpeed(Number(msg.value) || 1);
          break;
        case 'setRating': {
          const norm = normalizeUserRating(msg.value);
          userRatingRef.current = norm;
          setUserRating(norm);
          writeSavedRating(mediaKey, norm);
          break;
        }
        case 'setAuth':
          if (typeof msg.apiBase === 'string' && typeof msg.token === 'string') {
            authRef.current = { apiBase: msg.apiBase.trim(), token: msg.token.trim() };
          }
          break;
        default:
          break;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [togglePlay, persistProgress, changeVolume, applySpeed, mediaKey]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (locked) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'arrowleft':
        case 'j':
          e.preventDefault();
          seekBy(-10);
          break;
        case 'arrowright':
        case 'l':
          e.preventDefault();
          seekBy(10);
          break;
        case 'arrowup':
          e.preventDefault();
          changeVolume(volume + 0.1);
          break;
        case 'arrowdown':
          e.preventDefault();
          changeVolume(volume - 0.1);
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          void toggleFullscreen();
          break;
        case 'escape':
          setActiveModal(null);
          showControls(true);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [locked, togglePlay, seekBy, changeVolume, volume, toggleMute, toggleFullscreen, showControls]);

  // Scrubber interactions
  const computeScrubTime = (clientX) => {
    const el = progressWrapRef.current;
    const video = videoRef.current;
    if (!el || !video || !Number.isFinite(video.duration) || video.duration <= 0) return null;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return { ratio, time: ratio * video.duration };
  };

  const onScrubStart = (e) => {
    e.stopPropagation();
    const res = computeScrubTime(e.clientX);
    if (!res) return;
    isDraggingRef.current = true;
    setDragging(true);
    setCurrentTime(res.time);
    setHoverPct(res.ratio * 100);
    setHoverTime(res.time);
    showControls(false);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onScrubMove = (e) => {
    const res = computeScrubTime(e.clientX);
    if (!res) return;
    setHoverPct(res.ratio * 100);
    setHoverTime(res.time);
    if (isDraggingRef.current) setCurrentTime(res.time);
  };

  const onScrubEnd = (e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setDragging(false);
    const res = computeScrubTime(e.clientX);
    const video = videoRef.current;
    if (res && video) {
      video.currentTime = res.time;
      setCurrentTime(res.time);
      persistProgress(true);
    }
    showControls(true);
  };

  const onStageTap = useCallback(() => {
    if (!ready || locked || activeModal) return;
    if (controlsVisibleRef.current && playingRef.current) {
      hideControlsNow();
    } else {
      showControls(true);
    }
  }, [ready, locked, activeModal, hideControlsNow, showControls]);

  const onVideoPlay = () => {
    setPlaying(true);
    setBuffering(false);
    triggerRatingIntroOnce();
    emitPlayerEvent('play', {
      currentTime: videoRef.current?.currentTime || 0,
      duration: videoRef.current?.duration || 0,
      ...eventBasePayload()
    });
  };

  const onVideoPause = () => {
    setPlaying(false);
    showControls(false);
    persistProgress(true);
    emitPlayerEvent('pause', {
      currentTime: videoRef.current?.currentTime || 0,
      duration: videoRef.current?.duration || 0,
      ...eventBasePayload()
    });
  };

  const onVideoTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || isDraggingRef.current) return;
    const cur = video.currentTime;
    const dur = video.duration;
    const now = Date.now();
    // Batasi re-render React ~4x/detik max agar interaksi klik/geser tetap ringan 60fps
    if (now - lastUiTimeUpdateRef.current >= 250) {
      lastUiTimeUpdateRef.current = now;
      setCurrentTime(cur);
      if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      if (video.buffered && video.buffered.length > 0) {
        setBufferedEnd(video.buffered.end(video.buffered.length - 1));
      }
    }
    persistProgress(false);

    if (now - lastEventTimeRef.current >= 1500) {
      lastEventTimeRef.current = now;
      emitPlayerEvent('timeupdate', {
        currentTime: cur,
        duration: Number.isFinite(dur) ? dur : 0,
        ...eventBasePayload()
      });
    }
  };

  const onVideoSeeked = () => {
    const video = videoRef.current;
    if (!video) return;
    setBuffering(false);
    persistProgress(true);
    emitPlayerEvent('seeked', {
      currentTime: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      ...eventBasePayload()
    });
  };

  const clearNextEpCountdown = useCallback(() => {
    if (nextEpTimerRef.current) {
      clearInterval(nextEpTimerRef.current);
      nextEpTimerRef.current = null;
    }
    setNextEpCountdown(null);
  }, []);

  const goToNextEpisode = useCallback(() => {
    if (!nextEpisodeInfo || !params?.id) return;
    clearNextEpCountdown();
    clearProgressEntry(mediaKey);
    emitPlayerEvent('nextepisode', {
      mtmdbId: Number(params.id) || params.id,
      mediaType: 'tv',
      season: Number(params.season) || 1,
      episode: Number(params.episode) || 1,
      nextSeason: nextEpisodeInfo.season,
      nextEpisode: nextEpisodeInfo.episode,
      title: mediaTitle || undefined
    });
    setNextEpDismissed(false);
    setParams((prev) =>
      prev
        ? {
            ...prev,
            season: String(nextEpisodeInfo.season),
            episode: String(nextEpisodeInfo.episode),
            startAt: 0
          }
        : prev
    );
  }, [nextEpisodeInfo, params, mediaKey, mediaTitle, clearNextEpCountdown]);

  const onVideoEnded = () => {
    setPlaying(false);
    setBuffering(false);
    showControls(false);
    clearProgressEntry(mediaKey);
    emitPlayerEvent('ended', {
      currentTime: videoRef.current?.duration || 0,
      duration: videoRef.current?.duration || 0,
      ...eventBasePayload()
    });

    // Jalankan hitungan mundur ala Netflix saat episode selesai jika masih ada episode selanjutnya
    if (params?.season && nextEpisodeInfo && !nextEpDismissed) {
      clearNextEpCountdown();
      let left = 8;
      setNextEpCountdown(left);
      nextEpTimerRef.current = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          goToNextEpisode();
        } else {
          setNextEpCountdown(left);
        }
      }, 1000);
    }
  };

  useEffect(() => {
    return () => {
      if (nextEpTimerRef.current) clearInterval(nextEpTimerRef.current);
    };
  }, []);

  const playedPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, Math.max(0, (bufferedEnd / duration) * 100)) : 0;
  const remainingSec = Math.max(0, duration - currentTime);
  const speedIdx = Math.max(0, SPEED_STOPS.indexOf(playbackRate));
  const speedPct = (speedIdx / (SPEED_STOPS.length - 1)) * 100;

  // Tampilkan tombol Next Episode Netflix saat episode serial hampir selesai (~95% / sisa <= 45 detik)
  const isNearEnd =
    Boolean(params?.season && nextEpisodeInfo) &&
    duration > 20 &&
    (nextEpCountdown !== null ||
      currentTime / duration >= 0.95 ||
      remainingSec <= (duration > 300 ? 45 : 15));
  const showNextEpisodePrompt = ready && !error && !activeModal && !locked && isNearEnd && !nextEpDismissed;
  const nextEpFillPct =
    nextEpCountdown !== null ? Math.min(100, Math.max(0, ((8 - nextEpCountdown) / 8) * 100)) : 100;

  const qualityLabel =
    selectedQuality === 'auto'
      ? t.auto
      : (() => {
          const rep = representations.find((r) => r.id === selectedQuality);
          return rep?.height ? `${rep.height}p` : rep?.bitrate ? `${rep.bitrate}k` : t.auto;
        })();

  const displayedAudioList =
    audioTracks.length > 0
      ? audioTracks
      : [
          {
            id: 'default',
            label: formatAudioLabel(originalLanguage, '', true, params?.lang || 'id')
          }
        ];

  if (params && !params.id) {
    return (
      <main className="fx-overlay-screen">
        <div className="fx-overlay-content">
          <div className="fx-brand-mark">
            <span className="fx-brand-f">F</span>
            <span>{t.usageTitle}</span>
          </div>
          <p className="fx-loader-sub">
            {t.usageMovie} <span className="fx-usage-code">/embed/movie/550</span>
          </p>
          <p className="fx-loader-sub">
            {t.usageTv} <span className="fx-usage-code">/embed/tv/76479/1/1</span>
          </p>
          <p className="fx-loader-sub">{t.usageParams}</p>
        </div>
      </main>
    );
  }

  return (
    <main
      ref={shellRef}
      className={`fx-shell ${ready && playing && !controlsVisible && !activeModal && !locked ? 'fx-hide-cursor' : ''}`}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || !ready || locked || activeModal) return;
        const prev = lastMousePosRef.current;
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
        if (prev.x < 0) return;
        if (Date.now() < manualHideUntilRef.current) return;
        if (Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y) < 20) return;
        showControls(true);
      }}
    >
      <video
        ref={videoRef}
        className="fx-video"
        playsInline
        preload="auto"
        onPlay={onVideoPlay}
        onPause={onVideoPause}
        onTimeUpdate={onVideoTimeUpdate}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (v && Number.isFinite(v.duration)) setDuration(v.duration);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onSeeking={() => setBuffering(true)}
        onSeeked={onVideoSeeked}
        onEnded={onVideoEnded}
      />

      {/* Netflix Content Classification Intro (6 detik di atas layar hitam lalu saat video mulai) */}
      {!error && contentRating && (loading || showRatingIntro) ? (
        <div
          className={`fx-rating-intro ${showRatingIntro ? 'is-exiting' : ''}`}
          role="status"
          aria-live="polite"
        >
          <div className="fx-rating-bar" />
          <div className="fx-rating-copy">
            <p className="fx-rating-heading">
              {t.classificationPrefix} {contentRating}
            </p>
            {contentAdvisory ? <p className="fx-rating-desc">{contentAdvisory}</p> : null}
          </div>
        </div>
      ) : null}

      {/* Custom transparent subtitle overlay (naik otomatis saat kontrol tampil) */}
      {ready && !error && !activeModal && activeCueLines.length > 0 ? (
        <div
          className={`fx-subtitle-overlay ${!locked && (controlsVisible || !playing) ? 'controls-up' : ''}`}
          aria-live="off"
        >
          {activeCueLines.map((line, i) => (
            <p key={`${i}-${line}`} className="fx-subtitle-line">
              {line}
            </p>
          ))}
        </div>
      ) : null}

      {/* Tap surface — seluruh area layar langsung responsif untuk tampil/sembunyikan kontrol */}
      {ready && !error && !locked && !activeModal ? (
        <div
          className="fx-tap-layer"
          role="button"
          tabIndex={-1}
          aria-label="Tampilkan kontrol"
          onClick={(e) => {
            e.stopPropagation();
            onStageTap();
          }}
        />
      ) : null}

      {/* Lock overlay */}
      {ready && !error && locked ? (
        <div
          className="fx-lock-layer"
          onClick={() => {
            setShowUnlockBtn(true);
            if (lockHintTimerRef.current) clearTimeout(lockHintTimerRef.current);
            lockHintTimerRef.current = setTimeout(() => setShowUnlockBtn(false), 3000);
          }}
        >
          {showUnlockBtn ? (
            <button
              type="button"
              className="fx-unlock-pill"
              onClick={(e) => {
                e.stopPropagation();
                setLocked(false);
                setShowUnlockBtn(false);
                showControls(true);
              }}
            >
              <IconLock locked />
              <span>{t.lockedHint}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Buffering spinner */}
      {ready && buffering && !error ? (
        <div className="fx-buffering">
          <div className="fx-spinner fx-spinner-sm" />
        </div>
      ) : null}

      {/* Double-tap seek pulse feedback (hanya kiri/kanan, tidak menimpa ikon tengah) */}
      {pulse && (pulse.kind === 'back' || pulse.kind === 'forward') ? (
        <div
          key={pulse.key}
          className={`fx-pulse-badge ${pulse.kind === 'back' ? 'left' : 'right'}`}
        >
          {pulse.kind === 'back' ? <IconBack10 /> : <IconForward10 />}
        </div>
      ) : null}

      {/* Main Netflix controls chrome (Screenshot 2: NO brightness bar, NO clip button) */}
      {ready && !error && !locked && !activeModal ? (
        <div className={`fx-chrome ${controlsVisible || !playing ? 'visible' : ''}`}>
          <header className="fx-top-bar">
            <div className="fx-top-left">
              <button type="button" className="fx-icon-btn" onClick={handleBack} aria-label={t.back}>
                <IconBack />
              </button>
              <div className="fx-title-group">
                <p className="fx-title">{mediaTitle || 'FX Movie'}</p>
                {mediaSubtitle ? <p className="fx-subtitle">{mediaSubtitle}</p> : null}
              </div>
            </div>

            <div className="fx-rating-group">
              <button
                type="button"
                className={`fx-rate-circle ${userRating === 'dislike' ? 'active' : ''}`}
                onClick={(e) => handleRate('dislike', e)}
                aria-label="Tidak suka"
              >
                <IconThumbsDown filled={userRating === 'dislike'} />
              </button>
              <button
                type="button"
                className={`fx-rate-circle ${userRating === 'like' ? 'active' : ''}`}
                onClick={(e) => handleRate('like', e)}
                aria-label="Suka"
              >
                <IconThumbsUp filled={userRating === 'like'} />
              </button>
              <button
                type="button"
                className={`fx-rate-circle ${userRating === 'love' ? 'active-love' : ''}`}
                onClick={(e) => handleRate('love', e)}
                aria-label="Sangat suka"
              >
                <IconDoubleThumbsUp filled={userRating === 'love'} />
              </button>
            </div>

            <div className="fx-top-right">
              <button type="button" className="fx-icon-btn" onClick={handleCast} aria-label="Cast">
                <IconCast />
              </button>
              <button
                type="button"
                className="fx-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setLocked(true);
                  setShowUnlockBtn(true);
                  setOverlayVisible(false);
                  clearHideTimer();
                  if (lockHintTimerRef.current) clearTimeout(lockHintTimerRef.current);
                  lockHintTimerRef.current = setTimeout(() => setShowUnlockBtn(false), 2500);
                }}
                aria-label="Kunci layar"
              >
                <IconLock locked={false} />
              </button>
            </div>
          </header>

          <div className="fx-center-controls">
            <button type="button" className="fx-center-skip" onClick={() => seekBy(-10)} aria-label="Mundur 10 detik">
              <IconBack10 />
            </button>
            <button type="button" className="fx-center-play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <IconPause /> : <IconPlay />}
            </button>
            <button type="button" className="fx-center-skip" onClick={() => seekBy(10)} aria-label="Maju 10 detik">
              <IconForward10 />
            </button>
          </div>

          {/* Slider vertikal khusus platform=mobile (Kiri: Cahaya OS, Kanan: Suara Film) */}
          {isMobilePlatform ? (
            <>
              <div className="fx-side-slider left" onClick={(e) => e.stopPropagation()}>
                <div className="fx-side-icon" aria-hidden="true">
                  <IconSun />
                </div>
                <div
                  ref={brightnessBarRef}
                  className="fx-side-track"
                  role="slider"
                  aria-label="Kecerahan layar"
                  aria-valuemin={5}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(brightness * 100)}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    isVerticalDragRef.current = true;
                    clearHideTimer();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    const r = computeVerticalRatio(brightnessBarRef.current, e.clientY);
                    if (r !== null) changeBrightness(r, true);
                  }}
                  onTouchMove={(e) => {
                    e.preventDefault();
                  }}
                  onPointerMove={(e) => {
                    if (!isVerticalDragRef.current) return;
                    e.preventDefault();
                    const r = computeVerticalRatio(brightnessBarRef.current, e.clientY);
                    if (r !== null) changeBrightness(r, false);
                  }}
                  onPointerUp={(e) => {
                    if (isVerticalDragRef.current) {
                      const r = computeVerticalRatio(brightnessBarRef.current, e.clientY);
                      if (r !== null) changeBrightness(r, true);
                    }
                    isVerticalDragRef.current = false;
                    showControls(true);
                  }}
                  onPointerCancel={() => {
                    isVerticalDragRef.current = false;
                    showControls(true);
                  }}
                >
                  <div
                    ref={brightnessFillRef}
                    className="fx-side-fill"
                    style={{ height: `${Math.round(brightness * 100)}%` }}
                  />
                </div>
              </div>

              <div className="fx-side-slider right" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="fx-side-icon"
                  onClick={toggleMute}
                  aria-label={muted ? 'Nyalakan suara film' : 'Bisukan suara film'}
                >
                  <IconVolume muted={muted} level={volume} />
                </button>
                <div
                  ref={volumeBarRef}
                  className="fx-side-track"
                  role="slider"
                  aria-label="Suara film"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round((muted ? 0 : volume) * 100)}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    isVerticalDragRef.current = true;
                    clearHideTimer();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    const r = computeVerticalRatio(volumeBarRef.current, e.clientY);
                    if (r !== null) {
                      if (volumeFillRef.current) volumeFillRef.current.style.height = `${Math.round(r * 100)}%`;
                      if (videoRef.current) {
                        videoRef.current.volume = r;
                        videoRef.current.muted = r <= 0.01;
                      }
                      changeVolume(r);
                    }
                  }}
                  onTouchMove={(e) => {
                    e.preventDefault();
                  }}
                  onPointerMove={(e) => {
                    if (!isVerticalDragRef.current) return;
                    e.preventDefault();
                    const r = computeVerticalRatio(volumeBarRef.current, e.clientY);
                    if (r !== null) {
                      if (volumeFillRef.current) volumeFillRef.current.style.height = `${Math.round(r * 100)}%`;
                      if (videoRef.current) {
                        videoRef.current.volume = r;
                        videoRef.current.muted = r <= 0.01;
                      }
                    }
                  }}
                  onPointerUp={(e) => {
                    if (isVerticalDragRef.current) {
                      const r = computeVerticalRatio(volumeBarRef.current, e.clientY);
                      if (r !== null) changeVolume(r);
                    }
                    isVerticalDragRef.current = false;
                    showControls(true);
                  }}
                  onPointerCancel={() => {
                    isVerticalDragRef.current = false;
                    showControls(true);
                  }}
                >
                  <div
                    ref={volumeFillRef}
                    className="fx-side-fill"
                    style={{ height: `${Math.round((muted ? 0 : volume) * 100)}%` }}
                  />
                </div>
              </div>
            </>
          ) : null}

          <footer className="fx-bottom-bar">
            <div className="fx-scrubber-line">
              <div
                ref={progressWrapRef}
                className={`fx-progress-wrap ${dragging ? 'dragging' : ''}`}
                onPointerDown={onScrubStart}
                onPointerMove={onScrubMove}
                onPointerUp={onScrubEnd}
                onPointerCancel={onScrubEnd}
                onPointerLeave={() => {
                  if (!isDraggingRef.current) setHoverTime(null);
                }}
              >
                {hoverTime !== null ? (
                  <div className="fx-progress-tooltip" style={{ left: `${Math.min(96, Math.max(4, hoverPct))}%` }}>
                    {formatTime(hoverTime)}
                  </div>
                ) : null}
                <div className="fx-progress-rail">
                  <div className="fx-progress-buffered" style={{ width: `${bufferedPct}%` }} />
                  <div className="fx-progress-played" style={{ width: `${playedPct}%` }} />
                  <div className="fx-progress-thumb" style={{ left: `${playedPct}%` }} />
                </div>
              </div>

              <button
                type="button"
                className="fx-remaining-time"
                onClick={() => setShowRemaining((v) => !v)}
                title="Ubah tampilan waktu"
              >
                {showRemaining ? formatTime(remainingSec) : `${formatTime(currentTime)} / ${formatTime(duration)}`}
              </button>
            </div>

            <div className="fx-actions-bar">
              <button type="button" className="fx-action-item" onClick={openSpeedModal}>
                <IconSpeed />
                <span>
                  {t.speed} ({playbackRate}x)
                </span>
              </button>

              {representations.length > 0 ? (
                <button type="button" className="fx-action-item" onClick={openQualityModal}>
                  <IconQuality />
                  <span>
                    {t.quality} ({qualityLabel})
                  </span>
                </button>
              ) : null}

              <button type="button" className="fx-action-item" onClick={openAudioSubModal}>
                <IconAudioSub />
                <span>{t.audioAndSubs}</span>
              </button>
            </div>
          </footer>
        </div>
      ) : null}

      {/* Full-Screen Split Audio & Subtitles Overlay (Screenshot 3) */}
      {activeModal === 'audioSub' ? (
        <div className="fx-modal-backdrop" role="dialog" aria-modal="true">
          <div className="fx-split-grid">
            <section className="fx-split-col">
              <h2 className="fx-split-heading">{t.audioTitle}</h2>
              <div className="fx-split-list">
                {displayedAudioList.map((tr) => {
                  const active = draftAudio === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      className={`fx-split-item ${active ? 'active' : ''}`}
                      onClick={() => setDraftAudio(tr.id)}
                    >
                      <span className="fx-split-check">{active ? <IconCheck /> : null}</span>
                      <span>{tr.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="fx-split-col">
              <h2 className="fx-split-heading">{t.subtitlesTitle}</h2>
              <div className="fx-split-list">
                <button
                  type="button"
                  className={`fx-split-item ${draftSubtitle === 'off' ? 'active' : ''}`}
                  onClick={() => setDraftSubtitle('off')}
                >
                  <span className="fx-split-check">{draftSubtitle === 'off' ? <IconCheck /> : null}</span>
                  <span>{t.off}</span>
                </button>
                {captions.map((cap, idx) => {
                  const val = String(idx);
                  const active = draftSubtitle === val;
                  return (
                    <button
                      key={cap.id || idx}
                      type="button"
                      className={`fx-split-item ${active ? 'active' : ''}`}
                      onClick={() => setDraftSubtitle(val)}
                    >
                      <span className="fx-split-check">{active ? <IconCheck /> : null}</span>
                      <span>{cap.language || `Subtitle ${idx + 1}`}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="fx-modal-footer">
            <button type="button" className="fx-pill-cancel" onClick={closeModal}>
              {t.cancel}
            </button>
            <button type="button" className="fx-pill-apply" onClick={commitAudioSub}>
              {t.apply}
            </button>
          </div>
        </div>
      ) : null}

      {/* Quality Selector Overlay (same clean Netflix style) */}
      {activeModal === 'quality' ? (
        <div className="fx-modal-backdrop" role="dialog" aria-modal="true">
          <div className="fx-split-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <section className="fx-split-col">
              <h2 className="fx-split-heading">{t.quality}</h2>
              <div className="fx-split-list">
                <button
                  type="button"
                  className={`fx-split-item ${draftQuality === 'auto' ? 'active' : ''}`}
                  onClick={() => setDraftQuality('auto')}
                >
                  <span className="fx-split-check">{draftQuality === 'auto' ? <IconCheck /> : null}</span>
                  <span>{t.auto}</span>
                </button>
                {representations.map((rep) => {
                  const active = draftQuality === rep.id;
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      className={`fx-split-item ${active ? 'active' : ''}`}
                      onClick={() => setDraftQuality(rep.id)}
                    >
                      <span className="fx-split-check">{active ? <IconCheck /> : null}</span>
                      <span>{rep.height ? `${rep.height}p` : `${Math.round(rep.bitrate)} kbps`}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="fx-modal-footer">
            <button type="button" className="fx-pill-cancel" onClick={closeModal}>
              {t.cancel}
            </button>
            <button type="button" className="fx-pill-apply" onClick={commitQuality}>
              {t.apply}
            </button>
          </div>
        </div>
      ) : null}

      {/* Full-Screen Horizontal Speed Bar Overlay (Screenshot 4) */}
      {activeModal === 'speed' ? (
        <div
          className="fx-speed-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <button type="button" className="fx-icon-btn fx-speed-close" onClick={closeModal} aria-label="Tutup">
            <IconClose />
          </button>

          <div onClick={(e) => e.stopPropagation()}>
            <div
              ref={speedWrapRef}
              className="fx-speed-track-wrap"
              onPointerDown={(e) => {
                isSpeedDraggingRef.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                pickSpeedFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (isSpeedDraggingRef.current) pickSpeedFromClientX(e.clientX);
              }}
              onPointerUp={() => {
                isSpeedDraggingRef.current = false;
              }}
              onPointerCancel={() => {
                isSpeedDraggingRef.current = false;
              }}
            >
              <div className="fx-speed-bar-bg">
                <div
                  className={`fx-speed-bar-fill ${speedIdx === SPEED_STOPS.length - 1 ? 'is-max' : ''}`}
                  style={{ width: `${speedPct}%` }}
                />
                {speedIdx < SPEED_STOPS.length - 1 ? (
                  <div className="fx-speed-dot" style={{ left: '99%' }} />
                ) : null}
                <div className="fx-speed-divider" style={{ left: `${speedPct}%` }} />
              </div>
            </div>

            <div className="fx-speed-labels">
              {SPEED_STOPS.map((rate) => {
                const active = playbackRate === rate;
                return (
                  <button
                    key={rate}
                    type="button"
                    className={`fx-speed-label-btn ${active ? 'active' : ''}`}
                    onClick={() => applySpeed(rate)}
                  >
                    <span>{rate}x</span>
                    {rate === 1 ? <span className="fx-speed-normal-tag">{t.normal}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* Tombol "Episode Berikutnya" ala Netflix saat episode serial hampir habis */}
      {showNextEpisodePrompt ? (
        <div
          className={`fx-next-ep-dock ${controlsVisible || !playing ? 'controls-up' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="fx-credits-btn"
            onClick={() => {
              clearNextEpCountdown();
              setNextEpDismissed(true);
            }}
          >
            {t.watchCredits}
          </button>
          <button
            type="button"
            className={`fx-next-ep-btn ${nextEpCountdown === null ? 'is-solid' : ''}`}
            onClick={goToNextEpisode}
          >
            {nextEpCountdown !== null ? (
              <div className="fx-next-ep-fill" style={{ width: `${nextEpFillPct}%` }} />
            ) : null}
            <span className="fx-next-ep-content">
              <IconPlay />
              <span>
                {nextEpCountdown !== null
                  ? `${t.nextEpisode} (${nextEpCountdown})`
                  : t.nextEpisode}
              </span>
            </span>
          </button>
        </div>
      ) : null}

      {/* Fallback unmute button hanya muncul jika browser ketat memblokir autoplay bersuara */}
      {ready && autoplayBlockedMuted && muted && !error && !activeModal ? (
        <button type="button" className="fx-unmute-fab" onClick={toggleMute}>
          <span>{t.unmute}</span>
        </button>
      ) : null}

      {/* Loading screen: layar hitam polos (tanpa logo, backdrop, spinner, atau teks loading) */}
      {loading && !error ? <div className="fx-black-loading" /> : null}

      {/* Error screen */}
      {error ? (
        <div className="fx-overlay-screen">
          {backdrop ? <div className="fx-overlay-bg" style={{ backgroundImage: `url(${backdrop})` }} /> : null}
          <div className="fx-overlay-vignette" />
          <div className="fx-overlay-content">
            <div className="fx-brand-mark">
              <span className="fx-brand-f">F</span>
              <span>FX MOVIE</span>
            </div>
            <h1 className="fx-error-title">{t.errorTitle}</h1>
            <div className="fx-error-actions">
              <button type="button" className="fx-btn-primary" onClick={() => setReloadNonce((n) => n + 1)}>
                {t.retry}
              </button>
              <button type="button" className="fx-btn-secondary" onClick={handleBack}>
                {t.back}
              </button>
            </div>
          </div>
          <div className="fx-error-detail">{error}</div>
        </div>
      ) : null}
    </main>
  );
}
