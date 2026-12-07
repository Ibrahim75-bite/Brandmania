import { describe, it, expect, afterEach, vi } from 'vitest';

async function headersFor(source: string, mode = 'production') {
  vi.stubEnv('NODE_ENV', mode);
  vi.resetModules();
  const config = (await import('../../next.config')).default;
  const rules = await config.headers!();
  const rule = rules.find((entry) => entry.source === source)!;
  return Object.fromEntries(rule.headers.map((header) => [header.key.toLowerCase(), header.value]));
}

describe('security header contract', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it('uses enumerated production CSP sources and blocks embedded objects', async () => {
    const headers = await headersFor('/:path*');
    const csp = headers['content-security-policy'];
    const directives = Object.fromEntries(csp.split(';').map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }));
    expect(directives['script-src']).not.toContain("'unsafe-eval'");
    expect(directives['script-src']).toContain("'unsafe-inline'");
    for (const sources of Object.values(directives)) {
      expect(sources).not.toContain('https:');
      expect(sources).not.toContain('*');
    }
    expect(directives['script-src']).toEqual(["'self'", "'unsafe-inline'", 'https://www.googletagmanager.com']);
    expect(directives['connect-src']).toEqual(["'self'", 'https://www.google-analytics.com', 'https://region1.google-analytics.com']);
    expect(directives['frame-src']).toEqual(["'self'", 'https://calendly.com', 'https://*.calendly.com']);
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

  it('retains development tooling without upgrading local HTTP', async () => {
    const csp = (await headersFor('/:path*', 'development'))['content-security-policy'];
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it.each(['/api/:path*', '/(privacy|terms|cookies)'])('prevents shared caching for %s', async (source) => {
    expect((await headersFor(source))['cache-control']).toContain('no-store');
  });
});
