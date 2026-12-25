export interface CspBuildOptions {
  isDevelopment: boolean;
  nonce?: string;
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
}: CspBuildOptions): string {
  const scriptSources = ["'self'"];
  if (isDevelopment) {
    scriptSources.push("'unsafe-eval'");
  }
  if (nonce) {
    scriptSources.push(`'nonce-${nonce}'`, "'strict-dynamic'");
  }
  scriptSources.push('https://www.googletagmanager.com');

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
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

