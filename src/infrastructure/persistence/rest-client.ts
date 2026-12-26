import 'server-only';

export class RestClient {
  private readonly headers: Record<string, string>;

  constructor(private readonly url: string, key: string) {
    this.headers = { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` };
  }

  async request(resource: string, init: RequestInit = {}): Promise<Response> {
    const method = (init.method ?? 'GET').toUpperCase();
    const retryable = method === 'GET' || method === 'HEAD';
    const attempts = retryable ? 2 : 1;
    let response: Response | undefined;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        response = await fetch(`${this.url.replace(/\/$/, '')}/rest/v1/${resource}`, {
          ...init, headers: { ...this.headers, ...init.headers }, signal: init.signal ?? AbortSignal.timeout(10000), cache: 'no-store',
        });
        break;
      } catch {
        if (attempt === attempts) {
          throw new Error('Supabase request failed');
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
    if (!response || !response.ok) throw new Error(`Supabase request failed with status ${response?.status ?? 0}`);
    return response;
  }

  exactCount(response: Response): number {
    const match = /^(?:\*|\d+-\d+)\/(\d+)$/.exec(response.headers.get('content-range') ?? '');
    const count = match ? Number(match[1]) : NaN;
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Supabase exact count response is malformed');
    return count;
  }

  async rows<T>(response: Response): Promise<T[]> {
    const data: unknown = await response.json();
    if (!Array.isArray(data)) throw new Error('Supabase row response is malformed');
    return data as T[];
  }

  async all<T>(resource: string): Promise<T[]> {
    const result: T[] = [];
    for (;;) {
      const response = await this.request(`${resource}&limit=100&offset=${result.length}`, { headers: { Prefer: 'count=exact' } });
      const total = this.exactCount(response);
      const page = await this.rows<T>(response);
      result.push(...page);
      if (result.length >= total) return result;
      if (!page.length) throw new Error('Supabase pagination ended before exact count');
    }
  }

  async mutationCount(resource: string, init: RequestInit): Promise<number> {
    return this.exactCount(await this.request(resource, { ...init, headers: { ...init.headers, Prefer: 'count=exact,return=minimal' } }));
  }
}
