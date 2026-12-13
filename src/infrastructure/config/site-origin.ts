import { isLocalOrigin } from '../security/origins';

export const CANONICAL_PRODUCTION_ORIGIN = 'https://brandmania.co';

function parseCandidateOrigin(raw: string | undefined, allowLocal: boolean): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;

    const local = isLocalOrigin(parsed);
    if (local) {
      return allowLocal ? parsed.origin : null;
    }

    if (parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveSiteOrigin(runtimeEnv: NodeJS.ProcessEnv = process.env): string {
  const allowLocal = runtimeEnv.ALLOW_LOCAL_ORIGIN === 'true';
  const candidates = [
    runtimeEnv.NEXT_PUBLIC_SITE_URL,
    runtimeEnv.APP_URL,
    runtimeEnv.VERCEL_PROJECT_PRODUCTION_URL,
    runtimeEnv.VERCEL_URL,
  ];

  for (const candidate of candidates) {
    const origin = parseCandidateOrigin(candidate, allowLocal);
    if (origin) return origin;
  }

  return CANONICAL_PRODUCTION_ORIGIN;
}

export function resolveSiteUrl(pathname = '', runtimeEnv: NodeJS.ProcessEnv = process.env): string {
  const origin = resolveSiteOrigin(runtimeEnv);
  if (!pathname || pathname === '/') return origin;
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${origin}${normalized}`;
}

