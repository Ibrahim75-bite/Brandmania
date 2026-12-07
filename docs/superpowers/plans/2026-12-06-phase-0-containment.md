# Phase 0 — Containment Execution Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop the public exposure and remove the committed "production" secret before any new code is written or pushed.

**Architecture:** No application code changes. Repository visibility, git index, and container-configuration work only; every step is reversible. Creates the decision log (ADR-0004) that later phases append to.

**Tech Stack:** git, GitHub repository settings, Docker Compose.

**Spec:** `docs/superpowers/plans/2026-12-04-brandmania-production-launch-master-plan.md` → "Phase 0 — Containment" (findings F1, F8).

## Global Constraints

- Nothing in this phase pushes, force-pushes, or rewrites history unless the owner explicitly chooses a history purge (Task 0.1, step 5).
- Never print, paste, or commit a secret value. Every verification command below prints only status codes, counts, and file names.
- Untrack the root dumps — do **not** delete them from disk.
- **Gate before Phase 1:** every task checked and the Acceptance block at the end passes.
- **Verified facts this plan relies on** (2026-12-04 audit): `.env` was never committed; all 17 commits are free of credential-like strings; the only Supabase-host URL in history is the placeholder in `.env.production.example`.

---

### Task 0.1: Make the repository private (owner action)

**Files:** none — GitHub UI only.

**Interfaces:** Produces: a private `Ibrahim75-bite/Brandmania` (the `ibrahim75-bite/brandmania` spelling in `AGENTS.md` is the same repository; GitHub URLs are case-insensitive).

- [ ] **Step 1: Change visibility**

Owner: GitHub → `Ibrahim75-bite/Brandmania` → **Settings → General → Danger Zone → Change visibility → Private** → confirm.

- [ ] **Step 2: Verify anonymously (expect `404`, was `200` at audit time)**

Run (GitHub's raw CDN can lag; retry for up to 10 minutes):

```bash
for p in package.json src/middleware.ts codebase_src.md; do
  printf "%-22s " "$p"
  curl -s -o /dev/null -w "%{http_code}\n" --max-time 20 "https://raw.githubusercontent.com/Ibrahim75-bite/Brandmania/main/$p"
done
```

Expected: `404` on all three lines. **If any line still prints `200`, stop — do not push anything.**

- [ ] **Step 3: Turn on GitHub's security surfaces**

Settings → **Code security** (left sidebar): enable **Dependency graph**, **Dependabot alerts**, **Dependabot security updates** (free on private repos). Enable **Secret scanning** and **Push protection** if the account's plan allows it on private repositories; otherwise the gitleaks step in Phase 4 (Task 4.1) is the control.

- [ ] **Step 4: Check for forks**

On the repository page read the **Forks** counter. A fork of a formerly public repo stays public and cannot be recalled; if the count is not zero, record it in ADR-0004 (Task 0.2) so the owner can decide whether to pursue takedowns.

- [ ] **Step 5 (optional, owner decision, destructive): purge the dumps from history**

Only if the owner wants the artifacts gone from history too (e.g. because of forks or clones). Requires `git filter-repo`, a force-push, and re-cloning by every collaborator:

```bash
git filter-repo --invert-paths --path-regex '^(brandmania_code|codebase_src|project_context|sections_and_styles|production_grade_website_foundation_plan)[.]md$|^brandmania-brand-assets[.]zip$|^New Text Document[.]txt$'
```

Default: **skip** — a private repository with clean credential history does not need a rewrite.

---

### Task 0.2: Untrack private artifacts, ignore every env file, open ADR-0004

**Files:**
- Modify: `.gitignore`
- Untrack (keep on disk): `brandmania_code.md`, `codebase_src.md`, `project_context.md`, `sections_and_styles.md`, `brandmania-brand-assets.zip`, `New Text Document.txt`, `production_grade_website_foundation_plan.md`
- Create: `docs/adr/0004-launch-hardening-decisions.md`

**Interfaces:** Produces: ADR-0004 — the decision log that Phase 1–4 tasks append to (D1…D11).

- [ ] **Step 1: Untrack the seven artifacts**

```bash
git rm --cached brandmania_code.md codebase_src.md project_context.md sections_and_styles.md brandmania-brand-assets.zip "New Text Document.txt" production_grade_website_foundation_plan.md
```

Expected: seven `rm '…'` lines; the files remain on disk (`ls codebase_src.md` still succeeds).

- [ ] **Step 2: Extend `.gitignore`**

Append:

```gitignore
# private artifacts (AI context dumps, brand source archive, internal plans)
/brandmania_code.md
/codebase_src.md
/project_context.md
/sections_and_styles.md
/brandmania-brand-assets.zip
/New Text Document.txt
/production_grade_website_foundation_plan.md

# every env file except the shared examples and the test fixture
.env.*
!.env.example
!.env.production.example
!.env.test
```

- [ ] **Step 3: Verify the ignore rules resolve as intended**

```bash
git check-ignore -v codebase_src.md .env.production
git ls-files | grep -E "^\.env"
```

Expected: `check-ignore` names the new rules; `ls-files` lists exactly `.env.example`, `.env.production.example`, `.env.test` (still tracked — negations win).

- [ ] **Step 4: Create ADR-0004**

Write `docs/adr/0004-launch-hardening-decisions.md`:

```markdown
# ADR-0004: Launch Hardening Decisions

**Status:** Accepted (2026-12-06) · **Related:** ADR-0002 (intake defense), ADR-0003 (anti-fabrication schema)
**Source audit:** docs/superpowers/plans/2026-12-04-brandmania-production-launch-master-plan.md (findings F1–F24)

## Context

The 2026-12-04 audit found the repository public with proprietary artifacts tracked, a committed
placeholder secret in docker-compose.yml, vulnerable production dependencies, a fail-open form
token, a reflected XSS, and an intake pipeline that never persisted or notified anyone.

## Decisions

| # | Decision | Rationale | Status |
|---|---|---|---|
| D1 | Repository is private; history is retained (no rewrite) | 17 commits verified credential-free; rewriting is destructive and unnecessary once private | Decided |
| D2 | Hosting: single Node.js server (Docker standalone) behind Caddy | Keeps the in-memory rate-limiter, idempotency store and job queue correct; no per-instance state loss | Default, owner may override |
| D3 | Email: Resend HTTP API via a plain fetch adapter | Matches the zero-SDK convention; sending domain needs SPF/DKIM/DMARC | Default, owner may override |
| D4 | Production domain | Feeds APP_URL, NEXT_PUBLIC_SITE_URL, ALLOWED_HOSTS | **Owner input required** |
| D5 | Analytics | GA4 only if a measurement ID is supplied; otherwise the dormant pipeline is removed | **Owner input required** |
| D6 | Consultation dossiers become unnamed composites unless the owner attests each claim with written client consent | ADR-0003 truth discipline; named third-party brands with outcome figures are a legal risk | Default: composites |
| D7 | Legal entity block (registered name, address, jurisdiction, contact) | Required for a lawful privacy notice and commercial email footer | **Owner input required — launch blocker** |
| D8 | Observability: Sentry error tracking + external uptime monitor | Nothing alerts on failure today | Default |
| D9 | Bot protection: Cloudflare Turnstile on both inquiry forms | The form token and time-lock are bypassable by any client that fetches a page first; deferred until the owner creates site keys and post-launch bot pressure justifies it | Deferred — revisit post-launch |
| D10 | Payment webhook removed until a payment feature exists | Dead, unauthenticated-by-design surface for a feature that does not exist | Decided (Phase 1) |
| D11 | Readiness payload minimized instead of token-gated | Removes the disclosure without adding a secret to manage | Decided (Phase 1) |

Later phases append new rows and flip "Default" to "Decided" when the owner confirms.
```

- [ ] **Step 5: Commit (on a phase branch)**

```bash
git switch -c hardening/phase-0-containment
git add .gitignore docs/adr/0004-launch-hardening-decisions.md
git commit -m "chore(repo): stop tracking private context dumps and ignore all env files"
```

Expected: one commit; `git status --short` is empty except the untracked master plan, which gets its own commit:

```bash
git add docs/superpowers/plans/
git commit -m "docs(plans): add production launch master plan and phase execution plans"
```

---

### Task 0.3: Remove the committed secret from `docker-compose.yml`

**Files:**
- Modify: `docker-compose.yml` (replace whole file)

**Interfaces:** Consumes: `.env.production` (git-ignored, created from `.env.production.example` — the full variable list is fixed in Phase 2, Task 2.9). Produces: a compose file with no secret literals and no public port.

- [ ] **Step 1: Replace `docker-compose.yml`**

```yaml
services:
  app:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: brandmania-app
    restart: unless-stopped
    env_file:
      - .env.production
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOSTNAME=0.0.0.0
      - TRUST_PROXY=true
      - LOG_LEVEL=info
      - RATE_LIMIT_MAX_REQUESTS=60
      - RATE_LIMIT_WINDOW_MS=60000
      - CACHE_DEFAULT_TTL_MS=300000
    ports:
      - '127.0.0.1:3000:3000'
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://127.0.0.1:3000/api/health"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
```

What changed and why: secrets now come only from the git-ignored `env_file`; `TRUST_PROXY=true` because Caddy is the only public entry point (Caddy discards client-supplied `X-Forwarded-For`, so the header the app reads is trustworthy); the port binds to loopback so the container is unreachable without the reverse proxy.

- [ ] **Step 2: Verify**

```bash
grep -nE "SECRET|KEY|PASSWORD|TOKEN" docker-compose.yml
```

Expected: no output. If Docker is installed locally and a local `.env.production` exists, also confirm the file parses without printing resolved values:

```bash
cp -n .env.production.example .env.production   # only if .env.production does not exist yet
docker compose --env-file .env.production config -q && echo "compose config OK"
```

- [ ] **Step 3: Commit**

```bash
git add docker-compose.yml
git commit -m "fix(deploy): source production secrets from env_file and bind app port to loopback"
```

---

### Task 0.4: Re-prove the history is clean after the changes

**Files:** none.

- [ ] **Step 1: Credential-pattern scan over all history (expect no output)**

```bash
git log --all --oneline -G"BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[bp]-[0-9A-Za-z-]{10,}|sk-(live|proj)-[A-Za-z0-9_-]{16,}|sb_secret_[A-Za-z0-9_-]{10,}|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9[.]eyJ"
```

- [ ] **Step 2: No env file was ever committed (expect no output)**

```bash
git log --all --oneline -- .env .env.local .env.production ".env*.local"
```

- [ ] **Step 3: Only the three intended env files are tracked**

```bash
git ls-files | grep -E "^\.env"
```

Expected: `.env.example`, `.env.production.example`, `.env.test`.

Any non-empty result in steps 1–2 means a real credential is in history: stop and rotate that credential before continuing.

---

### Task 0.5: Tag the baseline and push (only after Task 0.1 step 2 returned 404)

**Files:** none.

- [ ] **Step 1: Tag the pre-program baseline**

```bash
git tag -a pre-launch-hardening 45152bf -m "Baseline before the production-launch hardening program"
```

- [ ] **Step 2: Push branch, main and tags**

```bash
git push origin main --follow-tags
git push -u origin hardening/phase-0-containment
```

Expected: push succeeds. Open a PR for `hardening/phase-0-containment` → `main` so CI runs (`ci.yml` runs lint, typecheck, test, build).

---

## Acceptance (Phase 0 gate)

Run and record the results in the PR description:

| Check | Command | Expected |
|---|---|---|
| Repository private | Task 0.1 step 2 | `404`, `404`, `404` |
| Dumps untracked, still on disk | `git ls-files codebase_src.md` / `ls codebase_src.md` | empty / file listed |
| Env files ignored | Task 0.2 step 3 | three tracked files only |
| No secret literals in compose | Task 0.3 step 2 | no output |
| History clean | Task 0.4 | no output |
| Suite still green | `npm test` | 236 passed |
