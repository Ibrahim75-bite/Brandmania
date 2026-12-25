'use client';

import dynamic from 'next/dynamic';

const EmptyBanner = () => null;

const CookieConsentBanner = dynamic(
  () =>
    import('./CookieConsentBanner')
      .then((mod) => mod.CookieConsentBanner)
      .catch(() => EmptyBanner),
  {
    ssr: false,
    loading: () => null,
  }
);

export function DeferredConsentBanner() {
  return <CookieConsentBanner />;
}
