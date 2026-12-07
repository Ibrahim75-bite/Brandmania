import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { extractRequestContext } from '@/infrastructure/http/request-context';

describe('request correlation ids', () => {
  it.each(['req_abc-123.test', 'A'.repeat(64)])('keeps a valid id %s', (id) => {
    expect(extractRequestContext(new NextRequest('http://localhost/x', { headers: { 'x-request-id': id } })).requestId).toBe(id);
  });

  it.each(['req"><b>alert(1)</b>', 'id with spaces', 'a'.repeat(65), ''])('replaces invalid id %s', (id) => {
    const ctx = extractRequestContext(new NextRequest('http://localhost/x', { headers: { 'x-request-id': id } }));
    expect(ctx.requestId).toMatch(/^req_[0-9]+_[a-z0-9]+$/);
    expect(ctx.requestId.length).toBeLessThanOrEqual(64);
  });
});
