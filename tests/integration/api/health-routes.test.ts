import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as healthGet } from '@/app/api/health/route';
import { GET as readyGet } from '@/app/api/ready/route';

describe('Health & Readiness HTTP Handlers', () => {
  it('GET /api/health should return 200 with healthy status and metadata', async () => {
    const req = new NextRequest('http://localhost:3000/api/health', {
      headers: { 'x-request-id': 'test-req-health-1' },
    });

    const response = await healthGet(req);
    expect(response.status).toBe(200);

    const json = await response.json();
    expect(json.success).toBe(true);
    expect(json.data.status).toBe('healthy');
    expect(Object.keys(json.data).sort()).toEqual(['status', 'timestamp']);
    expect(json.meta.requestId).toBe('test-req-health-1');
  });

  it('GET /api/ready should return 200 with readiness status and subsystem checks', async () => {
    const req = new NextRequest('http://localhost:3000/api/ready', {
      headers: { 'x-request-id': 'test-req-ready-1' },
    });

    const response = await readyGet(req);
    expect(response.status).toBe(200);

    const json = await response.json();
    expect(json.success).toBe(true);
    expect(json.data.status).toBe('ready');
    expect(json.data.checks.persistence.status).toBe('ok');
    expect(json.data.checks.memory.status).toBe('ok');
    expect(Object.keys(json.data).sort()).toEqual(['checks', 'status', 'timestamp']);
    expect(Object.keys(json.data.checks).sort()).toEqual(['circuitBreaker', 'memory', 'persistence', 'queue', 'rateLimiter']);
    for (const check of Object.values(json.data.checks)) {
      expect(Object.keys(check as object)).toEqual(['status']);
    }
    expect(json.meta.requestId).toBe('test-req-ready-1');
  });
});
