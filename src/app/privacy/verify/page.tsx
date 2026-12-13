import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PrivacyVerificationClient } from './PrivacyVerificationClient';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Confirm privacy request — BRANDMANIA', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function PrivacyVerificationPage() {
  return <Suspense fallback={<p>Loading privacy confirmation…</p>}><PrivacyVerificationClient /></Suspense>;
}
