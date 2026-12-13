import { Inquiry } from '@/domain/entities/inquiry.entity';
import { Email } from '@/domain/value-objects/email.vo';
import { CompanyTier } from '@/domain/value-objects/company-tier.vo';
import { BudgetRange } from '@/domain/value-objects/budget-range.vo';
import { ServiceCategory } from '@/domain/value-objects/service-category.vo';

export function inquiry(id = 'inq_contract', status: 'REJECTED' | 'CONTACTED' = 'CONTACTED') {
  return Inquiry.reconstruct({ id, clientName: 'Example Executive', companyName: 'Example Enterprise', email: new Email('person@example.com'), companyTier: new CompanyTier('MID_MARKET'), budgetRange: new BudgetRange('TIER_100K_250K'), services: [new ServiceCategory('BRAND_DIRECTION')], message: 'A complete inquiry message.', status, createdAt: new Date('2020-01-01Z'), updatedAt: new Date('2021-01-01Z') });
}

export const booking = { event_id: 'a'.repeat(64), event_type: 'invitee.created', invitee_uri: 'https://api.calendly.com/scheduled_events/event/invitees/invitee', invitee_email: 'person@example.com', invitee_name: 'Example Executive', scheduled_start: '2026-12-10T15:00:00Z', payload: { email: 'person@example.com', questions: 'private body' } };
