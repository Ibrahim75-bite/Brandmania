# Health, Readiness & Uptime Monitoring

## 1. Endpoints

### Liveness Probe: `GET /api/health`
- **Purpose**: Verifies that the Next.js server process is active and responding to HTTP traffic.
- **Expected Response**: HTTP `200 OK`
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2026-12-25T10:14:34.440Z"
  }
}
```

### Readiness Probe: `GET /api/ready`
- **Purpose**: Verifies all core subsystems (`memory`, `persistence`, `rateLimiter`, `queue`, `circuitBreaker`) without disclosing internal metrics or feature flags (ADR-0004 D11).
- **Expected Response**: HTTP `200 OK` (or `503 Service Unavailable` if any subsystem is degraded)
```json
{
  "success": true,
  "data": {
    "status": "ready",
    "checks": {
      "memory": { "status": "ok" },
      "persistence": { "status": "ok" },
      "rateLimiter": { "status": "ok" },
      "queue": { "status": "ok" },
      "circuitBreaker": { "status": "ok" }
    },
    "timestamp": "2026-12-25T10:14:35.083Z"
  }
}
```

## 2. Active Production Uptime Monitors (ADR-0004 D8)

Configured in Sentry (`ibrahim-badreldin/brandmania`, **Alerts → Uptime Monitors**):
- **Monitor `#11390013`** — `BRANDMANIA Production Readiness (/api/ready)` → `https://www.brandmania.co/api/ready` (`300s` interval, `10s` timeout, alert after 3 consecutive failures).
- **Monitor `#11390021`** — `BRANDMANIA Homepage (www.brandmania.co)` → `https://www.brandmania.co/` (`300s` interval, `10s` timeout, alert after 3 consecutive failures).
