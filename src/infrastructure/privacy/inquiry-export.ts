import type { IInquiryRepository } from '../../domain/repositories/inquiry.repository.interface';
import { Email } from '../../domain/value-objects/email.vo';
import { RestClient } from '../persistence/rest-client';

export function createInquiryExporter(repository: IInquiryRepository, url?: string, key?: string): (email: string) => Promise<unknown[]> {
  const rest = url && key ? new RestClient(url, key) : undefined;
  return async email => {
    const normalized = new Email(email);
    if (rest) return rest.all(`inquiries?email=eq.${encodeURIComponent(normalized.value)}&select=*&order=id.asc`);
    return (await repository.findByEmail(normalized)).map(item => ({ id: item.id, clientName: item.clientName, companyName: item.companyName,
      email: item.email.value, companyTier: item.companyTier.value, budgetRange: item.budgetRange.value,
      services: item.services.map(s => s.code), message: item.message, status: item.status,
      createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString() }));
  };
}
