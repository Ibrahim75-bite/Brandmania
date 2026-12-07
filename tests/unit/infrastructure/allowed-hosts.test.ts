// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { isAllowedHost } from '@/infrastructure/security/vibeShield';
import { middleware } from '@/middleware';
import { NextRequest } from 'next/server';

describe('production host allowlist', () => {
  it.each(['brandmania.co', 'www.brandmania.co', 'BRANDMANIA.CO:443'])('accepts the production host %s', async (host) => {
    expect(isAllowedHost(host)).toBe(true);
    const request = new NextRequest('http://brandmania.co/contact', {
      headers: { host, 'x-forwarded-proto': 'http' },
    });
    expect(request.headers.get('host')).toBe(host);
    const response = await middleware(request);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://brandmania.co/contact');
  });

  it.each(['brandmania.co.evil.test', 'evilbrandmania.co', 'brandmania.com', 'brandmania.agency'])('rejects the unapproved host %s', (host) => {
    expect(isAllowedHost(host)).toBe(false);
  });
});
