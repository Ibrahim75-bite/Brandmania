# Disaster Recovery, Backup & Restore Drill Procedures

## 1. Automated Weekly Encrypted Backups & Restore Verification
- **Schedule:** Every Sunday at `03:00 UTC` via `.github/workflows/backup.yml` (plus on-demand `workflow_dispatch`).
- **Mechanism:** Uses `postgresql-client-17` (matching Supabase PostgreSQL 17.12) to run `pg_dump "$BACKUP_DATABASE_URL" --schema=public --format=custom --no-owner --no-privileges | gzip -9`, encrypts symmetrically with `gpg --cipher-algo AES256` using `BACKUP_PASSPHRASE`, runs an automated restore drill into an isolated `postgres:17` service container verifying 6/6 table row-count parity and RLS enforcement, and uploads the encrypted `.dump.gz.gpg` artifact (retained 30 days).
- **Required GitHub Repository Secrets:**
  - `BACKUP_DATABASE_URL` — Supabase Session Pooler connection string (`postgresql://postgres.<ref>:<password>@aws-0-us-west-1.pooler.supabase.com:5432/postgres`).
  - `BACKUP_PASSPHRASE` — High-entropy passphrase stored in the owner's password manager outside GitHub.

---

## 2. Decrypt & Restore Drill Procedure (Monthly Target)

Perform against a **temporary staging or scratch PostgreSQL database / Supabase branch** — never overwrite production directly until parity is verified.

```bash
# 1. Decrypt the downloaded archive artifact
gpg --batch --yes --decrypt --passphrase-fd 0 \
  -o brandmania.dump.gz \
  brandmania-YYYY-MM-DD.dump.gz.gpg <<< "$BACKUP_PASSPHRASE"

gunzip -f brandmania.dump.gz

# 2. Restore into scratch / recovery PostgreSQL instance
pg_restore --clean --if-exists --no-owner --dbname="$STAGING_DATABASE_URL" brandmania.dump

# 3. Remove unencrypted temporary dump immediately
shred -u brandmania.dump 2>/dev/null || rm -f brandmania.dump
```

---

## 3. Row-Count Parity & Schema Verification Query

Execute against both the restored staging DB and production after any restore drill or migration rollout:

```sql
SELECT 'inquiries' AS tbl, COUNT(*) AS rows FROM public.inquiries
UNION ALL
SELECT 'audit_logs', COUNT(*) FROM public.audit_logs
UNION ALL
SELECT 'dead_letter_jobs', COUNT(*) FROM public.dead_letter_jobs
UNION ALL
SELECT 'idempotency_records', COUNT(*) FROM public.idempotency_records
UNION ALL
SELECT 'email_suppressions', COUNT(*) FROM public.email_suppressions
UNION ALL
SELECT 'booking_events', COUNT(*) FROM public.booking_events
ORDER BY tbl;
```

Confirm all six tables have `relrowsecurity = true`:

```sql
SELECT relname, relrowsecurity
FROM pg_class
JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace
WHERE nspname = 'public'
  AND relname IN (
    'inquiries',
    'audit_logs',
    'dead_letter_jobs',
    'idempotency_records',
    'email_suppressions',
    'booking_events'
  )
ORDER BY relname;
```

---

## 4. Application Container Rollback

Because deployments produce immutable Git-tagged builds and containers:

```bash
git checkout <PREVIOUS_RELEASE_TAG_OR_SHA>
docker compose --env-file .env.production up -d --build
VERIFY_BASE_URL=https://brandmania.co npm run deploy:verify
```
