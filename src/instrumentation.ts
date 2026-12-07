export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    try {
      const { assertProductionSecret } = await import('./infrastructure/config/env');
      assertProductionSecret();
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'FATAL: Production configuration validation failed.');
      process.exit(1);
    }
  }
}
