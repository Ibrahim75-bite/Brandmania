'use client';

import dynamic from 'next/dynamic';

const CookieConsentBanner = dynamic(
  () => import('./CookieConsentBanner').then((mod) => mod.CookieConsentBanner),
  {
    ssr: false,
    loading: () => null,
  }
);

export function DeferredConsentBanner() {
  return <CookieConsentBanner />;
}
