import { IInquiryRepository } from '../../domain/repositories/inquiry.repository.interface';
import { Inquiry, InquiryStatus } from '../../domain/entities/inquiry.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { CompanyTier } from '../../domain/value-objects/company-tier.vo';
import { BudgetRange } from '../../domain/value-objects/budget-range.vo';
import { ServiceCategory } from '../../domain/value-objects/service-category.vo';
import { InMemoryInquiryRepository } from './in-memory-inquiry.repository';
import { RestClient } from './rest-client';

interface InquiryDbRecord {
  id: string;
  client_name: string;
  company_name: string;
  email: string;
  company_tier: string;
  budget_range: string;
  services: string[];
  message: string;
  status: InquiryStatus;
  created_at: string;
  updated_at: string;
}

export class SupabaseInquiryRepository implements IInquiryRepository {
  private readonly rest?: RestClient;
  private readonly memory = new InMemoryInquiryRepository();

  constructor(url?: string, key?: string) {
    if (Boolean(url) !== Boolean(key)) throw new Error('Supabase configuration requires both URL and service role key');
    if (url && key) this.rest = new RestClient(url, key);
  }

  private entity(row: InquiryDbRecord): Inquiry {
    return Inquiry.reconstruct({ id: row.id, clientName: row.client_name, companyName: row.company_name,
      email: new Email(row.email), companyTier: new CompanyTier(row.company_tier), budgetRange: new BudgetRange(row.budget_range),
      services: row.services.map(code => new ServiceCategory(code)), message: row.message, status: row.status,
      createdAt: new Date(row.created_at), updatedAt: new Date(row.updated_at) });
  }

  async save(inquiry: Inquiry): Promise<void> {
    if (!this.rest) return this.memory.save(inquiry);
    await this.rest.request('inquiries', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({
      id: inquiry.id, client_name: inquiry.clientName, company_name: inquiry.companyName, email: inquiry.email.value,
      company_tier: inquiry.companyTier.value, budget_range: inquiry.budgetRange.value, services: inquiry.services.map(s => s.code),
      message: inquiry.message, status: inquiry.status, created_at: inquiry.createdAt.toISOString(), updated_at: inquiry.updatedAt.toISOString(),
    }) });
  }

  async findById(id: string): Promise<Inquiry | null> {
    if (!this.rest) return this.memory.findById(id);
    const rows = await this.rest.rows<InquiryDbRecord>(await this.rest.request(`inquiries?id=eq.${encodeURIComponent(id)}&select=*&limit=1`));
    return rows[0] ? this.entity(rows[0]) : null;
  }

  async findByIds(ids: string[]): Promise<Inquiry[]> {
    const found: Inquiry[] = [];
    for (const id of ids) { const item = await this.findById(id); if (item) found.push(item); }
    return found;
  }

  async findByEmail(email: Email): Promise<Inquiry[]> {
    if (!this.rest) return this.memory.findByEmail(email);
    return (await this.rest.all<InquiryDbRecord>(`inquiries?email=eq.${encodeURIComponent(email.value)}&select=*&order=id.asc`)).map(row => this.entity(row));
  }

  async findAll(limit = 50, offset = 0): Promise<Inquiry[]> {
    if (!this.rest) return this.memory.findAll(limit, offset);
    const rows = await this.rest.rows<InquiryDbRecord>(await this.rest.request(`inquiries?select=*&limit=${Math.min(Math.max(1, limit), 50)}&offset=${Math.max(0, offset)}&order=created_at.desc,id.asc`));
    return rows.map(row => this.entity(row));
  }

  async count(): Promise<number> {
    if (!this.rest) return this.memory.count();
    return this.rest.exactCount(await this.rest.request('inquiries?select=id', { method: 'HEAD', headers: { Prefer: 'count=exact' } }));
  }

  async delete(id: string): Promise<boolean> {
    if (!this.rest) return this.memory.delete(id);
    return (await this.rest.mutationCount(`inquiries?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' })) > 0;
  }

  async purgeExpired(retentionDays = 90): Promise<number> {
    if (!this.rest) return this.memory.purgeExpired(retentionDays);
    const cutoff = new Date(Date.now() - retentionDays * 86400000).toISOString();
    return this.rest.mutationCount(`inquiries?created_at=lt.${encodeURIComponent(cutoff)}&status=in.(REJECTED,UNQUALIFIED)`, { method: 'DELETE' });
  }
}
