import * as Sentry from '@sentry/nextjs';

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }

  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    try {
      const { assertProductionSecret } = await import('./infrastructure/config/env');
      assertProductionSecret();
      const { env, assertAdapterConfiguration } = await import('./infrastructure/config/env');
      assertAdapterConfiguration();
      if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        const { container } = await import('./infrastructure/container');
        try {
          await container.inquiryRepository.count();
          const { replayPendingBookings } = await import('./infrastructure/jobs/handlers');
          await replayPendingBookings(container.jobQueue, container.bookingStore);
          container.logger.info('Configured persistence probe completed');
        } catch (probeError) {
          if (process.env.VERCEL) {
            Sentry.captureException(probeError);
            container.logger.warn('Transient persistence probe failure on serverless cold start');
          } else {
            throw probeError;
          }
        }
      }
    } catch (error) {
      Sentry.captureException(error);
      console.error(error instanceof Error ? error.message : 'FATAL: Production configuration validation failed.');
      process.exit(1);
    }
  }
}

export const onRequestError = Sentry.captureRequestError;
