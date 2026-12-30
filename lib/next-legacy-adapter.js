import { PassThrough, Readable } from 'node:stream';
import apiHandler from './stream-api.js';

export async function runLegacyApi(request) {
  const output = new PassThrough();
  const responseHeaders = new Headers();
  output.statusCode = 200;
  output.setHeader = (name, value) => responseHeaders.set(name, String(value));

  const url = new URL(request.url);
  const legacyRequest = {
    method: request.method || 'GET',
    url: `${url.pathname}${url.search}`,
    headers: Object.fromEntries(request.headers.entries())
  };

  await apiHandler(legacyRequest, output);
  return new Response(Readable.toWeb(output), {
    status: output.statusCode,
    headers: responseHeaders
  });
}
