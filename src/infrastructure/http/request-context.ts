import { isIP } from 'node:net';
import { NextRequest } from 'next/server';

export interface RequestContext {
  requestId: string;
  clientIp: string;
  userAgent: string;
}

function parseValidIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate || candidate.length > 64) return null;
  if (candidate.startsWith('[') && candidate.includes(']')) {
    candidate = candidate.slice(1, candidate.indexOf(']'));
  }
  return isIP(candidate) !== 0 ? candidate : null;
}

function extractRightmostValidIp(headerValue: string | null): string | null {
  if (!headerValue) return null;
  const parts = headerValue.split(',');
  for (let i = parts.length - 1; i >= 0; i--) {
    const valid = parseValidIp(parts[i]);
    if (valid) return valid;
  }
  return null;
}

function extractClientIp(req: NextRequest): string {
  if (process.env.VERCEL === '1') {
    const vercelIp = extractRightmostValidIp(req.headers.get('x-vercel-forwarded-for'));
    if (vercelIp) return vercelIp;

    const realIp = parseValidIp(req.headers.get('x-real-ip'));
    if (realIp) return realIp;

    const forwardedIp = extractRightmostValidIp(req.headers.get('x-forwarded-for'));
    if (forwardedIp) return forwardedIp;

    return '127.0.0.1';
  }

  if (process.env.TRUST_PROXY === 'true') {
    const realIp = parseValidIp(req.headers.get('x-real-ip'));
    if (realIp) return realIp;

    const forwardedIp = extractRightmostValidIp(req.headers.get('x-forwarded-for'));
    if (forwardedIp) return forwardedIp;
  }

  return '127.0.0.1';
}

export function extractRequestContext(req: NextRequest): RequestContext {
  const suppliedId = req.headers.get('x-request-id');
  const requestId =
    suppliedId && /^[A-Za-z0-9._-]{1,64}$/.test(suppliedId)
      ? suppliedId
      : `req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  const clientIp = extractClientIp(req);
  const userAgent = (req.headers.get('user-agent') || 'unknown').slice(0, 512);

  return {
    requestId,
    clientIp,
    userAgent,
  };
}
