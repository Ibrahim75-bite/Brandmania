import crypto from 'crypto';
import { env } from '../config/env';
import type { EmailSuppressionPort } from '../../application/ports/email-suppression.port';
import { createInMemorySuppressionStore } from './suppression-store';

const UNSUBSCRIBE_SECRET = env.UNSUBSCRIBE_SECRET;

let suppressionStore: EmailSuppressionPort = createInMemorySuppressionStore();

export function setSuppressionStore(store: EmailSuppressionPort): void {
  suppressionStore = store;
}

export function escapeEmailHtml(text: string): string {
  return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

function signPayload(payload: string): string {
  return crypto.createHmac('sha256', UNSUBSCRIBE_SECRET).update(payload).digest('hex');
}

export function generateUnsubscribeToken(email: string): string {
  const normalized = email.toLowerCase().trim();
  const encodedEmail = Buffer.from(normalized).toString('base64url');
  const signature = signPayload(encodedEmail);
  return `${encodedEmail}.${signature}`;
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  if (!email || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedEmail, signature] = parts;
  const expectedSignature = signPayload(encodedEmail);
  if (!/^[0-9a-f]{64}$/.test(signature)) return false;
  const sigValid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  if (!sigValid) return false;
  const normalizedEmail = email.toLowerCase().trim();
  const encodedNormalized = Buffer.from(normalizedEmail).toString('base64url');
  if (encodedEmail !== encodedNormalized) return false;
  return true;
}

export function extractEmailFromToken(token: string): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedEmail, signature] = parts;
  const expectedSignature = signPayload(encodedEmail);
  if (!/^[0-9a-f]{64}$/.test(signature)) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) return null;
  try {
    return Buffer.from(encodedEmail, 'base64url').toString('utf-8');
  } catch {
    return null;
  }
}

export async function suppressEmail(email: string): Promise<void> {
  await suppressionStore.suppress(email);
}

export async function isEmailSuppressed(email: string): Promise<boolean> {
  return suppressionStore.isSuppressed(email);
}

export interface ExecutiveEmailParams {
  to: string;
  subject: string;
  bodyText: string;
  bodyHtml?: string;
  baseUrl?: string;
}

export interface PreparedEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: {
    'List-Unsubscribe': string;
    'List-Unsubscribe-Post': string;
    [key: string]: string;
  };
  unsubscribeUrl: string;
}

export function buildExecutiveEmail({
  to,
  subject,
  bodyText,
  bodyHtml,
  baseUrl = env.APP_URL,
}: ExecutiveEmailParams): PreparedEmail {
  const token = generateUnsubscribeToken(to);
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const unsubscribeUrl = `${cleanBase}/api/v1/communications/unsubscribe?token=${encodeURIComponent(token)}`;

  const footerText = `\n\n---\nBRANDMANIA — Strategic Brand & Commercial Advisory\nUnsubscribe from executive briefings & communications: ${unsubscribeUrl}`;
  const text = `${bodyText}${footerText}`;

  const defaultHtmlBody = bodyHtml || `<p style="font-family: sans-serif; font-size: 15px; color: #111;">${escapeEmailHtml(bodyText).replace(/\n/g, '<br/>')}</p>`;
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #111;">
      ${defaultHtmlBody}
      <hr style="border: 0; border-top: 1px solid #E5E7EB; margin: 32px 0 16px;" />
      <p style="font-size: 12px; color: #6B7280; line-height: 1.5;">
        BRANDMANIA — Strategic Brand &amp; Commercial Advisory<br />
        <a href="${unsubscribeUrl}" style="color: #6B7280; text-decoration: underline;">
          Unsubscribe from executive briefings &amp; communications
        </a>
      </p>
    </div>
  `.trim();

  return {
    to,
    subject,
    text,
    html,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    unsubscribeUrl,
  };
}
