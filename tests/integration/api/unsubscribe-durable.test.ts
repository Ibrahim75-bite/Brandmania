import { describe, it, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { POST, GET } from '@/app/api/v1/communications/unsubscribe/route';
import { generateUnsubscribeToken, setSuppressionStore } from '@/infrastructure/email/email-templates';
import { createInMemorySuppressionStore } from '@/infrastructure/email/suppression-store';

afterEach(() => { vi.unstubAllEnvs(); setSuppressionStore(createInMemorySuppressionStore()); });
describe('RFC8058 with durable suppression and real middleware', () => {
  it('accepts an originless provider POST only at the exact unsubscribe path and verifies its token', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const store = createInMemorySuppressionStore(); setSuppressionStore(store);
    const token = generateUnsubscribeToken('person@example.com');
    const req = new NextRequest(`https://brandmania.co/api/v1/communications/unsubscribe?token=${token}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
    expect((await middleware(req)).status).toBe(200);
    expect((await POST(req)).status).toBe(200);
    expect(await store.isSuppressed('person@example.com')).toBe(true);
    const forged = new NextRequest('https://brandmania.co/api/v1/communications/unsubscribe?token=forged', { method: 'POST' });
    expect((await POST(forged)).status).toBe(200);
    for (const path of ['/api/v1/privacy/deletion-request', '/api/v1/inquiries', '/api/v1/communications/unsubscribe/extra', '/api/v1/communications/other']) expect((await middleware(new NextRequest(`https://brandmania.co${path}`, { method: 'POST' }))).status).toBe(403);
  });
  it.each(['html', 'json', 'one-click'])('waits for suppression and reports store failures for %s', async kind => {
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    setSuppressionStore({ async suppress() { await blocked; throw new Error('private provider error'); }, async isSuppressed() { return false; } });
    const url = `https://brandmania.co/api/v1/communications/unsubscribe?token=${generateUnsubscribeToken('person@example.com')}`;
    const req = new NextRequest(url, { method: kind === 'one-click' ? 'POST' : 'GET', headers: { accept: kind === 'html' ? 'text/html' : 'application/json' } });
    let settled = false;
    const result = (kind === 'one-click' ? POST(req) : GET(req)).then(response => { settled = true; return response; });
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(settled).toBe(false);
    release();
    const response = await result;
    expect(response.status).toBe(503);
    const text = await response.text();
    expect(text).not.toContain('private provider error');
    expect(text).not.toContain('Successfully unsubscribed');
    expect(text).not.toContain('has been removed');
  });
});
