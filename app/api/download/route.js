import { buildDownloadPlan, normalizeDownloadPlatform } from '../../../lib/download-manifest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-fx-platform',
  'Content-Type': 'application/json'
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request) {
  const url = new URL(request.url);
  const id = (url.searchParams.get('id') || '').trim();
  const season = (url.searchParams.get('s') || url.searchParams.get('season') || '').trim() || undefined;
  const episode = (url.searchParams.get('e') || url.searchParams.get('episode') || '1').trim();
  const quality = (url.searchParams.get('quality') || '720p').trim();
  const lang = (url.searchParams.get('lang') || 'id').trim();
  const rawPlatform =
    url.searchParams.get('platform') ||
    request.headers.get('x-fx-platform') ||
    '';

  if (!normalizeDownloadPlatform(rawPlatform)) {
    return new Response(
      JSON.stringify({
        allowed: false,
        code: 'DOWNLOAD_NOT_SUPPORTED_ON_WEB',
        error: 'Fitur unduhan offline hanya tersedia di aplikasi FX Movie Desktop dan Android/Mobile.'
      }),
      { status: 403, headers: CORS_HEADERS }
    );
  }

  if (!id) {
    return new Response(
      JSON.stringify({ allowed: false, code: 'MISSING_ID', error: 'Parameter id wajib diisi.' }),
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    const plan = await buildDownloadPlan({
      id,
      season,
      episode,
      platform: rawPlatform,
      quality,
      lang
    });
    return new Response(JSON.stringify(plan), { status: 200, headers: CORS_HEADERS });
  } catch (err) {
    const status = Number(err?.statusCode) || 500;
    return new Response(
      JSON.stringify({
        allowed: false,
        code: err?.code || 'DOWNLOAD_PLAN_FAILED',
        error: err?.message || 'Gagal menyiapkan data unduhan.'
      }),
      { status, headers: CORS_HEADERS }
    );
  }
}
