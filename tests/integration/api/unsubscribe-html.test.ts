import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/v1/communications/unsubscribe/route';
import { generateUnsubscribeToken, setSuppressionStore, isEmailSuppressed } from '@/infrastructure/email/email-templates';
import { createInMemorySuppressionStore } from '@/infrastructure/email/suppression-store';

function request(email: string, token: string) {
  return new NextRequest(`https://brandmania.co/api/v1/communications/unsubscribe?${new URLSearchParams({ email, token })}`, {
    headers: { accept: 'text/html,application/xhtml+xml' },
  });
}

describe('browser unsubscribe links', () => {
  beforeEach(() => setSuppressionStore(createInMemorySuppressionStore()));

  it('escapes all HTML metacharacters in an untrusted address', async () => {
    const response = await GET(request('<img src=x onerror="alert(1)">&\'test', 'invalid'));
    const html = await response.text();
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;test');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('does not suppress an address with an invalid token or claim success', async () => {
    const response = await GET(request('person@example.com', 'invalid'));
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(await isEmailSuppressed('person@example.com')).toBe(false);
    expect(html).not.toContain('Unsubscribed Successfully');
    expect(html).toContain('If this link was valid');
  });

  it('suppresses a verified address and returns the same neutral page', async () => {
    const email = 'person@example.com';
    const invalid = await GET(request(email, 'invalid'));
    const valid = await GET(request(email, generateUnsubscribeToken(email)));
    expect(await isEmailSuppressed(email)).toBe(true);
    expect(await valid.text()).toBe(await invalid.text());
  });

  it.each(['text/html', 'application/json'])('handles a non-ASCII forged signature without throwing for %s', async (accept) => {
    const email = 'person@example.com';
    const token = `${Buffer.from(email).toString('base64url')}.${'é'.repeat(64)}`;
    const req = request(email, token);
    req.headers.set('accept', accept);
    const response = await GET(req);
    expect(response.status).toBe(200);
    expect(await isEmailSuppressed(email)).toBe(false);
  });

  it('handles a non-ASCII forged token when the address is omitted', async () => {
    const token = `${Buffer.from('person@example.com').toString('base64url')}.${'é'.repeat(64)}`;
    const response = await GET(new NextRequest(`https://brandmania.co/api/v1/communications/unsubscribe?${new URLSearchParams({ token })}`));
    expect(response.status).toBe(200);
    expect(await isEmailSuppressed('person@example.com')).toBe(false);
  });
});
