export const ALLOWED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  'brandmania.co',
  'www.brandmania.co',
]);

export function isAllowedHost(host: string | null | undefined): boolean {
  if (!host) return false;
  const hostname = host.split(':')[0].toLowerCase();
  return ALLOWED_HOSTS.has(hostname) || hostname.endsWith('.vercel.app');
}
