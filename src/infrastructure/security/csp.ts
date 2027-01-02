export interface CspBuildOptions {
  isDevelopment: boolean;
  nonce?: string;
  scriptHashes?: readonly string[];
}

export function createCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function buildContentSecurityPolicy({
  isDevelopment,
  nonce,
  scriptHashes = [],
}: CspBuildOptions): string {
  const scriptSources = ["'self'"];

  if (isDevelopment) {
    scriptSources.push("'unsafe-eval'", "'unsafe-inline'");
  }

  if (nonce) {
    scriptSources.push(`'nonce-${nonce}'`, "'strict-dynamic'");
  } else if (scriptHashes.length > 0) {
    for (const hash of Array.from(new Set(scriptHashes)).sort()) {
      scriptSources.push(hash.startsWith("'sha256-") ? hash : `'sha256-${hash}'`);
    }
  }

  scriptSources.push('https://www.googletagmanager.com');

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://www.google.com https://o4512660981481472.ingest.us.sentry.io",
    "worker-src 'self' blob:",
    "frame-src 'self' https://calendly.com https://*.calendly.com",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isDevelopment ? [] : ['upgrade-insecure-requests']),
  ];

  return directives.join('; ');
}
