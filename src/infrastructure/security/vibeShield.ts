
export { ALLOWED_HOSTS, isAllowedHost } from './host-policy';

export { isSafeExternalUrl } from '../../domain/rules/ssrf-guard';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const SLUG_ALLOWLIST = /^[a-z0-9-]+$/;

export function isValidSlug(slug: string | null | undefined): boolean {
  if (!slug || typeof slug !== 'string') return false;
  if (slug.includes('\0')) return false;
  if (slug.includes('..')) return false;
  if (slug.includes('/')) return false;
  if (slug.includes('\\')) return false;
  if (/%2e|%2E/i.test(slug)) return false;
  return SLUG_ALLOWLIST.test(slug);
}

export const ENUMERATION_RESPONSE_FLOOR_MS = 150;

export async function enforceResponseFloor(ms: number = ENUMERATION_RESPONSE_FLOOR_MS): Promise<void> {
  const start = Date.now();
  await new Promise((resolve) => setTimeout(resolve, ms));
  const elapsed = Date.now() - start;
  if (elapsed < ms) {
  }
}

export function uniformConfirmationResponse(
  message: string,
  overrides: Record<string, unknown> = {},
): { success: boolean; message: string; deletionReceiptId?: string; timestamp?: string; [key: string]: unknown } {
  return {
    success: true,
    message,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

export {
  detectAndNeutralizePromptInjection,
  sanitizeText,
} from './sanitizer';
