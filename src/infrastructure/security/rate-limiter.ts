import { IRateLimiter, RateLimitResult } from '../../application/ports/rate-limiter.port';
import { RestClient } from '../persistence/rest-client';

interface RateLimitBucket {
  tokens: number;
  lastRefillMs: number;
}

export class MemoryRateLimiter implements IRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly maxBuckets = 5000;

  constructor(
    private readonly defaultMaxRequests = 60,
    private readonly defaultWindowMs = 60000
  ) {}

  private evictIfNeeded(): void {
    if (this.buckets.size < this.maxBuckets) return;
    let oldestKey = '';
    let oldestTime = Infinity;
    for (const [key, bucket] of this.buckets) {
      if (bucket.lastRefillMs < oldestTime) {
        oldestTime = bucket.lastRefillMs;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      this.buckets.delete(oldestKey);
    }
  }

  private sweepExpired(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.lastRefillMs > this.defaultWindowMs * 10) {
        this.buckets.delete(key);
      }
    }
  }

  public async checkLimit(
    key: string,
    maxRequests = this.defaultMaxRequests,
    windowMs = this.defaultWindowMs
  ): Promise<RateLimitResult> {
    this.sweepExpired();
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      this.evictIfNeeded();
      bucket = {
        tokens: maxRequests - 1,
        lastRefillMs: now,
      };
      this.buckets.set(key, bucket);
      return {
        allowed: true,
        limit: maxRequests,
        remaining: bucket.tokens,
        resetTimeMs: now + windowMs,
        retryAfterSeconds: 0,
      };
    }

    const elapsed = now - bucket.lastRefillMs;
    if (elapsed >= windowMs) {
      bucket.tokens = maxRequests;
      bucket.lastRefillMs = now;
    } else {
      const tokensToAdd = Math.floor((elapsed / windowMs) * maxRequests);
      if (tokensToAdd > 0) {
        bucket.tokens = Math.min(maxRequests, bucket.tokens + tokensToAdd);
        bucket.lastRefillMs = now;
      }
    }

    if (bucket.tokens > 0) {
      bucket.tokens -= 1;
      const resetTimeMs = bucket.lastRefillMs + windowMs;
      return {
        allowed: true,
        limit: maxRequests,
        remaining: bucket.tokens,
        resetTimeMs,
        retryAfterSeconds: 0,
      };
    }

    const resetTimeMs = bucket.lastRefillMs + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetTimeMs - now) / 1000));

    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetTimeMs,
      retryAfterSeconds,
    };
  }

  public async reset(key: string): Promise<void> {
    this.buckets.delete(key);
  }

  public clearAll(): void {
    this.buckets.clear();
  }
}

interface RpcRateLimitPayload {
  allowed?: unknown;
  limit?: unknown;
  remaining?: unknown;
  resetTimeMs?: unknown;
  retryAfterSeconds?: unknown;
}

export class SupabaseRateLimiter implements IRateLimiter {
  private readonly rest: RestClient;
  private readonly fallback: MemoryRateLimiter;

  constructor(
    url: string,
    key: string,
    private readonly defaultMaxRequests = 60,
    private readonly defaultWindowMs = 60000
  ) {
    this.rest = new RestClient(url, key);
    this.fallback = new MemoryRateLimiter(defaultMaxRequests, defaultWindowMs);
  }

  public async checkLimit(
    key: string,
    maxRequests = this.defaultMaxRequests,
    windowMs = this.defaultWindowMs
  ): Promise<RateLimitResult> {
    const safeKey = key.slice(0, 256);
    try {
      const response = await this.rest.request('rpc/check_rate_limit', {
        method: 'POST',
        body: JSON.stringify({
          p_key: safeKey,
          p_max_requests: maxRequests,
          p_window_ms: windowMs,
        }),
        signal: AbortSignal.timeout(3500),
      });
      const data = (await response.json()) as RpcRateLimitPayload;
      if (
        data &&
        typeof data === 'object' &&
        typeof data.allowed === 'boolean' &&
        typeof data.limit === 'number' &&
        typeof data.remaining === 'number' &&
        typeof data.resetTimeMs === 'number' &&
        typeof data.retryAfterSeconds === 'number'
      ) {
        return {
          allowed: data.allowed,
          limit: data.limit,
          remaining: data.remaining,
          resetTimeMs: data.resetTimeMs,
          retryAfterSeconds: data.retryAfterSeconds,
        };
      }
    } catch {
      return this.fallback.checkLimit(safeKey, maxRequests, windowMs);
    }
    return this.fallback.checkLimit(safeKey, maxRequests, windowMs);
  }

  public async reset(key: string): Promise<void> {
    await this.fallback.reset(key);
    try {
      await this.rest.request(`rate_limit_buckets?key=eq.${encodeURIComponent(key.slice(0, 256))}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(3500),
      });
    } catch {
      return;
    }
  }

  public clearAll(): void {
    this.fallback.clearAll();
  }
}
