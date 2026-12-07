# Execution ledger — Engineering waves L1–L5

Binding request: the owner's L1–L5 engineering checklist. Supporting plans: the six 2026-12-04/06 production launch documents in this directory.

## State

- Workspace: isolated launch-hardening worktree; original checkout and untracked plans preserved.
- Baseline: 45152bf; annotated tag pre-launch-hardening created.
- Reconciliation: 80d9f23 merges origin/main (48ec4ad, bc12d58, bae957f), retaining the three shared env fixtures.
- Baseline test: 27 files, 236 tests passed.
- History scan: zero credential-pattern matching commits; zero private-env matching commits.
- L1: complete; 80d9f23 reconciles main; 0a02395 contains artifacts/compose/ADR/plans. Both commits and baseline tag pushed; origin/main fast-forwarded to 0a02395. Independent review approved. Fresh typecheck, lint, 236 tests and deploy:verify passed. Production build passed with ephemeral generated secrets; build without secrets fails at the pre-existing import-time assertion, scheduled for L2.11.
- L2: complete; commits 35bdb50, 160166e, ee7a134 implement exact dependency pins, domain wiring, HTTP security and runtime boot enforcement. Independent review approved; parent reran typecheck/lint/306 tests/build/deploy:verify/production audit/comment scan successfully. Runtime and Chromium probes passed; parent browser confirmed headers, minimal health/readiness, escaped XSS, loaded fonts and hydrated contact form.
- L3–L5: pending; preflight briefs prepared and reviewed separately from implementation.

## Execution decisions

- The current owner request authorizes the listed pushes and merges; it supersedes the older plan's blanket no-push constraint. No force push, history rewrite, or live deployment is authorized.
- D1 and D4 use the owner's decided values; do not wait for new confirmation.
- New production source must contain zero comments, overriding commented examples in the plans.
- Request caps must bound bytes while streaming, rather than loading an unbounded body before checking its size.
- Later nonce CSP work must preserve anti-enumeration HTML behavior and Next.js hydration; browser and runtime checks are required.
- Review found sample-code defects: existing PostgreSQL policies use invalid IF NOT EXISTS syntax; UUID storage does not match inq_ identifiers; privacy must use a separate expiring action-bound token rather than permanent unsubscribe credentials. Correct these in L3 while preserving the stated behavior.
- Suppression must be read and written asynchronously through its durable store, with failures propagated; privacy verification/export is transactional correspondence and must remain available to opted-out addresses.
- Calendly must require timestamped signatures and durable event deduplication. Privacy execution requires explicit human confirmation, never automatic deletion on page load.
- H4/H5 values remain outside the engineering scope; never manufacture legal facts, analytics IDs, or DSNs.
- Ruling: preserve persisted entity timestamps/status and paginate privacy lookups — a REST response cap or reconstruction through create() must not omit records or reset retention dates. Cost if wrong: adapter integration rework.
- Ruling: include booking PII in verified privacy deletion/export and retain only non-PII replay protection — adding booking storage must not undermine the existing rights workflow. Cost if wrong: booking retention policy rework.
- Ruling: record pending booking notification state and replay unfinished dispatch after restart — durable deduplication must not permanently suppress an email lost from the memory queue. Cost if wrong: a small additional booking state field and retry path.
- Ruling: remove or adjust production console stripping when enabling structured logging — the compiler currently removes info/audit writes even after the logger early return is deleted. Cost if wrong: production bundle logging volume needs retuning.

## Shared interfaces to verify in order

| Producer | Consumer | Integration constraint |
|---|---|---|
| L2 environment enforcement | L3 persistence/email configuration | Build without secrets; validate at runtime; select memory only when unconfigured outside production. |
| L2 route inventory | L3 Calendly route | Expand the reviewed inventory deliberately. |
| L2 unsubscribe | L3 suppression store | Verify tokens before persistence; await durable mutations. |
| L2 request cap | L3 privacy flow | Retain bounded reads and anti-enumeration across both steps. |
| L3 email handlers | L3 privacy/booking | Dispatch real jobs with suppression and safe retries. |
| L2 CSP | L5 nonce CSP | One effective CSP per response; request and response nonce agree. |
| L4 sitemap | L5 preflight | No noindex route in sitemap; validate against rendered routes. |

## Verification

Each wave requires typecheck, lint, tests, build, deploy:verify, and a source comment scan. Failed checks must be fixed or reported with evidence before merging.

2026-12-07 L1: anonymous repository metadata and raw package.json returned 404. Credential-pattern history scan and private-env history scan returned no matching commits. All seven untracked artifacts remain on disk. Exactly three shared environment fixtures remain tracked. Baseline tag object verified against 45152bf. Source scan: 220 files, zero comment violations. Existing build requires generated process-only secrets until L2; no credentials were written to files.

2026-12-07 preflight: PostgreSQL validation with isolated PGlite 0.6.2 reproduced SQLSTATE 42601 near NOT in the existing migration's storage policy syntax. psql and Supabase CLI absent; Docker executable installed but daemon unavailable. No hosted service environment credentials present. GitHub API metadata/check status requests returned 404 even with credential-helper authentication; git pushes succeeded. Hosted CI status has not been verified.

2026-12-07 L2: exact next/eslint-config-next 15.5.29, critters 0.0.25, zod 4.6.7, happy-dom 21.0.4 and vitest 5.1.2 installed. Scoped compatible PostCSS/brace-expansion overrides clear transitive findings. 37 files/306 tests pass; production and full audits zero. Source comments: 224 files/zero. Secret-free build passes. Six invalid runtime configurations exit nonzero; valid runtime keys/origins boot and signed form cookies verify. Full probe details retained in local L2 report; no hosted deployment/CI success claimed.
