import { describe, it, expect, vi, afterEach } from 'vitest';
import { SupabaseInquiryRepository } from '@/infrastructure/persistence/supabase-inquiry.repository';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';
import { Email } from '@/domain/value-objects/email.vo';
import { inquiry } from '../../fixtures/l3';

function restFixture() {
  const rows = new Map<string, any>();
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const method = init?.method ?? 'GET';
    if (method === 'POST') { const row = JSON.parse(String(init?.body)); rows.set(row.id, row); return new Response(null, { status: 201 }); }
    const matches = [...rows.values()].filter(row => (!url.searchParams.has('id') || row.id === url.searchParams.get('id')!.slice(3)) && (!url.searchParams.has('email') || row.email === url.searchParams.get('email')!.slice(3)) && (!url.searchParams.has('created_at') || (row.created_at < url.searchParams.get('created_at')!.slice(3) && row.status === 'REJECTED')));
    const total = matches.length;
    if (method === 'HEAD') return new Response(null, { headers: { 'content-range': `*/${total}` } });
    if (method === 'DELETE') { matches.forEach(row => rows.delete(row.id)); return Response.json(matches, { headers: { 'content-range': `*/${total}` } }); }
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const page = matches.slice(offset, offset + Math.min(2, Number(url.searchParams.get('limit') ?? 50)));
    return Response.json(page, { headers: { 'content-range': page.length ? `${offset}-${offset + page.length - 1}/${total}` : `*/${total}` } });
  }));
  return new SupabaseInquiryRepository('https://db.example', 'test-key');
}

afterEach(() => vi.unstubAllGlobals());
describe.each([['memory', () => new InMemoryInquiryRepository()], ['unconfigured', () => new SupabaseInquiryRepository()], ['REST', restFixture]] as const)('%s inquiry contract', (_, makeRepo) => {
  it('preserves persisted lifecycle and returns real deletion counts', async () => {
    const repo = makeRepo();
    await repo.save(inquiry());
    const found = await repo.findById('inq_contract');
    expect(found?.status).toBe('CONTACTED');
    expect(found?.createdAt.toISOString()).toBe('2020-01-01T00:00:00.000Z');
    expect(found?.updatedAt.toISOString()).toBe('2021-01-01T00:00:00.000Z');
    expect(await repo.findByIds(['absent', 'inq_contract'])).toHaveLength(1);
    expect(await repo.findAll()).toHaveLength(1);
    expect(await repo.count()).toBe(1);
    expect(await repo.delete('absent')).toBe(false);
    expect(await repo.delete('inq_contract')).toBe(true);
    expect(await repo.count()).toBe(0);
  });
  it('paginates all email matches even when server caps each response', async () => {
    const repo = makeRepo();
    for (let n = 0; n < 5; n++) await repo.save(inquiry(`inq_${n}`));
    expect(await repo.findByEmail(new Email('PERSON@example.com'))).toHaveLength(5);
  });
  it('retains qualified/contacted records when purging old rejected records', async () => {
    const repo = makeRepo();
    await repo.save(inquiry('keep'));
    await repo.save(inquiry('purge', 'REJECTED'));
    expect(await repo.purgeExpired(90)).toBe(1);
    expect(await repo.findById('keep')).not.toBeNull();
  });
});

describe('configured REST failures', () => {
  const repo = () => new SupabaseInquiryRepository('https://db.example', 'test-key');
  const operations = [(r: SupabaseInquiryRepository) => r.save(inquiry()), (r: SupabaseInquiryRepository) => r.findById('x'), (r: SupabaseInquiryRepository) => r.findByIds(['x']), (r: SupabaseInquiryRepository) => r.findByEmail(new Email('person@example.com')), (r: SupabaseInquiryRepository) => r.findAll(), (r: SupabaseInquiryRepository) => r.count(), (r: SupabaseInquiryRepository) => r.delete('x'), (r: SupabaseInquiryRepository) => r.purgeExpired()];
  it.each(operations)('propagates network failures without fallback', async operation => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network unavailable')));
    await expect(operation(repo())).rejects.toThrow();
  });
  it.each(operations)('rejects non-2xx responses without fallback', async operation => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    await expect(operation(repo())).rejects.toThrow(/503/);
  });
  it.each([null, '*/foo', '*/2junk', '*/-1', '*/9007199254740992'])('rejects malformed exact count %s', async count => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { headers: count ? { 'content-range': count } : {} })));
    await expect(repo().count()).rejects.toThrow(/count/i);
  });
  it('rejects partial configuration', () => { expect(() => new SupabaseInquiryRepository('https://db.example')).toThrow(/config/i); });
});
