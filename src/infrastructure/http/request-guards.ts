import { apiError } from './api-response';

export const MAX_JSON_BODY_BYTES = 64 * 1024;

export class PayloadTooLargeError extends Error {}

export async function readBoundedJson(request: Request): Promise<unknown> {
  const length = request.headers.get('content-length');
  if (length && /^\d+$/.test(length) && Number(length) > MAX_JSON_BODY_BYTES) {
    await request.body?.cancel().catch(() => undefined);
    throw new PayloadTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) return JSON.parse('');

  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_JSON_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new PayloadTooLargeError();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    reader.releaseLock();
  }
}

export function payloadTooLargeResponse(requestId: string) {
  return apiError({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the 64 KB limit.' }, requestId, 413);
}
