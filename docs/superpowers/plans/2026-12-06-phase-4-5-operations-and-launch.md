# Phase 4–5 — Operations and Launch Gate Execution Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The pipeline catches vulnerabilities and secrets before merge, failures page a human, backups restore, deploys are one documented command — and the launch itself is a checklist with recorded evidence, not a feeling.

**Architecture:** CI additions, a Caddy reverse-proxy config, Sentry via `@sentry/nextjs` (the one deliberate exception to the zero-SDK convention, recorded in ADR-0004), scheduled Supabase backups, an extended `verify-deploy-readiness.mjs`, and a nonce-based CSP as the final hardening step.

**Tech Stack:** GitHub Actions (existing pinned-action style), Caddy 2, Sentry, Supabase scheduled backups, gitleaks.

**Spec:** `docs/superpowers/plans/2026-12-04-brandmania-production-launch-master-plan.md` → "Phase 4 — Operations" and "Phase 5 — Launch gate" (findings F22–F23).

## Global Constraints

- **Prerequisites:** Phase 3 merged; D2 (hosting), D8 (observability vendors) decided; a VPS with Docker and a DNS A-record for D4 exist.
- **Branch:** `git switch -c feat/phase-4-operations` from updated `main`.
- Every code task: `npm run typecheck && npm run lint && npm test` green, one conventional commit.

---

## Phase 4 tasks

### Task 4.1: CI vulnerability and secret gates

**Files:**
- Modify: `.github/workflows/ci.yml` (append two steps to the `validate` job, after "Verify Production Next.js Build")

- [ ] **Step 1:** Append:

```yaml
      - name: Audit Production Dependencies
        run: npm audit --omit=dev --audit-level=high

      - name: Scan for Secrets
        uses: gitleaks/gitleaks-action@<resolve-current-commit-SHA>
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

Resolve the SHA before committing — never trust a version tag without a pin, and never paste a SHA from memory:

```bash
git ls-remote https://github.com/gitleaks/gitleaks-action.git refs/tags/v2 | cut -f1
```

Pin the resolved SHA with the tag as a comment, exactly like `ci.yml` pins `actions/checkout`.

- [ ] **Step 2: Prove both directions.** Open a throwaway PR containing a file with `ghp_` + 36 filler characters → expect the gitleaks step to fail; remove it → expect green. Confirm the audit step is green post-Phase 1 (it must fail if someone reintroduces a vulnerable `next`).
- [ ] **Step 3:** Commit — `ci: fail the build on production dependency advisories and detected secrets`.

### Task 4.2: Error tracking and uptime (D8)

**Files:**
- Modify: `package.json` (`@sentry/nextjs`), `src/instrumentation.ts`, `src/app/global-error.tsx`, `src/app/error.tsx`, `.env.production.example` (Sentry DSN rows)

- [ ] **Step 1:** `npm install @sentry/nextjs --save-exact`; initialize in `src/instrumentation.ts` (Node runtime branch only, after the boot probe) and in a new `instrumentation-client.ts` per the Sentry Next.js manual-setup guide; capture in `global-error.tsx` / `error.tsx` via `Sentry.captureException`.
- [ ] **Step 2:** Confirm the logger no-op removal (Phase 2) means uncaught route errors reach both Sentry and stdout; verify with a temporary throwing test route, then delete it.
- [ ] **Step 3:** Register `https://<domain>/api/health` and `https://<domain>/` in the D8 uptime monitor; alert destination = `OWNER_NOTIFICATION_EMAIL`. Record the monitor IDs in `docs/operations/health.md`.
- [ ] **Step 4:** Commit — `feat(observability): Sentry capture and uptime monitors (D8)`.

### Task 4.3: Backups and a rehearsed restore

**Files:**
- Create: `.github/workflows/backup.yml`
- Modify: `docs/operations/recovery.md` (restore-drill record section)

- [ ] **Step 1:** Enable Supabase scheduled backups (Dashboard → Database → Backups; weekly on free tier) and record the schedule in `docs/operations/health.md`.
- [ ] **Step 2:** Add the weekly `pg_dump` workflow (cron Sunday 03:00 UTC):

```yaml
name: Scheduled Database Backup
on:
  schedule:
    - cron: '0 3 * * 0'
  workflow_dispatch: {}

jobs:
  dump:
    runs-on: ubuntu-latest
    steps:
      - name: Dump and encrypt
        env:
          DATABASE_URL: ${{ secrets.BACKUP_DATABASE_URL }}
          BACKUP_PASSPHRASE: ${{ secrets.BACKUP_PASSPHRASE }}
        run: |
          pg_dump --no-owner --no-privileges "$DATABASE_URL" > dump.sql
          gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase "$BACKUP_PASSPHRASE" -o dump.sql.gpg dump.sql
          rm dump.sql
      - name: Upload artifact (7-day retention)
        uses: actions/upload-artifact@<resolve-current-commit-SHA> # resolve like Task 4.1: git ls-remote https://github.com/actions/upload-artifact.git refs/tags/v4
        with:
          name: brandmania-db-backup
          path: dump.sql.gpg
          retention-days: 7
```

Store `BACKUP_DATABASE_URL` (read-only role) and `BACKUP_PASSPHRASE` as repository secrets — never in env files. Verify `actions/upload-artifact`'s current SHA before committing (pin exactly like `ci.yml` does).
- [ ] **Step 3: Run the restore drill for real.** Restore the encrypted dump into a scratch Supabase project, run the row-count parity check against production (`psql "$DATABASE_URL" -t -c "select 'inquiries', count(*) from inquiries union all select 'booking_events', count(*) from booking_events;"` on both), and record the drill (date, counts, duration) in `docs/operations/recovery.md`. A backup that has never been restored is a hypothesis, not a backup.
- [ ] **Step 4:** Commit — `ops: scheduled encrypted database backups with a rehearsed restore drill`.

### Task 4.4: Extend the deploy-readiness verification

**Files:**
- Modify: `scripts/verify-deploy-readiness.mjs` (read the file first; add these checks alongside its existing ones)

New checks to add:

1. **Dependency gate:** `next` version from `package.json` ≥ `15.5.29` (exact compare, fail otherwise).
2. **Security headers on a running target:** when `VERIFY_BASE_URL` is set, GET `/` and assert `content-security-policy` contains `object-src 'none'` and does not contain `unsafe-eval`; `strict-transport-security` contains `preload`; `x-frame-options` is `DENY`; `cross-origin-resource-policy` is `same-origin`.
3. **Required env presence** (names only, never values): `API_SECRET_KEY`, `UNSUBSCRIBE_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, `OWNER_NOTIFICATION_EMAIL`, `CALENDLY_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL`, `APP_URL`.
4. **Sitemap/noindex consistency:** fetch `/sitemap.xml`, assert `/consultation` is absent and `/` is present (Phase 3 regression guard).
5. **Health liveness:** GET `/api/health` → 200 and `data.status === 'healthy'`; GET `/api/ready` → 200 and `data.status === 'ready'` **and** the serialized body contains neither `heapUsedMb` nor `featureFlags` (Phase 1 regression guard).
6. **Anti-XSS probe:** GET `/api/v1/communications/unsubscribe?email=%3Cimg%20src%3Dx%3E&token=bad` with `Accept: text/html` → body contains `&lt;img` and not `<img src=x` (Phase 1 regression guard).

- [ ] Run `npm run deploy:verify` against the staging server → all checks green. Commit — `ops(deploy): verify headers, env contract, sitemap truth and XSS fix before release`.

### Task 4.5: Production deploy runbook (D2)

**Files:**
- Modify: `docs/operations/deployment.md` (replace with the concrete runbook)

Contents to write (owner fills the domain/host values from D2/D4):

1. **Caddyfile** — one Caddy on the VPS terminating TLS, proxying to the loopback-bound container (matches Phase 0's `127.0.0.1:3000` binding):

```caddyfile
brandmania.example {
    reverse_proxy 127.0.0.1:3000
    header {
        Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"
    }
}
```

Caddy discards client-supplied `X-Forwarded-For` and sets its own (verified against the Caddy reverse-proxy docs, 2026-12-06), which is what makes the app's `TRUST_PROXY=true` IP extraction trustworthy.
2. **Deploy order:** `git pull` → `npm ci` → `npm run db:migrate` → `npm run build` → `docker compose up -d --build` → `npm run deploy:verify` against the live URL.
3. **Rollback:** previous image tag + `npm run db:rollback` **only** if the failed deploy included a migration; otherwise image-only rollback.
4. **Smoke test:** `/api/health` 200 + one real inquiry reaching the owner inbox.
5. **Secret rotation procedure:** generate new `openssl rand -hex 32` values, update `.env.production`, `docker compose up -d`, and note that rotating `UNSUBSCRIBE_SECRET` invalidates outstanding unsubscribe/privacy links (acceptable; emails are re-issuable).

- [ ] Commit — `docs(ops): concrete single-server deploy and rollback runbook`.

### Task 4.6: CSP phase 2 — nonce-based script policy

**Files:**
- Modify: `src/middleware.ts` (generate a per-request nonce, set it on the CSP header and expose it to documents), `next.config.ts` (remove `'unsafe-inline'` from `script-src`), any inline `<script>` in `layout.tsx` / `AnalyticsProvider.tsx` (consume the nonce)

- [ ] **Step 1:** Middleware: generate `nonce = crypto.randomUUID()`-derived base64 per request; set `Content-Security-Policy` with `script-src 'self' 'nonce-<nonce>' 'strict-dynamic' https://www.googletagmanager.com`; propagate via the `x-nonce` request header so `layout.tsx` reads it for its JSON-LD/inline scripts. Keep the static `next.config.ts` CSP for the static-header baseline but let middleware's header win (it is applied per-request).
- [ ] **Step 2:** Verify in the browser: no CSP violations on `/`, `/consultation`, `/contact`; GA still fires when consented; JSON-LD blocks execute (check "view source" + console). `next build` + full gate.
- [ ] **Step 3:** Update the Phase 1 `security-headers.test.ts` contract to assert the *middleware* output (unit-test the header builder as a pure function) instead of asserting `'unsafe-inline'`.
- [ ] **Step 4:** Commit — `fix(security): nonce-based script CSP with strict-dynamic`.

---

## Phase 5 — Launch gate (verification only)

### Task 5.1: Full pipeline and pentest-lite pass

- [ ] `npm run typecheck && npm run lint && npm test && npm run build && npm run deploy:verify` — green on `main`.
- [ ] Execute the adversarial checklist **against the production URL** and record results in `docs/operations/health.md`:

| Probe | Method | Expected |
|---|---|---|
| Reflected XSS sweep | inject `<img src=x onerror=alert(1)>` into every reflected parameter (unsubscribe `email`, funnel query params) | escaped or absent everywhere |
| CSRF | POST `/api/v1/inquiries` with no Origin and with a foreign Origin | 403 both |
| Form-token bypass | garbage cookie + valid-looking payload | 400 `INVALID_FORM_TOKEN` |
| Idempotent replay | same Idempotency-Key twice | one record, second response marked replay |
| Rate limit | 70 rapid submissions from one IP | 429 with `Retry-After` |
| Webhook tampering | flipped byte in a signed Calendly payload | 401 |
| Enumeration timing | valid vs unknown email on privacy/unsubscribe endpoints | uniform responses, ≥150 ms floor |
| Internal disclosure | GET `/api/ready`, `/api/health` | statuses only |
| Secret scan | `gitleaks detect --source .` locally | clean |

### Task 5.2: Business-true checklist

- [ ] Real inquiry on production → owner email ≤ 60 s → Supabase row → inquirer confirmation.
- [ ] Real Calendly booking → owner notification → `/consultation/thank-you?type=booked` routing.
- [ ] Deletion request → emailed link → purge → receipt with `recordsPurged ≥ 1`.
- [ ] Backup from the previous Sunday restores into scratch with row parity (re-verified, not assumed from Phase 4).

### Task 5.3: Owner sign-off

- [ ] Walk `docs/owner-input/brandmania-decisions-required.md` residual items; confirm D1–D8 are all "Decided" in ADR-0004; record the launch date and sign-off in `docs/operations/health.md`.

---

## Acceptance (launch)

A launch is declared only when: all Phase 0–4 acceptance tables are green, Task 5.1–5.3 evidence is recorded, and CI is green on the release commit. The site is then — by the standard this program set out with — an actual website: leads persist and are read by a human, the owner is notified of every inquiry and booking, privacy rights execute for real, nothing exploitable is reachable, and nothing published is unverified.
