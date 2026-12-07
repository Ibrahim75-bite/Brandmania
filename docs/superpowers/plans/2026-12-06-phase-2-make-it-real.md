# Phase 2 — Make It Real Execution Plan (persistence, email, deletion, logging, booking)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A submitted Strategic Qualification Inquiry survives restarts in Postgres, reaches the owner's inbox within a minute, is confirmed to the inquirer, can really be deleted or exported via an emailed verification link, and Calendly bookings notify the owner — with production logs to prove all of it.

**Architecture:** The container gains env-selected adapters at three existing seams (`IInquiryRepository`, `IEmailSender`, and a new `EmailSuppressionPort`); job handlers move into a testable `handlers.ts` module; two new migrations follow the RLS/service-role pattern of `20261102000001_production_hardening.sql`; the deletion flow becomes a two-step email-verified protocol.

**Tech Stack:** Supabase Postgres (REST, zero SDK), Resend HTTP API (zero SDK), Next.js route handlers, the existing in-memory job queue (correct on the single-instance D2 target).

**Spec:** `docs/superpowers/plans/2026-12-04-brandmania-production-launch-master-plan.md` → "Phase 2 — Make it real" (findings F2–F5, F13, F15, F16). Master-plan task map: 2.1 → Tasks 2.1–2.2, 2.2 → Tasks 2.3–2.4, 2.3 → Task 2.6, 2.4 → Task 2.5, 2.5 → Task 2.7, 2.6 → Task 2.8, 2.7 → Task 2.9; Tasks 2.10–2.11 are new (migrate.js and adapter-silent-failure defects found while writing this plan).

## Global Constraints

- **Prerequisite:** Phase 1 gate passed (branch `hardening/phase-1-security` merged; `next@15.5.29`, zod 4).
- **Branch:** `git switch -c feat/phase-2-make-it-real` from updated `main`.
- Every task: `npm run typecheck && npm run lint && npm test` green, then one conventional commit.
- **Zero SDK:** Supabase and Resend are called with plain `fetch`. No `@supabase/supabase-js`, no `resend` package.
- **No silent degradation:** when a production adapter is configured but a call fails, the error surfaces (job → DLQ, boot probe → process exit). The one legitimate fallback is *not configured* → dev adapters.
- Secrets only in env; `.env.production.example` may contain placeholders only.
- Owner prerequisites for Tasks 2.2/2.6/2.9: a Supabase project, a Resend account with a verified sending domain (SPF/DKIM/DMARC), and decisions D2–D7 recorded in ADR-0004.

---

### Task 2.1: Replace the fake migration runner with a real one

**Files:**
- Modify: `scripts/migrate.js` (replace whole file), `package.json` (`db:migrate` / `db:rollback` scripts unchanged)

**Interfaces:** Produces: `node scripts/migrate.js up|down` executing SQL against `DATABASE_URL` via `psql` with `ON_ERROR_STOP=1`; exits non-zero on failure.

**Why first:** the current runner reads the SQL file and prints `Migration applied successfully` without ever connecting (`scripts/migrate.js:20-24`) — the hardening migration has never actually been applied anywhere, and the tooling lies about it. Nothing in this phase may build on a migration whose application cannot be proven.

- [ ] **Step 1: Replace the file**

```js
/**
 * Brandmania Database Migration Runner — executes SQL against DATABASE_URL.
 * Standards #24 (Database Migrations) & #25 (Rollback Strategies)
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const action = process.argv[2] || 'up';
const migrationsDir = path.resolve(__dirname, '../supabase/migrations');
const files = {
  up: path.join(migrationsDir, '20261102000001_production_hardening.sql'),
  down: path.join(migrationsDir, '20261102000001_production_hardening_rollback.sql'),
};

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[db] DATABASE_URL is required. Set it in .env / .env.production first.');
  process.exit(1);
}

if (!files[action] || !fs.existsSync(files[action])) {
  console.error(`[db] ${action} migration not found: ${files[action]}`);
  process.exit(1);
}

function runWithPsql() {
  execFileSync('psql', [databaseUrl, '--set', 'ON_ERROR_STOP=1', '--file', files[action]], {
    stdio: 'inherit',
  });
  console.log(`[db] ${action === 'up' ? 'Migration' : 'Rollback'} applied: ${path.basename(files[action])}`);
}

try {
  runWithPsql();
} catch (err) {
  if (err.code === 'ENOENT') {
    console.error('[db] psql is not installed or not on PATH.');
    console.error('[db] Apply the migration manually, then re-run this command to verify:');
    console.error(`[db]   file: ${files[action]}`);
    console.error('[db]   Supabase Dashboard → SQL Editor → paste the file contents → Run.');
    process.exit(2);
  }
  console.error(`[db] ${action} FAILED (exit ${err.status}). No partial state is committed beyond the failing statement.`);
  process.exit(1);
}
```

- [ ] **Step 2: Verify honestly, both directions**

With `DATABASE_URL` pointed at the Supabase project (owner provides):

```bash
set -a; source .env.production; set +a   # never echo the file
npm run db:migrate     # expect: real psql output, "[db] Migration applied"
npm run db:migrate     # re-run: must succeed again (file is idempotent: IF NOT EXISTS / DROP IF EXISTS / CREATE OR REPLACE)
npm run db:rollback && npm run db:migrate   # round-trip, ending applied
```

Then prove the tables exist (read-only check):

```bash
psql "$DATABASE_URL" -t -c "select table_name from information_schema.tables where table_schema='public' order by 1;"
```

Expected: `audit_logs`, `dead_letter_jobs`, `idempotency_records`, `inquiries`.

- [ ] **Step 3: Commit**

```bash
git add scripts/migrate.js
git commit -m "fix(db): execute migrations against DATABASE_URL instead of printing success"
```

---

### Task 2.2: Harden and wire the Supabase inquiry repository

**Files:**
- Create: `tests/unit/infrastructure/repository-contract.test.ts`
- Modify: `src/infrastructure/persistence/supabase-inquiry.repository.ts` (constructor + error behavior + `purgeExpired`)
- Modify: `src/infrastructure/config/env.ts` (add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, both optional)
- Modify: `src/infrastructure/container.ts:24,43`
- Modify: `src/instrumentation.ts` (boot probe)
- Modify: `.env.production.example` (SUPABASE rows — full-file rewrite lands in Task 2.9; edit rows now)

**Interfaces:** Consumes: `IInquiryRepository` (unchanged). Produces: container property `inquiryRepository` selected by env; `SupabaseInquiryRepository` that **throws** on storage failure when configured (no silent Map fallback in production; the in-memory fallback remains for the not-configured dev case).

**Defects being fixed (verified in the current adapter):** `save()` swallows failures into `fallbackStore` (`supabase-inquiry.repository.ts:78-81`) — a production write failure would be invisible and the data lost on restart; `purgeExpired()` ignores Supabase entirely (`:222-234`).

- [ ] **Step 1: Write the contract test (one fixture, both adapters)**

```ts
import { describe, it, expect } from 'vitest';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';
import { SupabaseInquiryRepository } from '@/infrastructure/persistence/supabase-inquiry.repository';
import { Inquiry } from '@/domain/entities/inquiry.entity';
import { Email } from '@/domain/value-objects/email.vo';
import { CompanyTier } from '@/domain/value-objects/company-tier.vo';
import { BudgetRange } from '@/domain/value-objects/budget-range.vo';
import { ServiceCategory } from '@/domain/value-objects/service-category.vo';

function makeInquiry(id: string, email: string): Inquiry {
  return Inquiry.create({
    id,
    clientName: 'Julian Sterling',
    companyName: 'Sterling Private Wealth',
    email: new Email(email),
    companyTier: new CompanyTier('GLOBAL_ENTERPRISE'),
    budgetRange: new BudgetRange('TIER_250K_500K'),
    services: [new ServiceCategory('BRAND_DIRECTION')],
    message: 'Comprehensive margin recovery and perception diagnostic.',
  });
}

const repoFactories: [string, () => InMemoryInquiryRepository | SupabaseInquiryRepository][] = [
  ['InMemoryInquiryRepository', () => new InMemoryInquiryRepository()],
  ['SupabaseInquiryRepository (unconfigured → local fallback)', () => new SupabaseInquiryRepository()],
];

describe.each(repoFactories)('%s contract', (_name, makeRepo) => {
  it('save → findById → findByEmail → count → delete round-trips', async () => {
    const repo = makeRepo();
    const inquiry = makeInquiry('inq_contract_1', 'julian@sterling.com');
    await repo.save(inquiry);

    const found = await repo.findById('inq_contract_1');
    expect(found?.clientName).toBe('Julian Sterling');

    const byEmail = await repo.findByEmail(new Email('JULIAN@sterling.com'));
    expect(byEmail).toHaveLength(1);

    expect(await repo.count()).toBe(1);

    expect(await repo.delete('inq_contract_1')).toBe(true);
    expect(await repo.count()).toBe(0);
  });
});

describe('SupabaseInquiryRepository failure semantics', () => {
  it('throws instead of silently falling back when configured and unreachable', async () => {
    const repo = new SupabaseInquiryRepository('https://example.supabase.co', 'service-role-key-placeholder');
    await expect(repo.save(makeInquiry('inq_fail_1', 'x@y.com'))).rejects.toThrow(/Supabase save inquiry failed/i);
  });
});
```

(The configured-failure case runs against `example.supabase.co`, which cannot serve the REST route — this is a deterministic network failure, no mocking needed. If the suite must run fully offline, replace the host with `https://127.0.0.1:1`.)

- [ ] **Step 2: Run to verify the failure-semantics test fails**

```bash
npx vitest run tests/unit/infrastructure/repository-contract.test.ts
```

Expected: round-trips pass; the configured-failure test FAILS (today it resolves silently).

- [ ] **Step 3: Harden the adapter**

In `SupabaseInquiryRepository`:

- Constructor: keep `(supabaseUrl?, supabaseKey?)`; add `private readonly configured: boolean` = both present.
- `save()`: when `configured`, remove the `catch → fallbackStore` swallow — let the thrown error propagate (keep the `throw new Error('Supabase save inquiry failed with status ' + res.status)` for non-ok responses). When not configured, keep the local fallback.
- `purgeExpired(retentionDays)`: when configured, perform `DELETE` with `created_at=lt.<ISO cutoff>` (same header pattern as `delete()`) and return the deleted count from the `content-range`/Prefer header if present, else 0; keep the Map path for the unconfigured case.
- Every other method: when `configured` and the fetch throws or returns non-ok for a **read**, log via `console.error('[supabase-repository] …')` **once per call site** and rethrow for writes; for reads, rethrow as well (readiness probing relies on real errors).

- [ ] **Step 4: Add the env entries and select the adapter**

`env.ts` — add to the schema:

```ts
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
```

`container.ts` — replace the fixed `inquiryRepository` assignment:

```ts
    this.inquiryRepository =
      env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
        ? new SupabaseInquiryRepository(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
        : new InMemoryInquiryRepository();
```

(import `SupabaseInquiryRepository`; the class field type becomes the interface type `IInquiryRepository`.)

`.env.production.example` — replace the three Supabase lines with:

```
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=replace_with_service_role_key_supabase_dashboard_settings_api
```

(the anon key and `NEXT_PUBLIC_SUPABASE_*` rows are deleted — RLS blocks anon; the app is the service role.)

- [ ] **Step 5: Boot probe in `src/instrumentation.ts`**

Extend `register()`:

```ts
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { env, assertProductionSecret } = await import('./infrastructure/config/env');
  assertProductionSecret();

  if (process.env.NODE_ENV === 'production' && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    const { container } = await import('./infrastructure/container');
    await container.inquiryRepository.count(); // throws → server refuses to start on an unreachable database
  }
}
```

- [ ] **Step 6: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests .env.production.example
git commit -m "feat(persistence): select Supabase repository by env and surface storage failures"
```

---

### Task 2.3: Resend email adapter + real notification handler

**Files:**
- Create: `src/infrastructure/email/log-email.adapter.ts`
- Create: `src/infrastructure/email/resend-email.adapter.ts`
- Create: `src/infrastructure/jobs/handlers.ts`
- Create: `tests/unit/infrastructure/email-adapters.test.ts`
- Create: `tests/unit/infrastructure/notification-handler.test.ts`
- Modify: `src/infrastructure/config/env.ts` (add `RESEND_API_KEY`, `OWNER_NOTIFICATION_EMAIL`, `EMAIL_FROM_ADDRESS`)
- Modify: `src/infrastructure/container.ts:50-55`
- Modify: `src/infrastructure/logging/logger.ts:3-14` (extend `SENSITIVE_KEYS` — folded in here to touch the file once)

**Interfaces:**
- Consumes: `IEmailSender.send(EmailMessage)` (exists), `buildExecutiveEmail` (exists, currently zero call sites).
- Produces: `createLogEmailAdapter(): IEmailSender`; `createResendEmailAdapter(apiKey: string): IEmailSender`; `registerInquiryNotificationHandler(queue, deps: { emailSender, repository, ownerEmail, fromAddress, logger, clock })` — registers `SEND_INQUIRY_NOTIFICATION` and `SEND_INQUIRY_CONFIRMATION` handlers; both are unit-testable without the container singleton.

**Handler contract (both jobs, per inquiry):**
- Owner notification: subject `New Strategic Qualification Inquiry — <Reference Dossier ID>`; text body with client name, company, tier, budget, disciplines, message, received-at; recipient `OWNER_NOTIFICATION_EMAIL`.
- Inquirer confirmation: recipient = inquirer; sent **only if** `!isEmailSuppressed(email)`; body confirms receipt, states the Reference Dossier ID and the estimated review window, and includes the RFC 8058 unsubscribe footer produced by `buildExecutiveEmail`.
- Any handler failure throws → the existing queue retries with backoff, then dead-letters (`memory-job-queue.ts:121-155`).

- [ ] **Step 1: Write the failing tests**

`tests/unit/infrastructure/email-adapters.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createLogEmailAdapter } from '@/infrastructure/email/log-email.adapter';
import { createResendEmailAdapter } from '@/infrastructure/email/resend-email.adapter';

const message = {
  to: 'owner@brandmania.com',
  subject: 'New Strategic Qualification Inquiry — inq_1',
  bodyText: 'Client: Julian Sterling',
};

describe('LogEmailAdapter', () => {
  it('resolves success without any network call', async () => {
    const result = await createLogEmailAdapter().send(message);
    expect(result.success).toBe(true);
    expect(result.messageId).toMatch(/^log_/);
  });
});

describe('ResendEmailAdapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('POSTs to the Resend API with the authorization header and payload', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ id: 're_123' }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await createResendEmailAdapter('re_test_key').send(message);

    expect(result).toEqual({ success: true, messageId: 're_123' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer re_test_key');
    expect(JSON.parse(init.body)).toMatchObject({
      from: 'BRANDMANIA <notifications@brandmania.com>',
      to: [message.to],
      subject: message.subject,
      text: message.bodyText,
    });
  });

  it('throws on a non-ok response so the job retries and eventually dead-letters', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"message":"quota"}', { status: 429 })));
    await expect(createResendEmailAdapter('re_test_key').send(message)).rejects.toThrow(/Resend send failed with status 429/);
  });
});
```

`tests/unit/infrastructure/notification-handler.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { InMemoryJobQueue } from '@/infrastructure/jobs/memory-job-queue';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';
import { registerInquiryNotificationHandler } from '@/infrastructure/jobs/handlers';
import { suppressEmail, emailSuppressionSet } from '@/infrastructure/email/email-templates';
import { Inquiry } from '@/domain/entities/inquiry.entity';
import { Email } from '@/domain/value-objects/email.vo';
import { CompanyTier } from '@/domain/value-objects/company-tier.vo';
import { BudgetRange } from '@/domain/value-objects/budget-range.vo';
import { ServiceCategory } from '@/domain/value-objects/service-category.vo';

function makeInquiry(): Inquiry {
  return Inquiry.create({
    id: 'inq_notify_1',
    clientName: 'Julian Sterling',
    companyName: 'Sterling Private Wealth',
    email: new Email('julian@sterling.com'),
    companyTier: new CompanyTier('GLOBAL_ENTERPRISE'),
    budgetRange: new BudgetRange('TIER_250K_500K'),
    services: [new ServiceCategory('BRAND_DIRECTION')],
    message: 'Comprehensive margin recovery diagnostic.',
  });
}

describe('inquiry notification handlers', () => {
  it('sends the owner notification and the inquirer confirmation', async () => {
    const sent: { to: string; subject: string }[] = [];
    const emailSender = { send: vi.fn(async (m: any) => { sent.push(m); return { success: true, messageId: 't' }; }) };
    const repository = new InMemoryInquiryRepository();
    await repository.save(makeInquiry());

    const queue = new InMemoryJobQueue();
    registerInquiryNotificationHandler(queue, {
      emailSender,
      repository,
      ownerEmail: 'owner@brandmania.com',
      fromAddress: 'notifications@brandmania.com',
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), audit: vi.fn() },
      clock: { now: () => new Date('2026-12-06T00:00:00Z'), timestamp: () => 1_764_956_400_000 },
    });

    await queue.enqueue('SEND_INQUIRY_NOTIFICATION', {
      inquiryId: 'inq_notify_1',
      recipientEmail: 'julian@sterling.com',
      clientName: 'Julian Sterling',
    }, 'notify_inq_notify_1');
    await queue.drain();

    expect(sent.map((s) => s.to).sort()).toEqual(['julian@sterling.com', 'owner@brandmania.com']);
    const owner = sent.find((s) => s.to === 'owner@brandmania.com')!;
    expect(owner.subject).toContain('inq_notify_1');
    expect(sent.every((s) => s.subject.length > 0)).toBe(true);
  });

  it('skips the inquirer confirmation for a suppressed address but still notifies the owner', async () => {
    const sent: { to: string }[] = [];
    const emailSender = { send: vi.fn(async (m: any) => { sent.push(m); return { success: true, messageId: 't' }; }) };
    const repository = new InMemoryInquiryRepository();
    await repository.save(makeInquiry());
    suppressEmail('julian@sterling.com');

    const queue = new InMemoryJobQueue();
    registerInquiryNotificationHandler(queue, {
      emailSender, repository, ownerEmail: 'owner@brandmania.com', fromAddress: 'notifications@brandmania.com',
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), audit: vi.fn() },
      clock: { now: () => new Date(), timestamp: () => Date.now() },
    });

    await queue.enqueue('SEND_INQUIRY_NOTIFICATION', {
      inquiryId: 'inq_notify_1', recipientEmail: 'julian@sterling.com', clientName: 'Julian Sterling',
    }, 'notify_suppressed_1');
    await queue.drain();

    expect(sent.map((s) => s.to)).toEqual(['owner@brandmania.com']);
    emailSuppressionSet.clear();
  });

  it('dead-letters after repeated failures without losing the record', async () => {
    const emailSender = { send: vi.fn(async () => { throw new Error('smtp down'); }) };
    const repository = new InMemoryInquiryRepository();
    await repository.save(makeInquiry());

    const queue = new InMemoryJobQueue({ maxAttempts: 2, initialDelayMs: 1, backoffFactor: 1, jobTimeoutMs: 1000 });
    registerInquiryNotificationHandler(queue, {
      emailSender, repository, ownerEmail: 'owner@brandmania.com', fromAddress: 'notifications@brandmania.com',
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), audit: vi.fn() },
      clock: { now: () => new Date(), timestamp: () => Date.now() },
    });

    await queue.enqueue('SEND_INQUIRY_NOTIFICATION', {
      inquiryId: 'inq_notify_1', recipientEmail: 'julian@sterling.com', clientName: 'Julian Sterling',
    }, 'notify_dlq_1');
    await queue.drain();

    expect(queue.getDeadLetterJobs()).toHaveLength(1);
    expect(await repository.count()).toBe(1);
  });
});
```

- [ ] **Step 2: Run to verify they fail**

```bash
npx vitest run tests/unit/infrastructure/email-adapters.test.ts tests/unit/infrastructure/notification-handler.test.ts
```

Expected: FAIL — the modules do not exist.

- [ ] **Step 3: Create the adapters**

`src/infrastructure/email/log-email.adapter.ts`:

```ts
import { IEmailSender, EmailMessage } from '../../application/ports/email.port';

export function createLogEmailAdapter(): IEmailSender {
  return {
    async send(message: EmailMessage) {
      console.log('[email:log] would send', JSON.stringify({ to: message.to, subject: message.subject }));
      return { success: true, messageId: `log_${Date.now()}` };
    },
  };
}
```

`src/infrastructure/email/resend-email.adapter.ts`:

```ts
import { IEmailSender, EmailMessage } from '../../application/ports/email.port';
import { buildExecutiveEmail } from './email-templates';

export interface ResendAdapterConfig {
  apiKey: string;
  fromAddress: string;
  fromLabel?: string;
}

export function createResendEmailAdapter(config: ResendAdapterConfig): IEmailSender {
  return {
    async send(message: EmailMessage) {
      // buildExecutiveEmail attaches the RFC 8058 List-Unsubscribe headers and footer
      // required for lawful commercial email.
      const prepared = buildExecutiveEmail({
        to: message.to,
        subject: message.subject,
        bodyText: message.bodyText,
        bodyHtml: message.bodyHtml,
      });

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          from: `${config.fromLabel ?? 'BRANDMANIA'} <${config.fromAddress}>`,
          to: [prepared.to],
          subject: prepared.subject,
          text: prepared.text,
          html: prepared.html,
          headers: prepared.headers,
        }),
      });

      if (!res.ok) {
        throw new Error(`Resend send failed with status ${res.status}`);
      }

      const data = (await res.json()) as { id?: string };
      return { success: true, messageId: data.id ?? `resend_${Date.now()}` };
    },
  };
}
```

- [ ] **Step 4: Create `src/infrastructure/jobs/handlers.ts`**

```ts
import { IJobQueue } from '../../application/ports/job-queue.port';
import { IEmailSender } from '../../application/ports/email.port';
import { ILogger } from '../../application/ports/logger.port';
import { IClock } from '../../application/ports/clock.port';
import { IInquiryRepository } from '../../domain/repositories/inquiry.repository.interface';
import { isEmailSuppressed } from '../email/email-templates';

export interface NotificationHandlerDeps {
  emailSender: IEmailSender;
  repository: IInquiryRepository;
  ownerEmail: string;
  fromAddress: string;
  logger: ILogger;
  clock: IClock;
}

interface InquiryNotificationData {
  inquiryId: string;
  recipientEmail: string;
  clientName: string;
}

export function registerInquiryNotificationHandler(queue: IJobQueue, deps: NotificationHandlerDeps): void {
  queue.registerHandler('SEND_INQUIRY_NOTIFICATION', async (job) => {
    const data = job.data as InquiryNotificationData;
    const inquiry = await deps.repository.findById(data.inquiryId);
    if (!inquiry) {
      throw new Error(`Inquiry ${data.inquiryId} not found for notification`);
    }

    const tierLabel = inquiry.companyTier.value.replace(/_/g, ' ').toLowerCase();
    const budgetLabel = inquiry.budgetRange.value.replace(/_/g, ' ').toLowerCase();
    const disciplines = inquiry.services.map((s) => s.code.replace(/_/g, ' ').toLowerCase()).join(', ');

    await deps.emailSender.send({
      to: deps.ownerEmail,
      subject: `New Strategic Qualification Inquiry — ${inquiry.id}`,
      bodyText: [
        `A new Strategic Qualification Inquiry has been received.`,
        ``,
        `Reference Dossier ID: ${inquiry.id}`,
        `Executive: ${inquiry.clientName}`,
        `Company: ${inquiry.companyName}`,
        `Email: ${inquiry.email.value}`,
        `Revenue tier: ${tierLabel}`,
        `Advisory budget: ${budgetLabel}`,
        `Disciplines of interest: ${disciplines}`,
        ``,
        `Message:`,
        inquiry.message,
        ``,
        `Received: ${inquiry.createdAt.toISOString()}`,
      ].join('\n'),
    });

    if (isEmailSuppressed(inquiry.email.value)) {
      deps.logger.info('Inquirer confirmation skipped: address is suppressed', { inquiryId: inquiry.id });
      return;
    }

    await deps.emailSender.send({
      to: inquiry.email.value,
      subject: `We received your inquiry — ${inquiry.id}`,
      bodyText: [
        `Dear ${inquiry.clientName},`,
        ``,
        `Thank you for your Strategic Qualification Inquiry. It has been logged under`,
        `Reference Dossier ID ${inquiry.id} and is being reviewed under non-disclosure.`,
        `Expect a response within ${inquiry.companyTier.isHighTicket() ? '12' : '24'} hours.`,
        ``,
        `— BRANDMANIA, Strategic Brand & Commercial Advisory`,
      ].join('\n'),
    });
  });
}
```

- [ ] **Step 5: Wire the container**

In `container.ts` replace the log-only handler registration (lines 50–55) and add fields:

```ts
    this.emailSender =
      env.RESEND_API_KEY && env.EMAIL_FROM_ADDRESS
        ? createResendEmailAdapter({ apiKey: env.RESEND_API_KEY, fromAddress: env.EMAIL_FROM_ADDRESS })
        : createLogEmailAdapter();

    registerInquiryNotificationHandler(this.jobQueue, {
      emailSender: this.emailSender,
      repository: this.inquiryRepository,
      ownerEmail: env.OWNER_NOTIFICATION_EMAIL ?? 'owner@localhost',
      fromAddress: env.EMAIL_FROM_ADDRESS ?? 'notifications@localhost',
      logger: this.logger,
      clock: this.clock,
    });
```

with env additions:

```ts
  RESEND_API_KEY: z.string().min(1).optional(),
  OWNER_NOTIFICATION_EMAIL: z.string().email().optional(),
  EMAIL_FROM_ADDRESS: z.string().email().optional(),
```

Extend the logger redaction set (`logger.ts` `SENSITIVE_KEYS`) with `'email'`, `'clientname'`, `'companyname'`, `'fax'`, `'preferredtimes'` — the scrubber lowercases keys before the set check (`logger.ts:19-20`), so lowercase entries are correct.

- [ ] **Step 6: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests
git commit -m "feat(email): Resend transport and real inquiry notification handlers"
```

---

### Task 2.4: Durable email suppression

**Files:**
- Create: `supabase/migrations/20261206000001_email_suppressions.sql` + `..._rollback.sql`
- Modify: `scripts/migrate.js:12-13` (register both file pairs)
- Create: `src/infrastructure/email/suppression-store.ts` (+ Supabase implementation in the same module — one small seam, one file)
- Create: `tests/unit/infrastructure/suppression-store.test.ts`
- Modify: `src/infrastructure/container.ts` (select store; pass into the handler deps via `email-templates` indirection below)
- Modify: `src/infrastructure/email/email-templates.ts:49-55`

**Interfaces:** Produces: `EmailSuppressionPort { suppress(email: string): Promise<void>; isSuppressed(email: string): Promise<boolean> }`; `createInMemorySuppressionStore()`; `createSupabaseSuppressionStore(url, key)`. `email-templates.ts` exports `setSuppressionStore(store)` — module-level functions (`suppressEmail`, `isEmailSuppressed`, `emailSuppressionSet`) keep their signatures so existing tests and handlers don't change; the async DB path is used by the two routes (below) while the sync set remains the dev path and a read-through cache.

**Storage shape:** `email_suppressions(email_hash text primary key, created_at timestamptz not null default now())` — SHA-256 of the lowercased address, never the raw address (a stolen table must not be an email list). RLS enabled, all revoked for anon/authenticated, service-role policy — copied verbatim from the pattern in `20261102000001_production_hardening.sql:70-121`.

- [ ] **Step 1: Write the migration pair**

`20261206000001_email_suppressions.sql`:

```sql
-- Durable email suppression (GDPR Art. 21 / CAN-SPAM). Stores SHA-256 of the address only.

CREATE TABLE IF NOT EXISTS public.email_suppressions (
  email_hash text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_suppressions FROM anon, authenticated;

DROP POLICY IF EXISTS "service_role_manage_email_suppressions" ON public.email_suppressions;
CREATE POLICY "service_role_manage_email_suppressions"
  ON public.email_suppressions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_email_suppressions_created_at
  ON public.email_suppressions (created_at);
```

Rollback:

```sql
DROP POLICY IF EXISTS "service_role_manage_email_suppressions" ON public.email_suppressions;
REVOKE ALL ON public.email_suppressions FROM anon, authenticated;
DROP TABLE IF EXISTS public.email_suppressions;
```

- [ ] **Step 2: Extend the test file and run it failing**

`tests/unit/infrastructure/suppression-store.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { createInMemorySuppressionStore } from '@/infrastructure/email/suppression-store';

describe('InMemorySuppressionStore', () => {
  it('normalizes case and whitespace', async () => {
    const store = createInMemorySuppressionStore();
    await store.suppress('  Person@Example.com ');
    expect(await store.isSuppressed('person@example.com')).toBe(true);
    expect(await store.isSuppressed('other@example.com')).toBe(false);
  });

  it('stores only the SHA-256 hash, never the raw address', async () => {
    const store = createInMemorySuppressionStore() as any;
    await store.suppress('person@example.com');
    const entries = JSON.stringify(Array.from(store.entries?.() ?? []));
    expect(entries).not.toContain('person@example.com');
  });
});
```

- [ ] **Step 3: Implement the module**

```ts
import crypto from 'crypto';

export interface EmailSuppressionPort {
  suppress(email: string): Promise<void>;
  isSuppressed(email: string): Promise<boolean>;
}

export function hashEmail(email: string): string {
  return crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex');
}

export function createInMemorySuppressionStore(): EmailSuppressionPort {
  const hashes = new Set<string>();
  return {
    async suppress(email) { hashes.add(hashEmail(email)); },
    async isSuppressed(email) { return hashes.has(hashEmail(email)); },
  };
}

export function createSupabaseSuppressionStore(url: string, key: string): EmailSuppressionPort {
  const headers = { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` };

  return {
    async suppress(email) {
      const res = await fetch(`${url}/rest/v1/email_suppressions`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=ignore-duplicates' },
        body: JSON.stringify({ email_hash: hashEmail(email) }),
      });
      if (!res.ok && res.status !== 409) {
        throw new Error(`Supabase suppress failed with status ${res.status}`);
      }
    },
    async isSuppressed(email) {
      const res = await fetch(
        `${url}/rest/v1/email_suppressions?email_hash=eq.${hashEmail(email)}&select=email_hash`,
        { headers }
      );
      if (!res.ok) {
        throw new Error(`Supabase suppression lookup failed with status ${res.status}`);
      }
      const rows = (await res.json()) as unknown[];
      return rows.length > 0;
    },
  };
}
```

In `email-templates.ts` add the indirection (below the existing `emailSuppressionSet`):

```ts
import { EmailSuppressionPort, createInMemorySuppressionStore } from './suppression-store';

let suppressionStore: EmailSuppressionPort = createInMemorySuppressionStore();

export function setSuppressionStore(store: EmailSuppressionPort): void {
  suppressionStore = store;
}

export function getSuppressionStore(): EmailSuppressionPort {
  return suppressionStore;
}
```

and change `suppressEmail` to also write through (`emailSuppressionSet.add(...)` stays — it is the dev path and the sync cache):

```ts
export function suppressEmail(email: string): void {
  emailSuppressionSet.add(email.toLowerCase().trim());
  void suppressionStore.suppress(email).catch((err) => {
    console.error('[suppression] durable write failed:', err instanceof Error ? err.message : err);
  });
}
```

Container selection (before handler registration):

```ts
    if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
      setSuppressionStore(createSupabaseSuppressionStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY));
    }
```

- [ ] **Step 4: Apply the migration for real**

```bash
npm run db:migrate     # after registering the file pair in scripts/migrate.js
psql "$DATABASE_URL" -t -c "select count(*) from public.email_suppressions;"
```

- [ ] **Step 5: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add supabase scripts src tests
git commit -m "feat(privacy): durable SHA-256 email suppression store behind the existing port"
```

---

### Task 2.5: Production logging with PII redaction

**Files:**
- Modify: `src/infrastructure/logging/logger.ts:73` (delete the early return)
- Create: `tests/unit/infrastructure/logger.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { StructuredLogger } from '@/infrastructure/logging/logger';

describe('StructuredLogger', () => {
  afterEach(() => vi.restoreAllMocks());

  it('writes structured JSON to stdout in production', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const logger = new StructuredLogger('info', 'brandmania-platform');
    logger.info('intake accepted', { inquiryId: 'inq_1' });

    expect(spy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(spy.mock.calls[0][0]);
    expect(payload.level).toBe('info');
    expect(payload.message).toBe('intake accepted');
    expect(payload.context.inquiryId).toBe('inq_1');
  });

  it('redacts PII keys from context in every environment', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const logger = new StructuredLogger('info');
    logger.info('intake received', {
      email: 'julian@sterling.com',
      clientName: 'Julian Sterling',
      fax: '1-800-SPAM',
      inquiryId: 'inq_2',
    });

    const payload = JSON.parse(spy.mock.calls[0][0]);
    expect(payload.context.email).toBe('[REDACTED]');
    expect(payload.context.clientName).toBe('[REDACTED]');
    expect(payload.context.fax).toBe('[REDACTED]');
    expect(payload.context.inquiryId).toBe('inq_2');
  });

  it('omits stack traces in production but keeps name and message', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const logger = new StructuredLogger('error');
    logger.error('intake failed', new Error('boom'), { inquiryId: 'inq_3' });

    const payload = JSON.parse(spy.mock.calls[0][0]);
    expect(payload.error.message).toBe('boom');
    expect(payload.error.stack).toBeUndefined();
    vi.unstubAllEnvs();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/unit/infrastructure/logger.test.ts
```

Expected: FAIL — production writes nothing (`logger.ts:73` early return).

- [ ] **Step 3: Delete line 73** (`if (process.env.NODE_ENV === 'production') return;`) and extend `SENSITIVE_KEYS` (already extended in Task 2.3 — verify all of: `password, token, secret, authorization, api_key, apikey, credit_card, cvv, access_token, refresh_token, email, clientname, companyname, fax, preferredtimes`).

- [ ] **Step 4: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests
git commit -m "fix(observability): enable production logging with extended PII redaction"
```

---

### Task 2.6: Verified deletion and export flow

**Files:**
- Create: `tests/integration/api/privacy-flow.test.ts`
- Modify: `src/app/api/v1/privacy/deletion-request/route.ts` (token becomes optional; two-step protocol)
- Create: `src/app/privacy/verify/page.tsx` (+ a small client component)
- Modify: `src/presentation/components/compliance/DataDeletionRequestForm.tsx:21-53` (no-token path renders "check your inbox")
- Modify: `src/infrastructure/jobs/handlers.ts` (register `SEND_PRIVACY_VERIFICATION` and `SEND_DATA_EXPORT` handlers)
- Modify: `src/infrastructure/container.ts` (register the two handlers)
- Modify: `src/infrastructure/security/vibeShield.ts:78-89` — **no change** (`uniformConfirmationResponse` is correct; the fix is that success receipts are only returned on verified execution)

**Protocol:**
1. `POST /api/v1/privacy/deletion-request` **without** token (rate-limited bucket `del_req:` unchanged) → uniform 200 response `{ success: true, message: 'Check your email…' }` **without** `deletionReceiptId`; enqueue `SEND_PRIVACY_VERIFICATION` with `{ email, requestType }` unless suppressed-check fails silently (never disclose).
2. The emailed link is `GET {APP_URL}/privacy/verify?email=…&token=…&type=…`; the page POSTs `{ email, requestType, token }` to the endpoint.
3. Endpoint **with** token: constant-time verify (existing `:68-78` code path) → execute (`DELETE_ALL_DATA` purges via repository + suppresses; `EXPORT_DATA` enqueues `SEND_DATA_EXPORT`; `OPT_OUT_ANALYTICS` suppresses) → return the real receipt (existing response shape, `recordsPurged` from actual deletions).
4. The emailed verification token is the existing `generateUnsubscribeToken(email)` HMAC — reused, already constant-time verified.

- [ ] **Step 1: Write the failing tests**

`tests/integration/api/privacy-flow.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/privacy/deletion-request/route';
import { container } from '@/infrastructure/container';
import { generateUnsubscribeToken } from '@/infrastructure/email/email-templates';
import { Inquiry } from '@/domain/entities/inquiry.entity';
import { Email } from '@/domain/value-objects/email.vo';
import { CompanyTier } from '@/domain/value-objects/company-tier.vo';
import { BudgetRange } from '@/domain/value-objects/budget-range.vo';
import { ServiceCategory } from '@/domain/value-objects/service-category.vo';

const URL = 'https://brandmania.agency/api/v1/privacy/deletion-request';
const EMAIL = 'purge-me@enterprise-advisory.com';

function post(body: unknown) {
  return POST(new NextRequest(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
}

async function seedOneInquiry() {
  await container.inquiryRepository.save(Inquiry.create({
    id: 'inq_purge_1',
    clientName: 'Julian Sterling',
    companyName: 'Sterling Private Wealth',
    email: new Email(EMAIL),
    companyTier: new CompanyTier('GLOBAL_ENTERPRISE'),
    budgetRange: new BudgetRange('TIER_250K_500K'),
    services: [new ServiceCategory('BRAND_DIRECTION')],
    message: 'Comprehensive margin recovery diagnostic.',
  }));
}

describe('privacy deletion-request flow', () => {
  beforeEach(() => { vi.stubEnv('NODE_ENV', 'test'); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('a token-less request never returns a receipt and never deletes anything', async () => {
    await seedOneInquiry();
    const res = await post({ email: EMAIL, requestType: 'DELETE_ALL_DATA' });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.deletionReceiptId).toBeUndefined();
    expect(await container.inquiryRepository.findByEmail(new Email(EMAIL))).toHaveLength(1);
  });

  it('an emailed token purges the records and returns the true receipt', async () => {
    await seedOneInquiry();
    const token = generateUnsubscribeToken(EMAIL);
    const res = await post({ email: EMAIL, requestType: 'DELETE_ALL_DATA', token });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.recordsPurged).toBe(1);
    expect(json.deletionReceiptId).toMatch(/^del_/);
    expect(await container.inquiryRepository.findByEmail(new Email(EMAIL))).toHaveLength(0);
  });

  it('a wrong token yields the uniform response and deletes nothing', async () => {
    await seedOneInquiry();
    const res = await post({ email: EMAIL, requestType: 'DELETE_ALL_DATA', token: 'forged' });
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.deletionReceiptId).toBeUndefined();
    expect(await container.inquiryRepository.findByEmail(new Email(EMAIL))).toHaveLength(1);
  });

  it('responds uniformly and never discloses existence for an unknown address with a valid-format token', async () => {
    const token = generateUnsubscribeToken('ghost@nowhere.example');
    const res = await post({ email: 'ghost@nowhere.example', requestType: 'DELETE_ALL_DATA', token });
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.recordsPurged).toBe(0);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/integration/api/privacy-flow.test.ts
```

Expected: FAIL — the current schema requires `token` (test 1 gets the *uniform invalid-params* response which happens to lack a receipt — but test 2's semantics and test 4's `recordsPurged` expose the gaps; if test 1 passes for the wrong reason, tighten its assertion to also check the message contains 'check your email').

- [ ] **Step 3: Rework the endpoint**

Schema change (`DeletionRequestSchema`): `token: z.string().min(1).optional()`.

Request branch (replaces the token check at `:66-78`):

```ts
  if (!token) {
    // Step 1 of the protocol: issue a verification email. Uniform response, no receipt.
    container.jobQueue.enqueue('SEND_PRIVACY_VERIFICATION', { email, requestType }, `privacy_verify_${hashEmail(email)}`);
    return NextResponse.json({
      success: true,
      message: 'If a verification email can be delivered to this address it will arrive within a few minutes. Open the link in the email to complete your request.',
      timestamp: new Date().toISOString(),
    }, { status: 200 });
  }
```

The existing verified-execution path stays, with `recordsPurged` reflecting real deletions (already does). Enqueue the export job for `EXPORT_DATA`.

Register in `handlers.ts`:

```ts
  queue.registerHandler('SEND_PRIVACY_VERIFICATION', async (job) => {
    const { email, requestType } = job.data as { email: string; requestType: string };
    const token = generateUnsubscribeToken(email);
    const verifyUrl = `${env.APP_URL}/privacy/verify?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}&type=${encodeURIComponent(requestType)}`;
    await deps.emailSender.send({
      to: email,
      subject: 'Confirm your BRANDMANIA privacy request',
      bodyText: [
        'We received a privacy request for this email address.',
        `Request type: ${requestType.replace(/_/g, ' ').toLowerCase()}`,
        '',
        'Open this link within 24 hours to complete it:',
        verifyUrl,
        '',
        'If you did not make this request, ignore this email — no data was changed.',
      ].join('\n'),
    });
  });

  queue.registerHandler('SEND_DATA_EXPORT', async (job) => {
    const { email } = job.data as { email: string };
    const records = await deps.repository.findByEmail(new Email(email));
    const dossier = records.length === 0
      ? 'No records were found for this address.'
      : records.map((r) => [`Reference Dossier ID: ${r.id}`, `Company: ${r.companyName}`, `Received: ${r.createdAt.toISOString()}`].join('\n')).join('\n\n');
    await deps.emailSender.send({
      to: email,
      subject: 'Your BRANDMANIA data export',
      bodyText: `Attached below is every record associated with your address.\n\n${dossier}`,
    });
  });
```

(Import `env` and `hashEmail`; the `SEND_DATA_EXPORT` handler re-checks `isEmailSuppressed` before sending — an export is never sent to a suppressed address.)

- [ ] **Step 4: Create `src/app/privacy/verify/page.tsx`**

A server page (`noIndex` metadata, Suspense) wrapping a small client component that reads `email`/`token`/`type` from `useSearchParams`, POSTs them to the endpoint, and renders the real receipt (`deletionReceiptId`, `recordsPurged`, `message`) or the uniform error text. Keep it under ~80 lines; styling mirrors `DataDeletionRequestForm`.

- [ ] **Step 5: Update the form UI**

In `DataDeletionRequestForm.tsx` replace the `handleSubmit` success branch: when the response has no `deletionReceiptId`, render the "check your inbox" state (icon + the response `message`); keep the receipt rendering strictly for responses that contain one.

- [ ] **Step 6: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests
git commit -m "feat(privacy): two-step verified deletion and export via emailed tokens"
```

---

### Task 2.7: Close the Calendly loop

**Files:**
- Create: `supabase/migrations/20261206000002_booking_events.sql` + rollback
- Create: `src/app/api/v1/webhooks/calendly/route.ts`
- Create: `tests/integration/api/calendly-webhook.test.ts`
- Modify: `src/app/consultation/ConsultationClient.tsx` (restore the postMessage listener, origin-checked)
- Modify: `src/infrastructure/config/env.ts` (add `CALENDLY_WEBHOOK_SECRET` optional)
- Modify: `src/infrastructure/jobs/handlers.ts` (register `SEND_BOOKING_NOTIFICATION`)

**Verified fact (Calendly developer docs / Hookdeck, 2026-12-06):** the `Calendly-Webhook-Signature` header is `t=<unix>,v1=<hex>`; the signature is HMAC-SHA256 over `{t}.{raw_body}` with the subscription's signing key — exactly the scheme `verifyWebhookSignature` already implements, so no new crypto is written.

- [ ] **Step 1: Migration pair** — `booking_events(id uuid primary key default gen_random_uuid(), event_type text not null, event_id text unique not null, invitee_email text not null, invitee_name text, scheduled_start timestamptz, payload jsonb not null, created_at timestamptz not null default now())` with the same RLS/revoke/service-role block as Task 2.4; unique `event_id` gives at-least-once safety. Register in `scripts/migrate.js` and apply.

- [ ] **Step 2: Write the failing webhook test**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/webhooks/calendly/route';

const SECRET = 'calendly-webhook-signing-key-for-tests-0123456789';

function signedRequest(body: unknown, secret = SECRET, timestampOffsetSec = 0) {
  const raw = JSON.stringify(body);
  const t = Math.floor(Date.now() / 1000) + timestampOffsetSec;
  const v1 = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
  return new NextRequest('https://brandmania.agency/api/v1/webhooks/calendly', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Calendly-Webhook-Signature': `t=${t},v1=${v1}` },
    body: raw,
  });
}

const inviteeCreated = {
  event: 'invitee.created',
  id: 'evt_cal_1',
  created_at: new Date().toISOString(),
  payload: {
    email: 'julian@sterling.com',
    name: 'Julian Sterling',
    scheduled_event: { start_time: '2026-12-10T15:00:00Z' },
  },
};

describe('POST /api/v1/webhooks/calendly', () => {
  beforeEach(() => vi.stubEnv('CALENDLY_WEBHOOK_SECRET', SECRET));
  afterEach(() => vi.unstubAllEnvs());

  it('accepts a correctly signed invitee.created event', async () => {
    const res = await POST(signedRequest(inviteeCreated));
    expect(res.status).toBe(200);
    expect((await res.json()).eventId).toBe('evt_cal_1');
  });

  it('rejects a tampered payload', async () => {
    const res = await POST(signedRequest({ ...inviteeCreated, payload: { ...inviteeCreated.payload, email: 'evil@attacker.com' } }));
    expect(res.status).toBe(401);
  });

  it('rejects a stale timestamp (replay)', async () => {
    const res = await POST(signedRequest(inviteeCreated, SECRET, -600));
    expect(res.status).toBe(401);
  });

  it('fails closed when the secret is not configured', async () => {
    vi.stubEnv('CALENDLY_WEBHOOK_SECRET', '');
    const res = await POST(signedRequest(inviteeCreated));
    expect(res.status).toBe(500);
  });

  it('deduplicates a replayed event id', async () => {
    await POST(signedRequest(inviteeCreated));
    const res = await POST(signedRequest(inviteeCreated));
    expect((await res.json()).deduplicated).toBe(true);
  });
});
```

- [ ] **Step 3: Implement the route** — mirror `webhooks/payment/route.ts` before its deletion (read it from git history `git show 45152bf:src/app/api/v1/webhooks/payment/route.ts` if needed): secret from `env.CALENDLY_WEBHOOK_SECRET` (missing → 500 fail-closed); `verifyWebhookSignature` with `toleranceSeconds: 300`; idempotency on `webhook:${eventId}` (existing store); persist into `booking_events` via the Supabase REST insert when configured (best-effort in dev); enqueue `SEND_BOOKING_NOTIFICATION` → handler emails the owner (`Consultation booked — <name> <email> at <start_time>`), skipping suppressed addresses.

- [ ] **Step 4: Restore the browser listener** in `ConsultationClient.tsx`:

```ts
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== 'https://calendly.com') return;
      if (e.data && e.data.event === 'calendly.event_scheduled') {
        router.push('/consultation/thank-you?type=booked');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [router]);
```

- [ ] **Step 5: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add supabase scripts src tests
git commit -m "feat(booking): Calendly webhook ingestion, owner notification, thank-you routing"
```

---

### Task 2.8: Delete the remaining speculative modules

**Files (delete):** `src/presentation/components/primitives/VSLPlayer.tsx` + `VSLPlayer.module.css` + `tests/component/vsl-player.test.tsx`; `src/infrastructure/persistence/backup-restore.service.ts`; `src/infrastructure/security/guards.ts` exports `verifyJsonContentType`, `createSessionToken`, `verifySessionToken`, `verifyResourceAccess` (keep `verifyCsrfOrigin`; `validateSafeRedirect` and `isValidE164Phone` are deleted with their `vibeShieldAndGiveaways.test.ts` blocks too — zero production call sites, verified).
**Files (modify):** `src/infrastructure/__tests__/production50Checklist.test.ts` — delete the import line 7 (`backupRestoreService`), the session-token and resource-access test blocks (`:381-408`, `:393-408` exact range checked at execution), the `verifyJsonContentType` assertions at `:377-378`, and the `backup-restore` test block `:192-215`; `src/infrastructure/__tests__/vibeShieldAndGiveaways.test.ts` — remove imports `:25-26` and the test blocks at `:356-359` and `:436-446`; keep `ArchitecturalSkeleton` (a live importer was found in `faq-and-ux-fixes.test.ts` — re-check at execution and delete only if still zero importers).
**Also:** `feature-flags.ts` — delete `ENABLE_AI_TRIAGE` and `ENABLE_WEBHOOK_PROCESSING` (the payment webhook that consumed the latter is gone); keep `MAINTENANCE_MODE` + `isEnabledForEntity` (enforcement lands in Phase 3); update the `production50Checklist` flag test (`:527-541`) to only exercise remaining flags.

- [ ] Run the full gate, fix any text-pinned assertion the removals invalidate (the checklist suites assert file contents — delete those assertions with the code, never weaken unrelated ones), commit: `refactor: delete speculative modules per the Deletion Test`.

---

### Task 2.9: Complete the production environment contract

**Files:**
- Modify: `.env.production.example` (replace whole file)
- Modify: `docs/operations/configuration.md` (variable table refresh)

Replace the example with:

```bash
# BRANDMANIA production configuration (D2: single Node server behind Caddy)
NODE_ENV=production

# Public origins (D4 — owner supplies the domain)
NEXT_PUBLIC_SITE_URL=https://brandmania.example
APP_URL=https://brandmania.example

# Secrets (generate: openssl rand -hex 32)
API_SECRET_KEY=replace_with_64_char_hex
UNSUBSCRIBE_SECRET=replace_with_64_char_hex

# Persistence (Task 2.2)
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=replace_with_service_role_key
DATABASE_URL=postgresql://postgres.your-project-ref:password@aws-0-eu-central-1.pooler.supabase.com:5432/postgres

# Email (D3: Resend)
RESEND_API_KEY=re_replace_with_live_key
EMAIL_FROM_ADDRESS=notifications@brandmania.example
OWNER_NOTIFICATION_EMAIL=owner@brandmania.example

# Booking (Task 2.7)
NEXT_PUBLIC_BOOKING_URL=https://calendly.com/brandmania-consultation/30min
CALENDLY_WEBHOOK_SECRET=replace_with_subscription_signing_key

# Proxy / platform
TRUST_PROXY=true
ALLOW_LOCAL_ORIGIN=false
```

Deleted vs today: `PAYMENT_WEBHOOK_SECRET` (endpoint removed in Phase 1), `NEXT_PUBLIC_SUPABASE_*` + anon key (RLS blocks anon; service role only), `NEXT_PUBLIC_GA_MEASUREMENT_ID` + `VERCEL=1` (moved out pending D5/D2 — GA returns in Phase 3 Task 3.3 only if D5 says keep), `DIRECT_URL` (Prisma-ism, unused).

- [ ] Verify every variable in the file exists in the `env.ts` schema or is consumed via `process.env` where documented; commit: `chore(config): complete the production environment contract`.

---

### Task 2.10: End-to-end staging proof (manual, recorded)

- [ ] With `.env.production` (real values) and the server started via `ALLOW_LOCAL_ORIGIN=true npm run start -- -p 3999`:
  1. Submit a real inquiry through `/contact` → confirm: row in Supabase (`psql … -c "select id, client_name from inquiries order by created_at desc limit 1;"`), owner email received, confirmation email received, stdout log line present.
  2. Restart the process (`Ctrl+C` + start again) → inquiry still present via the repository.
  3. Submit a deletion request → verification email arrives → open link → records purged (`recordsPurged: 1`), receipt shown.
  4. Book a Calendly test event (Calendly dashboard → webhook tester with the production signing key) → owner email arrives; `booking_events` row exists.
  5. Record the run in `docs/operations/health.md` (date, evidence excerpts, redacted).

---

## Acceptance (Phase 2 gate)

| # | Check | Expected |
|---|---|---|
| 1 | `npm run typecheck && npm run lint && npm test` | green (≈ +20 tests vs Phase 1) |
| 2 | `psql` table inventory | `inquiries`, `audit_logs`, `dead_letter_jobs`, `idempotency_records`, `email_suppressions`, `booking_events` |
| 3 | Staging E2E (Task 2.10) | all five steps recorded in `docs/operations/health.md` |
| 4 | Misconfigured DB refuses boot | boot probe throws (Task 2.2 step 5) |
| 5 | `npm audit --omit=dev` | 0 vulnerabilities |

Merge `feat/phase-2-make-it-real` → `main`, then proceed to `2026-12-06-phase-3-completeness.md`.
