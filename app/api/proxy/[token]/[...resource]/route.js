import { runLegacyApi } from '../../../../../lib/next-legacy-adapter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request) {
  return runLegacyApi(request);
}

export function OPTIONS(request) {
  return runLegacyApi(request);
}
