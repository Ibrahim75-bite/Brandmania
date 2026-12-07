import { describe, it, expect, vi, afterEach } from 'vitest';
import { createInMemorySuppressionStore, createSupabaseSuppressionStore } from '@/infrastructure/email/suppression-store';

afterEach(() => vi.unstubAllGlobals());
describe('awaited hash-only suppression', () => {
  it('normalizes addresses in memory', async () => {
    const store = createInMemorySuppressionStore();
    await store.suppress('  Person@Example.com ');
    expect(await store.isSuppressed('person@example.com')).toBe(true);
    expect(await store.isSuppressed('other@example.com')).toBe(false);
  });
  it('writes the normalized SHA256 only and a fresh adapter sees the durable value', async () => {
    const hashes = new Set<string>();
    const requests: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      requests.push(url + String(init.body ?? ''));
      if (init.method === 'POST') { hashes.add(JSON.parse(String(init.body)).email_hash); return new Response(null, { status: 201 }); }
      const hash = new URL(url).searchParams.get('email_hash')!.slice(3);
      return Response.json(hashes.has(hash) ? [{ email_hash: hash }] : []);
    }));
    await createSupabaseSuppressionStore('https://db.example', 'key').suppress(' Person@Example.com ');
    expect([...hashes]).toEqual(['542d240129883c019e106e3b1b2d3f3cb3537c43c425364de8e951d5a3083345']);
    expect(await createSupabaseSuppressionStore('https://db.example', 'key').isSuppressed('person@example.com')).toBe(true);
    expect(requests.join('')).not.toMatch(/person|example\.com/i);
  });
  it.each(['suppress', 'isSuppressed'] as const)('propagates durable %s failure', async operation => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    await expect(createSupabaseSuppressionStore('https://db.example', 'key')[operation]('person@example.com')).rejects.toThrow(/503/);
  });
});
