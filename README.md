# FX Movie Stream Server & Custom Embed Player

Server proxy DASH/HLS sekaligus **custom embed player bergaya Netflix** untuk ekosistem **FX Movie** (`fx-movie-apk`, `fx-movie-desktop`, dan web).

## Menjalankan Lokal

```bash
npm install
npm run dev
```

## Format URL Embed

- **Film:** `/embed/movie/{tmdbId}` atau `/?id={tmdbId}`
- **Serial / Anime:** `/embed/tv/{tmdbId}/{season}/{episode}` atau `/?id={tmdbId}&s={season}&e={episode}`

### Query Opsional
| Param | Contoh | Fungsi |
|---|---|---|
| `t` / `startAt` | `?t=120` | Lanjutkan dari detik tertentu (prioritas lebih tinggi dari `localStorage`) |
| `title` | `?title=Furiosa` | Override judul di header player |
| `lang` | `?lang=id` / `en` | Bahasa UI & metadata TMDB (default `id`) |
| `sub` | `?sub=id` / `en` / `off` | Pilih subtitle otomatis jika tersedia |
| `platform` | `?platform=mobile` / `desktop` / `desktop-web` | Khusus `mobile`: memunculkan slider vertikal kiri (cahaya OS via event `brightness`) & kanan (suara film). Di `desktop` / `desktop-web` kedua slider disembunyikan |
| `userRating` | `?userRating=like` / `love` / `dislike` | Status tombol rating awal dari akun user |
| `autoplay` | `?autoplay=1` / `0` | Autoplay saat siap (default `1`) |
| `muted` | `?muted=0` / `1` | Mulai bersuara atau mute (default `0` — langsung bersuara) |

## Fitur Player Custom
- Kontrol penuh custom (tanpa kontrol default `<video>` browser): Play/Pause, `-10d` / `+10d`, timeline scrub + preview waktu, volume slider, fullscreen.
- **Autoplay langsung bersuara** (dengan fallback tombol `Aktifkan Suara` hanya jika browser ketat memblokir autoplay bersuara).
- **Lanjutkan durasi terakhir** otomatis lewat `?t=` atau `localStorage` (`fx_movie_embed_progress_v1`), lengkap dengan toast `Dilanjutkan dari ...` + tombol `Mulai dari awal`.
- Menu **Kualitas** (Auto / resolusi DASH & HLS), **Subtitle** (SRT/VTT + auto-convert WebVTT), **Audio Track**, dan **Kecepatan** (`0.5x` – `2x`).
- Pintasan keyboard (`Space`/`K`, `ArrowLeft`/`J`, `ArrowRight`/`L`, `ArrowUp`/`ArrowDown`, `M`, `F`, `Esc`) & double-tap kiri/kanan di layar sentuh.
- Menggunakan paket lokal `dashjs` & `hls.js` tanpa bergantung pada CDN eksternal.

## Download Offline (Khusus Desktop & Mobile — Diblokir di Web)

Endpoint: `GET /api/download?id={tmdbId}&s={season}&e={episode}&platform={desktop|mobile}&quality=720p&lang=id`

- Hanya menerima `platform=desktop` (alias: `windows`, `electron`) atau `platform=mobile` (alias: `android`, `ios`).
- Untuk `web`, `desktop-web`, `mobile-web`, atau tanpa `platform`, server otomatis mengembalikan **`403 DOWNLOAD_NOT_SUPPORTED_ON_WEB`**.
- Mengembalikan manifest unduhan berisi daftar segmen video, audio, dan subtitle via proxy internal (`/api/proxy/...`) agar aplikasi client menyimpannya secara lokal (bukan `.mp4`).

## Event Bridge (`postMessage`)

Player mengirim event ke `window.parent.postMessage` dan `window.ReactNativeWebView.postMessage`:

```json
{
  "type": "PLAYER_EVENT",
  "data": {
    "event": "ready | play | pause | seeked | ended | timeupdate | error | back | fullscreen",
    "currentTime": 124.5,
    "duration": 7200,
    "mtmdbId": 550,
    "mediaType": "movie",
    "season": 1,
    "episode": 1,
    "title": "Fight Club"
  }
}
```

Perintah dari parent app (`PLAYER_COMMAND`): `{ "type": "PLAYER_COMMAND", "action": "play | pause | toggle | seek | setMuted | setVolume | setSpeed", "value": ... }`.

## Struktur Proyek

```text
app/
  api/                                 Proxy & lookup stream (Range + CORS)
  embed/
    movie/[id]/page.js                 Route embed film
    tv/[id]/[season]/[episode]/page.js Route embed serial/anime
  globals.css                          Styling player custom Netflix-style
  layout.js                            Root layout
  page.js                              Entry query string (?id=...)
components/
  StreamPlayer.js                      Custom DASH/HLS player component
lib/
  next-legacy-adapter.js               Node stream adapter
  stream-api.js                        WASM resolver & MPD/HLS proxy
api/
  fu.wasm / script.js                  Runtime resolver stream
```
