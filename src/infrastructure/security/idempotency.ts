import { RestClient } from '../persistence/rest-client';

export interface IdempotencyRecord<T = unknown> {
  key: string;
  status: 'IN_FLIGHT' | 'RESOLVED';
  response?: {
    statusCode: number;
    body: T;
    headers?: Record<string, string>;
  };
  createdAt: number;
}

export type ClaimIdempotencyResult<T = unknown> =
  | { state: 'ACQUIRED' }
  | { state: 'IN_FLIGHT' }
  | { state: 'RESOLVED'; statusCode: number; body: T };

interface ClaimRpcPayload {
  acquired?: unknown;
  status?: unknown;
  statusCode?: unknown;
  responsePayload?: unknown;
}

export class IdempotencyStore {
  private store: Map<string, IdempotencyRecord> = new Map();
  private readonly ttlMs: number;
  private readonly maxRecords = 5000;
  private readonly rest?: RestClient;

  constructor(ttlMs: number = 24 * 60 * 60 * 1000, supabaseUrl?: string, supabaseKey?: string) {
    this.ttlMs = ttlMs;
    if (supabaseUrl && supabaseKey) {
      this.rest = new RestClient(supabaseUrl, supabaseKey);
    }
  }

  private evictIfNeeded(): void {
    if (this.store.size < this.maxRecords) return;
    let oldestKey = '';
    let oldestTime = Infinity;
    for (const [key, record] of this.store) {
      if (record.createdAt < oldestTime) {
        oldestTime = record.createdAt;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      this.store.delete(oldestKey);
    }
  }

  public get<T>(key: string): IdempotencyRecord<T> | undefined {
    const record = this.store.get(key) as IdempotencyRecord<T> | undefined;
    if (!record) return undefined;
    if (Date.now() - record.createdAt > this.ttlMs) {
      this.store.delete(key);
      return undefined;
    }
    return record;
  }

  public set<T>(key: string, record: Omit<IdempotencyRecord<T>, 'key' | 'createdAt'>): void {
    this.evictIfNeeded();
    this.store.set(key, {
      ...record,
      key,
      createdAt: Date.now(),
    });
  }

  public markInFlight(key: string): boolean {
    const existing = this.get(key);
    if (existing) {
      return false;
    }
    this.set(key, { status: 'IN_FLIGHT' });
    return true;
  }

  public resolve<T>(key: string, statusCode: number, body: T, headers?: Record<string, string>): void {
    this.set(key, {
      status: 'RESOLVED',
      response: {
        statusCode,
        body,
        headers,
      },
    });
  }

  public release(key: string): void {
    const existing = this.store.get(key);
    if (existing && existing.status === 'IN_FLIGHT') {
      this.store.delete(key);
    }
  }

  public async claimAsync<T = unknown>(key: string): Promise<ClaimIdempotencyResult<T>> {
    const safeKey = key.slice(0, 128);
    if (!this.rest) {
      const cached = this.get<T>(safeKey);
      if (cached) {
        if (cached.status === 'RESOLVED' && cached.response) {
          return {
            state: 'RESOLVED',
            statusCode: cached.response.statusCode,
            body: cached.response.body,
          };
        }
        return { state: 'IN_FLIGHT' };
      }
      return this.markInFlight(safeKey) ? { state: 'ACQUIRED' } : { state: 'IN_FLIGHT' };
    }

    try {
      const ttlSeconds = Math.max(60, Math.floor(this.ttlMs / 1000));
      const response = await this.rest.request('rpc/claim_idempotency_key', {
        method: 'POST',
        body: JSON.stringify({ p_key: safeKey, p_ttl_seconds: ttlSeconds }),
        signal: AbortSignal.timeout(3500),
      });
      const payload = (await response.json()) as ClaimRpcPayload;
      if (payload && typeof payload === 'object') {
        if (payload.acquired === true) {
          this.markInFlight(safeKey);
          return { state: 'ACQUIRED' };
        }
        if (payload.status === 'RESOLVED' && payload.responsePayload !== undefined && payload.responsePayload !== null) {
          const statusCode = typeof payload.statusCode === 'number' ? payload.statusCode : 201;
          return {
            state: 'RESOLVED',
            statusCode,
            body: payload.responsePayload as T,
          };
        }
        return { state: 'IN_FLIGHT' };
      }
    } catch {
      const cached = this.get<T>(safeKey);
      if (cached?.status === 'RESOLVED' && cached.response) {
        return { state: 'RESOLVED', statusCode: cached.response.statusCode, body: cached.response.body };
      }
      return this.markInFlight(safeKey) ? { state: 'ACQUIRED' } : { state: 'IN_FLIGHT' };
    }
    return { state: 'IN_FLIGHT' };
  }

  public async resolveAsync<T>(key: string, statusCode: number, body: T, headers?: Record<string, string>): Promise<void> {
    const safeKey = key.slice(0, 128);
    this.resolve(safeKey, statusCode, body, headers);
    if (!this.rest) return;
    try {
      await this.rest.request(`idempotency_records?key=eq.${encodeURIComponent(safeKey)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'RESOLVED',
          status_code: statusCode,
          response_payload: body,
        }),
        signal: AbortSignal.timeout(3500),
      });
    } catch {
      return;
    }
  }

  public async releaseAsync(key: string): Promise<void> {
    const safeKey = key.slice(0, 128);
    this.release(safeKey);
    if (!this.rest) return;
    try {
      await this.rest.request(`idempotency_records?key=eq.${encodeURIComponent(safeKey)}&status=eq.IN_FLIGHT`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(3500),
      });
    } catch {
      return;
    }
  }

  public async isTokenConsumedAsync(tokenHash: string): Promise<boolean> {
    const key = `ftok_${tokenHash}`.slice(0, 128);
    if (!this.rest) {
      return Boolean(this.get(key));
    }
    try {
      const rows = await this.rest.rows<{ key: string }>(
        await this.rest.request(
          `idempotency_records?key=eq.${encodeURIComponent(key)}&select=key&limit=1`,
          { signal: AbortSignal.timeout(3500) }
        )
      );
      return rows.length > 0;
    } catch {
      return Boolean(this.get(key));
    }
  }

  public async consumeTokenAsync(tokenHash: string, ttlSeconds = 3600): Promise<boolean> {
    const key = `ftok_${tokenHash}`.slice(0, 128);
    if (!this.rest) {
      const acquired = this.markInFlight(key);
      if (acquired) {
        this.resolve(key, 200, { consumed: true });
      }
      return acquired;
    }
    try {
      const response = await this.rest.request('rpc/claim_idempotency_key', {
        method: 'POST',
        body: JSON.stringify({ p_key: key, p_ttl_seconds: ttlSeconds }),
        signal: AbortSignal.timeout(3500),
      });
      const payload = (await response.json()) as ClaimRpcPayload;
      if (payload?.acquired === true) {
        this.resolve(key, 200, { consumed: true });
        await this.resolveAsync(key, 200, { consumed: true });
        return true;
      }
      return false;
    } catch {
      const acquired = this.markInFlight(key);
      if (acquired) {
        this.resolve(key, 200, { consumed: true });
      }
      return acquired;
    }
  }

  public clear(): void {
    this.store.clear();
  }

  public size(): number {
    return this.store.size;
  }
}

export const idempotencyStore = new IdempotencyStore();
