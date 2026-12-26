
import 'server-only';
import crypto from 'crypto';

export interface VerifyWebhookOptions {
  payload: string | Buffer;
  signatureHeader: string | null;
  secret: string;
  toleranceSeconds?: number;
  requireTimestamp?: boolean;
}

export interface WebhookVerificationResult {
  isValid: boolean;
  error?: string;
  timestamp?: number;
}

export function verifyWebhookSignature({
  payload,
  signatureHeader,
  secret,
  toleranceSeconds = 300,
  requireTimestamp = false,
}: VerifyWebhookOptions): WebhookVerificationResult {
  if (!signatureHeader) {
    return { isValid: false, error: 'SIGNATURE_HEADER_MISSING' };
  }
  if (!secret) {
    return { isValid: false, error: 'SECRET_KEY_MISSING' };
  }

  const payloadBytes = typeof payload === 'string' ? Buffer.from(payload) : payload;
  if (requireTimestamp && !/^t=\d+,v1=[0-9a-fA-F]{64}$/.test(signatureHeader)) return { isValid: false, error: 'SIGNATURE_FORMAT_INVALID' };

  if (signatureHeader.includes('t=') && signatureHeader.includes('v1=')) {
    const parts = signatureHeader.split(',');
    let timestampStr = '';
    let signatureHex = '';

    for (const part of parts) {
      const [key, value] = part.trim().split('=');
      if (key === 't') timestampStr = value;
      if (key === 'v1') signatureHex = value;
    }

    if (!/^\d+$/.test(timestampStr) || !/^[0-9a-fA-F]{64}$/.test(signatureHex)) {
      return { isValid: false, error: 'SIGNATURE_FORMAT_INVALID' };
    }

    const timestamp = Number(timestampStr);
    if (!Number.isSafeInteger(timestamp)) {
      return { isValid: false, error: 'TIMESTAMP_INVALID' };
    }

    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > toleranceSeconds) {
      return { isValid: false, error: 'TIMESTAMP_EXPIRED', timestamp };
    }

    const signedPayload = Buffer.concat([Buffer.from(`${timestampStr}.`), payloadBytes]);
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(signedPayload)
      .digest('hex');

    const signatureBuffer = Buffer.from(signatureHex, 'hex');
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');

    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      return { isValid: false, error: 'SIGNATURE_MISMATCH', timestamp };
    }

    return { isValid: true, timestamp };
  }

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payloadBytes)
    .digest('hex');

  const cleanHeader = signatureHeader.replace(/^sha256=/, '');
  const signatureBuffer = Buffer.from(cleanHeader, 'hex');
  const expectedBuffer = Buffer.from(expectedSignature, 'hex');

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return { isValid: false, error: 'SIGNATURE_MISMATCH' };
  }

  return { isValid: true };
}
