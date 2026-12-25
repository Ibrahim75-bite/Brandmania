# ADR-0004: Launch Hardening Decisions

**Status:** Accepted (2026-12-07)

**Related:** ADR-0002 (intake defense), ADR-0003 (anti-fabrication schema)

## Context

The production-launch audit identified tracked private artifacts, a placeholder secret in Docker Compose, vulnerable dependencies, a fail-open form token, reflected HTML injection, and incomplete persistence and notifications. The owner authorized engineering waves L1 through L5, including branch pushes and merges after verification.

## Decisions

| ID | Decision | Rationale | Status |
|---|---|---|---|
| D1 | Retain history; repository is private | Preserve collaboration history; credential-pattern and private-env history scans returned zero matches on 2026-12-07. Anonymous GitHub metadata returned 404; repository visibility is owner-confirmed. | Decided |
| D2 | Single Node.js Docker standalone server behind Caddy | In-memory queue, rate limiting, and idempotency require a single application instance. | Default |
| D3 | Resend HTTP adapter using fetch | Avoid a provider SDK and enforce email suppression at dispatch. | Default |
| D4 | Production origin is https://brandmania.co; www.brandmania.co redirects to the apex | Owner supplied the production domain for metadata, allowed hosts, runtime origins, and deployment. | Decided |
| D5 | Analytics requires an owner-supplied container/measurement ID | Owner supplied GTM container `GTM-TH7GCXRD` (hosting GA4 `G-2FB0GENJEG`, consent-gated via `AnalyticsProvider` and routed first-party via `/_analytics`); configured in Vercel production via `NEXT_PUBLIC_GTM_ID`. | Decided |
| D6 | Consultation dossiers default to unnamed composites | Client claims require written attestation and consent under ADR-0003. | Default; awaiting H4 |
| D7 | Legal identity requires owner-supplied registered name, address, jurisdiction, and contact | Engineering cannot attest legal facts. | Awaiting H4; launch blocker |
| D8 | Sentry and external uptime monitoring | Sentry project `ibrahim-badreldin/brandmania` (`@sentry/nextjs`) wired with errors, tracing, logs, replay, source maps, and two active Sentry Uptime Monitors (`11390013` on `/api/ready` and `11390021` on `/`, 5-minute interval, 10s timeout, alert after 3 consecutive failures). | Decided |
| D9 | Turnstile deferred until keys and measured need exist | Retain the existing intake defenses without fabricating integration credentials. | Deferred |
| D10 | Remove the unused payment webhook | No payment feature exists; reviewed route-handler inventory prevents accidental additions. | Decided and implemented (L2 / Phase 1, Task 1.7) |
| D11 | Readiness reports subsystem status only | Prevent disclosure without adding a new management credential. | Decided and implemented (L2 / Phase 1, Task 1.6) |
| D12 | Retain exact requested dependency pins and override vulnerable transitive PostCSS | Next 15.5.29 pins PostCSS 8.4.31. Verified 8.5.23 clears the production audit without changing the requested Next version; legacy brace-expansion patched to 1.1.21. | Decided and implemented (L2); full and production audits: zero residual advisories |

## Consequences

No history rewrite or credential rotation is performed by these waves. Tracked dumps are removed only from the index and remain on disk. Production runs behind a loopback-only application port. Repository engineering can proceed while content/legal attestation and observability credentials remain explicit launch dependencies.
