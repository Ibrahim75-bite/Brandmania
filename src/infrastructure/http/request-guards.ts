import { apiError } from './api-response';

export const MAX_JSON_BODY_BYTES = 64 * 1024;

export class PayloadTooLargeError extends Error {}

export async function readBoundedBytes(request: Request): Promise<Uint8Array> {
  const length = request.headers.get('content-length');
  if (length && /^\d+$/.test(length) && Number(length) > MAX_JSON_BODY_BYTES) {
    await request.body?.cancel().catch(() => undefined);
    throw new PayloadTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();

  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_JSON_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
    const result = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return result;
  } finally {
    reader.releaseLock();
  }
}

export async function readBoundedJson(request: Request): Promise<unknown> {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readBoundedBytes(request)));
}

export function payloadTooLargeResponse(requestId: string) {
  return apiError({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the 64 KB limit.' }, requestId, 413);
}

export function isJsonContentType(request: Request): boolean {
  const header = (request.headers.get('content-type') || '').trim();
  return /^application\/(?:[a-z0-9.+-]+\+)?json\b/i.test(header);
}

export function unsupportedMediaTypeResponse(requestId: string) {
  return apiError(
    { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json.' },
    requestId,
    415
  );
}
