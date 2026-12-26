'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import styles from './PrivacyVerification.module.css';

export function PrivacyVerificationClient() {
  const params = useSearchParams();
  const [credentials] = useState(() => ({
    email: params.get('email'),
    token: params.get('token'),
    requestType: params.get('type'),
  }));
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ message: string; deletionReceiptId?: string; recordsPurged?: number } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch {
        return;
      }
    }
  }, []);

  const { email, token, requestType } = credentials;
  const valid = Boolean(email && token && ['DELETE_ALL_DATA', 'EXPORT_DATA', 'OPT_OUT_ANALYTICS'].includes(requestType ?? ''));

  async function confirm() {
    setPending(true);
    try {
      const response = await fetch('/api/v1/privacy/deletion-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token, requestType }),
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });
      const data = await response.json();
      setResult({
        message: data.message ?? 'Your request could not be completed. Please request a new verification email.',
        deletionReceiptId: response.ok && data.success ? data.deletionReceiptId : undefined,
        recordsPurged: data.recordsPurged,
      });
    } catch {
      setResult({ message: 'Your request could not be completed. Please try again.' });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="privacy-heading">
        <p className={styles.label}>BRANDMANIA / Privacy</p>
        <h1 id="privacy-heading">Confirm your privacy request</h1>
        <p>
          {requestType === 'DELETE_ALL_DATA'
            ? 'Confirm to erase matching inquiry records and booking personal data. This action cannot be undone.'
            : requestType === 'EXPORT_DATA'
              ? 'Confirm to receive your inquiry and booking records at your verified email address.'
              : 'Confirm your communications opt-out. Optional analytics preferences can be changed on this device.'}
        </p>
        <p>Opening this page makes no changes. Verification links expire after 24 hours.</p>
        {result ? (
          <div role="status">
            <p>{result.message}</p>
            {result.deletionReceiptId && (
              <>
                <p>Receipt: {result.deletionReceiptId}</p>
                <p>Records erased: {result.recordsPurged ?? 0}</p>
              </>
            )}
          </div>
        ) : valid ? (
          <button type="button" onClick={confirm} disabled={pending}>
            {pending ? 'Processing request…' : 'Confirm request'}
          </button>
        ) : (
          <p role="alert">This verification link is incomplete. Request a new link from the privacy portal.</p>
        )}
        <a href="/privacy#data-deletion">Return to privacy portal</a>
      </section>
    </main>
  );
}
