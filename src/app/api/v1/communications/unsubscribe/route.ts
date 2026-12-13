import { NextRequest, NextResponse } from 'next/server';
import { extractRequestContext } from '@/infrastructure/http/request-context';
import { container } from '@/infrastructure/container';
import {
  verifyUnsubscribeToken,
  suppressEmail,
  extractEmailFromToken,
} from '@/infrastructure/email/email-templates';
import { enforceResponseFloor, uniformConfirmationResponse } from '@/infrastructure/security/vibeShield';
import crypto from 'crypto';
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
    try {
      if (contentType.includes('application/json')) {
        const body = await req.json();
        email = email || body.email || (body.token ? extractEmailFromToken(body.token) : null);
        token = token || body.token;
      } else if (contentType.includes('application/x-www-form-urlencoded')) {
        const formData = await req.formData();
        email = email || (formData.get('email') as string | null) || (formData.get('token') ? extractEmailFromToken(formData.get('token') as string) : null);
        token = token || (formData.get('token') as string | null);
      }
    } catch {
    }
  }

  return { email, token };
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
      { status: 200 }
    );
  }

  try { await suppressEmail(email); } catch { return suppressionFailure(); }
  container.logger.audit('EMAIL_UNSUBSCRIBED', email, {
    clientIp: ctx.clientIp,
    requestId: ctx.requestId,
    method: req.method,
  });

  return NextResponse.json(
    {
      success: true,
      message: 'Successfully unsubscribed from executive communications.',
      deletionReceiptId: `del_${crypto.randomBytes(6).toString('hex')}_${Date.now().toString(36)}`,
    },
    { status: 200 }
  );
}

export async function GET(req: NextRequest) {
  const ctx = extractRequestContext(req);
  const { email, token } = await parseEmailAndToken(req);

  if (!email || !token) {
    return NextResponse.json(
      uniformConfirmationResponse('Email address and token are required.'),
      { status: 200 }
    );
  }

  const acceptHeader = req.headers.get('accept') || '';
  if (acceptHeader.includes('text/html')) {
    await enforceResponseFloor();

    if (verifyUnsubscribeToken(email, token)) {
      try { await suppressEmail(email); } catch { return suppressionFailure(); }
      container.logger.audit('EMAIL_UNSUBSCRIBED', email, {
        clientIp: ctx.clientIp,
        requestId: ctx.requestId,
        method: req.method,
        channel: 'browser',
      });
    }

    return new Response(renderUnsubscribeResultPage(email), {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  return handleUnsubscribe(req, email, token, ctx);
}

export async function POST(req: NextRequest) {
  const ctx = extractRequestContext(req);
  const { email, token } = await parseEmailAndToken(req);

  if (!email || !token) {
    return NextResponse.json(
      uniformConfirmationResponse('Email address and token are required.'),
      { status: 200 }
    );
  }

  return handleUnsubscribe(req, email, token, ctx);
}

function suppressionFailure() {
  container.logger.error('Durable email suppression failed');
  return NextResponse.json({ success: false, message: 'Your request could not be completed. Please try again.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}
