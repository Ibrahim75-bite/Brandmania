# BRANDMANIA — Production Launch Master Plan (Security, Realness, Completeness)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Scope note (writing-plans skill, Scope Check):** This is the orchestrator-level master plan covering six workstreams. It is **fully expanded as of 2026-12-06** — execute from these companion files, in order:
>
> 1. `2026-12-06-phase-0-containment.md` — repo privatization, artifact untracking, compose fix, history re-proof
> 2. `2026-12-06-phase-1-security-patch.md` — dependency patching, XSS, fail-closed token, endpoint hardening, CSP, boot configuration
> 3. `2026-12-06-phase-2-make-it-real.md` — persistence, email, suppression, logging, verified deletion, Calendly loop
> 4. `2026-12-06-phase-3-completeness.md` — anchors, sitemap truth, analytics decision, content truth, a11y, doc reconciliation
> 5. `2026-12-06-phase-4-5-operations-and-launch.md` — CI gates, observability, backups, runbook, nonce CSP, launch checklist

**Goal:** Turn BRANDMANIA from a demo-grade codebase into a real, secure, launchable business website: every lead durably captured and delivered to the owner, no exploitable endpoint, no fabricated compliance, no silent data loss, nothing missing from the public surface.

**Architecture:** Next.js 15 App Router modular monolith (domain / application / infrastructure / presentation), composition root in `src/infrastructure/container.ts`, Supabase Postgres for persistence (migration already written), a new email adapter at the existing `IEmailSender` seam, single-instance Docker VPS as the default hosting target (keeps in-memory rate-limit/idempotency primitives correct), upgraded to latest Next 15.5.x.

**Tech stack:** Next.js 15.5.29, React 19, TypeScript strict, zod 4, Supabase (Postgres + service-role REST), Resend (plain `fetch`, no SDK — matches the repo's zero-SDK convention), Docker + Caddy, GitHub Actions.

**Spec sources:** `AGENTS.md`, `GLOSSARY.md`, `DESIGN.md`, `CODING_STANDARDS.md`, `docs/adr/0001–0003`, `docs/owner-input/brandmania-decisions-required.md`.

---

## Global Constraints

- **Ubiquitous language**: all identifiers/copy follow `GLOSSARY.md` (e.g. "Strategic Qualification Inquiry", "Reference Dossier ID"; never "lead form", "ticket").
- **Design system**: Imperial Plum-Violet per `DESIGN.md`; 0px structural radius; artboards uncropped.
- **Deep modules**: new adapters must satisfy the Deletion Test; two real adapters required before any seam is "real" (Supabase + in-memory satisfies persistence; Resend + log-only satisfies email).
- **Dependency rule** is test-enforced (`tests/architectural/dependency-rules.test.ts`) — presentation never imports infrastructure directly except via container-owned use cases.
- **Zero-SDK convention**: no `@supabase/supabase-js`, no vendor SDKs; plain `fetch` adapters.
- **No secret ever enters git**: values live in host env / `.env` (untracked); examples only in `.env.production.example`.
- **Verification gates**: every phase ends with `npm run typecheck && npm run lint && npm test` green + `npm run build` green. Final gate adds `npm run deploy:verify`.
- **Windows/Git Bash environment**: `gh` CLI unavailable — issue tracking falls back to `docs/specs/<slug>.md`.

---

## Evidence Base (audit findings, verified 2026-12-04)

Every finding was verified by reading code or running deterministic checks in this repo. IDs are referenced by the tasks below.

### Blocking — the business does not function
| ID | Finding | Evidence |
|---|---|---|
| F1 | **Repository is public** — anonymous raw access serves full source, internal owner dossier, and brand assets zip. Root dumps tracked: `codebase_src.md` (4.6 MB), `project_context.md`, `brandmania_code.md`, `sections_and_styles.md`, `brandmania-brand-assets.zip`, `New Text Document.txt`, `production_grade_website_foundation_plan.md` | raw.githubusercontent.com 200 on `src/middleware.ts`, `codebase_src.md`, zip; `git ls-files` shows 7 root dumps tracked |
| F2 | **Inquiries are never persisted.** Container wires `InMemoryInquiryRepository` unconditionally; `SupabaseInquiryRepository` is never constructed anywhere | `src/infrastructure/container.ts:43,24`; repo grep: zero references outside its own file |
| F3 | **No email transport exists.** The `SEND_INQUIRY_NOTIFICATION` job handler only logs; `buildExecutiveEmail` has zero call sites; no SMTP/Resend adapter | `container.ts:50–55`; call-site census |
| F4 | **Logger is a no-op in production** — every write returns early, so even audit logs vanish | `src/infrastructure/logging/logger.ts:73` (`if (NODE_ENV === 'production') return;`) |
| F5 | **Privacy deletion is theater.** `DataDeletionRequestForm` never sends the `token` the endpoint requires; the endpoint then responds HTTP 200 with `success:true` + a receipt via `uniformConfirmationResponse`; the UI renders a green "deletion receipt" for a request that was rejected | `DataDeletionRequestForm.tsx:34–40`; `deletion-request/route.ts:58–64`; `vibeShield.ts:78–89` |
| F6 | **Vulnerable production dependencies**: `next@15.5.25` — critical unauthenticated RCE in image optimization API (GHSA-2464-fhr4-w9xw, fixed ≥15.5.27/15.5.28) + high Server-Actions DoS (GHSA-p3m5-59mp-jv5r) + SVG-rejection bypass and HttpOnly-cookie exposure moderates (fixed ≤15.5.28); `zod@3.25.76` high memory-exhaustion (GHSA-mrhx-c7xc-m3w5, fixed in 4.6.6+); transitive `sharp`, `postcss`, `source-map-js` highs | `npm audit --omit=dev`: 1 critical, 4 high |

### Critical — exploitable or backdoor-adjacent
| ID | Finding | Evidence |
|---|---|---|
| F7 | **Reflected XSS + false unsubscribe**: GET `/api/v1/communications/unsubscribe` with `Accept: text/html` interpolates the raw `?email=` query into HTML **unescaped** and **without verifying the token**, and always displays "Unsubscribed Successfully". CSP `script-src 'unsafe-inline'` does not mitigate | `unsubscribe/route.ts:89–161` (esp. 151); `next.config.ts:32` |
| F8 | **Known "production" secret shipped in a public repo**: `docker-compose.yml` hard-codes `API_SECRET_KEY=production-secret-key-must-be-32-chars-long!` (passes the strength validator), and omits `UNSUBSCRIBE_SECRET`/`PAYMENT_WEBHOOK_SECRET` — so the container actually crashes at boot (fail-closed) unless secrets are added elsewhere | `docker-compose.yml:12–19`; `env.ts:27–29,53–65` |
| F9 | **Form-token time-lock fails open**: `verifyFormToken` returning `valid:false` (garbage cookie) skips the time-lock rejection entirely instead of rejecting the submission | `submit-inquiry.use-case.ts:187–207`; `form-token.ts:16–43` |
| F10 | **Per-instance in-memory security state**: rate limiter, idempotency, mutex, email-suppression are `Map`/`Set` in process memory — reset on every deploy and per-instance on serverless. With `TRUST_PROXY` unset, every client shares IP `127.0.0.1` → one attacker's 429 exhausts the bucket for everyone | `rate-limiter.ts:8–9`; `idempotency.ts:12–13`; `email-templates.ts:6`; `request-context.ts:9–35` |
| F11 | **Weak CSP**: `script-src 'self' 'unsafe-eval' 'unsafe-inline'`, `connect-src 'self' https:` (any origin) | `next.config.ts:32,36` |
| F12 | **Public `/api/ready` discloses internals**: heap stats, dead-letter count, all feature-flag values | `get-system-health.use-case.ts:82–102` |

### High — correctness/compliance gaps
| ID | Finding | Evidence |
|---|---|---|
| F13 | Email **suppression list is in-memory and never consulted** (`isEmailSuppressed` zero call sites) | `email-templates.ts:6,49–55` |
| F14 | **Feature flags never enforced**: `MAINTENANCE_MODE`, `ENABLE_STRICT_RATE_LIMITING`, `ENABLE_AI_TRIAGE` have zero consumers; they are publicly exposed via `/api/ready` | `feature-flags.ts:20–27`; call-site census |
| F15 | **Dead security code (speculative generality)**: `verifyJsonContentType`, `validateSafeRedirect`, `isValidE164Phone`, `createSessionToken`, `verifySessionToken`, `verifyResourceAccess`, `buildExecutiveEmail`, `BackupRestoreService`, `SupabaseInquiryRepository`, `VSLPlayer` (0 importers), `/api/v1/webhooks/payment` (no payment feature exists) | call-site census |
| F16 | **Calendly booking is a dead end**: `calendly.event_scheduled` listener removed (582faeb); no Calendly webhook processing; owner never learns of a booking | grep `event_scheduled` → none; `ConsultationClient.tsx:226–241` |
| F17 | **Content integrity**: named third-party brands with outcome figures ("James Allen Jewellery", `+$2,400` AOV, `$780,000+` monthly; "Silvia Tcherassi") on `/consultation`; legal pages publish no legal entity, registration, or address — DPO line is a protocol-reference placeholder | `consultation-copy.ts:48–66`; `legal.ts:448–451` |
| F18 | **GA4 can never load**: `AnalyticsProvider` requires `NEXT_PUBLIC_GA_MEASUREMENT_ID`, which is absent from `env.ts` schema and `.env.production.example` | `AnalyticsProvider.tsx:8`; `env.ts:20–36` |

### Medium — surface quality
| ID | Finding | Evidence |
|---|---|---|
| F19 | Broken anchors/ids: duplicate `id="disciplines"` (two home sections); CommandMenu targets `dilemma`, `track-1`, `track-2` → no such ids; nav link `/terms#refund-policy` → no such anchor | `BrandDirectionSection.tsx:25`, `DilemmaSection.tsx:40`, `CommandMenu.tsx`, `content/navigation.ts` |
| F20 | Sitemap omits `/` (home) and lists `/consultation` although that page is `noIndex: true` | `sitemap.ts` literals vs route scan; `consultation/page.tsx:12` |
| F21 | A11y: `focus-visible` styles on only 3 CSS rules against 6 `outline: none` declarations; form errors wired via `aria-describedby` once, `aria-errormessage` never | CSS greps; component greps |
| F22 | CI lacks `npm audit` and secret scanning; no deploy stage; no error tracking/uptime monitoring/backups operationalized; `tsconfig.tsbuildinfo` noise | `.github/workflows/ci.yml` |
| F23 | `dev/foundation` route exists (NODE_ENV-gated at `page.tsx:102`) — acceptable if it hard-fails in prod; verify + noindex | `src/app/dev/foundation/page.tsx:102` |
| F24 | `middleware.ts:75` sets `bm_form_init` cookie; clients also send garbage values — tied to F9. `x-request-id` from client is trusted blindly (log-injection vector, minor) | `request-context.ts:38–40` |

### Already solid (do not redo)
- Git history (17 commits) contains **no credentials**; `.env` never committed; no private keys anywhere in history.
- Supabase hardening migration is genuinely good: RLS on all tables, anon/authenticated revoked, service-role-only policies, `SECURITY DEFINER` functions with pinned `search_path`, storage lockdown — just **not applied and not wired**.
- Intake pipeline: zod strip schema, text sanitization, prompt-injection detection, server-side honeypot, idempotent replay, 8s timeout, CSRF origin check in production, uniform anti-enumeration responses with response floors, HMAC unsubscribe tokens with constant-time compare, Stripe-style webhook verifier with tolerance + constant-time compare.
- Consent architecture: GA4 loads only after affirmative consent; consent key centralized in `consent.ts`; preference manager on `/cookies`; banner deferred for CLS.
- Security headers baseline (HSTS preload, `frame-ancestors 'none'`, XFO DENY, nosniff, Permissions-Policy); Docker non-root multi-stage with healthcheck; CI pins actions to SHAs; 236 passing tests incl. dependency-rule and secrets-audit suites.

---

## Corrections Log (2026-12-06 deepening pass)

Re-verification while writing the execution plans overturned four audit claims and surfaced five new defects. The findings table above is retained for the historical record; where a row below contradicts it, this log wins.

**Corrections (claim narrowed or void):**
- **F19 (anchors) narrowed:** `/terms#refund-policy` resolves (`terms/page.tsx:149` assigns the id dynamically); CommandMenu `track-1`/`track-2` entries scroll to `qualification` (exists). The real defects: duplicate `id="disciplines"` (`BrandDirectionSection.tsx:25`, `DilemmaSection.tsx:40`) and the `dilemma` scroll target (`CommandMenu.tsx:57-61`) pointing at a nonexistent id.
- **F20 (sitemap) narrowed:** the homepage **is** in the sitemap (`sitemap.ts:38`, `path: ''` — the audit's literal-scan missed it). Real defect: the noindexed `/consultation` is listed (`:39`). Funnel pages are indexable and correctly listed.
- **F11 (CSP) unchanged, but scoped:** `'unsafe-inline'` remains required until the nonce migration (Phase 4, Task 4.6); `'unsafe-eval'` and the wildcard `https:` sources are removable immediately (Phase 1, Task 1.9).
- **A11y (F21) narrowed:** a global `:focus-visible` rule exists (`globals.css:155`); the checkbox pattern pairs `outline: none` with a sibling focus style. The bare-focus gap is `Input.module.css:37` plus missing `aria-describedby` wiring.

**New findings (added during execution-plan research):**

| ID | Finding | Evidence | Handled in |
|---|---|---|---|
| F25 | `scripts/migrate.js` never connects to a database — it reads the SQL file and prints "Migration applied successfully" (`scripts/migrate.js:20-24`). The hardening migration has never been applied anywhere. | file read | Phase 2, Task 2.1 |
| F26 | `SupabaseInquiryRepository.save()` silently falls back to an in-memory Map on any failure (`supabase-inquiry.repository.ts:78-81`), and `purgeExpired()` ignores Supabase entirely (`:222-234`) | file read | Phase 2, Task 2.2 |
| F27 | `Origin: http://localhost:3000` is accepted by the production CSRF allow-list (localhost hard-coded in `guards.ts:13-14`) — verified live against a production-mode server | runtime probe 2026-12-06 | Phase 1, Task 1.10 |
| F28 | The production secret assertion runs at module import during `next build`, so a clean secret-less Docker build fails while a server booted with a placeholder origin silently rejects all form submissions | bundle inspection + `env.ts:53-65` | Phase 1, Task 1.10 |
| F29 | `x-request-id` is trusted blindly from the client and reflected into headers and logs (log-injection vector) | `request-context.ts:38-40` | Phase 1, Task 1.5 |

**Verified platform facts the execution plans rely on (2026-12-06):** the self-hosted middleware receives **runtime** environment values (probe: runtime-only `APP_URL` satisfied CSRF; the issued `bm_form_init` cookie matched a token computed with the runtime secret); missing Origin/Referer is rejected in production; Calendly's `Calendly-Webhook-Signature` is `t=,v1=` HMAC-SHA256 over `{t}.{raw_body}` — exactly what `webhook-verifier.ts` implements; Caddy discards client-supplied `X-Forwarded-For`, validating the `TRUST_PROXY=true` design; zod 4's `.default()` still short-circuits (env defaults behave identically) and `errorMap` → `error`, `.errors` → `.issues` are the only migration hits in this codebase; Vitest 5 requires Node ≥ 22.12 and defaults `clearMocks` to true.

---

## Owner Decision Gates (must be answered before the phase that needs them)

| Gate | Question | Default if unanswered |
|---|---|---|
| D1 (Phase 0) | Make repo private **now**? | Yes — execute unilaterally reversible locally, push only after privatization |
| D2 (Phase 2) | Hosting target: single-instance Docker VPS (recommended; keeps in-memory primitives valid) vs Vercel (requires DB-backed rate-limit/idempotency — larger scope) | Docker VPS |
| D3 (Phase 2) | Email provider: Resend (recommended) vs SMTP relay | Resend |
| D4 (Phase 2) | Production domain for `APP_URL`/`NEXT_PUBLIC_SITE_URL` and `ALLOWED_HOSTS` (current allowlist: `brandmania.com`, `www.brandmania.com`, `brandmania.agency`) | Owner must supply |
| D5 (Phase 3) | Analytics: keep GA4 (supply measurement ID) or drop analytics entirely | Drop if no ID provided |
| D6 (Phase 3) | Case-dossier claims (F17): owner attests with written client consent, or claims are rewritten to unnamed composites | Rewrite to composites |
| D7 (Phase 3) | Legal entity block for Privacy/Terms/Cookies (registered name, address, jurisdiction, contact) | Required before launch — no default |
| D8 (Phase 4) | Error tracking (Sentry) + uptime monitor (Better Stack/UptimeRobot) | Sentry free tier + UptimeRobot |

---

## Phase 0 — Containment (no code; repo & secrets)

**Outcome:** nothing proprietary leaks; a known-secret cannot boot; history stays clean so no rotation is forced.

- [ ] **Task 0.1 — Privatize the repository.** Owner flips `Ibrahim75-bite/Brandmania` to Private in GitHub settings (Settings → General → Danger Zone). Verify: anonymous `curl raw.githubusercontent.com/.../src/middleware.ts` returns 404.
- [ ] **Task 0.2 — Untrack and relocate the root dumps (F1).** Move all seven artifacts to a private, untracked folder (e.g. `%USERPROFILE%\Documents\brandmania-private\`), then `git rm --cached` each and extend `.gitignore` with a `# private artifacts` block listing them by name. Do **not** `git filter-branch` — history is clean (verified), so no rewrite is needed.
- [ ] **Task 0.3 — Fix `docker-compose.yml` (F8).** Remove the hard-coded `API_SECRET_KEY` line; pass all three secrets (`API_SECRET_KEY`, `UNSUBSCRIBE_SECRET`, `PAYMENT_WEBHOOK_SECRET`) via `env_file: .env.production` (git-ignored). Add `DATABASE_URL`. The composition must boot only when a real `.env.production` exists — fail-closed by design (`env.ts:53–65` already enforces this).
- [ ] **Task 0.4 — Secret hygiene sweep.** Confirm `git log --all -G<credential-patterns>` stays empty (already verified once; re-run after 0.2/0.3). Rotate nothing — no real credential ever entered git.
- [ ] **Task 0.5 — Push the two pending local commits** (`582faeb`, `45152bf`) **only after** 0.1 confirms private.

**Acceptance:** raw.githubusercontent 404 on former dumps; `git status` clean; `docker compose config` contains no secret literals; `npm test` green.

---

## Phase 1 — Patch the exploitable surface (security)

**Outcome:** zero known CVEs in production deps; no XSS; no fail-open checks; CSP tightened; information disclosure closed.

### Task 1.1 — Dependency upgrade (F6)
- [ ] `next` → `15.5.29` (backport dist-tag; supersedes all ≤15.5.28 advisories). Pin exact, not `^`. Run `npm audit --omit=dev` → must be 0 critical/high except `zod`.
- [ ] `zod` → `^4.6.7` migration: `src/domain/validation/inquiry.schema.ts`, `src/domain/validation/*`, `deletion-request/route.ts`, `inquiries/route.ts`, `src/infrastructure/config/env.ts` are the zod surfaces. zod 4 keeps `.strip()` semantics for object schemas; fix any `errorMap` → `error` param renames flagged by typecheck. Full suite must stay green (236 tests).
- [ ] Dev-only criticals: `vitest` → `^5.1.2`, `happy-dom` → `^21.0.4` (breaking: re-run suite, fix happy-dom API drift), `cross-spawn`/`tinypool` resolve transitively.
- [ ] Commit: `fix(deps): patch critical RCE/DoS advisories (next 15.5.29, zod 4, vitest 5, happy-dom 21)`.

### Task 1.2 — XSS + false unsubscribe fix (F7)
- [ ] In `unsubscribe/route.ts`: the `Accept: text/html` branch must (a) verify the token **first** via `verifyUnsubscribeToken(email, token)`; (b) HTML-escape the email via a small `escapeHtml` helper in `vibeShield.ts`; (c) render the *uniform confirmation* copy either way (no success/failure distinction, consistent with the endpoint's anti-enumeration doctrine).
- [ ] Test (new, `tests/integration/api/unsubscribe-html.test.ts`): GET with `<script>` payload in `email` returns escaped text (`&lt;script&gt;`), never raw; invalid token + html Accept → same uniform page; valid token + html Accept → same page.
- [ ] Commit: `fix(security): escape and token-verify unsubscribe HTML response (reflected XSS)`.

### Task 1.3 — Fail-closed form token (F9, F24)
- [ ] `submit-inquiry.use-case.ts:187`: change `if (context.formInitToken)` block so that `verifyFormToken(...).valid === false` → `TIME_LOCK_VIOLATION`-style rejection (new status reuse: `SPAM_REJECTED` with code `INVALID_FORM_TOKEN`). Valid + <2500 ms keeps existing rejection.
- [ ] Sanitize inbound `x-request-id` (`request-context.ts:38–40`) to `/^[A-Za-z0-9_-]{1,64}$/` else generate.
- [ ] Tests in `src/infrastructure/__tests__/uxAndLegalCompliance.test.tsx` style: garbage token → 400 `INVALID_FORM_TOKEN`; missing token → existing 400; fresh valid token <2500 ms → 400 time-lock.
- [ ] Commit: `fix(security): fail closed on invalid form tokens; constrain request ids`.

### Task 1.4 — Endpoint hardening (F12, F15 partial)
- [ ] `/api/ready`: require a machine-to-machine gate — return 404 (not 403, to avoid confirming existence) unless the request carries header `x-health-token` equal to a new required env `HEALTH_TOKEN` (add to `env.ts` schema + `.env.production.example`). Keep `/api/health` liveness public but strip `maintenanceMode` (flag detail) from its payload.
- [ ] `/api/v1/webhooks/payment`: delete the route directory and the `PAYMENT_WEBHOOK_SECRET` consumers remain only in `env.ts` (schema entry kept for forward-compat is fine, but the endpoint is dead surface per F15). Record decision in ADR-0004.
- [ ] Body-size guard on the three JSON POST endpoints: reject `content-length > 64 KB` before `req.json()`.
- [ ] Commit: `fix(api): gate readiness payload, remove dead payment webhook, bound request bodies`.

### Task 1.5 — CSP tightening (F11)
- [ ] Remove `'unsafe-eval'` from `script-src`. Keep `'unsafe-inline'` **temporarily** (JSON-LD blocks and GA inline config require it) with a `// CSP-PHASE-2: nonce` comment and a follow-up task in the Phase 4 execution plan (nonce via middleware per-request, `strict-dynamic`).
- [ ] `connect-src`: replace `https:` with the explicit set `'self' https://www.google-analytics.com https://*.google-analytics.com https://region1.google-analytics.com https://api.resend.com https://*.supabase.co` (kept in sync with Phase 2 vendors).
- [ ] Verify against reality: Calendly iframe (`frame-src` entries stay), YouTube click-to-load in `VSLPlayer` (frame-src entry stays only if VSLPlayer survives Phase 2 dead-code review), fonts, GA.
- [ ] Commit: `fix(security): drop unsafe-eval, enumerate connect-src in CSP`.

**Phase 1 acceptance:** `npm audit --omit=dev` clean or zod-only; new security tests green; suite green; build green; manual smoke: intake POST rejects garbage form token with 400.

---

## Phase 2 — Make it real (persistence, email, booking, observability)

**Outcome:** an inquiry survives restarts, reaches the owner's inbox, is confirmable by the inquirer, deletable for real, and the owner learns of Calendly bookings. Production logs exist.

### Task 2.1 — Durable persistence (F2)
- [ ] Apply `supabase/migrations/20261102000001_production_hardening.sql` to the production Supabase project (owner runs `npm run db:migrate` with `DATABASE_URL` set; verify rollback script exists and is correct first).
- [ ] In `container.ts`: select `SupabaseInquiryRepository` when `env.DATABASE_URL` matches a Supabase host, else `InMemoryInquiryRepository` (two real adapters = legitimate seam per CODING_STANDARDS §1). Log which adapter is active at boot **after** Task 2.4 restores production logging.
- [ ] Add a boot-time readiness assertion in production: Supabase adapter must pass a `count()` probe or the process refuses to start (extends `assertProductionSecret()` pattern in `env.ts`).
- [ ] Tests: repository-parity test (same fixture through both adapters — save/findByEmail/delete/count).
- [ ] Commit: `feat(persistence): wire Supabase inquiry repository behind env selection`.

### Task 2.2 — Email transport + notifications (F3, F13)
- [ ] New adapter `src/infrastructure/email/resend-email.adapter.ts` implementing the existing email port via plain `fetch` to `https://api.resend.com/emails` (D3). Log-only adapter remains the second adapter (dev).
- [ ] Container registers the **real** `SEND_INQUIRY_NOTIFICATION` handler: build mail with `buildExecutiveEmail` (now live), send owner notification (inquiry JSON: Reference Dossier ID, name, company, tier, budget, services, message) and inquirer confirmation; check `isEmailSuppressed` before any inquirer-facing send.
- [ ] Suppression durability: new table `email_suppressions(email_hash text primary key, created_at timestamptz)` in a migration; `suppressEmail`/`isEmailSuppressed` backed by it (store SHA-256 of email, not the raw address); in-memory remains fallback in dev.
- [ ] Job-queue durability note (documented in ADR-0004): on single-instance Docker the in-memory queue is acceptable because notifications are best-effort duplicates of durable persistence; add a DLQ replay command to `scripts/` so nothing is silently dropped (`memory-job-queue.ts` already exposes dead-letter jobs).
- [ ] Env additions: `RESEND_API_KEY`, `OWNER_NOTIFICATION_EMAIL` (schema + examples + D3/D4 defaults).
- [ ] Tests: adapter contract test with mocked `fetch` (success, 429 retry, 500 → DLQ); suppression-check unit tests; use-case test asserting enqueue payload.
- [ ] Commit: `feat(email): Resend transport, owner + inquirer notifications, durable suppression`.

### Task 2.3 — Real deletion flow (F5)
- [ ] Redesign per the endpoint's own design: `POST /api/v1/privacy/deletion-request` **without** token issues a verification email (Resend) containing a link `GET /privacy/verify?token=<HMAC token>`; only the emailed link performs deletion (`DELETE_ALL_DATA`) or export prep. Rate-limit the issue step (existing `del_req:` bucket), keep uniform responses.
- [ ] `DataDeletionRequestForm.tsx`: submit without token → render "check your email" state (never a receipt for an unverified request); `/privacy/verify` page (new, `noIndex`) calls the endpoint with the token and renders the true receipt with `recordsPurged`.
- [ ] Add `EXPORT_DATA` real behavior: enqueue a job that emails the requester's records from the repository (or, if none, a no-records notice).
- [ ] Tests: request → (mocked) verification email contains valid token; verify endpoint purges via repository spy; uniform responses for invalid tokens; suppression honored.
- [ ] Commit: `feat(privacy): verified deletion & export flow via emailed tokens (GDPR Art. 17/CCPA)`.

### Task 2.4 — Production logging (F4)
- [ ] `logger.ts:73`: delete the early return. Production writes structured JSON to stdout (collected by Docker). Keep stack-trace suppression in production (already line 66) and the `scrubContext` redaction.
- [ ] Extend `SENSITIVE_KEYS` with `email`, `clientName`, `companyName`, `fax`, `preferredTimes` — PII must not reach logs even scrubbed-context paths; add a test asserting redaction.
- [ ] Commit: `fix(observability): enable structured production logging with PII redaction`.

### Task 2.5 — Booking loop closure (F16)
- [ ] Implement Calendly webhook receiver at `POST /api/v1/webhooks/calendly` using the existing `verifyWebhookSignature` pattern (Calendly uses a signed header — `Calendly-Webhook-Signature`, t/v1 format compatible with `webhook-verifier.ts` as-is). New env `CALENDLY_WEBHOOK_SECRET`.
- [ ] On `invitee.created`: log audit event + email the owner ("consultation booked", invitee name/email/time) via Task 2.2 transport. Persist a `booking_events` row (migration) so bookings are durable.
- [ ] Restore the `calendly.event_scheduled` postMessage listener in `ConsultationClient.tsx` (origin-checked against `https://calendly.com`) to route visitors to `/consultation/thank-you?type=booked` — the pre-582faeb behavior — with an origin check (F7-pattern lesson).
- [ ] Tests: signature verification vectors; invitee.created → owner-notification enqueued; listener origin rejection.
- [ ] Commit: `feat(booking): Calendly webhook ingestion and post-booking thank-you routing`.

### Task 2.6 — Flags: enforce or delete (F14, F15)
- [ ] Enforce `MAINTENANCE_MODE`: middleware returns a 503 styled page for page routes (except `/api/health`) when enabled. Delete `ENABLE_AI_TRIAGE` (no feature exists) and either enforce `ENABLE_STRICT_RATE_LIMITING` (tighten intake bucket when true) or delete it — deleting is the default per YAGNI.
- [ ] Remove `/api/ready` flag exposure (done in 1.4) so flags are not reconnaissance material.
- [ ] Commit: `refactor(config): enforce maintenance mode, delete speculative flags`.

### Task 2.7 — Dead-code removal (F15)
- [ ] Delete: `VSLPlayer` (component + module.css + its test) **unless** owner wants the video feature — default delete; `BackupRestoreService`; `guards.ts` unused exports (`verifyJsonContentType`, `validateSafeRedirect`, `isValidE164Phone`, `createSessionToken`, `verifySessionToken`, `verifyResourceAccess`); `ArchitecturalSkeleton` if the census confirms zero importers.
- [ ] Keep `SupabaseInquiryRepository` (becomes live in 2.1) and `in-memory` (dev adapter).
- [ ] Update README's pattern list where it references deleted mechanics.
- [ ] Commit: `refactor: delete speculative modules (Deletion Test)`.

**Phase 2 acceptance:** E2E test (puppeteer or supertest-style): submit inquiry → row exists in Supabase → owner email mocked-received; restart-process simulation (new container instance) → inquiry still present; deletion request → emailed token → purge verified; `npm test` green; `deploy:verify` extended with DB + email probes (Phase 4 does the extension — interim manual check).

---

## Phase 3 — Completeness: nothing missing on the public surface

**Outcome:** every link, anchor, sitemap entry, legal claim, and accessibility contract is true.

### Task 3.1 — Anchor & id integrity (F19)
- [ ] Resolve the duplicate: give `BrandDirectionSection` `id="brand-direction"` only and `DilemmaSection` `id="dilemma"` (checking `content/navigation.ts` and CommandMenu for the intended target); delete the second `id="disciplines"`.
- [ ] Add missing targets: `track-1`/`track-2` ids to the qualification track cards (CommandMenu scroll targets) or remove the CommandMenu entries; add `id="refund-policy"` to the Terms refund section or remove the nav link.
- [ ] Re-run the link/anchor audit script (this plan's audit) → zero broken.
- [ ] Commit: `fix(nav): deduplicate section ids, restore command palette anchors`.

### Task 3.2 — Sitemap & indexing truth (F20)
- [ ] Add `/` to `sitemap.ts`; remove `/consultation` (noIndex) and audit `/f/[slug]` noindex status for consistency; confirm `NEXT_PUBLIC_SITE_URL` = production domain (D4).
- [ ] hreflang: current alternates point every locale at the same English URL — either drop `locales` down to `x-default` only (honest) or implement real localization (owner decision; default: drop).
- [ ] Commit: `fix(seo): truthful sitemap and hreflang alternates`.

### Task 3.3 — Analytics decision (F18)
- [ ] If D5 = GA4: add `NEXT_PUBLIC_GA_MEASUREMENT_ID` to `env.ts` + `.env.production.example`; verify consent-gating (already correct) end-to-end. If D5 = drop: delete `AnalyticsProvider` GA branch + `analytics.service` dataLayer push, keep the consent banner (it still governs nothing non-essential → reduce copy to essential-only truth).
- [ ] Commit: `feat(analytics): wire GA4 behind consent` or `refactor(analytics): remove dormant GA pipeline`.

### Task 3.4 — Content truth (F17, D6, D7)
- [ ] Replace named-brand dossiers in `consultation-copy.ts` with owner-attested versions or unnamed composite dossiers ("A luxury e-commerce brand, $700K+ annual revenue…"); same review for `src/content/caseStudies.ts` and `/work` pages.
- [ ] Fill the legal identity block in `legal.ts` (`operatingEntity` → real registered entity, add registered address + jurisdiction + contact email + effective date; replace the DPO protocol-reference placeholder with a real contact route).
- [ ] Extend `src/infrastructure/__tests__/uxAndLegalCompliance.test.tsx` with an anti-fabrication test: no `[OWNER`, no placeholder protocol refs, legal content contains an entity name + jurisdiction.
- [ ] Commit: `content: owner-verified claims and legal identity (per ADR-0003 truth discipline)`.

### Task 3.5 — Accessibility pass (F21)
- [ ] Add `:focus-visible` styles to the global reset covering all interactive elements (audit the 6 `outline: none` declarations first — none may remain without a replacement).
- [ ] Wire `aria-describedby` between each input and its error node + `aria-live="polite"` on the shared error region in `QualificationForm` and `ConsultationClient` (role=alert exists ×4 — keep).
- [ ] Verify dialog semantics: Escape already handled in Modal/CommandMenu/BookingModal; add focus-trap verification test for `SwipeableSheet`.
- [ ] Contrast is already AA-body everywhere measured (10.82/8.10/7.82/7.47) — no palette change required; document the measurement in the test file comment.
- [ ] Commit: `fix(a11y): focus visibility, error announcements, sheet focus trap`.

### Task 3.6 — Residual surface
- [ ] `dev/foundation`: confirm the production branch renders `notFound()` (line 102 currently gates rendering — make it explicit) and add `noIndex` metadata regardless of environment.
- [ ] Add `loading.tsx` at the root (imperceptible, ground-colored) — App Router completeness.
- [ ] Reconcile `DESIGN.md`/README with reality: the Birch physics footer and Alexandre Rochet scroll showcase documented in `DESIGN.md` §5 do not exist in the code (footer physics removed in `f7a4c5b`, no showcase component present) — either restore the features or annotate the docs as aspirational with a spec pointer. Default: annotate (no silent spec-code drift).
- [ ] Commit: `chore(app): harden dev playground route, add root loading state, reconcile design docs`.

**Phase 3 acceptance:** link audit zero-broken; axe-core run (add `@axe-core/puppeteer` dev-dep, script in `scripts/`) reports zero serious/critical violations on `/`, `/consultation`, `/contact`, `/privacy`; legal-content test green.

---

## Phase 4 — Operations: monitored, backed up, continuously verified

- [ ] **Task 4.1 — CI additions** (F22): extend `ci.yml` with `npm audit --omit=dev --audit-level=high` (fail build) and `gitleaks/gitleaks-action` (pinned to SHA). Keep existing pinned-action hygiene.
- [ ] **Task 4.2 — Error tracking & uptime** (D8): wire Sentry (`@sentry/nextjs`, no-SDK convention does not extend to observability — ADR-0004 records the exception) with `error.tsx`/`global-error.tsx` capture; register `/api/health` + `/` in the chosen uptime monitor; alert destination = owner email.
- [ ] **Task 4.3 — Backups**: enable Supabase scheduled backups (dashboard) + weekly `pg_dump` via GitHub Action to a **private** artifact/storage location; document restore drill in `docs/operations/recovery.md` and actually run one restore into a scratch project.
- [ ] **Task 4.4 — Extend `scripts/verify-deploy-readiness.mjs`**: security-header assertions (CSP exact strings, HSTS, XFO), `next` version ≥ 15.5.29 gate, required-env presence probe (`HEALTH_TOKEN`, `RESEND_API_KEY`, `OWNER_NOTIFICATION_EMAIL`, `CALENDLY_WEBHOOK_SECRET`, production `DATABASE_URL`), sitemap/robots reachability, noindex/sitemap consistency (F20 regression guard).
- [ ] **Task 4.5 — Deploy runbook** (`docs/operations/deployment.md` update): single-instance Docker VPS + Caddy TLS (D2), env matrix, migrate-then-deploy order, rollback = previous image + `db:rollback`, smoke test = `/api/health` + one test inquiry.
- [ ] **Task 4.6 — CSP phase 2**: nonce-based `script-src 'nonce-…' 'strict-dynamic'` via middleware, removing `'unsafe-inline'`; validate GA + JSON-LD still execute; measure with `scripts/measure-lighthouse.mjs`.
- [ ] Commit cadence: one commit per task, conventional messages.

**Phase 4 acceptance:** a deliberate bad deploy (missing env) is caught by `deploy:verify`; CI red on injected fake secret (gitleaks test); a restored backup passes row-count parity on `inquiries`.

---

## Phase 5 — Launch gate (verification only, no new code)

- [ ] Full pipeline: `typecheck && lint && test && build && deploy:verify` green.
- [ ] Manual pentest-lite checklist executed and recorded in `docs/operations/health.md`: XSS probes against every reflected param (unsubscribe, funnel pages); replay/duplicate idempotency checks; rate-limit behavior from a spoofed-proxy scenario; form-token garbage rejection; webhook signature tampering; enumeration-timing uniformity.
- [ ] Business-true checklist: submit a real inquiry end-to-end on staging → owner receives email within 60s; book a real Calendly slot on staging → owner notified; deletion request → verified purge.
- [ ] Owner sign-off against `docs/owner-input/brandmania-decisions-required.md` residual items.

---

## Sequencing & Dependencies

```
Phase 0 ──► Phase 1 ──► Phase 2 ──► Phase 3 ──► Phase 4 ──► Phase 5
(1 day)     (2–3 days)   (4–5 days)   (2–3 days)   (2 days)     (1 day)
```
- Phase 0 strictly first (privatization before any push).
- Phase 1 before Phase 2 (patched base; zod 4 before new code uses zod).
- Task 2.4 (logging) before Task 2.1's adapter-selection log line; 2.2 before 2.3 and 2.5 (they consume the transport).
- Phase 3 is parallelizable with 2.5–2.7 if staffing allows, but its legal-content task (3.4) blocks Phase 5.
- D2 (hosting) must be decided before Task 4.5; D3 before 2.2; D4 before 2.5 + 3.2; D5 before 3.3; D6/D7 before 3.4.

## Risk Register (top items)

1. **zod 3→4 migration regressions** — mitigation: the 236-test suite + typecheck gate; migrate schema files first, run suite between each.
2. **Resend deliverability** (new domain sending) — mitigation: SPF/DKIM setup in runbook; owner-notification is a duplicate of durable persistence, never the only record.
3. **In-memory primitives under real traffic on the VPS** — acceptable at launch volumes (< 60/min per IP enforced); upgrade path documented (Postgres-backed limiter) in ADR-0004.
4. **Calendly webhook secret management** — rotation documented; endpoint fails closed on missing secret (pattern proven by the payment webhook).
5. **Owner decision stalls (D6/D7)** — default actions (composite dossiers; no default for D7 — launch blocks) are explicit so the plan never silently fabricates.
