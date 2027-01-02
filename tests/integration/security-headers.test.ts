import { describe, it, expect, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { buildContentSecurityPolicy, createCspNonce } from '@/infrastructure/security/csp';
import { middleware } from '@/middleware';

async function headersFor(source: string, mode = 'production') {
  vi.stubEnv('NODE_ENV', mode);
  vi.resetModules();
  const config = (await import('../../next.config')).default;
  const rules = await config.headers!();
  const rule = rules.find((entry) => entry.source === source)!;
  return Object.fromEntries(rule.headers.map((header) => [header.key.toLowerCase(), header.value]));
}

function parseDirectives(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp.split(';').map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    })
  );
}

describe('security header contract', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('builds strict production CSP with per-request nonce and strict-dynamic without unsafe-inline', () => {
    const nonce = createCspNonce();
    const csp = buildContentSecurityPolicy({ isDevelopment: false, nonce });
    const directives = parseDirectives(csp);

    expect(directives['script-src']).toEqual([
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      'https://www.googletagmanager.com',
    ]);
    expect(directives['script-src']).not.toContain("'unsafe-inline'");
    expect(directives['script-src']).not.toContain("'unsafe-eval'");
    expect(directives['connect-src']).toEqual([
      "'self'",
      'https://www.google-analytics.com',
      'https://region1.google-analytics.com',
      'https://www.google.com',
      'https://o4512660981481472.ingest.us.sentry.io',
    ]);
    expect(directives['worker-src']).toEqual(["'self'", 'blob:']);
    expect(directives['frame-src']).toEqual([
      "'self'",
      'https://calendly.com',
      'https://*.calendly.com',
    ]);
    expect(directives['object-src']).toEqual(["'none'"]);
    expect(directives['base-uri']).toEqual(["'self'"]);
    expect(directives['frame-ancestors']).toEqual(["'none'"]);
    expect(directives).toHaveProperty('upgrade-insecure-requests');
  });

  it('builds strict static CSP with hashed inline scripts and no unsafe directives or strict-dynamic', () => {
    const csp = buildContentSecurityPolicy({
      isDevelopment: false,
      scriptHashes: ['secondHash==', 'firstHash==', 'secondHash=='],
    });
    const directives = parseDirectives(csp);

    expect(directives['script-src']).toEqual([
      "'self'",
      "'sha256-firstHash=='",
      "'sha256-secondHash=='",
      'https://www.googletagmanager.com',
    ]);
    expect(directives['script-src']).not.toContain("'unsafe-inline'");
    expect(directives['script-src']).not.toContain("'unsafe-eval'");
    expect(directives['script-src']).not.toContain("'strict-dynamic'");
    expect(directives['object-src']).toEqual(["'none'"]);
    expect(directives['frame-ancestors']).toEqual(["'none'"]);
    expect(directives).toHaveProperty('upgrade-insecure-requests');
  });

  it('middleware emits distinct cryptographic nonces per request on nonce routes and forwards x-nonce', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const req1 = new NextRequest('https://brandmania.co/privacy/verify');
    const req2 = new NextRequest('https://brandmania.co/api/health');

    const res1 = await middleware(req1);
    const res2 = await middleware(req2);

    const csp1 = res1.headers.get('content-security-policy') || '';
    const csp2 = res2.headers.get('content-security-policy') || '';
    const nonceMatch1 = csp1.match(/'nonce-([^']+)'/);
    const nonceMatch2 = csp2.match(/'nonce-([^']+)'/);

    expect(nonceMatch1).not.toBeNull();
    expect(nonceMatch2).not.toBeNull();
    expect(nonceMatch1![1]).not.toBe(nonceMatch2![1]);
    expect(csp1).toContain("'strict-dynamic'");
    expect(parseDirectives(csp1)['script-src']).not.toContain("'unsafe-inline'");
    expect(res1.headers.get('x-middleware-request-x-nonce')).toBe(nonceMatch1![1]);
    expect(res1.headers.get('x-middleware-request-content-security-policy')).toBe(csp1);
  });

  it('middleware leaves statically cacheable marketing routes free of nonce headers and cookies', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await middleware(new NextRequest('https://brandmania.co/'));

    expect(res.headers.get('content-security-policy')).toBeNull();
    expect(res.headers.get('x-middleware-request-content-security-policy')).toBeNull();
    expect(res.headers.get('x-middleware-request-x-nonce')).toBeNull();
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('uses enumerated static baseline CSP without unsafe-inline in next.config.ts', async () => {
    const headers = await headersFor('/:path*');
    const csp = headers['content-security-policy'];
    const directives = parseDirectives(csp);

    expect(directives['script-src']).not.toContain("'unsafe-eval'");
    expect(directives['script-src']).not.toContain("'unsafe-inline'");
    for (const sources of Object.values(directives)) {
      expect(sources).not.toContain('https:');
      expect(sources).not.toContain('*');
    }
    expect(directives['script-src']).toEqual(["'self'", 'https://www.googletagmanager.com']);
    expect(directives['object-src']).toEqual(["'none'"]);
    expect(directives['base-uri']).toEqual(["'self'"]);
    expect(directives['frame-ancestors']).toEqual(["'none'"]);
    expect(directives).toHaveProperty('upgrade-insecure-requests');
    expect(csp).not.toMatch(/cal\.com|youtube|assets\.calendly\.com/);
    expect(headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toContain('preload');
  });

  it('applies public CDN caching to static marketing pages, images, and hashed brand assets', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const config = (await import('../../next.config')).default;
    const rules = await config.headers!();

    const marketingHeaders = Object.fromEntries(
      rules[0].headers.map((header) => [header.key.toLowerCase(), header.value])
    );
    expect(marketingHeaders['cache-control']).toContain('public');
    expect(marketingHeaders['cache-control']).toContain('s-maxage=');
    expect(marketingHeaders['content-security-policy']).toContain("script-src 'self'");

    const imagesHeaders = await headersFor('/images/:path*');
    expect(imagesHeaders['cache-control']).toBe(
      'public, max-age=86400, stale-while-revalidate=604800'
    );

    const brandHeaders = await headersFor('/brand/:path*');
    expect(brandHeaders['cache-control']).toBe('public, max-age=31536000, immutable');

    expect(config.images?.minimumCacheTTL).toBe(2678400);
    expect(config.images?.deviceSizes).not.toContain(3840);
  });

  it('retains development tooling without upgrading local HTTP', async () => {
    const csp = (await headersFor('/:path*', 'development'))['content-security-policy'];
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it.each(['/api/:path*', '/privacy/verify'])('prevents shared caching for %s', async (source) => {
    expect((await headersFor(source))['cache-control']).toContain('no-store');
  });
});
