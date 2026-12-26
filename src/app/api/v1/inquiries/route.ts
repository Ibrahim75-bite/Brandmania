import { NextRequest } from 'next/server';
import { z } from 'zod';
import { container } from '@/infrastructure/container';
import { extractRequestContext } from '@/infrastructure/http/request-context';
import { apiSuccess } from '@/infrastructure/http/api-response';
import { handleHttpError } from '@/infrastructure/http/error-handler';
import { withTimeout } from '@/infrastructure/http/timeout';
import {
  readBoundedJson,
  PayloadTooLargeError,
  payloadTooLargeResponse,
  isJsonContentType,
  unsupportedMediaTypeResponse,
} from '@/infrastructure/http/request-guards';
import { scheduleBackgroundTask } from '@/infrastructure/http/background-tasks';
import { generateFormToken } from '@/infrastructure/security/form-token';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const ctx = extractRequestContext(req);
  if (!isJsonContentType(req)) {
    return unsupportedMediaTypeResponse(ctx.requestId);
  }
  const idempotencyKey = req.headers.get('Idempotency-Key') || req.headers.get('idempotency-key');
  if (!idempotencyKey) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency-Key header is required.' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey)) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'INVALID_IDEMPOTENCY_KEY', message: 'Idempotency-Key must be 1 to 128 ASCII identifier characters.' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
  const formInitToken =
    req.cookies.get('bm_form_init')?.value ||
    req.headers.get('x-form-token') ||
    null;
  if (!formInitToken) {
    return new Response(
      JSON.stringify({ success: false, error: { code: 'MISSING_FORM_TOKEN', message: 'bm_form_init token is required.' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await readBoundedJson(req);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return payloadTooLargeResponse(ctx.requestId);
    return handleHttpError(
      new z.ZodError([
        {
          code: 'custom',
          message: 'Malformed JSON payload in request body',
          path: [],
        },
      ]),
      ctx.requestId
    );
  }

  try {
    const intakeResult = await withTimeout(
      container.submitInquiryUseCase.processIntake({
        payload: rawBody,
        context: {
          clientIp: ctx.clientIp,
          requestId: ctx.requestId,
          idempotencyKey,
          formInitToken,
        },
      }),
      8000,
      'SubmitInquiryIntakePipeline'
    );

    if (intakeResult.status === 'IDEMPOTENT_REPLAY') {
      return new Response(JSON.stringify(intakeResult.body), {
        status: intakeResult.statusCode,
        headers: {
          'Content-Type': 'application/json',
          ...intakeResult.headers,
        },
      });
    }

    if (
      intakeResult.status === 'CONCURRENT_IN_FLIGHT' ||
      intakeResult.status === 'RATE_LIMIT_EXCEEDED' ||
      intakeResult.status === 'SPAM_REJECTED' ||
      intakeResult.status === 'TIME_LOCK_VIOLATION'
    ) {
      return new Response(
        JSON.stringify({
          success: false,
          error: intakeResult.error,
        }),
        {
          status: intakeResult.statusCode,
          headers: {
            'Content-Type': 'application/json',
            'X-Request-Id': ctx.requestId,
            ...intakeResult.headers,
          },
        }
      );
    }

    scheduleBackgroundTask(() => container.jobQueue.drain());

    const response = apiSuccess(intakeResult.data, ctx.requestId, 201);
    for (const [key, value] of Object.entries(intakeResult.headers)) {
      response.headers.set(key, value);
    }
    const nextFormToken = await generateFormToken();
    response.cookies.set('bm_form_init', nextFormToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 3600,
    });
    return response;
  } catch (err) {
    return handleHttpError(err, ctx.requestId);
  }
}
