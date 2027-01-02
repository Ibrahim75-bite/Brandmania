import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { Header } from '@/presentation/components/layout/Header';
import { CommandMenu } from '@/presentation/components/navigation/CommandMenu';
import { BookingModal } from '@/presentation/components/modals/BookingModal';
import { CookieConsentBanner } from '@/presentation/components/compliance/CookieConsentBanner';
import { ConsultationHero } from '@/app/consultation/ConsultationHero';
import { ConsultationClient } from '@/app/consultation/ConsultationClient';

const mockPush = vi.fn();
let mockPathname = '/';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname,
}));

const headerCssPath = path.resolve(
  process.cwd(),
  'src/presentation/components/layout/Header.module.css'
);
const consultationCssPath = path.resolve(
  process.cwd(),
  'src/app/consultation/Consultation.module.css'
);

describe('Live Device Regression Fixes — Mobile Drawer Portal & /consultation Hero Alignment', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockPathname = '/';
    document.body.style.overflow = '';
    window.localStorage.clear();
  });

  afterEach(() => {
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  describe('Bug 1: Portaled Mobile Drawer & Fixed Overlays Outside backdrop-filter Ancestors', () => {
    it('portals mobile navigation drawer directly to document.body outside <header>, locks body scroll, exposes 44px targets + CTA, and closes via Escape, backdrop click, close button, and route change', () => {
      const { container, rerender } = render(<Header />);
      const header = container.querySelector('header');
      expect(header).not.toBeNull();

      const toggle = screen.getByTestId('mobile-nav-toggle');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByTestId('mobile-nav-drawer-overlay')).toBeNull();

      fireEvent.click(toggle);

      const overlay = screen.getByTestId('mobile-nav-drawer-overlay');
      const drawer = screen.getByTestId('mobile-nav-drawer');

      expect(header?.contains(overlay)).toBe(false);
      expect(overlay.parentElement).toBe(document.body);
      expect(document.body.style.overflow).toBe('hidden');
      expect(toggle.getAttribute('aria-expanded')).toBe('true');

      const nav = within(drawer).getByRole('navigation', { name: 'Mobile Navigation' });
      const links = within(nav).getAllByRole('link');
      expect(links.length).toBeGreaterThanOrEqual(5);
      expect(screen.getByTestId('mobile-nav-consultation-cta').getAttribute('href')).toBe(
        '/consultation'
      );

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByTestId('mobile-nav-drawer-overlay')).toBeNull();
      expect(document.body.style.overflow).toBe('');

      fireEvent.click(toggle);
      const overlayForBackdrop = screen.getByTestId('mobile-nav-drawer-overlay');
      fireEvent.click(overlayForBackdrop);
      expect(screen.queryByTestId('mobile-nav-drawer-overlay')).toBeNull();
      expect(document.body.style.overflow).toBe('');

      fireEvent.click(toggle);
      fireEvent.click(screen.getByTestId('mobile-nav-close'));
      expect(screen.queryByTestId('mobile-nav-drawer-overlay')).toBeNull();

      fireEvent.click(toggle);
      expect(screen.getByTestId('mobile-nav-drawer-overlay')).toBeTruthy();
      mockPathname = '/work';
      rerender(<Header />);
      expect(screen.queryByTestId('mobile-nav-drawer-overlay')).toBeNull();
      expect(document.body.style.overflow).toBe('');
    });

    it('declares 100dvh full-viewport drawer overlay/sheet with safe-area padding and >=44px targets in Header.module.css', () => {
      const css = fs.readFileSync(headerCssPath, 'utf8');
      expect(css).toMatch(/\.drawerOverlay\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;[^}]*height:\s*100dvh;[^}]*z-index:\s*1000;/);
      expect(css).toMatch(/\.drawer\s*\{[^}]*height:\s*100dvh;[^}]*overflow-y:\s*auto;/);
      expect(css).toContain('env(safe-area-inset-bottom');
      expect(css).toMatch(/\.drawerClose\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
      expect(css).toMatch(/\.drawerLink\s*\{[^}]*min-height:\s*44px;[^}]*min-width:\s*44px;/);
    });

    it('portals CommandMenu, BookingModal, and CookieConsentBanner directly to document.body outside any wrapper ancestor', () => {
      const { container: cmdContainer, unmount: unmountCmd } = render(
        <div style={{ backdropFilter: 'blur(16px)' }} data-testid="trap-cmd">
          <CommandMenu isOpen={true} onClose={vi.fn()} />
        </div>
      );
      const cmdDialog = screen.getByTestId('command-menu-dialog');
      expect(cmdContainer.contains(cmdDialog)).toBe(false);
      expect(cmdDialog.parentElement).toBe(document.body);
      unmountCmd();

      const { container: modalContainer, unmount: unmountModal } = render(
        <div style={{ transform: 'translateZ(0)' }} data-testid="trap-modal">
          <BookingModal isOpen={true} onClose={vi.fn()} clientName="Test Executive" />
        </div>
      );
      const modalOverlay = screen.getByTestId('booking-modal-overlay');
      expect(modalContainer.contains(modalOverlay)).toBe(false);
      expect(modalOverlay.parentElement).toBe(document.body);
      unmountModal();

      const { container: cookieContainer, unmount: unmountCookie } = render(
        <div style={{ backdropFilter: 'blur(12px)' }} data-testid="trap-cookie">
          <CookieConsentBanner />
        </div>
      );
      fireEvent.scroll(window);
      const banner = screen.getByTestId('cookie-consent-banner');
      expect(cookieContainer.contains(banner)).toBe(false);
      expect(banner.parentElement).toBe(document.body);
      unmountCookie();
    });
  });

  describe('Bug 2: /consultation Hero Container Alignment, 2-Column Executive Grid & Header CTA', () => {
    it('aligns ConsultationHero and ConsultationClient inside matching shared Container gutters and renders the right-side Briefing Specification card', () => {
      const { container: heroContainer } = render(<ConsultationHero />);
      const heroSection = screen.getByTestId('consultation-hero');
      const heroGrid = screen.getByTestId('consultation-hero-grid');
      const heroSpec = screen.getByTestId('consultation-hero-spec');

      const heroInnerContainer = heroGrid.parentElement as HTMLElement;
      expect(heroInnerContainer.getAttribute('data-layout-container')).toBe('full');
      expect(heroInnerContainer.style.maxWidth).toBe('1480px');
      expect(heroInnerContainer.style.margin).toContain('auto');
      expect(heroSection.contains(heroSpec)).toBe(true);

      expect(within(heroSpec).getByText('Briefing Specification')).toBeTruthy();
      expect(within(heroSpec).getByText('Executive Qualification & Scope')).toBeTruthy();
      expect(within(heroSpec).getByText('$700,000+ Annual Revenue')).toBeTruthy();
      expect(within(heroSpec).getByText('Full Strategic & Performance Engagement')).toBeTruthy();
      expect(within(heroSpec).getByText('Strategic Consultancy')).toBeTruthy();
      expect(within(heroSpec).getByText('30-Min 1-on-1 · Mutual NDA')).toBeTruthy();
      expect(heroContainer.querySelector('a[href="#booking-stage"]')).not.toBeNull();

      const { unmount: unmountClient } = render(<ConsultationClient />);
      const agendaSection = screen.getByTestId('briefing-protocol-section');
      const clientInnerContainer = agendaSection.parentElement as HTMLElement;
      expect(clientInnerContainer.getAttribute('data-layout-container')).toBe('full');
      expect(clientInnerContainer.style.maxWidth).toBe('1480px');
      expect(clientInnerContainer.getAttribute('style')).toBe(
        heroInnerContainer.getAttribute('style')
      );
      unmountClient();
    });

    it('defines 2-column desktop heroGrid collapsing to 1-column below 960px in Consultation.module.css', () => {
      const css = fs.readFileSync(consultationCssPath, 'utf8');
      expect(css).toMatch(/\.heroGrid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.15fr\)\s*minmax\(320px,\s*0\.85fr\);/);
      expect(css).toMatch(/@media\s*\(max-width:\s*960px\)\s*\{[\s\S]*\.heroGrid\s*\{[^}]*grid-template-columns:\s*1fr;/);
    });

    it('renders the /consultation top-right 30-Min Strategy Call control as an interactive jump-to-booking CTA aligned inside Container', () => {
      mockPathname = '/consultation';
      render(<Header />);

      const cta = screen.getByTestId('consultation-header-cta');
      expect(cta.tagName).toBe('A');
      expect(cta.getAttribute('href')).toBe('#booking-stage');
      expect(cta.textContent).toContain('30-Min Strategy Call');
    });
  });
});

