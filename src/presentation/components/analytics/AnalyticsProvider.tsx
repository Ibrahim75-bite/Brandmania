'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { COOKIE_CONSENT_KEY } from '../compliance/consent';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function AnalyticsProvider({
  children,
  nonce,
}: {
  children: React.ReactNode;
  nonce?: string;
}) {
  const gtmId = process.env.NEXT_PUBLIC_GTM_ID;
  const [hasConsent, setHasConsent] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (stored === 'GRANTED') {
        setHasConsent(true);
      }
    } catch {
    }

    const handleConsentEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ consent: string }>;
      if (customEvent.detail?.consent === 'GRANTED') {
        setHasConsent(true);
      } else {
        setHasConsent(false);
      }
    };

    window.addEventListener('brandmania_consent_changed', handleConsentEvent);
    return () => {
      window.removeEventListener('brandmania_consent_changed', handleConsentEvent);
    };
  }, []);

  useEffect(() => {
    if (!hasConsent || !gtmId) {
      return;
    }
    if (window.location.pathname.startsWith('/privacy/verify')) {
      return;
    }

    if (!initializedRef.current) {
      initializedRef.current = true;
      const endpoint = `${window.location.origin}/_analytics`;
      const dataLayer = window.dataLayer || [];
      window.dataLayer = dataLayer;
      const gtag: (...args: unknown[]) => void = function () {
        dataLayer.push(arguments);
      };
      window.gtag = gtag;
      gtag('set', {
        transport_url: endpoint,
        anonymize_ip: true,
      });
      dataLayer.push({
        'gtm.start': new Date().getTime(),
        event: 'gtm.js',
      });
    }

    setScriptReady(true);
  }, [hasConsent, gtmId]);

  return (
    <>
      {hasConsent && gtmId && scriptReady && (
        <Script
          src={`/_analytics/gtm.js?id=${gtmId}`}
          strategy="afterInteractive"
          nonce={nonce}
        />
      )}
      {children}
    </>
  );
}
