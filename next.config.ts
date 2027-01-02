import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';
import { buildContentSecurityPolicy } from './src/infrastructure/security/csp';

const isDevelopment = process.env.NODE_ENV === 'development';

const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin',
  },
  {
    key: 'Cross-Origin-Resource-Policy',
    value: 'same-origin',
  },
  {
    key: 'Content-Security-Policy',
    value: buildContentSecurityPolicy({ isDevelopment }),
  },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  productionBrowserSourceMaps: false,
  ...(isDevelopment ? { pageExtensions: ['dev.tsx', 'tsx', 'ts', 'jsx', 'js'] } : {}),
  experimental: {
    viewTransition: true,
    scrollRestoration: true,
    optimizePackageImports: ['@phosphor-icons/react', 'zod', 'lenis'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 2678400,
  },
  async rewrites() {
    return [
      {
        source: '/_analytics/gtm.js',
        destination: 'https://www.googletagmanager.com/gtm.js',
      },
      {
        source: '/_analytics/gtag/js',
        destination: 'https://www.googletagmanager.com/gtag/js',
      },
      {
        source: '/_analytics/g/collect',
        destination: 'https://www.google-analytics.com/g/collect',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/((?!api/|privacy/verify|_next/|_analytics/|brand/|images/).*)',
        headers: [
          ...securityHeaders,
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/(llms.*\\.txt|robots.txt|sitemap.xml)',
        headers: [
          ...securityHeaders,
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          ...securityHeaders,
          {
            key: 'Cache-Control',
            value: 'private, no-cache, no-store, must-revalidate',
          },
        ],
      },
      {
        source: '/privacy/verify',
        headers: [
          ...securityHeaders.filter((h) => h.key !== 'Referrer-Policy'),
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        ],
      },
      {
        source: '/brand/:path*',
        headers: [
          ...securityHeaders,
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/images/:path*',
        headers: [
          ...securityHeaders,
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: 'ibrahim-badreldin',
  project: 'brandmania',
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  ...(!isDevelopment
    ? {
        bundleSizeOptimizations: {
          excludeDebugStatements: true,
          excludeTracing: { client: true, server: false },
          excludeReplayIframe: true,
          excludeReplayShadowDom: true,
          excludeReplayWorker: true,
        },
      }
    : {}),
});
