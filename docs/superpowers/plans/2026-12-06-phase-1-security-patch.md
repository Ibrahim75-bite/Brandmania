# Phase 1 — Security Patch Execution Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove every known exploitable weakness from the deployed surface: patch the critical dependencies, close the reflected XSS, make the form token fail closed, remove dead endpoints, cap request bodies, tighten the CSP, and make a misconfigured production server refuse to boot.

**Architecture:** Same modular monolith. Changes are confined to the HTTP edge (`src/infrastructure/http`, `src/infrastructure/security`), the two API use cases, `next.config.ts`, `env.ts`, and a new `src/instrumentation.ts` boot hook. No persistence or email work (that is Phase 2).

**Tech Stack:** Next.js 15.5.29, React 19.2, zod 4.6.7, Vitest 5.1.2, happy-dom 21.0.4.

**Spec:** `docs/superpowers/plans/2026-12-04-brandmania-production-launch-master-plan.md` → "Phase 1 — Patch the exploitable surface" (findings F6–F12, F24). Master-plan tasks map to this file as: 1.1 → Tasks 1.1–1.3, 1.2 → Task 1.4, 1.3 → Task 1.5, 1.4 → Tasks 1.6–1.8, 1.5 → Task 1.9; Task 1.10 is new (derived from the runtime probe below).

## Global Constraints

- **Prerequisite:** Phase 0 gate passed (repository private, dumps untracked).
- **Branch:** `git switch -c hardening/phase-1-security` from updated `main`.
- **Definition of done for every task:** `npm run typecheck && npm run lint && npm test` green, then one conventional commit. Run `npm run build` at the end of Tasks 1.1, 1.2, 1.9 and 1.10.
- Never commit a secret; never print one. `npm audit` output contains package names only — safe to paste.
- Ubiquitous language per `GLOSSARY.md` in every new identifier, message, and test title.
- New tests live in `tests/` mirroring the layer they cover (`tests/integration/api`, `tests/unit/infrastructure`, `tests/architectural`).
- **Verified platform facts this plan relies on** (probe on 2026-12-06, Next 15.5.25, `next start`, production mode): the middleware receives **runtime** environment values (a runtime-only `APP_URL` satisfied the CSRF allow-list; the `bm_form_init` cookie matched a token computed with the runtime secret) — so fail-closed token verification is safe on the self-hosted target; missing `Origin`/`Referer` is already rejected in production; `Origin: http://localhost:3000` is **accepted** in production because localhost is hard-coded in the allow-list (fixed in Task 1.10).

---

### Task 1.1: Upgrade Next.js and clear the production critical advisories

**Files:**
- Modify: `package.json`, `package-lock.json`

**Interfaces:** Produces: `next@15.5.29` (closes GHSA-2464-fhr4-w9xw critical RCE, GHSA-p3m5-59mp-jv5r high DoS, and the four moderates fixed at 15.5.27–29), refreshed transitive `sharp` / `postcss` / `source-map-js`.

- [ ] **Step 1: Record the baseline**

```bash
npm audit --omit=dev
```

Expected: `1 critical (next), 4 high (postcss, sharp, source-map-js, zod)`.

- [ ] **Step 2: Upgrade and pin**

```bash
npm install next@15.5.29 --save-exact
npm install -D eslint-config-next@15.5.29 --save-exact
npm install critters@0.0.25 --save-exact
npm ls next
```

Expected: `next@15.5.29`.

- [ ] **Step 3: Re-audit**

```bash
npm audit --omit=dev
```

Expected: critical 0; only `zod` high remains (Task 1.2). If `sharp`/`postcss`/`source-map-js` still appear, run `npm audit fix` (non-breaking by definition for these ranges) and confirm `git diff package.json` shows no unrelated changes.

- [ ] **Step 4: Gate**

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

Expected: 236 tests pass; build prints the same route table as before (all pages `○`/`●`).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json
git commit -m "fix(deps): pin next 15.5.29 to close image-optimization RCE and cache-poisoning advisories"
```

---

### Task 1.2: Migrate zod 3 → 4 (clears GHSA-mrhx-c7xc-m3w5)

**Files:**
- Create: `tests/unit/domain/inquiry-schema.contract.test.ts`
- Modify: `package.json`
- Modify: `src/infrastructure/http/error-handler.ts:8-12`
- Modify: `src/infrastructure/config/env.ts:43-44`
- Modify: `src/domain/validation/inquiry.schema.ts:43-50`

**Interfaces:** Consumes: `submitInquirySchema` (unchanged public behavior). Produces: identical validation results and messages under zod 4 — this is the contract every form and test relies on.

**Migration facts (verified against the zod v4 changelog):** `.default()` still short-circuits for `undefined` input, so the `env.ts` secret defaults behave as today; `.strip()` and the method forms `.email()` / `.url()` still work but are deprecated — leave them (a source-text test pins `.strip()`); `errorMap` is replaced by `error` (which may return a plain string); `ZodError.errors` is removed in favour of `.issues`; `issue.path` is `PropertyKey[]`.

- [ ] **Step 1: Write the contract test (characterization — it must already pass on zod 3)**

```ts
import { describe, it, expect } from 'vitest';
import { submitInquirySchema } from '@/domain/validation/inquiry.schema';

const base = {
  clientName: 'Julian Sterling',
  companyName: 'Sterling Private Wealth',
  email: 'julian@sterling.com',
  companyTier: 'GLOBAL_ENTERPRISE',
  budgetRange: 'TIER_250K_500K',
  services: ['BRAND_DIRECTION'],
  message: 'Comprehensive margin recovery and perception diagnostic.',
  consentAccepted: true,
};

describe('submitInquirySchema error contract (zod 3 → 4 migration safety net)', () => {
  it('keeps the exact domain messages for an invalid tier and budget', () => {
    const result = submitInquirySchema.safeParse({ ...base, companyTier: 'NOPE', budgetRange: 'NOPE' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toContain('Please select a valid annual commercial revenue tier');
      expect(messages).toContain('Please select a valid advisory budget allocation');
    }
  });

  it('rejects a malformed email and an unaccepted consent', () => {
    const result = submitInquirySchema.safeParse({ ...base, email: 'not-an-email', consentAccepted: false });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toContain('Please provide a valid corporate email address');
    }
  });

  it('strips unverified browser-supplied keys', () => {
    const result = submitInquirySchema.safeParse({ ...base, price: 999, discount: 10, priorityScore: 100 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty('price');
      expect(result.data).not.toHaveProperty('discount');
      expect(result.data).not.toHaveProperty('priorityScore');
    }
  });
});
```

- [ ] **Step 2: Run it green on zod 3**

```bash
npx vitest run tests/unit/domain/inquiry-schema.contract.test.ts
```

Expected: 3 passed.

- [ ] **Step 3: Upgrade**

```bash
npm install zod@4.6.7 --save-exact
npm run typecheck
```

Expected errors: `error-handler.ts` — `errors` does not exist on `ZodError`; `env.ts` — same; possibly `path.join` / `path.map` type errors.

- [ ] **Step 4: Apply the four mechanical edits**

`src/infrastructure/http/error-handler.ts` (first block of `handleHttpError`):

```ts
  if (err instanceof ZodError) {
    const formattedErrors = err.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    }));
```

`src/infrastructure/config/env.ts` (inside `parseEnv`):

```ts
    const errorDetails = result.error.issues
      .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
      .join('\n');
```

`src/domain/validation/inquiry.schema.ts` (the two enums):

```ts
  companyTier: z.enum(
    ['EMERGING_ENTERPRISE', 'MID_MARKET', 'GLOBAL_ENTERPRISE', 'HAUTE_LUXURY'],
    { error: () => 'Please select a valid annual commercial revenue tier' }
  ),
  budgetRange: z.enum(
    ['TIER_50K_100K', 'TIER_100K_250K', 'TIER_250K_500K', 'TIER_500K_PLUS'],
    { error: () => 'Please select a valid advisory budget allocation' }
  ),
```

- [ ] **Step 5: Gate**

```bash
npm run typecheck && npm run lint && npm test
```

Expected: 239 tests pass (236 + 3). If a test fails on a changed validation message, the schema edit is wrong — fix the schema, never the assertion.

- [ ] **Step 6: Confirm the advisory is gone, then commit**

```bash
npm audit --omit=dev     # expected: 0 vulnerabilities
git add package.json package-lock.json src tests
git commit -m "fix(deps): migrate to zod 4.6.7 (closes memory-exhaustion advisory) with contract tests"
```

---

### Task 1.3: Clear the dev-only critical advisories (vitest, happy-dom)

**Files:**
- Modify: `package.json` (devDependencies + `engines`), `vitest.config.ts` (only if a break requires it), `README.md` (prerequisites line)

**Interfaces:** none at runtime — tooling only.

**Known breaking changes (verified, Vitest 5 migration guide):** Node.js ≥ 22.12 required; `clearMocks` now defaults to `true`; `vi.mock`/`vi.hoisted` inside a function or `describe` callback now throws; `test.sequential` / `describe.sequential` removed (use `concurrent: false`); `-t` pattern matching joins names with `' > '`; unawaited async assertions now fail the test; assignments to `window`/`globalThis` in happy-dom are propagated to the DOM implementation.

- [ ] **Step 1: happy-dom first (smaller blast radius)**

```bash
npm install -D happy-dom@21.0.4 --save-exact
npm test
```

Fix only what breaks; the likeliest culprits are tests that assign `globalThis.IntersectionObserver = …` or stub `window.matchMedia` by assignment.

- [ ] **Step 2: vitest**

```bash
npm install -D vitest@5.1.2 --save-exact
npm ls vitest
npm test
```

If a test relies on mock history surviving into the first test, set `clearMocks: false` in `vitest.config.ts`; if a `vi.mock` call sits inside a `describe`, hoist it to module scope.

- [ ] **Step 3: Record the runtime requirement**

Add to `package.json` next to `"private": true`:

```json
  "engines": {
    "node": ">=22.12.0"
  },
```

Change the README prerequisites line to `Node.js 22.12 or later` (CI already uses Node 22; the Docker image is `node:22-alpine`).

- [ ] **Step 4: Timebox rule**

If the suite is not green after half a working day, pin both packages to the newest versions that pass, write the residual dev-only advisory IDs into ADR-0004 under a new row "D12: dev-tooling advisories deferred", and continue — the CI audit gate in Phase 4 uses `--omit=dev` precisely so these cannot block a release.

- [ ] **Step 5: Gate and commit**

```bash
npm audit               # expected: 0 vulnerabilities, or only the recorded residuals
git add package.json package-lock.json vitest.config.ts README.md docs/adr
git commit -m "fix(deps): upgrade vitest 5 and happy-dom 21 to clear dev-only critical advisories"
```

---

### Task 1.4: Close the reflected XSS and the false "Unsubscribed Successfully" page

**Files:**
- Create: `tests/integration/api/unsubscribe-html.test.ts`
- Modify: `src/infrastructure/security/vibeShield.ts` (add `escapeHtml`)
- Create: `src/app/api/v1/communications/unsubscribe/unsubscribe-page.ts`
- Modify: `src/app/api/v1/communications/unsubscribe/route.ts:88-162` (the `Accept: text/html` branch of `GET`)

**Interfaces:**
- Produces: `escapeHtml(value: string): string`; `renderUnsubscribeResultPage(email: string): string`.
- Behavior change: the browser branch now verifies the token before suppressing, HTML-escapes the address, and shows one neutral message for valid and invalid tokens alike.

**Why neutral copy:** the endpoint's anti-enumeration doctrine forbids revealing whether an address is known; "If this link was valid…" is true in both cases, so the page never claims success it did not perform.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/v1/communications/unsubscribe/route';
import { generateUnsubscribeToken, emailSuppressionSet } from '@/infrastructure/email/email-templates';

const BASE = 'https://brandmania.agency/api/v1/communications/unsubscribe';

function pageRequest(email: string, token: string) {
  const url = `${BASE}?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
  return new NextRequest(url, { headers: { accept: 'text/html,application/xhtml+xml' } });
}

describe('GET /api/v1/communications/unsubscribe (browser link)', () => {
  beforeEach(() => emailSuppressionSet.clear());

  it('never reflects raw HTML from the email parameter', async () => {
    const res = await GET(pageRequest('<img src=x onerror="alert(1)">', 'not-a-token'));
    const html = await res.text();
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });

  it('does not unsubscribe and stays neutral when the token is invalid', async () => {
    const res = await GET(pageRequest('person@example.com', 'not-a-token'));
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(emailSuppressionSet.has('person@example.com')).toBe(false);
    expect(html).not.toContain('Unsubscribed Successfully');
    expect(html).toContain('If this link was valid');
  });

  it('unsubscribes and shows the same page when the token is valid', async () => {
    const token = generateUnsubscribeToken('person@example.com');
    const res = await GET(pageRequest('person@example.com', token));
    const html = await res.text();
    expect(emailSuppressionSet.has('person@example.com')).toBe(true);
    expect(html).toContain('person@example.com');
    expect(html).toContain('If this link was valid');
  });
});
```

- [ ] **Step 2: Run to verify they fail**

```bash
npx vitest run tests/integration/api/unsubscribe-html.test.ts
```

Expected: FAIL — test 1 finds `<img src=x` in the page; test 2 sees `Unsubscribed Successfully`.

- [ ] **Step 3: Add `escapeHtml` to `src/infrastructure/security/vibeShield.ts`**

```ts
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
```

- [ ] **Step 4: Create the page renderer `src/app/api/v1/communications/unsubscribe/unsubscribe-page.ts`**

```ts
import { escapeHtml } from '@/infrastructure/security/vibeShield';

export function renderUnsubscribeResultPage(email: string): string {
  const safeEmail = escapeHtml(email);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Unsubscribe — BRANDMANIA</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <style>
    body { background-color: #0D0118; color: #FAF7FF; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { border: 1px solid rgba(200, 130, 255, 0.16); background-color: #160429; max-width: 500px; padding: 40px; text-align: center; }
    .badge { font-family: monospace; font-size: 11px; color: #C882FF; letter-spacing: 0.1em; text-transform: uppercase; margin-bottom: 16px; display: inline-block; }
    h1 { font-size: 24px; margin: 0 0 16px; color: #FAF7FF; font-weight: 500; }
    p { color: #C4B8D8; font-size: 14px; line-height: 1.6; margin: 0 0 24px; overflow-wrap: anywhere; }
    a { color: #C882FF; text-decoration: underline; font-size: 13px; font-family: monospace; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">List-Unsubscribe (RFC 8058)</span>
    <h1>Unsubscribe Request Processed</h1>
    <p>If this link was valid, the address <strong>${safeEmail}</strong> has been removed from BRANDMANIA executive briefings and communications.</p>
    <a href="/">Return to BRANDMANIA</a>
  </div>
</body>
</html>
  `.trim();
}
```

- [ ] **Step 5: Replace the HTML branch of `GET` in `route.ts`**

Add `escapeHtml` is not needed in the route; add the renderer import next to the existing ones:

```ts
import { renderUnsubscribeResultPage } from './unsubscribe-page';
```

Replace the whole `if (acceptHeader.includes('text/html')) { … }` block with:

```ts
  if (acceptHeader.includes('text/html')) {
    await enforceResponseFloor();

    if (verifyUnsubscribeToken(email, token)) {
      suppressEmail(email);
      container.logger.audit('EMAIL_UNSUBSCRIBED', email, {
        clientIp: ctx.clientIp,
        requestId: ctx.requestId,
        method: req.method,
        channel: 'browser',
      });
    }

    return new Response(renderUnsubscribeResultPage(email), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
```

The file must keep the strings `enforceResponseFloor` and `uniformConfirmationResponse` — a source-text test (`vibeShieldAndGiveaways.test.ts` #20) pins them, and the JSON branch is untouched.

- [ ] **Step 6: Run to verify they pass, then the full suite**

```bash
npx vitest run tests/integration/api/unsubscribe-html.test.ts
npm test
```

Expected: 3 new tests pass; the three pre-existing unsubscribe tests in `uxAndLegalCompliance.test.tsx` still pass (they send no `Accept: text/html`, so they exercise the JSON branch).

- [ ] **Step 7: Commit**

```bash
git add src tests
git commit -m "fix(security): escape and token-verify the unsubscribe page (reflected XSS, false success)"
```

---

### Task 1.5: Make the form token fail closed; sanitize correlation ids

**Files:**
- Create: `tests/integration/api/form-token-fail-closed.test.ts`
- Create: `tests/unit/infrastructure/request-context.test.ts`
- Modify: `src/application/use-cases/submit-inquiry.use-case.ts:187-207`
- Modify: `src/infrastructure/http/request-context.ts:37-41`

**Interfaces:** Produces: a new rejection code `INVALID_FORM_TOKEN` (HTTP 400, status `SPAM_REJECTED`) emitted before persistence; `extractRequestContext` now returns only well-formed `requestId`s (`/^[A-Za-z0-9._-]{1,64}$/`).

- [ ] **Step 1: Write the failing tests**

`tests/integration/api/form-token-fail-closed.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/inquiries/route';
import { container } from '@/infrastructure/container';
import { generateFormToken } from '@/infrastructure/security/form-token';
import { Email } from '@/domain/value-objects/email.vo';

const payload = {
  clientName: 'Julian Sterling',
  companyName: 'Sterling Private Wealth',
  email: 'julian@sterling.com',
  companyTier: 'GLOBAL_ENTERPRISE',
  budgetRange: 'TIER_250K_500K',
  services: ['BRAND_DIRECTION'],
  message: 'Comprehensive margin recovery and perception diagnostic.',
  consentAccepted: true,
};

function request(formToken: string, idempotencyKey: string) {
  return new NextRequest('https://brandmania.agency/api/v1/inquiries', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
      'x-form-token': formToken,
    },
    body: JSON.stringify(payload),
  });
}

describe('form token verification fails closed', () => {
  beforeEach(async () => {
    container.inquiryRepository.clear();
  });

  it.each([
    ['forged signature', `${Date.now() - 3000}.deadbeefdeadbeefdeadbeefdeadbeef`],
    ['garbage', 'not-a-token'],
  ])('rejects a submission with a %s form token and stores nothing', async (_label, token) => {
    const response = await POST(request(token, `idemp_invalid_token`));
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe('INVALID_FORM_TOKEN');
    expect(await container.inquiryRepository.findByEmail(new Email('julian@sterling.com'))).toHaveLength(0);
  });

  it('still rejects a valid token used before the 2.5 s time-lock', async () => {
    const response = await POST(request(await generateFormToken(Date.now()), 'idemp_too_fast'));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('TIME_LOCK_VIOLATION');
  });

  it('accepts a valid token after the time-lock', async () => {
    const response = await POST(request(await generateFormToken(Date.now() - 3000), 'idemp_valid_token'));
    expect(response.status).toBe(201);
  });
});
```

`tests/unit/infrastructure/request-context.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { extractRequestContext } from '@/infrastructure/http/request-context';

describe('extractRequestContext', () => {
  it('keeps a well-formed correlation id', () => {
    const ctx = extractRequestContext(
      new NextRequest('http://localhost/x', { headers: { 'x-request-id': 'req_abc-123' } })
    );
    expect(ctx.requestId).toBe('req_abc-123');
  });

  it.each([
    ['markup in the id', 'req"><b>alert(1)</b>'],
    ['whitespace', 'id with spaces'],
    ['over-long id', 'a'.repeat(200)],
  ])('discards a malformed correlation id (%s)', (_label, value) => {
    const ctx = extractRequestContext(new NextRequest('http://localhost/x', { headers: { 'x-request-id': value } }));
    expect(ctx.requestId).toMatch(/^req_[0-9]+_[a-z0-9]+$/);
    expect(ctx.requestId.length).toBeLessThanOrEqual(64);
  });
});
```

- [ ] **Step 2: Run to verify the first file fails**

```bash
npx vitest run tests/integration/api/form-token-fail-closed.test.ts tests/unit/infrastructure/request-context.test.ts
```

Expected: FAIL — forged and garbage tokens currently return `201`.

- [ ] **Step 3: Replace the form-token block in `submit-inquiry.use-case.ts`**

```ts
    if (context.formInitToken) {
      const verified = await verifyFormToken(context.formInitToken);

      if (!verified.valid) {
        this.logger.warn('Rejected: invalid form token', { ip: context.clientIp });
        if (idempotencyKey && this.idempotency) {
          this.idempotency.release(idempotencyKey);
        }
        return {
          status: 'SPAM_REJECTED',
          statusCode: 400,
          error: {
            code: 'INVALID_FORM_TOKEN',
            message: 'Your session could not be verified. Please reload the page and submit again.',
          },
          headers: rateLimitHeaders,
        };
      }

      if (typeof verified.elapsedMs === 'number' && verified.elapsedMs < 2500) {
        // existing TIME_LOCK_VIOLATION block — unchanged
      }
    }
```

- [ ] **Step 4: Sanitize the correlation id in `request-context.ts`**

```ts
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

function resolveRequestId(raw: string | null): string {
  if (raw && REQUEST_ID_PATTERN.test(raw)) {
    return raw;
  }
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}
```

and in `extractRequestContext` replace the `requestId` ternary with `const requestId = resolveRequestId(req.headers.get('x-request-id'));`.

- [ ] **Step 5: Run to verify they pass, then the full suite**

```bash
npx vitest run tests/integration/api/form-token-fail-closed.test.ts tests/unit/infrastructure/request-context.test.ts
npm test
```

Expected: 7 new tests pass; existing intake tests still pass (they use `generateFormToken`, i.e. valid tokens).

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "fix(security): reject invalid form tokens and constrain request ids"
```

---

### Task 1.6: Stop disclosing internals from `/api/health` and `/api/ready`

**Files:**
- Modify: `tests/integration/api/health-routes.test.ts` (replace whole file)
- Modify: `src/infrastructure/__tests__/production50Checklist.test.ts:543-573`
- Modify: `src/application/dtos/system-health.dto.ts` (replace whole file)
- Modify: `src/application/use-cases/get-system-health.use-case.ts` (replace whole file)
- Modify: `src/infrastructure/container.ts:67-75`

**Interfaces:**
- `GetSystemHealthUseCase` constructor becomes `(inquiryRepository, rateLimiter, clock, jobQueue?, getCircuitBreakerStatus?)` — the `appVersion` and `getFeatureFlags` parameters are removed.
- `HealthCheckDto` → `{ status, timestamp }`; `ReadinessCheckDto.checks` → `{ memory, persistence, rateLimiter, queue, circuitBreaker }` with status only (no heap figures, no counts, no flags, no raw error text).

- [ ] **Step 1: Rewrite the tests first**

`tests/integration/api/health-routes.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as healthGet } from '@/app/api/health/route';
import { GET as readyGet } from '@/app/api/ready/route';

describe('Health & Readiness HTTP Handlers', () => {
  it('GET /api/health returns liveness only — no version, uptime or flags', async () => {
    const req = new NextRequest('http://localhost:3000/api/health', {
      headers: { 'x-request-id': 'test-req-health-1' },
    });

    const response = await healthGet(req);
    expect(response.status).toBe(200);

    const json = await response.json();
    expect(json.success).toBe(true);
    expect(json.data.status).toBe('healthy');
    expect(json.meta.requestId).toBe('test-req-health-1');
    expect(json.data).not.toHaveProperty('version');
    expect(json.data).not.toHaveProperty('uptimeSeconds');
    expect(json.data).not.toHaveProperty('maintenanceMode');
  });

  it('GET /api/ready reports subsystem status without internals', async () => {
    const req = new NextRequest('http://localhost:3000/api/ready', {
      headers: { 'x-request-id': 'test-req-ready-1' },
    });

    const response = await readyGet(req);
    expect(response.status).toBe(200);

    const json = await response.json();
    expect(json.data.status).toBe('ready');
    expect(json.data.checks.persistence.status).toBe('ok');
    expect(json.data.checks.memory.status).toBe('ok');
    expect(json.data.checks.queue.status).toBe('ok');
    expect(json.data.checks.circuitBreaker.status).toBe('ok');
    expect(json.meta.requestId).toBe('test-req-ready-1');

    const serialized = JSON.stringify(json.data);
    expect(serialized).not.toContain('heapUsedMb');
    expect(serialized).not.toContain('featureFlags');
    expect(serialized).not.toContain('deadLetterCount');
  });
});
```

In `production50Checklist.test.ts` replace the block from `it('Standard #22 & #29: …` to its closing `});` with:

```ts
    it('Standard #22 & #29: Health and readiness expose status only, and flip when the circuit breaker trips', async () => {
      const repo = new InMemoryInquiryRepository();
      const limiter = new MemoryRateLimiter(100, 60000);
      const clock = new SystemClock();
      const queue = new InMemoryJobQueue();

      let circuitTripped = false;
      const healthUseCase = new GetSystemHealthUseCase(repo, limiter, clock, queue, () => circuitTripped);

      const liveness = healthUseCase.getLiveness();
      expect(liveness.status).toBe('healthy');
      expect(liveness).not.toHaveProperty('version');
      expect(liveness).not.toHaveProperty('maintenanceMode');

      const readyCheck = await healthUseCase.getReadiness();
      expect(readyCheck.status).toBe('ready');
      expect(readyCheck.checks.circuitBreaker.status).toBe('ok');
      expect(readyCheck.checks.queue.status).toBe('ok');

      circuitTripped = true;
      const unreadyCheck = await healthUseCase.getReadiness();
      expect(unreadyCheck.status).toBe('not_ready');
      expect(unreadyCheck.checks.circuitBreaker.status).toBe('tripped');
    });
```

- [ ] **Step 2: Run to verify they fail**

```bash
npx vitest run tests/integration/api/health-routes.test.ts src/infrastructure/__tests__/production50Checklist.test.ts
```

Expected: FAIL — `version`, `heapUsedMb` and `deadLetterCount` are present today.

- [ ] **Step 3: Replace the DTO file**

```ts
export interface HealthCheckDto {
  status: 'healthy';
  timestamp: string;
}

export interface ReadinessCheckDto {
  status: 'ready' | 'not_ready';
  checks: {
    memory: { status: 'ok' | 'warning' | 'critical' };
    persistence: { status: 'ok' | 'error' };
    rateLimiter: { status: 'ok' | 'error' };
    queue: { status: 'ok' | 'warning' | 'error' };
    circuitBreaker: { status: 'ok' | 'tripped' };
  };
  timestamp: string;
}
```

- [ ] **Step 4: Replace the use case file**

```ts
import { IInquiryRepository } from '../../domain/repositories/inquiry.repository.interface';
import { IRateLimiter } from '../ports/rate-limiter.port';
import { IClock } from '../ports/clock.port';
import { IJobQueue } from '../ports/job-queue.port';
import { HealthCheckDto, ReadinessCheckDto } from '../dtos/system-health.dto';

export class GetSystemHealthUseCase {
  constructor(
    private readonly inquiryRepository: IInquiryRepository,
    private readonly rateLimiter: IRateLimiter,
    private readonly clock: IClock,
    private readonly jobQueue?: IJobQueue,
    private readonly getCircuitBreakerStatus?: () => boolean
  ) {}

  public getLiveness(): HealthCheckDto {
    return { status: 'healthy', timestamp: this.clock.now().toISOString() };
  }

  public async getReadiness(): Promise<ReadinessCheckDto> {
    const heapUsedMb = process.memoryUsage().heapUsed / 1024 / 1024;
    const memoryStatus: 'ok' | 'warning' | 'critical' =
      heapUsedMb > 1024 ? 'critical' : heapUsedMb > 512 ? 'warning' : 'ok';

    let persistenceStatus: 'ok' | 'error' = 'ok';
    try {
      await this.inquiryRepository.count();
    } catch {
      persistenceStatus = 'error';
    }

    let rateLimiterStatus: 'ok' | 'error' = 'ok';
    try {
      await this.rateLimiter.checkLimit('health_probe_check', 1000, 1000);
    } catch {
      rateLimiterStatus = 'error';
    }

    const deadLetterCount = this.jobQueue ? this.jobQueue.getDeadLetterJobs().length : 0;
    const queueStatus: 'ok' | 'warning' | 'error' =
      deadLetterCount === 0 ? 'ok' : deadLetterCount < 5 ? 'warning' : 'error';

    const circuitBreakerTripped = this.getCircuitBreakerStatus ? this.getCircuitBreakerStatus() : false;

    const isReady =
      memoryStatus !== 'critical' &&
      persistenceStatus === 'ok' &&
      rateLimiterStatus === 'ok' &&
      queueStatus !== 'error' &&
      !circuitBreakerTripped;

    return {
      status: isReady ? 'ready' : 'not_ready',
      checks: {
        memory: { status: memoryStatus },
        persistence: { status: persistenceStatus },
        rateLimiter: { status: rateLimiterStatus },
        queue: { status: queueStatus },
        circuitBreaker: { status: circuitBreakerTripped ? 'tripped' : 'ok' },
      },
      timestamp: this.clock.now().toISOString(),
    };
  }
}
```

- [ ] **Step 5: Update the composition root**

In `container.ts` replace the `getSystemHealthUseCase` construction with:

```ts
    this.getSystemHealthUseCase = new GetSystemHealthUseCase(
      this.inquiryRepository,
      this.rateLimiter,
      this.clock,
      this.jobQueue,
      () => this.telemetryMonitor.isCircuitBreakerTripped()
    );
```

- [ ] **Step 6: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests
git commit -m "fix(api): return status only from health and readiness endpoints"
```

Record in ADR-0004: flip D11 to "Decided (Phase 1, Task 1.6)".

---

### Task 1.7: Remove the dead payment webhook and pin the route inventory

**Files:**
- Create: `tests/architectural/attack-surface.test.ts`
- Delete: `src/app/api/v1/webhooks/payment/route.ts` (and its now-empty directories)
- Modify: `.env.example` (remove the `PAYMENT_WEBHOOK_SECRET` line), `.env.production.example` (remove its `PAYMENT_WEBHOOK_SECRET` line), `src/infrastructure/config/env.ts` (remove the schema line 29 and the assertion lines 60–62)
- Keep: `src/infrastructure/security/webhook-verifier.ts` (the Phase 2 Calendly webhook reuses it)

**Interfaces:** Produces: a test-enforced allow-list of every `route.ts` in the project — any future endpoint must be added to the list deliberately. This is the structural guard against an unreviewed endpoint ("no backdoor").

- [ ] **Step 1: Write the failing inventory test**

`tests/architectural/attack-surface.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

function routeHandlers(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) routeHandlers(full, out);
    else if (entry.name === 'route.ts') out.push(full);
  }
  return out;
}

const appDir = path.join(__dirname, '../../src/app');

function toRoute(handlerFile: string): string {
  const relative = path.relative(appDir, path.dirname(handlerFile)).split(path.sep).join('/');
  return relative === '' ? '/' : `/${relative}`;
}

describe('HTTP attack surface', () => {
  it('exports exactly the reviewed set of route handlers', () => {
    const routes = routeHandlers(appDir).map(toRoute).sort();
    expect(routes).toEqual([
      '/api/health',
      '/api/ready',
      '/api/v1/communications/unsubscribe',
      '/api/v1/inquiries',
      '/api/v1/privacy/deletion-request',
      '/llms-full.txt',
      '/llms.txt',
    ]);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/architectural/attack-surface.test.ts
```

Expected: FAIL — the received array contains `/api/v1/webhooks/payment`.

- [ ] **Step 3: Delete the endpoint and its configuration**

```bash
git rm -r src/app/api/v1/webhooks/payment
```

Remove the `PAYMENT_WEBHOOK_SECRET` line from `.env.example` and `.env.production.example`; in `env.ts` delete the `PAYMENT_WEBHOOK_SECRET:` schema entry and the `PAYMENT_WEBHOOK_SECRET` block inside the assertion function. `src/infrastructure/security/webhook-verifier.ts` and its test stay.

- [ ] **Step 4: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add -A src tests .env.example .env.production.example
git commit -m "refactor(api): remove the unused payment webhook and pin the route-handler inventory"
```

Record in ADR-0004: flip D10 to "Decided (Phase 1, Task 1.7)".

---

### Task 1.8: Cap JSON request bodies at 64 KB

**Files:**
- Create: `tests/integration/api/request-body-limit.test.ts`
- Create: `src/infrastructure/http/request-guards.ts`
- Modify: `src/app/api/v1/inquiries/route.ts:31-45`, `src/app/api/v1/privacy/deletion-request/route.ts:48-56`

**Interfaces:** Produces: `payloadTooLarge(rawBody: string, maxBytes?): boolean` and `payloadTooLargeResponse(requestId): NextResponse<ApiErrorEnvelope>` (HTTP 413, code `PAYLOAD_TOO_LARGE`).

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as inquiryPost } from '@/app/api/v1/inquiries/route';
import { POST as deletionPost } from '@/app/api/v1/privacy/deletion-request/route';

const oversized = () => JSON.stringify({ clientName: 'x'.repeat(70 * 1024) });

describe('request body cap (64 KB)', () => {
  it('rejects an oversized inquiry payload with 413 before validation', async () => {
    const req = new NextRequest('https://brandmania.agency/api/v1/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'idemp_too_large', 'x-form-token': 'any' },
      body: oversized(),
    });
    const res = await inquiryPost(req);
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('rejects an oversized privacy request with 413', async () => {
    const req = new NextRequest('https://brandmania.agency/api/v1/privacy/deletion-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized(),
    });
    expect((await deletionPost(req)).status).toBe(413);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/integration/api/request-body-limit.test.ts
```

Expected: FAIL — 400 and 200 today.

- [ ] **Step 3: Create `src/infrastructure/http/request-guards.ts`**

```ts
import { NextResponse } from 'next/server';
import { apiError, ApiErrorEnvelope } from './api-response';

export const MAX_JSON_BODY_BYTES = 64 * 1024;

export function payloadTooLarge(rawBody: string, maxBytes: number = MAX_JSON_BODY_BYTES): boolean {
  return Buffer.byteLength(rawBody, 'utf8') > maxBytes;
}

export function payloadTooLargeResponse(requestId: string): NextResponse<ApiErrorEnvelope> {
  return apiError(
    {
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds the 64 KB limit.',
    },
    requestId,
    413
  );
}
```

- [ ] **Step 4: Read-then-parse in the inquiries route**

Replace the `let rawBody: unknown; try { rawBody = await req.json(); } catch { … }` block with:

```ts
  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return handleHttpError(malformedJsonError(), ctx.requestId);
  }

  if (payloadTooLarge(rawText)) {
    return payloadTooLargeResponse(ctx.requestId);
  }

  let rawBody: unknown;
  try {
    rawBody = JSON.parse(rawText);
  } catch {
    return handleHttpError(malformedJsonError(), ctx.requestId);
  }
```

and add at module level (above `POST`), keeping the existing `z.ZodError` construction:

```ts
function malformedJsonError(): z.ZodError {
  return new z.ZodError([{ code: 'custom', message: 'Malformed JSON payload in request body', path: [] }]);
}
```

- [ ] **Step 5: Same pattern in the deletion-request route**

Replace its `let body: unknown; try { body = await req.json(); } catch { … }` block with:

```ts
  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return NextResponse.json(uniformConfirmationResponse('Malformed JSON payload.'), { status: 200 });
  }

  if (payloadTooLarge(rawText)) {
    return payloadTooLargeResponse(ctx.requestId);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(uniformConfirmationResponse('Malformed JSON payload.'), { status: 200 });
  }
```

The file must keep `enforceResponseFloor` and `uniformConfirmationResponse` (pinned by `vibeShieldAndGiveaways.test.ts` #19).

- [ ] **Step 6: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests
git commit -m "fix(api): cap JSON request bodies at 64 KB"
```

---

### Task 1.9: Tighten the Content Security Policy

**Files:**
- Create: `tests/integration/security-headers.test.ts`
- Modify: `next.config.ts:3-43` (the `securityHeaders` array)

**Interfaces:** Produces: the production CSP contract asserted by the new test; dev-only `'unsafe-eval'` (webpack dev tooling) and dev-only `upgrade-insecure-requests`.

**What is being removed and why it is safe:** `'unsafe-eval'` (no production code needs it); `https://assets.calendly.com` from `script-src`/`connect-src` (the page embeds Calendly through a plain iframe — nothing from that origin runs in the parent document); `cal.com` and `youtube-nocookie.com` from `frame-src` (no Cal.com embed exists; `VSLPlayer` has zero importers and is deleted in Phase 2); the Google Fonts origins (fonts come from `next/font`, self-hosted); the bare `https:` in `connect-src` and `img-src` (the only third-party client calls are GA4's, when enabled). `'unsafe-inline'` for `script-src` stays for now — marked for the nonce migration in Phase 4, Task 4.6.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import nextConfig from '../../next.config';

async function headersFor(source: string): Promise<Record<string, string>> {
  const routes = await nextConfig.headers!();
  const rule = routes.find((r) => r.source === source);
  if (!rule) throw new Error(`no header rule for ${source}`);
  return Object.fromEntries(rule.headers.map((h) => [h.key.toLowerCase(), h.value]));
}

describe('Security header contract', () => {
  it('ships a CSP without unsafe-eval or wildcard sources', async () => {
    const csp = (await headersFor('/:path*'))['content-security-policy'];
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/connect-src[^;]*\bhttps:/);
    expect(csp).not.toMatch(/img-src[^;]*\bhttps:/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('allows only the embeds and analytics vendor the site actually uses', async () => {
    const csp = (await headersFor('/:path*'))['content-security-policy'];
    expect(csp).toContain('https://calendly.com');
    expect(csp).toContain('https://www.googletagmanager.com');
    expect(csp).not.toContain('cal.com');
    expect(csp).not.toContain('youtube');
    expect(csp).not.toContain('assets.calendly.com');
  });

  it('keeps the baseline hardening headers on every route', async () => {
    const headers = await headersFor('/:path*');
    expect(headers['strict-transport-security']).toContain('preload');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  });

  it('never lets API or legal responses sit in shared caches', async () => {
    expect((await headersFor('/api/:path*'))['cache-control']).toContain('no-store');
    expect((await headersFor('/(privacy|terms|cookies)'))['cache-control']).toContain('no-store');
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/integration/security-headers.test.ts
```

Expected: FAIL — `unsafe-eval` present, wildcard `https:` in `connect-src`/`img-src`, no `object-src`, no CORP.

- [ ] **Step 3: Replace lines 3–43 of `next.config.ts`**

```ts
const isDevelopment = process.env.NODE_ENV === 'development';

const securityHeaders = [
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // CSP-PHASE-2 (Phase 4, Task 4.6): replace 'unsafe-inline' with a per-request nonce + 'strict-dynamic'.
      `script-src 'self'${isDevelopment ? " 'unsafe-eval'" : ''} 'unsafe-inline' https://www.googletagmanager.com`,
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' data: blob:",
      "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com",
      "frame-src 'self' https://calendly.com https://*.calendly.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      ...(isDevelopment ? [] : ['upgrade-insecure-requests']),
    ].join('; '),
  },
];
```

- [ ] **Step 4: Verify in the browser, not only in the test**

```bash
npm run build && npm run start -- -p 3999
```

Open `http://localhost:3999/`, `/consultation`, `/contact` and confirm: styles render, fonts load, the Calendly iframe opens after "Initialize Live Calendar", no CSP violation appears in the browser console. Press `Ctrl+C`.

- [ ] **Step 5: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add next.config.ts tests
git commit -m "fix(security): tighten CSP (no unsafe-eval, enumerated sources) and add CORP"
```

---

### Task 1.10: Fail-closed boot configuration; no localhost in the production CSRF allow-list

**Files:**
- Create: `tests/unit/infrastructure/env-configuration.test.ts`
- Create: `tests/unit/infrastructure/csrf-origin.test.ts`
- Create: `src/instrumentation.ts`
- Modify: `src/infrastructure/config/env.ts` (replace whole file — already without `PAYMENT_WEBHOOK_SECRET` after Task 1.7)
- Modify: `src/infrastructure/security/guards.ts:4-38`
- Modify: `.env.example` (document `ALLOW_LOCAL_ORIGIN`)

**Interfaces:** Produces: `ALLOW_LOCAL_ORIGIN` env flag (`'true' | 'false'`, default `'false'`). `verifyCsrfOrigin` unchanged signature; localhost origins are only allow-listed outside production, and `NEXT_PUBLIC_SITE_URL` replaces the stale `NEXT_PUBLIC_APP_URL`.

**Why:** today the production secret assertion runs at *module import*, which happens during `next build` — so a Docker build without secrets (the correct way to build) cannot succeed, while a server that boots with a placeholder origin silently rejects every form submission. The fix moves enforcement to **boot** (`instrumentation.ts`) and skips it only during `phase-production-build`.

- [ ] **Step 1: Write the failing tests**

`tests/unit/infrastructure/env-configuration.test.ts`:

```ts
import { describe, it, expect, afterEach, vi } from 'vitest';

const STRONG = 'a-strong-production-secret-value-0123456789abcdef!';
const STRONG_2 = 'another-strong-production-secret-value-98765!';
const PROD_ORIGIN = 'https://brandmania.agency';
const DEV_DEFAULT = 'dev-secret-key-32-chars-minimum-required!';

async function loadFreshEnv(vars: Record<string, string | undefined>) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      vi.stubEnv(key, value);
    }
  }
  return import('@/infrastructure/config/env');
}

describe('production configuration guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('boots with strong secrets and an https production origin', async () => {
    const mod = await loadFreshEnv({
      NODE_ENV: 'production',
      NEXT_PHASE: 'phase-production-server',
      API_SECRET_KEY: STRONG,
      UNSUBSCRIBE_SECRET: STRONG_2,
      APP_URL: PROD_ORIGIN,
      NEXT_PUBLIC_SITE_URL: PROD_ORIGIN,
    });
    expect(mod.env.APP_URL).toBe(PROD_ORIGIN);
  });

  it('refuses to boot with the default dev secret', async () => {
    await expect(
      loadFreshEnv({
        NODE_ENV: 'production',
        NEXT_PHASE: 'phase-production-server',
        API_SECRET_KEY: undefined,
        UNSUBSCRIBE_SECRET: STRONG_2,
        APP_URL: PROD_ORIGIN,
        NEXT_PUBLIC_SITE_URL: PROD_ORIGIN,
      })
    ).rejects.toThrow(/API_SECRET_KEY/);
  });

  it('refuses to boot on a localhost origin in production', async () => {
    await expect(
      loadFreshEnv({
        NODE_ENV: 'production',
        NEXT_PHASE: 'phase-production-server',
        API_SECRET_KEY: STRONG,
        UNSUBSCRIBE_SECRET: STRONG_2,
        APP_URL: 'http://localhost:3000',
        NEXT_PUBLIC_SITE_URL: PROD_ORIGIN,
      })
    ).rejects.toThrow(/APP_URL/);
  });

  it('allows a local origin when ALLOW_LOCAL_ORIGIN=true (local production preview)', async () => {
    const mod = await loadFreshEnv({
      NODE_ENV: 'production',
      NEXT_PHASE: 'phase-production-server',
      API_SECRET_KEY: STRONG,
      UNSUBSCRIBE_SECRET: STRONG_2,
      APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
      ALLOW_LOCAL_ORIGIN: 'true',
    });
    expect(mod.env.APP_URL).toBe('http://localhost:3000');
  });

  it('does not require secrets during the build phase', async () => {
    const mod = await loadFreshEnv({
      NODE_ENV: 'production',
      NEXT_PHASE: 'phase-production-build',
      API_SECRET_KEY: undefined,
      UNSUBSCRIBE_SECRET: undefined,
      APP_URL: 'http://localhost:3000',
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    });
    expect(mod.env.API_SECRET_KEY).toBe(DEV_DEFAULT);
  });
});
```

`tests/unit/infrastructure/csrf-origin.test.ts`:

```ts
import { describe, it, expect, afterEach, vi } from 'vitest';
import { verifyCsrfOrigin } from '@/infrastructure/security/guards';

describe('verifyCsrfOrigin', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('never accepts a localhost origin in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_URL', 'https://brandmania.agency');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://brandmania.agency');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000'); // must no longer be consulted

    expect(verifyCsrfOrigin('http://localhost:3000', 'http://localhost:3000/')).toBe(false);
    expect(verifyCsrfOrigin('http://127.0.0.1:3000', null)).toBe(false);
    expect(verifyCsrfOrigin('https://brandmania.agency', null)).toBe(true);
    expect(verifyCsrfOrigin(null, null)).toBe(false);
  });

  it('keeps accepting localhost outside production', () => {
    vi.stubEnv('NODE_ENV', 'test');
    expect(verifyCsrfOrigin('http://localhost:3000', null)).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify they fail**

```bash
npx vitest run tests/unit/infrastructure/env-configuration.test.ts tests/unit/infrastructure/csrf-origin.test.ts
```

Expected: FAIL — the localhost-origin and build-phase cases (no `ALLOW_LOCAL_ORIGIN`, assertion always runs) and the production localhost CSRF case.

- [ ] **Step 3: Replace `src/infrastructure/config/env.ts`**

```ts
import { z } from 'zod';

const DEFAULT_DEV_SECRET = 'dev-secret-key-32-chars-minimum-required!';

function isStrongSecret(val: string): boolean {
  if (val.length < 32) return false;
  const uniqueChars = new Set(val).size;
  if (uniqueChars < 8) return false;
  const repeatPattern = /^(.)\1{31,}$/;
  if (repeatPattern.test(val)) return false;
  const simpleSeq = /^(012345|123456|abcdef|qwerty)/i;
  if (simpleSeq.test(val.slice(0, 6))) return false;
  return true;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

function isBuildPhase(): boolean {
  // `next build` runs with NODE_ENV=production but must never require real secrets.
  return process.env.NEXT_PHASE === 'phase-production-build';
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(60),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
  API_SECRET_KEY: z.string().min(32).refine(isStrongSecret).default(DEFAULT_DEV_SECRET),
  UNSUBSCRIBE_SECRET: z.string().min(32).refine(isStrongSecret).default(DEFAULT_DEV_SECRET),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:6543/postgres'),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_BOOKING_URL: z.string().url().default('https://calendly.com/brandmania-consultation/30min'),
  VERCEL: z.string().optional(),
  TRUST_PROXY: z.string().optional(),
  CACHE_DEFAULT_TTL_MS: z.coerce.number().default(300000),
  ALLOW_LOCAL_ORIGIN: z.enum(['true', 'false']).default('false'),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`FATAL: Application configuration validation failed. Process cannot boot safely:\n${errorDetails}`);
  }
  return result.data;
}

export const env: Env = parseEnv();

function isLocalUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function assertProductionSecret(): void {
  if (!isProduction() || isBuildPhase()) return;

  if (env.API_SECRET_KEY === DEFAULT_DEV_SECRET) {
    throw new Error('FATAL: API_SECRET_KEY cannot use the default dev fallback in production. Set a strong, unique secret (min 32 chars, high entropy).');
  }
  if (env.UNSUBSCRIBE_SECRET === DEFAULT_DEV_SECRET) {
    throw new Error('FATAL: UNSUBSCRIBE_SECRET cannot use the default dev fallback in production.');
  }

  if (env.ALLOW_LOCAL_ORIGIN === 'true') return;

  for (const name of ['APP_URL', 'NEXT_PUBLIC_SITE_URL'] as const) {
    const value = env[name];
    if (!value.startsWith('https://') || isLocalUrl(value)) {
      throw new Error(
        `FATAL: ${name} must be the production https origin in production (found a local or non-https URL). Set ALLOW_LOCAL_ORIGIN=true only for a local production preview.`
      );
    }
  }
}

assertProductionSecret();
```

- [ ] **Step 4: Create `src/instrumentation.ts`**

```ts
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Imports the validated configuration so a misconfigured production server refuses to boot.
    await import('./infrastructure/config/env');
  }
}
```

- [ ] **Step 5: Edit `verifyCsrfOrigin` in `src/infrastructure/security/guards.ts`**

Replace the `allowed` set construction (lines 9–25) with:

```ts
  const localOrigins =
    process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000'];

  const allowed = new Set(
    [process.env.APP_URL, process.env.NEXT_PUBLIC_SITE_URL, ...localOrigins, ...allowedOrigins]
      .filter(Boolean)
      .map((url) => {
        try {
          return new URL(url as string).origin.toLowerCase();
        } catch {
          return (url as string).toLowerCase();
        }
      })
  );
```

The rest of the function (`headerSource` and the fail-closed `NODE_ENV !== 'production'` default) is unchanged.

- [ ] **Step 6: Document the flag in `.env.example`**

Append under the proxy settings:

```
# Set to true only when previewing a production build on localhost (npm run build && npm run start)
ALLOW_LOCAL_ORIGIN=false
```

- [ ] **Step 7: Run the unit tests, then prove it on a real production boot**

```bash
npx vitest run tests/unit/infrastructure
npm run build
npm run start -- -p 3999      # expected: process exits with "FATAL: APP_URL must be the production https origin"
ALLOW_LOCAL_ORIGIN=true npm run start -- -p 3999   # expected: boots; Ctrl+C
```

- [ ] **Step 8: Full gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests .env.example
git commit -m "fix(config): enforce secrets and production origin at boot, not build; drop localhost from production CSRF allow-list"
```

If `tests/architectural/dependency-rules.test.ts` rejects `src/instrumentation.ts` importing infrastructure, add the same exemption it already grants `src/middleware.ts` — never weaken the rule for `src/presentation` or `src/domain`.

---

## Acceptance (Phase 1 gate)

Run from a clean checkout of the branch:

| # | Check | Command | Expected |
|---|---|---|---|
| 1 | No known vulnerabilities | `npm audit` | 0, or only residuals recorded as D12 |
| 2 | Static and unit gates | `npm run typecheck && npm run lint && npm test` | all green |
| 3 | Production build | `npm run build` | green, same route table |
| 4 | Reflected XSS closed | probe below | escaped output, no success claim |
| 5 | Forged form token rejected | probe below | 400 `INVALID_FORM_TOKEN` |
| 6 | Internals not disclosed | `curl -s localhost:3999/api/ready` | statuses only — no `heap`, `flags`, `deadLetter` |
| 7 | CSP live | header probe below | no `unsafe-eval`, `object-src 'none'` |
| 8 | Misconfiguration fails closed | Task 1.10 step 7 | server refuses to boot |

Probes (server started with `ALLOW_LOCAL_ORIGIN=true npm run start -- -p 3999`):

```bash
# 4 — expect "&lt;img" in the body and no "<img src=x"
curl -s -H "Accept: text/html" "http://localhost:3999/api/v1/communications/unsubscribe?email=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&token=bad" | grep -c "<img src=x"

# 5 — expect {"...","code":"INVALID_FORM_TOKEN"...}
curl -s -X POST http://localhost:3999/api/v1/inquiries \
  -H "Content-Type: application/json" -H "Origin: http://localhost:3999" -H "Idempotency-Key: probe-1" \
  -H "x-form-token: 1700000000000.deadbeefdeadbeefdeadbeefdeadbeef" -d "{}"

# 7 — expect no "unsafe-eval"
curl -sI http://localhost:3999/ | grep -i "content-security-policy" | grep -c "unsafe-eval"
```

Note on probe 5: with the default local `.env`, the middleware's CSRF allow-list contains the `.env` `APP_URL` origin; use that exact origin in the `Origin` header if `localhost:3999` is rejected.

When the table is green, open the PR `hardening/phase-1-security` → `main`, confirm CI passes, merge, and proceed to `2026-12-06-phase-2-make-it-real.md`.
