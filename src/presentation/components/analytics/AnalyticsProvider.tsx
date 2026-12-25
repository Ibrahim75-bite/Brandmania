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
  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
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
    if (!hasConsent || !gaId) {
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
      gtag('set', { transport_url: endpoint });
      gtag('js', new Date());
      gtag('config', gaId, {
        page_path: window.location.pathname,
        anonymize_ip: true,
        transport_url: endpoint,
      });
    }

    setScriptReady(true);
  }, [hasConsent, gaId]);

  return (
    <>
      {hasConsent && gaId && scriptReady && (
        <Script
          src={`/_analytics/gtag/js?id=${gaId}`}
          strategy="afterInteractive"
          nonce={nonce}
        />
      )}
      {children}
    </>
  );
}
