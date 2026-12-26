import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { extractRequestContext } from '@/infrastructure/http/request-context';
import { container } from '@/infrastructure/container';
import { Email } from '@/domain/value-objects/email.vo';
import { suppressEmail } from '@/infrastructure/email/email-templates';
import { hashEmail } from '@/infrastructure/email/suppression-store';
import { generatePrivacyToken, verifyPrivacyToken } from '@/infrastructure/privacy/privacy-token';
import { enforceResponseFloor, uniformConfirmationResponse } from '@/infrastructure/security/vibeShield';
import {
  readBoundedJson,
  PayloadTooLargeError,
  payloadTooLargeResponse,
  isJsonContentType,
  unsupportedMediaTypeResponse,
} from '@/infrastructure/http/request-guards';
import { scheduleBackgroundTask } from '@/infrastructure/http/background-tasks';

export const dynamic = 'force-dynamic';

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
  companyName: z.string().max(200).optional(), reason: z.string().max(2000).optional(),
  requestType: z.enum(['DELETE_ALL_DATA', 'EXPORT_DATA', 'OPT_OUT_ANALYTICS']), token: z.string().min(1).max(2000).optional(),
});
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
const confirmation = () => NextResponse.json(uniformConfirmationResponse('If a verification email can be delivered, it will arrive shortly. Check your email and confirm your request within 24 hours.'), { headers });
const failure = () => NextResponse.json({ success: false, message: 'Your privacy request could not be completed. Please try again.' }, { status: 503, headers });

export async function POST(req: NextRequest) {
  const ctx = extractRequestContext(req);
  if (!isJsonContentType(req)) {
    return unsupportedMediaTypeResponse(ctx.requestId);
  }
  await enforceResponseFloor();
  const limit = await container.rateLimiter.checkLimit(`del_req:${ctx.clientIp}`, 10, 60000);
  if (!limit.allowed) return NextResponse.json(uniformConfirmationResponse('Please wait 60 seconds before submitting another privacy request.'), { headers: { ...headers, 'Retry-After': String(limit.retryAfterSeconds) } });
  let body: unknown;
  try { body = await readBoundedJson(req); } catch (error) {
    if (error instanceof PayloadTooLargeError) return payloadTooLargeResponse(ctx.requestId);
    return NextResponse.json(uniformConfirmationResponse('Malformed JSON payload.'), { headers });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return confirmation();
  const { email, requestType, token } = parsed.data;
  if (!token) {
    const verificationToken = generatePrivacyToken(email, requestType);
    const issuance = crypto.createHash('sha256').update(verificationToken).digest('hex');
    try {
      await container.jobQueue.enqueue('SEND_PRIVACY_VERIFICATION', { email, requestType, token: verificationToken }, `privacy_verify_${hashEmail(email)}_${requestType}_${issuance}`);
      scheduleBackgroundTask(() => container.jobQueue.drain());
    } catch { container.logger.error('Privacy verification enqueue failed', undefined, { requestId: ctx.requestId }); }
    return confirmation();
  }
  if (!verifyPrivacyToken(email, requestType, token)) return confirmation();
  const tokenDigest = crypto.createHash('sha256').update(token).digest('hex');
  if (!(await container.idempotency.consumeTokenAsync(`ptok_${tokenDigest.slice(0, 48)}`, 86400))) {
    return confirmation();
  }
  let recordsPurged = 0;
  try {
    if (requestType === 'DELETE_ALL_DATA') {
      await suppressEmail(email);
      for (const item of await container.inquiryRepository.findByEmail(new Email(email))) {
        if (await container.inquiryRepository.delete(item.id)) recordsPurged++;
      }
      recordsPurged += await container.bookingStore.eraseByEmail(email);
    } else if (requestType === 'EXPORT_DATA') {
      await container.jobQueue.enqueue('SEND_DATA_EXPORT', { email }, `privacy_export_${crypto.createHash('sha256').update(token).digest('hex')}`);
      scheduleBackgroundTask(() => container.jobQueue.drain());
    } else {
      await suppressEmail(email);
    }
  } catch {
    container.logger.error('Privacy request execution failed', undefined, { requestId: ctx.requestId });
    return failure();
  }
  const deletionReceiptId = `del_${crypto.randomBytes(16).toString('hex')}`;
  container.logger.audit('PRIVACY_REQUEST_COMPLETED', email, { requestId: ctx.requestId, requestType, recordsPurged, deletionReceiptId });
  return NextResponse.json({ success: true, deletionReceiptId, timestamp: new Date().toISOString(), recordsPurged, requestType,
    message: requestType === 'DELETE_ALL_DATA' ? 'Matching inquiry records and booking personal data have been erased. A hash-only communications suppression and booking deduplication tombstones are retained.'
      : requestType === 'EXPORT_DATA' ? 'Your inquiry and booking data export has been queued for delivery to your verified email address.'
        : 'Your communications opt-out has been registered. Use the cookie preferences on this device to disable optional analytics.' }, { headers });
}
