import crypto from 'crypto';
import type { EmailSuppressionPort } from '../../application/ports/email-suppression.port';
import { RestClient } from '../persistence/rest-client';

export function hashEmail(email: string): string {
  return crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex');
}

export function createInMemorySuppressionStore(): EmailSuppressionPort {
  const hashes = new Set<string>();
  return {
    async suppress(email) { hashes.add(hashEmail(email)); },
    async isSuppressed(email) { return hashes.has(hashEmail(email)); },
  };
}

export function createSupabaseSuppressionStore(url: string, key: string): EmailSuppressionPort {
  const rest = new RestClient(url, key);
  return {
    async suppress(email) {
      await rest.request('email_suppressions', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ email_hash: hashEmail(email) }) });
    },
    async isSuppressed(email) {
      const rows = await rest.rows<{ email_hash: string }>(await rest.request(`email_suppressions?email_hash=eq.${hashEmail(email)}&select=email_hash&limit=1`));
      if (rows.some(row => row.email_hash !== hashEmail(email))) throw new Error('Supabase suppression response is malformed');
      return rows.length > 0;
    },
  };
}
