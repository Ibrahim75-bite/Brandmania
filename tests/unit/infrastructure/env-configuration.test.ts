import { describe, it, expect, afterEach, vi } from 'vitest';

const strong = 'a-strong-production-secret-value-0123456789ABC!';
const independent = 'another-production-key-with-independent-entropy-97531!';

async function configuration(overrides: Record<string, string | undefined> = {}) {
  vi.resetModules();
  const vars = {
    NODE_ENV: 'production', NEXT_RUNTIME: 'nodejs', NEXT_PHASE: 'phase-production-server',
    API_SECRET_KEY: strong, UNSUBSCRIBE_SECRET: independent,
    PRIVACY_VERIFICATION_SECRET: 'privacy-independent-production-123456789Abc!',
    SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'test-key', RESEND_API_KEY: 'test-resend', EMAIL_FROM_ADDRESS: 'notifications@brandmania.co', OWNER_NOTIFICATION_EMAIL: 'owner@brandmania.co',
    APP_URL: 'https://brandmania.co', NEXT_PUBLIC_SITE_URL: 'https://brandmania.co', ALLOW_LOCAL_ORIGIN: 'false',
    ...overrides,
  };
  for (const [key, value] of Object.entries(vars)) vi.stubEnv(key, value);
  const instrumentation = await import('@/instrumentation');
  return {
    ...instrumentation,
    assertProductionSecret: async () => (await import('@/infrastructure/config/env')).assertProductionSecret(),
  };
}

describe('explicit runtime production configuration', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

  it('boots with independent strong keys and HTTPS production origins', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => init.method === 'HEAD' ? new Response(null, { headers: { 'content-range': '*/0' } }) : Response.json([], { headers: { 'content-range': '*/0' } })));
    await expect((await configuration()).register()).resolves.toBeUndefined();
  });

  it.each([
    ['API_SECRET_KEY', undefined], ['UNSUBSCRIBE_SECRET', undefined], ['API_SECRET_KEY', 'weak'],
    ['API_SECRET_KEY', 'a'.repeat(64)], ['UNSUBSCRIBE_SECRET', strong],
    ['API_SECRET_KEY', 'change-me-to-a-32-character-minimum-secret-key'],
    ['API_SECRET_KEY', 'replace_with_64_char_hex_from_openssl_rand_hex_32'],
  ])('refuses unsafe %s configuration', async (key, value) => {
    const mod = await configuration({ [key]: value });
    await expect(mod.assertProductionSecret()).rejects.toThrow(new RegExp(key === 'UNSUBSCRIBE_SECRET' ? 'UNSUBSCRIBE_SECRET' : 'API_SECRET_KEY'));
  });

  it.each(['http://brandmania.co', 'http://localhost:3000', 'https://localhost', 'https://brandmania.co/path', 'https://user:pass@brandmania.co'])('rejects a nonproduction APP_URL %s', async (url) => {
    await expect((await configuration({ APP_URL: url })).assertProductionSecret()).rejects.toThrow(/APP_URL/);
  });

  it('checks the public origin independently', async () => {
    await expect((await configuration({ NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3000' })).assertProductionSecret()).rejects.toThrow(/NEXT_PUBLIC_SITE_URL/);
  });

  it('allows configured loopback origins for an explicit production preview', async () => {
    const mod = await configuration({ APP_URL: 'http://localhost:3999', NEXT_PUBLIC_SITE_URL: 'http://localhost:3999', ALLOW_LOCAL_ORIGIN: 'true', SUPABASE_URL: undefined, SUPABASE_SERVICE_ROLE_KEY: undefined, RESEND_API_KEY: undefined, EMAIL_FROM_ADDRESS: undefined, OWNER_NOTIFICATION_EMAIL: undefined });
    await expect(mod.register()).resolves.toBeUndefined();
  });

  it('does not let the preview flag allow nonlocal insecure origins', async () => {
    await expect((await configuration({ APP_URL: 'http://example.com', ALLOW_LOCAL_ORIGIN: 'true' })).assertProductionSecret()).rejects.toThrow(/APP_URL/);
  });

  it('does not enforce production secrets at module import or during build', async () => {
    await configuration({ API_SECRET_KEY: undefined, UNSUBSCRIBE_SECRET: undefined, NEXT_PHASE: 'phase-production-build' });
    await expect(import('@/infrastructure/config/env')).resolves.toBeDefined();
    await expect((await import('@/instrumentation')).register()).resolves.toBeUndefined();
  });

  it('never loads Node configuration in Edge registration', async () => {
    const mod = await configuration({ NEXT_RUNTIME: 'edge', API_SECRET_KEY: undefined });
    await expect(mod.register()).resolves.toBeUndefined();
  });
});
