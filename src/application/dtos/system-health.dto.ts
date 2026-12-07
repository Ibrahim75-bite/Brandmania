export interface HealthCheckDto {
  status: 'healthy';
  timestamp: string;
}

export interface ReadinessCheckDto {
  status: 'ready' | 'not_ready';
  checks: {
    memory: {
      status: 'ok' | 'warning' | 'critical';
    };
    persistence: {
      status: 'ok' | 'error';
    };
    rateLimiter: {
      status: 'ok' | 'error';
    };
    queue: {
      status: 'ok' | 'warning' | 'error';
    };
    circuitBreaker: {
      status: 'ok' | 'tripped';
    };
  };
  timestamp: string;
}
