import 'server-only';
import crypto from 'crypto';
import { env } from '../config/env';
import { hashEmail } from '../email/suppression-store';

export type PrivacyRequestType = 'DELETE_ALL_DATA' | 'EXPORT_DATA' | 'OPT_OUT_ANALYTICS';

function sign(payload: string): string {
  return crypto.createHmac('sha256', env.PRIVACY_VERIFICATION_SECRET).update(`privacy-request.v1.${payload}`).digest('hex');
}

export function generatePrivacyToken(email: string, requestType: PrivacyRequestType, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ emailHash: hashEmail(email), requestType, issuedAt: now, expiresAt: now + 86400000, issuance: crypto.randomUUID() })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifyPrivacyToken(email: string, requestType: PrivacyRequestType, token: string, now = Date.now()): boolean {
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[0-9a-f]{64}$/.test(parts[1])) return false;
  if (!crypto.timingSafeEqual(Buffer.from(parts[1]), Buffer.from(sign(parts[0])))) return false;
  try {
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return data.emailHash === hashEmail(email) && data.requestType === requestType && Number.isSafeInteger(data.issuedAt) && Number.isSafeInteger(data.expiresAt) && data.expiresAt - data.issuedAt === 86400000 && data.issuedAt <= now && now < data.expiresAt && typeof data.issuance === 'string';
  } catch { return false; }
}
