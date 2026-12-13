import { describe, it, expect, vi, afterEach } from 'vitest';

async function configure(values: Record<string, string | undefined> = {}) {
  vi.resetModules();
  for (const [name, value] of Object.entries({ NODE_ENV: 'production', NEXT_RUNTIME: 'nodejs', NEXT_PHASE: 'phase-production-server', APP_URL: 'https://brandmania.co', NEXT_PUBLIC_SITE_URL: 'https://brandmania.co', ALLOW_LOCAL_ORIGIN: 'false', API_SECRET_KEY: 'api-production-entropy-0123456789ABCDEFGHI!', UNSUBSCRIBE_SECRET: 'unsubscribe-independent-123456789ABCDE!xyz', PRIVACY_VERIFICATION_SECRET: 'privacy-independent-0123456789ABCxyz!-', SUPABASE_URL: undefined, SUPABASE_SERVICE_ROLE_KEY: undefined, RESEND_API_KEY: undefined, EMAIL_FROM_ADDRESS: undefined, OWNER_NOTIFICATION_EMAIL: undefined, ...values })) vi.stubEnv(name, value);
  return import('@/infrastructure/config/env');
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });
describe('runtime persistence and email selection', () => {
  it('refuses production memory/log fallback without configured services', async () => {
    const config = await configure();
    expect(() => config.assertProductionSecret()).toThrow(/SUPABASE|RESEND/);
  });
  it('permits memory only for an explicit preview with both local origins', async () => {
    const config = await configure({ APP_URL: 'http://localhost:3999', NEXT_PUBLIC_SITE_URL: 'http://localhost:3999', ALLOW_LOCAL_ORIGIN: 'true' });
    expect(() => config.assertProductionSecret()).not.toThrow();
    const { container } = await import('@/infrastructure/container');
    expect(container.inquiryRepository.constructor.name).toBe('InMemoryInquiryRepository');
  });
  it('does not allow preview flag to waive services on public HTTPS origins', async () => {
    const config = await configure({ ALLOW_LOCAL_ORIGIN: 'true' });
    expect(() => config.assertProductionSecret()).toThrow(/local|loopback/i);
  });
  it.each([{ SUPABASE_URL: 'https://db.example' }, { SUPABASE_SERVICE_ROLE_KEY: 'key' }, { RESEND_API_KEY: 'key' }])('rejects partial service configuration even in development', async partial => {
    await configure({ NODE_ENV: 'development', ...partial });
    await expect(import('@/infrastructure/container')).rejects.toThrow(/config/i);
  });
  it.each([undefined, 'short', 'api-production-entropy-0123456789ABCDEFGHI!', 'unsubscribe-independent-123456789ABCDE!xyz'])('requires an independent privacy secret (%s)', async secret => {
    const config = await configure({ PRIVACY_VERIFICATION_SECRET: secret });
    expect(() => config.assertProductionSecret()).toThrow(/PRIVACY_VERIFICATION_SECRET/);
  });
  it('selects configured REST adapters and actually probes count and pending bookings during boot', async () => {
    await configure({ SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'key', RESEND_API_KEY: 'test-resend', EMAIL_FROM_ADDRESS: 'notifications@brandmania.co', OWNER_NOTIFICATION_EMAIL: 'owner@brandmania.co' });
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      urls.push(url);
      return init.method === 'HEAD' ? new Response(null, { headers: { 'content-range': '*/0' } }) : Response.json([], { headers: { 'content-range': '*/0' } });
    }));
    const { register } = await import('@/instrumentation');
    await register();
    const { container } = await import('@/infrastructure/container');
    expect(container.inquiryRepository.constructor.name).toBe('SupabaseInquiryRepository');
    expect(urls.some(url => url.includes('/inquiries?'))).toBe(true);
    expect(urls.some(url => url.includes('/booking_events?'))).toBe(true);
  });
  it('exits boot on configured storage failure without leaking provider diagnostics', async () => {
    await configure({ SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'key', RESEND_API_KEY: 'test-resend', EMAIL_FROM_ADDRESS: 'notifications@brandmania.co', OWNER_NOTIFICATION_EMAIL: 'owner@brandmania.co' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('person@example.com private provider diagnostics')));
    const output = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(process, 'exit').mockImplementation(() => { throw new Error('boot exited'); });
    await expect((await import('@/instrumentation')).register()).rejects.toThrow('boot exited');
    expect(output.mock.calls.flat().join(' ')).not.toContain('person@example.com');
  });
});
