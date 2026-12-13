import { describe, it, expect } from 'vitest';
import {
  CANONICAL_PRODUCTION_ORIGIN,
  resolveSiteOrigin,
  resolveSiteUrl,
} from '@/infrastructure/config/site-origin';

describe('site-origin resolution', () => {
  it('falls back to canonical production origin when env is empty or local without opt-in', () => {
    expect(resolveSiteOrigin({ NODE_ENV: 'production' })).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(
      resolveSiteOrigin({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
        APP_URL: 'http://127.0.0.1:3000',
      })
    ).toBe(CANONICAL_PRODUCTION_ORIGIN);
  });

  it('prefers explicit HTTPS NEXT_PUBLIC_SITE_URL over APP_URL and Vercel URLs', () => {
    expect(
      resolveSiteOrigin({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'https://Brandmania.co/',
        APP_URL: 'https://alt.brandmania.co',
        VERCEL_URL: 'preview.vercel.app',
      })
    ).toBe('https://brandmania.co');
  });

  it('normalizes bare Vercel hostnames to HTTPS origins when explicit URLs are absent or local', () => {
    expect(
      resolveSiteOrigin({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
        VERCEL_PROJECT_PRODUCTION_URL: 'brandmania.co',
      })
    ).toBe('https://brandmania.co');

    expect(
      resolveSiteOrigin({
        NODE_ENV: 'production',
        VERCEL_URL: 'brandmania-preview.vercel.app',
      })
    ).toBe('https://brandmania-preview.vercel.app');
  });

  it('allows explicit loopback origin only when ALLOW_LOCAL_ORIGIN is true', () => {
    expect(
      resolveSiteOrigin({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3999',
        ALLOW_LOCAL_ORIGIN: 'true',
      })
    ).toBe('http://localhost:3999');
  });

  it('rejects non-local insecure http URLs and credentialed URLs', () => {
    expect(
      resolveSiteOrigin({
        NODE_ENV: 'production',
        NEXT_PUBLIC_SITE_URL: 'http://brandmania.co',
        APP_URL: 'https://user:pass@brandmania.co',
      })
    ).toBe(CANONICAL_PRODUCTION_ORIGIN);
  });

  it('joins pathnames cleanly without trailing slashes on root', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://brandmania.co' };
    expect(resolveSiteUrl('', env)).toBe('https://brandmania.co');
    expect(resolveSiteUrl('/', env)).toBe('https://brandmania.co');
    expect(resolveSiteUrl('/brand/graphics/og-image.png', env)).toBe(
      'https://brandmania.co/brand/graphics/og-image.png'
    );
    expect(resolveSiteUrl('work', env)).toBe('https://brandmania.co/work');
  });
});
