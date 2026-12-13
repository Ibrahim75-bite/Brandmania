import { it, expect, vi, afterEach } from 'vitest';
import { createInquiryExporter } from '@/infrastructure/privacy/inquiry-export';
import { InMemoryInquiryRepository } from '@/infrastructure/persistence/in-memory-inquiry.repository';

afterEach(() => vi.unstubAllGlobals());
it('exports every stored database field over all capped pages', async () => {
  const rows = Array.from({ length: 5 }, (_, i) => ({ id: `inq_${i}`, email: 'person@example.com', priority_score: 73, idempotency_key: `key_${i}`, services: ['BRAND_DIRECTION'], status: 'PENDING', created_at: '2026-01-01Z', updated_at: '2026-01-02Z', client_name: 'Example Executive', company_name: 'Example Enterprise', message: 'Private message', budget_range: 'TIER_100K_250K', company_tier: 'MID_MARKET' }));
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    expect(url.searchParams.get('select')).toBe('*');
    expect(url.searchParams.get('order')).toBe('id.asc');
    const offset = Number(url.searchParams.get('offset'));
    return Response.json(rows.slice(offset, offset + 2), { headers: { 'content-range': `${offset}-${Math.min(offset + 1, 4)}/5` } });
  }));
  const exported = await createInquiryExporter(new InMemoryInquiryRepository(), 'https://db.example', 'key')('PERSON@example.com');
  expect(exported).toEqual(rows);
});
