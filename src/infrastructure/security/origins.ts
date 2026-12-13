export function isLocalOrigin(url: URL): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase());
}

export function verifyCsrfOrigin(
  origin: string | null,
  referer: string | null,
  allowedOrigins: string[] = []
): boolean {
  const production = process.env.NODE_ENV === 'production';
  const preview = process.env.ALLOW_LOCAL_ORIGIN === 'true';
  const vercelOrigin = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? (/^https?:\/\//i.test(process.env.VERCEL_PROJECT_PRODUCTION_URL)
        ? process.env.VERCEL_PROJECT_PRODUCTION_URL
        : `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
    : undefined;
  const configured = [process.env.APP_URL, process.env.NEXT_PUBLIC_SITE_URL, vercelOrigin].filter(Boolean) as string[];
  const configuredOrigins = new Set(configured.flatMap((value) => {
    try { return [new URL(value).origin]; } catch { return []; }
  }));
  const localDefaults = production ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000'];
  const allowed = new Set([...configured, ...localDefaults, ...allowedOrigins].flatMap((value) => {
    try {
      const url = new URL(value);
      if (production && isLocalOrigin(url) && (!preview || !configuredOrigins.has(url.origin))) return [];
      if (production && !isLocalOrigin(url) && url.protocol !== 'https:') return [];
      return [url.origin];
    } catch { return []; }
  }));

  const headerSource = origin || referer;
  if (!headerSource) return !production;
  try {
    return allowed.has(new URL(headerSource).origin);
  } catch {
    return false;
  }
}
