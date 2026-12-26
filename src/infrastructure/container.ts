import 'server-only';
import { env, assertAdapterConfiguration, assertProductionSecret } from './config/env';
import { StructuredLogger } from './logging/logger';
import { MemoryRateLimiter, SupabaseRateLimiter } from './security/rate-limiter';
import { MemoryCacheStore } from './cache/memory-cache';
import { InMemoryJobQueue } from './jobs/memory-job-queue';
import { InMemoryInquiryRepository } from './persistence/in-memory-inquiry.repository';
import { SystemClock } from '../application/ports/clock.port';
import { SubmitInquiryUseCase } from '../application/use-cases/submit-inquiry.use-case';
import { GetSystemHealthUseCase } from '../application/use-cases/get-system-health.use-case';
import { TelemetryMonitor, telemetryMonitor } from './observability/telemetry-monitor';
import type { IInquiryRepository } from '../domain/repositories/inquiry.repository.interface';
import type { IEmailSender } from '../application/ports/email.port';
import type { BookingStore } from '../application/ports/booking-store.port';
import { SupabaseInquiryRepository } from './persistence/supabase-inquiry.repository';
import { createInMemorySuppressionStore, createSupabaseSuppressionStore } from './email/suppression-store';
import { setSuppressionStore } from './email/email-templates';
import { createInMemoryBookingStore, createSupabaseBookingStore } from './persistence/booking-store';
import { createLogEmailAdapter } from './email/log-email.adapter';
import { createResendEmailAdapter } from './email/resend-email.adapter';
import { registerNotificationHandlers } from './jobs/handlers';
import { createInquiryExporter } from './privacy/inquiry-export';
import { KeyedMutex, keyedMutex } from './security/mutex';
import { IdempotencyStore, idempotencyStore } from './security/idempotency';

export class Container {
  private static instance: Container;

  public readonly clock: SystemClock;
  public readonly logger: StructuredLogger;
  public readonly rateLimiter: MemoryRateLimiter | SupabaseRateLimiter;
  public readonly cache: MemoryCacheStore;
  public readonly jobQueue: InMemoryJobQueue;
  public readonly inquiryRepository: IInquiryRepository;
  public readonly bookingStore: BookingStore;
  public readonly emailSender: IEmailSender;
  public readonly telemetryMonitor: TelemetryMonitor;
  public readonly mutex: KeyedMutex;
  public readonly idempotency: IdempotencyStore;

  public readonly submitInquiryUseCase: SubmitInquiryUseCase;
  public readonly getSystemHealthUseCase: GetSystemHealthUseCase;

  private constructor() {
    assertAdapterConfiguration();
    assertProductionSecret();
    this.clock = new SystemClock();
    this.logger = new StructuredLogger(env.LOG_LEVEL as any, 'brandmania-platform');
    this.rateLimiter =
      env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
        ? new SupabaseRateLimiter(
            env.SUPABASE_URL,
            env.SUPABASE_SERVICE_ROLE_KEY,
            env.RATE_LIMIT_MAX_REQUESTS,
            env.RATE_LIMIT_WINDOW_MS
          )
        : new MemoryRateLimiter(
            env.RATE_LIMIT_MAX_REQUESTS,
            env.RATE_LIMIT_WINDOW_MS
          );
    this.cache = new MemoryCacheStore(env.CACHE_DEFAULT_TTL_MS);
    this.jobQueue = new InMemoryJobQueue({
      onJobError: ({ jobName, jobId, errorMessage, attempt, deadLettered }) => {
        this.logger.error('Background job attempt failed', undefined, { jobName, jobId, errorMessage, attempt, deadLettered });
      },
    });
    this.inquiryRepository = env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? new SupabaseInquiryRepository(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY) : new InMemoryInquiryRepository();
    this.bookingStore = env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseBookingStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY) : createInMemoryBookingStore();
    const suppression = env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseSuppressionStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY) : createInMemorySuppressionStore();
    setSuppressionStore(suppression);
    this.emailSender = env.RESEND_API_KEY && env.EMAIL_FROM_ADDRESS
      ? createResendEmailAdapter({ apiKey: env.RESEND_API_KEY, fromAddress: env.EMAIL_FROM_ADDRESS, suppression }) : createLogEmailAdapter(suppression);
    this.telemetryMonitor = telemetryMonitor;
    this.mutex = keyedMutex;
    this.idempotency =
      env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
        ? new IdempotencyStore(
            24 * 60 * 60 * 1000,
            env.SUPABASE_URL,
            env.SUPABASE_SERVICE_ROLE_KEY
          )
        : idempotencyStore;

    registerNotificationHandlers(this.jobQueue, { repository: this.inquiryRepository, bookings: this.bookingStore, emailSender: this.emailSender,
      exportInquiries: createInquiryExporter(this.inquiryRepository, env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
      ownerEmail: env.OWNER_NOTIFICATION_EMAIL ?? 'owner@localhost', appUrl: env.APP_URL,
      bookingUrl: process.env.NEXT_PUBLIC_BOOKING_URL || 'https://calendly.com/brandmania-consultation/30min',
      logger: this.logger });

    this.submitInquiryUseCase = new SubmitInquiryUseCase(
      this.inquiryRepository,
      this.logger,
      this.jobQueue,
      this.clock,
      this.rateLimiter,
      this.cache,
      this.idempotency
    );

    this.getSystemHealthUseCase = new GetSystemHealthUseCase(
      this.inquiryRepository,
      this.rateLimiter,
      this.clock,
      this.jobQueue,
      () => this.telemetryMonitor.isCircuitBreakerTripped()
    );
  }

  public static getInstance(): Container {
    if (!Container.instance) {
      Container.instance = new Container();
    }
    return Container.instance;
  }
}

export const container = Container.getInstance();
