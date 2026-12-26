import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { extractRequestContext } from '@/infrastructure/http/request-context';
import { container } from '@/infrastructure/container';
import {
  verifyUnsubscribeToken,
  suppressEmail,
  extractEmailFromToken,
} from '@/infrastructure/email/email-templates';
import { enforceResponseFloor, uniformConfirmationResponse } from '@/infrastructure/security/vibeShield';
import {
  readBoundedBytes,
  PayloadTooLargeError,
  payloadTooLargeResponse,
} from '@/infrastructure/http/request-guards';
import { renderUnsubscribeResultPage } from './unsubscribe-page';

export const dynamic = 'force-dynamic';

async function parseEmailAndToken(
  req: NextRequest
): Promise<{ email: string | null; token: string | null }> {
  const { searchParams } = new URL(req.url);
  let email = searchParams.get('email');
  let token = searchParams.get('token');

  if (!email && token) {
    email = extractEmailFromToken(token);
  }

  if ((!email || !token) && req.method === 'POST') {
    const contentType = req.headers.get('content-type') || '';
    const bytes = await readBoundedBytes(req);
    if (bytes.byteLength > 0) {
      try {
        const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        if (contentType.includes('application/json')) {
          const parsed: unknown = JSON.parse(decoded);
          if (parsed && typeof parsed === 'object') {
            const record = parsed as Record<string, unknown>;
            const bodyEmail = typeof record.email === 'string' ? record.email : null;
            const bodyToken = typeof record.token === 'string' ? record.token : null;
            email = email || bodyEmail || (bodyToken ? extractEmailFromToken(bodyToken) : null);
            token = token || bodyToken;
          }
        } else if (contentType.includes('application/x-www-form-urlencoded')) {
          const params = new URLSearchParams(decoded);
          const formEmail = params.get('email');
          const formToken = params.get('token');
          email = email || formEmail || (formToken ? extractEmailFromToken(formToken) : null);
          token = token || formToken;
        }
      } catch {
        return { email, token };
      }
    }
  }

  return {
    email: email ? email.slice(0, 254) : null,
    token: token ? token.slice(0, 2048) : null,
  };
}

async function handleUnsubscribe(
  req: NextRequest,
  email: string,
  token: string,
  ctx: Awaited<ReturnType<typeof extractRequestContext>>
) {
  await enforceResponseFloor();

  const isValid = verifyUnsubscribeToken(email, token);
  if (!isValid) {
    return NextResponse.json(
      uniformConfirmationResponse('Invalid or expired unsubscribe token.'),
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    await suppressEmail(email);
  } catch {
    return suppressionFailure();
  }
  container.logger.audit('EMAIL_UNSUBSCRIBED', email, {
    clientIp: ctx.clientIp,
    requestId: ctx.requestId,
    method: req.method,
  });

  return NextResponse.json(
    {
      success: true,
      message: 'Successfully unsubscribed from executive communications.',
      deletionReceiptId: `del_${crypto.randomBytes(16).toString('hex')}`,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function GET(req: NextRequest) {
  const ctx = extractRequestContext(req);
  const limit = await container.rateLimiter.checkLimit(`unsub:${ctx.clientIp}`, 30, 60000);
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many requests. Please try again shortly.' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  const { email, token } = await parseEmailAndToken(req);

  if (!email || !token) {
    return NextResponse.json(
      uniformConfirmationResponse('Email address and token are required.'),
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const acceptHeader = req.headers.get('accept') || '';
  if (acceptHeader.includes('text/html')) {
    await enforceResponseFloor();

    if (verifyUnsubscribeToken(email, token)) {
      try {
        await suppressEmail(email);
      } catch {
        return suppressionFailure();
      }
      container.logger.audit('EMAIL_UNSUBSCRIBED', email, {
        clientIp: ctx.clientIp,
        requestId: ctx.requestId,
        method: req.method,
        channel: 'browser',
      });
    }

    return new Response(renderUnsubscribeResultPage(email), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  }

  return handleUnsubscribe(req, email, token, ctx);
}

export async function POST(req: NextRequest) {
  const ctx = extractRequestContext(req);
  const limit = await container.rateLimiter.checkLimit(`unsub:${ctx.clientIp}`, 30, 60000);
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many requests. Please try again shortly.' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(limit.retryAfterSeconds),
        },
      }
    );
  }

  let parsed: { email: string | null; token: string | null };
  try {
    parsed = await parseEmailAndToken(req);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return payloadTooLargeResponse(ctx.requestId);
    }
    return NextResponse.json(
      uniformConfirmationResponse('Malformed unsubscribe request.'),
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { email, token } = parsed;
  if (!email || !token) {
    return NextResponse.json(
      uniformConfirmationResponse('Email address and token are required.'),
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return handleUnsubscribe(req, email, token, ctx);
}

function suppressionFailure() {
  container.logger.error('Durable email suppression failed');
  return NextResponse.json(
    { success: false, message: 'Your request could not be completed. Please try again.' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } }
  );
}
