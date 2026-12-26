import { env } from '../config/env';

export const MIN_FORM_FILL_MS = 2500;
export const MAX_FORM_TOKEN_AGE_MS = 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5000;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function computeHmacBytes(timestamp: number, nonce: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(env.API_SECRET_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    enc.encode(`form-init.v2.${timestamp}.${nonce}`)
  );
  return new Uint8Array(sig);
}

export async function hashFormToken(token: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token)
  );
  return bytesToHex(new Uint8Array(digest)).slice(0, 48);
}

export async function generateFormToken(
  timestamp: number = Date.now(),
  nonce?: string
): Promise<string> {
  let safeNonce = nonce;
  if (!safeNonce || !/^[0-9a-f]{24,32}$/.test(safeNonce)) {
    const random = new Uint8Array(16);
    globalThis.crypto.getRandomValues(random);
    safeNonce = bytesToHex(random);
  }
  const sig = bytesToHex(await computeHmacBytes(timestamp, safeNonce));
  return `${timestamp}.${safeNonce}.${sig}`;
}

export async function verifyFormToken(
  token?: string | null,
  now: number = Date.now(),
  maxAgeMs: number = MAX_FORM_TOKEN_AGE_MS
): Promise<{
  valid: boolean;
  expired?: boolean;
  issuedAt?: number;
  elapsedMs?: number;
  tokenHash?: string;
}> {
  if (!token || typeof token !== 'string' || token.length > 256) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false };
  }
  const [tsPart, noncePart, sigPart] = parts;
  if (
    !/^\d{10,15}$/.test(tsPart) ||
    !/^[0-9a-f]{24,32}$/.test(noncePart) ||
    !/^[0-9a-f]{64}$/.test(sigPart)
  ) {
    return { valid: false };
  }
  const timestamp = Number(tsPart);
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    return { valid: false };
  }

  const providedBytes = hexToBytes(sigPart);
  if (!providedBytes) {
    return { valid: false };
  }
  const expectedBytes = await computeHmacBytes(timestamp, noncePart);
  if (!constantTimeEqualBytes(providedBytes, expectedBytes)) {
    return { valid: false };
  }

  const elapsedMs = now - timestamp;
  if (elapsedMs < -MAX_CLOCK_SKEW_MS) {
    return { valid: false };
  }
  if (elapsedMs > maxAgeMs) {
    return { valid: false, expired: true, issuedAt: timestamp, elapsedMs };
  }

  return {
    valid: true,
    issuedAt: timestamp,
    elapsedMs,
    tokenHash: await hashFormToken(token),
  };
}
