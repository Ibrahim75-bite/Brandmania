import { describe, it, expect, vi, afterEach } from 'vitest';
import { StructuredLogger } from '@/infrastructure/logging/logger';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
describe('production structured logging', () => {
  it('writes info and audit while removing nested PII including arrays and actors', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const logger = new StructuredLogger();
    logger.info('Inquiry accepted', { inquiryId: 'inq_1', nested: [{ email: 'person@example.com', clientName: 'Private Person', companyName: 'Private Company', client_name: 'Private Snake Person', company_name: 'Private Snake Company', ipAddress: '10.9.8.7', fax: '555555', preferredTimes: 'private schedule', recipientEmail: 'recipient@example.com', ip: '10.1.2.3', reason: 'private reason', message: 'private body' }] });
    logger.audit('INQUIRY_SUBMITTED', 'actor@example.com', { inquiryId: 'inq_1' });
    expect(spy).toHaveBeenCalledTimes(2);
    const serialized = JSON.stringify(spy.mock.calls);
    for (const pii of ['person@example.com', 'Private Person', 'Private Company', 'Private Snake Person', 'Private Snake Company', '10.9.8.7', '555555', 'private schedule', 'recipient@example.com', '10.1.2.3', 'private reason', 'private body', 'actor@example.com']) expect(serialized).not.toContain(pii);
    expect(JSON.parse(spy.mock.calls[0][0]).context.inquiryId).toBe('inq_1');
    expect(JSON.parse(spy.mock.calls[1][0]).level).toBe('audit');
  });
  it('omits production stacks and untrusted error text', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    new StructuredLogger().error('Storage failed', new Error('person@example.com secret body'), { inquiryId: 'inq_1' });
    const output = JSON.parse(spy.mock.calls[0][0]);
    expect(output.error.stack).toBeUndefined();
    expect(JSON.stringify(output)).not.toContain('person@example.com');
    expect(output.message).toBe('Storage failed');
  });
});
