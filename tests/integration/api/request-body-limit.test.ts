import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as inquiryPost } from '@/app/api/v1/inquiries/route';
import { POST as deletionPost } from '@/app/api/v1/privacy/deletion-request/route';
import { container } from '@/infrastructure/container';

const limit = 65536;
const encoder = new TextEncoder();

function request(body: BodyInit, length?: string) {
  return new NextRequest('https://brandmania.co/api/v1/inquiries', {
    method: 'POST', headers: {
      'content-type': 'application/json', 'idempotency-key': 'body-limit', 'x-form-token': 'invalid',
      ...(length ? { 'content-length': length } : {}),
    }, body, duplex: 'half',
  } as NonNullable<ConstructorParameters<typeof NextRequest>[1]>);
}

describe.each([['inquiry', inquiryPost], ['privacy', deletionPost]] as const)('%s bounded JSON intake', (_name, post) => {
  beforeEach(() => container.rateLimiter.clearAll());

  it('accepts exactly 64 KiB of JSON before schema validation', async () => {
    const body = `{"padding":"${'x'.repeat(limit - 14)}"}`;
    expect(encoder.encode(body).byteLength).toBe(limit);
    const response = await post(request(body));
    expect(response.status).toBe(post === inquiryPost ? 400 : 200);
    expect(JSON.stringify(await response.json())).not.toContain('PAYLOAD_TOO_LARGE');
  });

  it.each([undefined, '1', '65537'])('rejects overflow despite Content-Length %s', async (length) => {
    const response = await post(request(`{"padding":"${'x'.repeat(limit)}"}`, length));
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('counts UTF-8 bytes rather than characters', async () => {
    const response = await post(request(JSON.stringify({ padding: '界'.repeat(22000) })));
    expect(response.status).toBe(413);
  });

  it('cancels a chunked stream on overflow without reading the remaining body', async () => {
    let pulls = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++;
        controller.enqueue(new Uint8Array(16384).fill(32));
        if (pulls === 20) controller.close();
      },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const response = await post(request(stream));
    expect(response.status).toBe(413);
    expect(pulls).toBe(5);
    expect(cancelled).toBe(true);
  });

  it('decodes multibyte JSON across arbitrary chunk boundaries', async () => {
    const bytes = encoder.encode('{"padding":"界"}');
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    } });
    const response = await post(request(stream));
    const json = await response.json();
    expect(response.status).toBe(post === inquiryPost ? 400 : 200);
    expect(JSON.stringify(json)).not.toContain('Malformed JSON');
  });

  it('retains malformed JSON response behavior', async () => {
    const response = await post(request('{'));
    const json = await response.json();
    expect(response.status).toBe(post === inquiryPost ? 400 : 200);
    if (post === inquiryPost) expect(json.error.code).toBe('VALIDATION_ERROR');
    else expect(json.message).toBe('Malformed JSON payload.');
  });
});
