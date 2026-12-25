'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Container } from './Container';
import { BrandEye } from '../primitives/BrandEye';
import { Button } from '../primitives/Button';
import { MAIN_NAV_LINKS } from '@/content/navigation';
import { BRAND } from '@/content/brand';
import headerStyles from './Header.module.css';

const EmptyDynamic = () => null;

const CommandMenu = dynamic(
  () =>
    import('../navigation/CommandMenu')
      .then((mod) => mod.CommandMenu)
      .catch(() => EmptyDynamic),
  {
    loading: () => null,
    ssr: false,
  }
);

const SwipeableSheet = dynamic(
  () =>
    import('../primitives/SwipeableSheet')
      .then((mod) => mod.SwipeableSheet)
      .catch(() => EmptyDynamic),
  {
    loading: () => null,
    ssr: false,
  }
);

export function Header() {
  const pathname = usePathname();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (pathname === '/consultation') {
    return (
      <header className={headerStyles.header} style={{ height: '56px' }}>
        <Container>
          <div className={headerStyles.inner} style={{ justifyContent: 'space-between', height: '56px' }}>
            <Link href="/" className={`${headerStyles.brandLink} hit-slop`}>
              <BrandEye size="sm" />
              <span className={headerStyles.wordmark}>{BRAND.name}</span>
            </Link>
            <span style={{ whiteSpace: 'nowrap', fontSize: '13px', color: '#C4B8D8', fontFamily: 'var(--font-sans), sans-serif' }}>
              30-Min Strategy Call
            </span>
          </div>
        </Container>
      </header>
    );
  }

  return (
    <header className={headerStyles.header}>
      <Container>
        <div className={headerStyles.inner}>
          <Link href="/" className={`${headerStyles.brandLink} hit-slop`}>
            <BrandEye size="sm" />
            <span className={headerStyles.wordmark}>{BRAND.name}</span>
          </Link>

          <nav className={headerStyles.navDesktop} aria-label="Main Navigation">
            {MAIN_NAV_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className={`${headerStyles.navLink} hit-slop`}>
                {link.label}
              </Link>
            ))}
          </nav>

          <div className={headerStyles.headerActions}>
            <button
              onClick={() => setIsCommandOpen(true)}
              className={`${headerStyles.indexTrigger} hit-slop`}
              aria-label="Index — Open Command Menu Palette"
            >
              <span>Index</span>
            </button>

            <div className={headerStyles.desktopCtaWrapper}>
              <Button
                variant="primary"
                size="sm"
                className="hit-slop"
                onClick={() => {
                  const el = document.getElementById('qualification');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  } else {
                    window.location.href = '/#qualification';
                  }
                }}
              >
                Request Strategic Consultation
              </Button>
            </div>

            <button
              className={`${headerStyles.mobileToggle} hit-slop`}
              onClick={() => setIsMobileOpen(true)}
              aria-label={isMobileOpen ? 'Menu — Close Navigation' : 'Menu — Open Navigation'}
              aria-expanded={isMobileOpen}
            >
              <span className={headerStyles.mobileToggleLabel}>MENU &darr;</span>
            </button>
          </div>
        </div>
      </Container>

      {isCommandOpen && (
        <CommandMenu isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
      )}

      <SwipeableSheet
        isOpen={isMobileOpen}
        onClose={() => setIsMobileOpen(false)}
        title="Navigation Index"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingBottom: '1rem', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <BrandEye size="sm" />
            <span className={headerStyles.wordmark}>{BRAND.name}</span>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {MAIN_NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hit-slop"
                style={{
                  color: 'rgba(255, 255, 255, 0.85)',
                  textDecoration: 'none',
                  fontSize: '1.125rem',
                  padding: '0.5rem 0',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                }}
                onClick={() => setIsMobileOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <button
              onClick={() => {
                setIsMobileOpen(false);
                setIsCommandOpen(true);
              }}
              className="hit-slop"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                padding: '0.75rem 1rem',
                borderRadius: '0px',
                color: '#fff',
                fontSize: '0.9375rem',
                marginTop: '0.5rem',
                cursor: 'pointer',
              }}
            >
              <span>Brandmania Command Palette</span>
            </button>
          </nav>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingTop: '1rem' }}>
            <Button
              variant="primary"
              size="md"
              style={{ width: '100%' }}
              onClick={() => {
                setIsMobileOpen(false);
                const el = document.getElementById('qualification');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
                else window.location.href = '/#qualification';
              }}
            >
              Request Strategic Consultation
            </Button>
            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', textAlign: 'center' }}>
              {BRAND.tagline}
            </span>
          </div>
        </div>
      </SwipeableSheet>
    </header>
  );
}
