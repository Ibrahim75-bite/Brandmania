import { describe, it, expect, vi, afterEach } from 'vitest';
import { createLogEmailAdapter } from '@/infrastructure/email/log-email.adapter';
import { createResendEmailAdapter } from '@/infrastructure/email/resend-email.adapter';
import { buildExecutiveEmail } from '@/infrastructure/email/email-templates';
import { createInMemorySuppressionStore } from '@/infrastructure/email/suppression-store';

const message = { to: 'person@example.com', subject: 'Inquiry received', bodyText: 'Dear <img src=x onerror="alert(1)"> & friend\nMessage', idempotencyKey: 'confirmation_inq_1', category: 'commercial' as const };
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function adapter(store = createInMemorySuppressionStore(), timeoutMs?: number) {
  return createResendEmailAdapter({ apiKey: 'test-key', fromAddress: 'notifications@brandmania.co', suppression: store, timeoutMs });
}
describe('real email dispatch', () => {
  it('escapes plain body text before converting HTML', () => {
    const prepared = buildExecutiveEmail(message);
    expect(prepared.html).not.toContain('<img');
    expect(prepared.html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; friend<br/>Message');
  });
  it('logs without recipient, subject or body PII', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect((await createLogEmailAdapter().send(message)).success).toBe(true);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/person@example|Dear|Inquiry received/);
  });
  it('posts with stable provider idempotency, escaped HTML and one-click headers', async () => {
    const fetch = vi.fn(async () => Response.json({ id: 're_123' }));
    vi.stubGlobal('fetch', fetch);
    expect(await adapter().send({ ...message, replyTo: 'contact@brandmania.co' })).toEqual({ success: true, messageId: 're_123' });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer test-key', 'Idempotency-Key': 'confirmation_inq_1' });
    const body = JSON.parse(String(init.body));
    expect(body.to).toEqual(['person@example.com']);
    expect(body.from).toBe('BRANDMANIA <notifications@brandmania.co>');
    expect(body.reply_to).toBe('contact@brandmania.co');
    expect(body.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(body.html).not.toContain('<img');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
  it.each([new Response(null, { status: 429 }), Response.json({}), Response.json({ id: '' }), new Response('invalid')])('rejects provider failure or malformed success', async response => {
    vi.stubGlobal('fetch', vi.fn(async () => response));
    await expect(adapter().send(message)).rejects.toThrow();
  });
  it('awaits suppression, bypassing it for requested transactional mail', async () => {
    const store = createInMemorySuppressionStore();
    await store.suppress(message.to);
    const fetch = vi.fn(async () => Response.json({ id: 're_123' }));
    vi.stubGlobal('fetch', fetch);
    expect((await adapter(store).send(message)).messageId).toBe('suppressed');
    expect(fetch).not.toHaveBeenCalled();
    await adapter(store).send({ ...message, category: 'transactional' });
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.headers).toBeUndefined();
  });
  it('aborts the actual provider request before the queue timeout', async () => {
    let aborted = false;
    vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
    })));
    await expect(adapter(undefined, 10).send(message)).rejects.toThrow();
    expect(aborted).toBe(true);
  });
  it('never starts a provider send after the job deadline elapsed during suppression lookup', async () => {
    const fetch = vi.fn(async () => Response.json({ id: 'should-not-send' }));
    vi.stubGlobal('fetch', fetch);
    const signal = AbortSignal.timeout(10);
    const store = { async suppress() {}, async isSuppressed() { await new Promise(resolve => setTimeout(resolve, 25)); return false; } };
    await expect(adapter(store).send({ ...message, signal })).rejects.toThrow(/deadline|abort/i);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('aborts an in-flight send at the job deadline even before its transport deadline', async () => {
    let aborted = false;
    vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
    })));
    await expect(adapter().send({ ...message, signal: AbortSignal.timeout(10) })).rejects.toThrow();
    expect(aborted).toBe(true);
  });
});
