import { IInquiryRepository } from '../../domain/repositories/inquiry.repository.interface';
import { IRateLimiter } from '../ports/rate-limiter.port';
import { IClock } from '../ports/clock.port';
import { IJobQueue } from '../ports/job-queue.port';
import { HealthCheckDto, ReadinessCheckDto } from '../dtos/system-health.dto';

export class GetSystemHealthUseCase {
  constructor(
    private readonly inquiryRepository: IInquiryRepository,
    private readonly rateLimiter: IRateLimiter,
    private readonly clock: IClock,
    private readonly jobQueue?: IJobQueue,
    private readonly getCircuitBreakerStatus?: () => boolean
  ) {}

  public getLiveness(): HealthCheckDto {
    return {
      status: 'healthy',
      timestamp: this.clock.now().toISOString(),
    };
  }

  public async getReadiness(): Promise<ReadinessCheckDto> {
    const memory = process.memoryUsage();
    const heapUsedMb = Math.round((memory.heapUsed / 1024 / 1024) * 100) / 100;

    let memoryStatus: 'ok' | 'warning' | 'critical' = 'ok';
    if (heapUsedMb > 1024) memoryStatus = 'critical';
    else if (heapUsedMb > 512) memoryStatus = 'warning';

    let persistenceStatus: 'ok' | 'error' = 'ok';

    try {
      await this.inquiryRepository.count();
    } catch {
      persistenceStatus = 'error';
    }

    let rateLimiterStatus: 'ok' | 'error' = 'ok';
    try {
      await this.rateLimiter.checkLimit('health_probe_check', 1000, 1000);
    } catch {
      rateLimiterStatus = 'error';
    }

    const deadLetterCount = this.jobQueue ? this.jobQueue.getDeadLetterJobs().length : 0;
    const queueStatus = deadLetterCount === 0 ? 'ok' : deadLetterCount < 5 ? 'warning' : 'error';

    const isCircuitBreakerTripped = this.getCircuitBreakerStatus ? this.getCircuitBreakerStatus() : false;
    const circuitBreakerCheck = {
      status: (isCircuitBreakerTripped ? 'tripped' : 'ok') as 'ok' | 'tripped',
    };

    const isReady =
      memoryStatus !== 'critical' &&
      persistenceStatus === 'ok' &&
      rateLimiterStatus === 'ok' &&
      !isCircuitBreakerTripped &&
      queueStatus !== 'error';

    return {
      status: isReady ? 'ready' : 'not_ready',
      checks: {
        memory: {
          status: memoryStatus,
        },
        persistence: {
          status: persistenceStatus,
        },
        rateLimiter: {
          status: rateLimiterStatus,
        },
        queue: { status: queueStatus },
        circuitBreaker: circuitBreakerCheck,
      },
      timestamp: this.clock.now().toISOString(),
    };
  }
}
