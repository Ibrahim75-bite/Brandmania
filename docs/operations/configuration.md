# Configuration management

The runtime contract is defined in `src/infrastructure/config/env.ts`. Production startup validates independent signing secrets, public origins, complete service configuration, and access to the configured inquiry and booking repositories. Configured adapters throw on failures; they never switch to memory after an error. No provider SDK is used.

`next build` works without service credentials. Supply runtime values when starting the built server. Public `NEXT_PUBLIC_*` values must also be present at build time to embed the intended public links. The example file uses `https://brandmania.co`; all secrets and owner details remain placeholders.

| Variable | Purpose | Default / production requirement |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment | `development`; use `production` when deployed |
| `PORT` | Node listening port | `3000` |
| `APP_URL` | Trusted origin for emailed links and CSRF | Production: `https://brandmania.co`, origin only |
| `NEXT_PUBLIC_SITE_URL` | Canonical public site origin | Production: `https://brandmania.co`, origin only; supplied at build |
| `NEXT_PUBLIC_BOOKING_URL` | Calendly calendar URL | Default consultation calendar; verify ownership before launch; supplied at build |
| `API_SECRET_KEY` | Form-token signing | Independent high-entropy secret of at least 32 characters required in production |
| `UNSUBSCRIBE_SECRET` | RFC 8058 unsubscribe signing | Independent high-entropy secret of at least 32 characters required in production |
| `PRIVACY_VERIFICATION_SECRET` | Scoped privacy action signing | Third independent high-entropy secret of at least 32 characters required in production; links expire after 24 hours |
| `SUPABASE_URL` | Server-side PostgREST origin | Required in production with service role key |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged server-side database credential | Required in production; never expose as `NEXT_PUBLIC_*` |
| `RESEND_API_KEY` | Server-side email transport | Required in production; no log fallback on configured failure |
| `EMAIL_FROM_ADDRESS` | Address on a Resend verified sending domain | Required with Resend; deploy only after DNS/domain verification |
| `OWNER_NOTIFICATION_EMAIL` | Owner destination for inquiry and booking notifications | Required with Resend; owner supplies actual address |
| `DATABASE_URL` | `psql` migration connection | Required by migration CLI, unused by the REST adapter. Use a direct or session-mode connection; no Prisma URL options. Runtime dev default is a local pooling fixture used by the existing pool configuration module |
| `CALENDLY_WEBHOOK_SECRET` | Subscription signing key | Missing secret fails webhook requests with 500; configure before enabling subscription |
| `TRUST_PROXY` | Trust forwarded request context from the deployment proxy | Set `true` only behind the trusted proxy |
| `ALLOW_LOCAL_ORIGIN` | Explicit local production preview | `false`; `true` requires **both** application/site origins to be loopback hosts |
| `LOG_LEVEL` | Minimum structured diagnostic level | `info`; accepts `debug`, `info`, `warn`, `error`; audit writes always retained |
| `RATE_LIMIT_MAX_REQUESTS` | Default in-memory requests per window | `60` |
| `RATE_LIMIT_WINDOW_MS` | Default rate-limit window | `60000` |
| `CACHE_DEFAULT_TTL_MS` | In-memory cache lifetime | `300000` |
| `VERCEL` | Platform indicator for request context | Optional, platform-provided; not the selected single-server target |

For a local production preview, set `ALLOW_LOCAL_ORIGIN=true` and both origins to the same loopback server, such as `http://localhost:3999`. Independent production signing secrets remain required. Unconfigured preview adapters may use memory and log-only email. The flag cannot waive production services on a public domain. Partial Supabase or email configuration always fails, including in development and preview.

## Migrations and privileges

Run `npm run db:migrate` with `DATABASE_URL` supplied through the environment and `psql` on PATH. The runner excludes rollback files, sorts forward migrations ascending, takes a database advisory lock, and applies the entire batch with `ON_ERROR_STOP` in one transaction. A private `brandmania_migrations.applied` ledger skips completed files and rejects checksum drift. The connection URL is supplied through `PGDATABASE`, never command arguments or diagnostics. Missing configuration exits 1, missing `psql` exits 2, and SQL/provider errors exit 1 with withheld provider diagnostics.

`npm run db:rollback` is destructive: it reverses **all recorded migrations** in descending order (booking events, suppressions, then production hardening), in one transaction. The first two rollbacks drop their tables; production hardening removes its RPCs, indexes and policies while preserving inquiry/audit/job/idempotency tables and RLS. Review and back up the target first. It removes ledger entries only when their rollback succeeds. Reapplying forward migrations recreates the dropped schema, not erased data. Existing databases that applied SQL outside this runner require an operator to reconcile migration history; never fabricate applied history without checking the schema and data.

The migrations explicitly enable RLS, revoke `PUBLIC`, `anon` and `authenticated` access, and grant the service role required CRUD privileges. Audit logs receive only SELECT/INSERT. Privileged RPC execution is revoked from PUBLIC and client roles. Inquiry IDs accept both existing UUID text and domain `inq_*` IDs. The migration drops the UUID default before converting the column to text. Private storage policies are dropped and recreated with valid PostgreSQL syntax.

## Delivery and privacy behavior

Owner notifications and inquirer confirmations are separate jobs with stable provider idempotency keys. Commercial sends await a SHA-256-only durable suppression lookup; verification and requested exports are transactional correspondence and bypass commercial suppression. REST requests abort after one second; email provider requests abort after at most 2.5 seconds. Each handler also starts a 4.5-second send deadline, so a slow lookup cannot start or continue a provider send beyond the default five-second queue timeout. Very large exports may exceed that deadline and enter the dead-letter queue rather than sending after timeout. Failures retry and then enter the existing in-memory dead-letter queue.

The queue, rate limiting, and intake idempotency remain process-local under the single-instance deployment decision. Inquiry email jobs are not a durable outbox. Calendly rows specifically persist PENDING/NOTIFIED state, and boot replays pending notifications after a crash. Provider idempotency protects retries after a send succeeds but its status update fails; Resend's idempotency retention is 24 hours, so a recovery outside that window can repeat an owner notification. Operators must monitor the queue and pending booking rows. This is not a multi-instance queue.

Subscribe only to supported `invitee.created` and `invitee.canceled` callbacks at `/api/v1/webhooks/calendly`. Each delivery requires a timestamped raw-byte HMAC with a 300-second clock tolerance. The durable unique `event_id` is SHA-256 of the canonical `event + ':' + payload.uri`; the hash also forms the provider idempotency key. Erasure clears booking URI, address, name, scheduled time and raw payload, retaining a non-PII deduplication tombstone so provider retries cannot reintroduce erased PII for that event. New distinct bookings can still create new records.

Privacy links require an explicit confirmation button. They never execute on GET or mount. Verification pages use noindex, no-store and no-referrer. Erasure removes matching inquiries and booking PII; retained suppression hashes and deduplication tombstones are disclosed. Exports paginate all held inquiry and booking fields, including database-only inquiry fields. Email exports are ordinary requested correspondence; no application-level encryption is claimed. Deletion can partially complete before an adapter failure; the response gives no success receipt and the user can retry. Global analytics erasure is not implemented; users manage optional analytics consent on each device.

The exact RFC 8058 POST endpoint is exempt from browser Origin/Referer checks because mail providers omit them. Its HMAC token remains mandatory before suppression. Inquiry and privacy requests retain CSRF protection. Every unsubscribe response awaits persistence; storage failures return a generic retryable failure.

Structured production logs retain generic diagnostics and inquiry IDs while redacting sensitive context recursively, including arrays and audit actors. Production error stacks and untrusted provider error text are omitted. Do not put user data or credentials in diagnostic free text, reverse-proxy access logs, URLs in analytics, or screenshots. Configure the reverse proxy to omit privacy query strings from access logs.

## Verification limits

Repository tests use mocked HTTP contracts and an isolated real PostgreSQL probe. Hosted Supabase migrations, live PostgREST permissions, Resend domain configuration and actual inbox delivery still need owner-provided infrastructure. No live credentials, legal identities, or delivery success are implied by the example. H4/H5 and subsequent launch work remain deferred to their owning waves.
