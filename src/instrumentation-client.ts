import * as Sentry from '@sentry/nextjs';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    enabled: true,
    tunnel: true,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV,
    dataCollection: { userInfo: false },
    beforeSend(event, hint) {
      const original = hint?.originalException;
      if (
        typeof Event !== 'undefined' &&
        original instanceof Event &&
        original.type === 'error'
      ) {
        const target = original.target;
        if (typeof HTMLLinkElement !== 'undefined' && target instanceof HTMLLinkElement) {
          return null;
        }
      }
      return event;
    },
  });
}

export const onRouterTransitionStart = dsn ? Sentry.captureRouterTransitionStart : undefined;
