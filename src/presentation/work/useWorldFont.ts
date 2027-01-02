'use client';

import { useEffect } from 'react';
import { isSafeGoogleFontUrl } from './worldTheme';

const activeFontRefs = new Map<string, number>();

function findWorldFontLink(fontUrl: string): HTMLLinkElement | null {
  const links = document.head.querySelectorAll<HTMLLinkElement>('link[data-world-font="true"]');
  for (const link of links) {
    if (link.getAttribute('href') === fontUrl) {
      return link;
    }
  }
  return null;
}

export function useWorldFont(fontUrl?: string): void {
  useEffect(() => {
    if (typeof document === 'undefined' || !isSafeGoogleFontUrl(fontUrl)) {
      return;
    }

    const nextCount = (activeFontRefs.get(fontUrl) ?? 0) + 1;
    activeFontRefs.set(fontUrl, nextCount);

    let link = findWorldFontLink(fontUrl);
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.setAttribute('href', fontUrl);
      link.setAttribute('data-world-font', 'true');
      document.head.appendChild(link);
    }

    return () => {
      const remaining = (activeFontRefs.get(fontUrl) ?? 1) - 1;
      if (remaining <= 0) {
        activeFontRefs.delete(fontUrl);
        const currentLink = findWorldFontLink(fontUrl);
        if (currentLink?.parentNode) {
          currentLink.parentNode.removeChild(currentLink);
        }
      } else {
        activeFontRefs.set(fontUrl, remaining);
      }
    };
  }, [fontUrl]);
}
