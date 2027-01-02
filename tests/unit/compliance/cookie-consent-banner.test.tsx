import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { CookieConsentBanner, COOKIE_CONSENT_KEY } from '@/presentation/components/compliance/CookieConsentBanner';

describe('CookieConsentBanner interaction reveal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('does not auto-reveal after timers elapse', () => {
    render(<CookieConsentBanner />);

    act(() => {
      vi.advanceTimersByTime(10000);
    });

    expect(screen.queryByRole('region', { name: 'Cookie and Privacy Consent' })).toBeNull();
  });

  it.each(['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'])(
    'reveals on %s when no consent is stored',
    (eventName) => {
      render(<CookieConsentBanner />);

      act(() => {
        window.dispatchEvent(new Event(eventName));
      });

      expect(screen.queryByRole('region', { name: 'Cookie and Privacy Consent' })).not.toBeNull();
    }
  );

  it('does not reveal when consent is already stored', () => {
    window.localStorage.setItem(COOKIE_CONSENT_KEY, 'GRANTED');
    render(<CookieConsentBanner />);

    act(() => {
      window.dispatchEvent(new Event('keydown'));
    });

    expect(screen.queryByRole('region', { name: 'Cookie and Privacy Consent' })).toBeNull();
  });

  it('stores the selected consent choice and hides the banner', () => {
    render(<CookieConsentBanner />);

    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });

    fireEvent.click(screen.getByRole('button', { name: /essential only/i }));

    expect(window.localStorage.getItem(COOKIE_CONSENT_KEY)).toBe('DENIED');
    expect(screen.queryByRole('region', { name: 'Cookie and Privacy Consent' })).toBeNull();
  });
});
