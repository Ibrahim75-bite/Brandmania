import { z } from 'zod';
import { isLocalOrigin } from '../security/origins';

const DEFAULT_DEV_SECRET = 'dev-secret-key-32-chars-minimum-required!';

function isStrongSecret(val: string): boolean {
  if (val.length < 32) return false;
  if (/^(dev-secret|change-me|replace[_-]|your[_-])/i.test(val)) return false;
  const uniqueChars = new Set(val).size;
  if (uniqueChars < 8) return false;
  const repeatPattern = /^(.)\1{31,}$/;
  if (repeatPattern.test(val)) return false;
  const simpleSeq = /^(012345|123456|abcdef|qwerty)/i;
  if (simpleSeq.test(val.slice(0, 6))) return false;
  return true;
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(60),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
  API_SECRET_KEY: z.string().default(DEFAULT_DEV_SECRET),
  UNSUBSCRIBE_SECRET: z.string().default(DEFAULT_DEV_SECRET),
  PRIVACY_VERIFICATION_SECRET: z.string().default('privacy-development-secret-independent-012345!'),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM_ADDRESS: z.string().email().optional(),
  OWNER_NOTIFICATION_EMAIL: z.string().email().optional(),
  CALENDLY_WEBHOOK_SECRET: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:6543/postgres'),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_BOOKING_URL: z.string().url().default('https://calendly.com/brandmania-consultation/30min'),
  VERCEL: z.string().optional(),
  TRUST_PROXY: z.string().optional(),
  CACHE_DEFAULT_TTL_MS: z.coerce.number().default(300000),
  ALLOW_LOCAL_ORIGIN: z.enum(['true', 'false']).default('false'),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const errorDetails = result.error.issues
      .map((err) => `${err.path.map(String).join('.')}: ${err.message}`)
      .join('\n');
    throw new Error(`FATAL: Application configuration validation failed. Process cannot boot safely:\n${errorDetails}`);
  }
  return result.data;
}

export const env: Env = parseEnv();

const productionSecretSchema = z.string().min(32).refine(isStrongSecret);

export function assertProductionSecret(): void {
  if (!isProduction() || process.env.NEXT_PHASE === 'phase-production-build') return;

  for (const name of ['API_SECRET_KEY', 'UNSUBSCRIBE_SECRET', 'PRIVACY_VERIFICATION_SECRET'] as const) {
    if (!productionSecretSchema.safeParse(env[name]).success) {
      throw new Error(`FATAL: ${name} must be a strong, unique production secret (min 32 chars, high entropy).`);
    }
  }

  if (env.API_SECRET_KEY === env.UNSUBSCRIBE_SECRET) {
    throw new Error('FATAL: UNSUBSCRIBE_SECRET must be independent of API_SECRET_KEY.');
  }

  if (env.PRIVACY_VERIFICATION_SECRET === 'privacy-development-secret-independent-012345!' || env.PRIVACY_VERIFICATION_SECRET === env.API_SECRET_KEY || env.PRIVACY_VERIFICATION_SECRET === env.UNSUBSCRIBE_SECRET) {
    throw new Error('FATAL: PRIVACY_VERIFICATION_SECRET must be an independent production secret.');
  }

  for (const name of ['APP_URL', 'NEXT_PUBLIC_SITE_URL'] as const) {
    const url = new URL(env[name]);
    const originOnly = url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
    const validProtocol = url.protocol === 'https:' || (env.ALLOW_LOCAL_ORIGIN === 'true' && isLocalOrigin(url) && url.protocol === 'http:');
    const validHost = !isLocalOrigin(url) || env.ALLOW_LOCAL_ORIGIN === 'true';
    if (!originOnly || !validProtocol || !validHost) {
      throw new Error(`FATAL: ${name} must be an HTTPS production origin. Local production previews require ALLOW_LOCAL_ORIGIN=true and configured loopback origins.`);
    }
  }

  const localPreview = env.ALLOW_LOCAL_ORIGIN === 'true' && [env.APP_URL, env.NEXT_PUBLIC_SITE_URL].every(value => isLocalOrigin(new URL(value)));
  if (env.ALLOW_LOCAL_ORIGIN === 'true' && !localPreview) throw new Error('FATAL: ALLOW_LOCAL_ORIGIN requires both origins to use loopback hosts.');
  if (!localPreview) {
    for (const name of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'EMAIL_FROM_ADDRESS', 'OWNER_NOTIFICATION_EMAIL'] as const) {
      if (!env[name] || /^(replace|your[_-]|re_replace)/i.test(env[name])) throw new Error(`FATAL: ${name} is required at production runtime.`);
    }
  }
}

export function assertAdapterConfiguration(): void {
  if (Boolean(env.SUPABASE_URL) !== Boolean(env.SUPABASE_SERVICE_ROLE_KEY)) throw new Error('Supabase configuration requires both URL and service role key');
  const emailValues = [env.RESEND_API_KEY, env.EMAIL_FROM_ADDRESS, env.OWNER_NOTIFICATION_EMAIL];
  if (emailValues.some(Boolean) && !emailValues.every(Boolean)) throw new Error('Email configuration requires Resend key, sender and owner addresses');
}
