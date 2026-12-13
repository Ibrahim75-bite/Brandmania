import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { verifyCsrfOrigin } from '@/infrastructure/security/origins';

describe('production CSRF origins', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_URL', 'https://brandmania.co');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.brandmania.co');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000');
    vi.stubEnv('ALLOW_LOCAL_ORIGIN', 'false');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('accepts configured production origins and rejects missing or unrelated origins', () => {
    expect(verifyCsrfOrigin('https://brandmania.co', null)).toBe(true);
    expect(verifyCsrfOrigin(null, 'https://www.brandmania.co/contact')).toBe(true);
    expect(verifyCsrfOrigin('https://evil.example', 'https://brandmania.co')).toBe(false);
    expect(verifyCsrfOrigin('null', null)).toBe(false);
    expect(verifyCsrfOrigin(null, null)).toBe(false);
  });

  it.each(['http://localhost:3000', 'http://127.0.0.1:3000', 'http://[::1]:3000'])('denies local origin %s even when configured without the preview flag', (origin) => {
    vi.stubEnv('APP_URL', origin);
    expect(verifyCsrfOrigin(origin, null, [origin])).toBe(false);
  });

  it('requires both the preview flag and an exact configured local origin', () => {
    vi.stubEnv('ALLOW_LOCAL_ORIGIN', 'true');
    expect(verifyCsrfOrigin('http://localhost:3999', null)).toBe(false);
    vi.stubEnv('APP_URL', 'http://localhost:3999');
    expect(verifyCsrfOrigin('http://localhost:3999', null)).toBe(true);
    expect(verifyCsrfOrigin('http://localhost:3000', null)).toBe(false);
    expect(verifyCsrfOrigin('http://127.0.0.1:3999', null)).toBe(false);
  });

  it('retains localhost development access', () => {
    vi.stubEnv('NODE_ENV', 'test');
    expect(verifyCsrfOrigin('http://localhost:3000', null)).toBe(true);
  });
});
