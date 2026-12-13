# Production Deployment Runbook (`brandmania.co`)

## 1. Architecture Overview
- **Application Runtime:** Next.js 15 (`output: 'standalone'`) running in Docker (`docker-compose.yml`), listening on loopback `127.0.0.1:3000`.
- **Reverse Proxy / TLS:** Caddy on the production Linux host terminating TLS for `brandmania.co` (apex canonical origin) and issuing a permanent `301` redirect from `www.brandmania.co` to `https://brandmania.co`.
- **Persistence & Email:** Managed Supabase PostgreSQL 17 (`etcixbbaxufikmixboej.supabase.co`, Session Pooler port `5432` for backups/migrations, REST + RLS via `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`) and Resend transactional email (`notifications@brandmania.co`).
- **Node Platform:** Linux host or container (`node:22-alpine`). *(Note: Windows build hosts cannot run `next build` directly inside paths containing an apostrophe; deploy from Linux CI or Linux VPS).*

---

## 2. Production Caddyfile

Place at `/etc/caddy/Caddyfile`:

```caddyfile
www.brandmania.co {
  redir https://brandmania.co{uri} 301
}

brandmania.co {
  encode zstd gzip

  header {
    Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"
  }

  reverse_proxy 127.0.0.1:3000 {
    header_up Host {host}
    header_up X-Real-IP {remote_host}
    header_up X-Forwarded-Proto {scheme}
  }
}
```

Reload Caddy after validation:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

---

## 3. Environment Preparation

Ensure `.env.production` exists on the host (mode `0600`, root/deploy-user owned, never committed to git):
- `APP_URL=https://brandmania.co`
- `NEXT_PUBLIC_SITE_URL=https://brandmania.co`
- `API_SECRET_KEY`, `UNSUBSCRIBE_SECRET`, `PRIVACY_VERIFICATION_SECRET` — three distinct 64-character hex secrets (`openssl rand -hex 32`)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`
- `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS=notifications@brandmania.co`, `OWNER_NOTIFICATION_EMAIL=contact@brandmania.co`
- `CALENDLY_WEBHOOK_SECRET` (required only once live Calendly webhook ingestion is enabled)

Verify the env contract before starting a release:

```bash
set -a && source .env.production && set +a
VERIFY_ENV_CONTRACT=true npm run deploy:verify
```

---

## 4. Standard Deploy Order

```bash
cd /srv/brandmania
git fetch --all --tags
git checkout main
git pull --ff-only origin main

# Tag release candidate before rollout
git tag "release-$(date -u +%Y%m%d-%H%M%S)"

# Load runtime secrets and verify database migrations first
set -a && source .env.production && set +a
npm ci
npm run db:migrate
npm run deploy:verify

# Build and atomically replace container on 127.0.0.1:3000
docker compose --env-file .env.production up -d --build

# Run live post-deploy verification against canonical HTTPS origin
VERIFY_ENV_CONTRACT=true VERIFY_BASE_URL=https://brandmania.co npm run deploy:verify
```

---

## 5. Production Smoke Test Checklist

```bash
curl -fsS https://brandmania.co/api/health
curl -fsS https://brandmania.co/api/ready
curl -sI https://brandmania.co/ | grep -iE 'content-security-policy|strict-transport-security|x-frame-options|cross-origin-resource-policy'
test "$(curl -s -o /dev/null -w '%{http_code}' https://brandmania.co/dev/foundation)" = "404"
curl -fsS https://brandmania.co/sitemap.xml | grep -q 'brandmania.co'
```

---

## 6. Instant Rollback Procedure

```bash
cd /srv/brandmania
git checkout <PREVIOUS_RELEASE_TAG_OR_SHA>
docker compose --env-file .env.production up -d --build
VERIFY_BASE_URL=https://brandmania.co npm run deploy:verify
```

*(Note: Never run destructive down-migrations during an emergency rollback unless the release specifically failed mid-migration on a forward-incompatible change.)*

---

## 7. Secret Rotation Runbook

1. Generate replacement 32-byte hex keys (`openssl rand -hex 32`) only for the specific secret being rotated (`API_SECRET_KEY`, `UNSUBSCRIBE_SECRET`, or `PRIVACY_VERIFICATION_SECRET` — keep all three strictly distinct).
2. Note impact:
   - Rotating `UNSUBSCRIBE_SECRET` invalidates prior HMAC unsubscribe links (re-enqueued only in newly dispatched mail).
   - Rotating `PRIVACY_VERIFICATION_SECRET` invalidates outstanding 15-minute `/privacy/verify` tokens.
   - Rotating `SUPABASE_SERVICE_ROLE_KEY` or `RESEND_API_KEY` must first be generated in the Supabase / Resend dashboard before updating `.env.production`.
3. Update `.env.production`, run `docker compose --env-file .env.production up -d --force-recreate`, then run `VERIFY_ENV_CONTRACT=true VERIFY_BASE_URL=https://brandmania.co npm run deploy:verify`.
