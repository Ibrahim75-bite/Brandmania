import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { extractRequestContext } from '@/infrastructure/http/request-context';
import { generateFormToken, verifyFormToken, MAX_FORM_TOKEN_AGE_MS } from '@/infrastructure/security/form-token';
import { SupabaseRateLimiter } from '@/infrastructure/security/rate-limiter';
import { IdempotencyStore } from '@/infrastructure/security/idempotency';
import { isSafeExternalUrl, isPrivateOrReservedIp } from '@/domain/rules/ssrf-guard';
import { submitInquirySchema } from '@/domain/validation/inquiry.schema';
import { serializeSafeJsonLd } from '@/infrastructure/seo/safe-json-ld';
import { POST as inquiriesPost } from '@/app/api/v1/inquiries/route';
import { GET as formTokenGet } from '@/app/api/v1/form-token/route';
import { POST as deletionPost } from '@/app/api/v1/privacy/deletion-request/route';
import { POST as unsubscribePost, GET as unsubscribeGet } from '@/app/api/v1/communications/unsubscribe/route';
import { middleware } from '@/middleware';
import { container } from '@/infrastructure/container';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';

describe('Red-Team Security Regression Suite', () => {
  beforeEach(() => {
    if (container.inquiryRepository instanceof InMemoryInquiryRepository) {
      container.inquiryRepository.clear();
    }
    container.rateLimiter.clearAll();
    container.idempotency.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe('H-01: Forged X-Forwarded-For & Proxy IP Extraction', () => {
    it('prioritizes x-vercel-forwarded-for over client-spoofed x-forwarded-for on Vercel', () => {
      vi.stubEnv('VERCEL', '1');
      const req = new NextRequest('https://www.brandmania.co/api/v1/inquiries', {
        headers: {
          'x-forwarded-for': '203.0.113.10, 203.0.113.11',
          'x-real-ip': '203.0.113.12',
          'x-vercel-forwarded-for': '198.51.100.77',
        },
      });
      expect(extractRequestContext(req).clientIp).toBe('198.51.100.77');
    });

    it('extracts rightmost trusted proxy hop and rejects malformed bogus IPs under TRUST_PROXY', () => {
      vi.stubEnv('VERCEL', '');
      vi.stubEnv('TRUST_PROXY', 'true');
      const spoofedReq = new NextRequest('https://www.brandmania.co/api/v1/inquiries', {
        headers: {
          'x-forwarded-for': '1.2.3.4, 999.999.999.999, 198.51.100.42, ::::::',
        },
      });
      expect(extractRequestContext(spoofedReq).clientIp).toBe('198.51.100.42');
    });
  });

  describe('H-02: Durable Serverless Rate Limiter & Atomic Idempotency Adapters', () => {
    it('delegates rate limiting to Supabase check_rate_limit RPC across serverless instances', async () => {
      const fetchMock = vi.fn(async () =>
        Response.json({
          allowed: false,
          limit: 5,
          remaining: 0,
          resetTimeMs: Date.now() + 30000,
          retryAfterSeconds: 30,
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const limiter = new SupabaseRateLimiter('https://db.example.supabase.co', 'service-key', 5, 60000);
      const res = await limiter.checkLimit('198.51.100.77');
      expect(res.allowed).toBe(false);
      expect(res.retryAfterSeconds).toBe(30);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain('/rest/v1/rpc/check_rate_limit');
    });

    it('claims idempotency keys atomically via Supabase claim_idempotency_key RPC', async () => {
      let claimed = false;
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => {
          if (url.includes('/rpc/claim_idempotency_key')) {
            if (!claimed) {
              claimed = true;
              return Response.json({ acquired: true, status: 'IN_FLIGHT' });
            }
            return Response.json({
              acquired: false,
              status: 'RESOLVED',
              statusCode: 201,
              responsePayload: { success: true, data: { inquiryId: 'inq_durable_1' } },
            });
          }
          return Response.json([]);
        })
      );

      const instanceA = new IdempotencyStore(60000, 'https://db.example.supabase.co', 'service-key');
      const instanceB = new IdempotencyStore(60000, 'https://db.example.supabase.co', 'service-key');

      expect(await instanceA.claimAsync('shared_key_1')).toEqual({ state: 'ACQUIRED' });
      expect(await instanceB.claimAsync('shared_key_1')).toEqual({
        state: 'RESOLVED',
        statusCode: 201,
        body: { success: true, data: { inquiryId: 'inq_durable_1' } },
      });
    });
  });

  describe('H-03: HMAC-SHA256 Form Token TTL, Single-Use Consumption & Secure Cookie', () => {
    it('rejects expired (>1h), future-dated, and tampered bm_form_init tokens', async () => {
      const now = Date.now();
      const expired = await generateFormToken(now - MAX_FORM_TOKEN_AGE_MS - 1000);
      const expiredResult = await verifyFormToken(expired, now);
      expect(expiredResult.valid).toBe(false);
      expect(expiredResult.expired).toBe(true);

      const future = await generateFormToken(now + 60000);
      expect((await verifyFormToken(future, now)).valid).toBe(false);

      const valid = await generateFormToken(now - 5000);
      const tampered = valid.slice(0, -2) + (valid.endsWith('aa') ? 'bb' : 'aa');
      expect((await verifyFormToken(tampered, now)).valid).toBe(false);
    });

    it('consumes bm_form_init token after 201 to block multi-submission bot replay while rotating cookie', async () => {
      const token = await generateFormToken(Date.now() - 4000);
      const payload = {
        clientName: 'Evelyn Vance',
        companyName: 'Vance Capital',
        email: 'evelyn@vancecapital.com',
        companyTier: 'GLOBAL_ENTERPRISE',
        budgetRange: 'TIER_250K_500K',
        services: ['BRAND_DIRECTION'],
        message: 'Confidential enterprise positioning inquiry.',
        consentAccepted: true,
      };

      const firstReq = new NextRequest('https://www.brandmania.co/api/v1/inquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'single_use_tok_1',
          'x-form-token': token,
        },
        body: JSON.stringify(payload),
      });
      const firstRes = await inquiriesPost(firstReq);
      expect(firstRes.status).toBe(201);
      expect(firstRes.headers.get('set-cookie')).toContain('bm_form_init=');

      const idempotentReplay = new NextRequest('https://www.brandmania.co/api/v1/inquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'single_use_tok_1',
          'x-form-token': token,
        },
        body: JSON.stringify(payload),
      });
      const replayRes = await inquiriesPost(idempotentReplay);
      expect(replayRes.status).toBe(201);
      expect(replayRes.headers.get('X-Idempotent-Replay')).toBe('true');

      const botReuseReq = new NextRequest('https://www.brandmania.co/api/v1/inquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': 'single_use_tok_2',
          'x-form-token': token,
        },
        body: JSON.stringify({ ...payload, email: 'second@vancecapital.com' }),
      });
      const botReuseRes = await inquiriesPost(botReuseReq);
      expect(botReuseRes.status).toBe(400);
      expect((await botReuseRes.json()).error.code).toBe('INVALID_FORM_TOKEN');
    });

    it('sets Secure, HttpOnly, and SameSite=lax on bm_form_init only from the no-store form-token endpoint', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      const marketingRes = await middleware(new NextRequest('https://www.brandmania.co/'));
      expect(marketingRes.headers.get('set-cookie') || '').not.toContain('bm_form_init=');

      const res = await formTokenGet();
      expect(res.headers.get('cache-control')).toContain('no-store');
      const setCookie = res.headers.get('set-cookie') || '';
      expect(setCookie).toContain('bm_form_init=');
      expect(setCookie.toLowerCase()).toContain('httponly');
      expect(setCookie.toLowerCase()).toContain('secure');
      expect(setCookie.toLowerCase()).toContain('samesite=lax');

      const token = /bm_form_init=([^;]+)/.exec(setCookie)?.[1];
      const verification = await verifyFormToken(decodeURIComponent(token || ''));
      expect(verification.valid).toBe(true);
    });
  });

  describe('H-04: Bounded Unsubscribe Body Parsing & Rate Limiting', () => {
    it('rejects oversized >64KB payload on CSRF-exempt POST /api/v1/communications/unsubscribe with 413', async () => {
      const oversized = JSON.stringify({ email: 'a@b.com', token: 'x'.repeat(70000) });
      const req = new NextRequest('https://www.brandmania.co/api/v1/communications/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: oversized,
      });
      const res = await unsubscribePost(req);
      expect(res.status).toBe(413);
    });

    it('rate-limits excessive unsubscribe requests from a single IP with 429', async () => {
      vi.stubEnv('VERCEL', '1');
      let lastStatus = 200;
      for (let i = 0; i < 31; i++) {
        const res = await unsubscribeGet(
          new NextRequest('https://www.brandmania.co/api/v1/communications/unsubscribe?token=bad', {
            headers: { 'x-vercel-forwarded-for': '198.51.100.200' },
          })
        );
        lastStatus = res.status;
      }
      expect(lastStatus).toBe(429);
    });
  });

  describe('M-01: JSON-LD Script Breakout Escaping Across All Routes', () => {
    it('escapes </script>, <!--, &, U+2028, and U+2029 in serializeSafeJsonLd', () => {
      const payload = {
        headline: '</script><script>alert(1)</script><!-- & \u2028 \u2029',
      };
      const serialized = serializeSafeJsonLd(payload);
      expect(serialized).not.toContain('</script>');
      expect(serialized).not.toContain('<!--');
      expect(serialized).toContain('\\u003c/script\\u003e');
      expect(serialized).toContain('\\u0026');
      expect(serialized).toContain('\\u2028');
      expect(serialized).toContain('\\u2029');
      expect(JSON.parse(serialized).headline).toContain('</script>');
    });

    it('ensures no application/ld+json script in src/ uses raw JSON.stringify', () => {
      const filesToCheck = [
        'src/presentation/components/seo/StructuredData.tsx',
        'src/presentation/components/seo/JsonLd.tsx',
        'src/app/faq/page.tsx',
        'src/app/insights/page.tsx',
        'src/app/insights/[slug]/page.tsx',
        'src/app/work/[slug]/page.tsx',
      ];
      for (const rel of filesToCheck) {
        const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
        expect(content).not.toContain('__html: JSON.stringify(');
        expect(content).toContain('serializeSafeJsonLd');
      }
    });
  });

  describe('M-02: IPv6 & Special-Use IPv4 SSRF Defense', () => {
    it.each([
      'http://[::ffff:127.0.0.1]/admin',
      'http://[::ffff:169.254.169.254]/latest/meta-data',
      'http://[fc00::1]/secret',
      'http://[fd12:3456:789a::1]/internal',
      'http://[fe80::1]/link-local',
      'http://100.64.0.1/cgnat',
      'http://224.0.0.1/multicast',
      'http://metadata.google.internal/computeMetadata/v1/',
    ])('blocks private/reserved SSRF target %s', (target) => {
      expect(isSafeExternalUrl(target)).toBe(false);
    });

    it('identifies mapped and ULA IPv6 addresses as private', () => {
      expect(isPrivateOrReservedIp('::ffff:7f00:1')).toBe(true);
      expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
      expect(isPrivateOrReservedIp('fd00::1')).toBe(true);
      expect(isSafeExternalUrl('https://www.brandmania.co')).toBe(true);
    });
  });

  describe('M-03 & C-01/H-05/M-07: Strict Content-Type, Schema Bounds & Migration Controls', () => {
    it('rejects non-JSON Content-Type with 415 on inquiries and privacy endpoints', async () => {
      const inqRes = await inquiriesPost(
        new NextRequest('https://www.brandmania.co/api/v1/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain', 'Idempotency-Key': 'k1', 'x-form-token': 't1' },
          body: '{}',
        })
      );
      expect(inqRes.status).toBe(415);

      const privRes = await deletionPost(
        new NextRequest('https://www.brandmania.co/api/v1/privacy/deletion-request', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: '{}',
        })
      );
      expect(privRes.status).toBe(415);
    });

    it('rejects oversized array/string bounds and strips mass-assignment fields', () => {
      const parsed = submitInquirySchema.safeParse({
        clientName: 'Executive Name',
        companyName: 'Enterprise Co',
        email: 'exec@enterprise.com',
        companyTier: 'MID_MARKET',
        budgetRange: 'TIER_100K_250K',
        services: ['BRAND_DIRECTION'],
        message: 'Valid diagnostic message context.',
        priorityScore: 9999,
        isAdmin: true,
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect('priorityScore' in parsed.data).toBe(false);
        expect('isAdmin' in parsed.data).toBe(false);
      }

      const tooManyServices = submitInquirySchema.safeParse({
        clientName: 'Executive Name',
        companyName: 'Enterprise Co',
        email: 'exec@enterprise.com',
        companyTier: 'MID_MARKET',
        budgetRange: 'TIER_100K_250K',
        services: Array.from({ length: 15 }, (_, i) => `SVC_${i}`),
        message: 'Valid diagnostic message context.',
      });
      expect(tooManyServices.success).toBe(false);
    });

    it('verifies SQL hardening migration enforces FORCE RLS, audit immutability, and RPC lockdown', () => {
      const sql = fs.readFileSync(
        path.join(process.cwd(), 'supabase/migrations/20261226000001_red_team_security_hardening.sql'),
        'utf8'
      );
      expect(sql).toContain('DROP POLICY IF EXISTS "Public Insert" ON storage.objects');
      expect(sql).toContain('ALTER TABLE public.inquiries FORCE ROW LEVEL SECURITY');
      expect(sql).toContain('ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY');
      expect(sql).toContain('CREATE TRIGGER trg_audit_logs_immutable');
      expect(sql).toContain('REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated');
      expect(sql).toContain('REVOKE ALL ON FUNCTION public.claim_idempotency_key(varchar, integer) FROM PUBLIC, anon, authenticated');
    });
  });

  describe('M-06: COOP and Hardened Permissions-Policy Headers', () => {
    it('emits Cross-Origin-Opener-Policy: same-origin and disables payment/usb across routes', async () => {
      const config = (await import('../../next.config')).default;
      const rules = await config.headers!();
      const catchAll = rules.find((r) => r.source === '/:path*')!;
      const privacyVerify = rules.find((r) => r.source === '/privacy/verify')!;

      for (const rule of [catchAll, privacyVerify]) {
        const map = Object.fromEntries(rule.headers.map((h) => [h.key.toLowerCase(), h.value]));
        expect(map['cross-origin-opener-policy']).toBe('same-origin');
        expect(map['permissions-policy']).toContain('payment=()');
        expect(map['permissions-policy']).toContain('usb=()');
      }
    });
  });
});

