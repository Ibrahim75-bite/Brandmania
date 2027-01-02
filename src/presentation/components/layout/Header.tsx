'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Container } from './Container';
import { BrandEye } from '../primitives/BrandEye';
import { Button } from '../primitives/Button';
import { MAIN_NAV_LINKS } from '@/content/navigation';
import { BRAND } from '@/content/brand';
import { getWorkChromeEntry } from '@/presentation/work/workChromeIndex';
import { buildChromeTheme } from '@/presentation/work/worldTheme';
import { setWallReturnIntent } from '@/presentation/work/transitionStore';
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

function resolveActiveWorldProject(pathname: string) {
  if (!pathname.startsWith('/work/')) {
    return null;
  }
  const slug = pathname.slice('/work/'.length).split('/')[0];
  if (!slug) {
    return null;
  }
  return getWorkChromeEntry(slug) ?? null;
}

export function Header() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const wasMobileOpenRef = useRef(false);

  const isWorkWall = pathname === '/work';
  const activeWorldProject = resolveActiveWorldProject(pathname);
  const isWorkContext = isWorkWall || Boolean(activeWorldProject);
  const hasWayfinding = isWorkContext;

  const chromeTheme = activeWorldProject
    ? buildChromeTheme(activeWorldProject.palette)
    : null;

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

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

  useEffect(() => {
    if (!isMobileOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        mobileToggleRef.current?.focus();
      }
      return;
    }

    wasMobileOpenRef.current = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      drawerCloseRef.current?.focus();
    }, 30);

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsMobileOpen(false);
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isMobileOpen]);

  if (pathname === '/consultation') {
    return (
      <header className={headerStyles.header} data-testid="consultation-header">
        <Container>
          <div className={headerStyles.inner}>
            <Link href="/" className={`${headerStyles.brandLink} hit-slop`}>
              <BrandEye size="sm" />
              <span className={headerStyles.wordmark}>{BRAND.name}</span>
            </Link>
            <a
              href="#booking-stage"
              className={headerStyles.consultationHeaderCta}
              data-testid="consultation-header-cta"
            >
              <span className={headerStyles.consultationHeaderDot} aria-hidden="true" />
              <span>30-Min Strategy Call</span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          </div>
        </Container>
      </header>
    );
  }

  const adaptiveHeaderVars = chromeTheme
    ? ({
        '--chrome-bg': chromeTheme.bgTranslucent,
        '--chrome-ink': chromeTheme.ink,
        '--chrome-ink-muted': chromeTheme.inkMuted,
        '--chrome-border': chromeTheme.border,
        '--chrome-accent': chromeTheme.accent,
        '--chrome-on-accent': chromeTheme.onAccent,
      } as React.CSSProperties)
    : undefined;

  const handleBackToWall = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      !activeWorldProject ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    setWallReturnIntent({
      slug: activeWorldProject.slug,
      catalogueNumber: activeWorldProject.catalogueNumber,
      title: activeWorldProject.title,
      bg: activeWorldProject.palette.bg,
      surface: activeWorldProject.palette.surface,
      text: activeWorldProject.palette.text,
      accent: activeWorldProject.palette.accent,
      cover: activeWorldProject.cover,
      aspectRatio: activeWorldProject.aspectRatio,
    });
    router.push('/work');
  };

  const mobileDrawerPortal =
    isMounted && isMobileOpen
      ? createPortal(
          <div
            className={headerStyles.drawerOverlay}
            data-testid="mobile-nav-drawer-overlay"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setIsMobileOpen(false);
              }
            }}
          >
            <div
              id="mobile-navigation-drawer"
              className={headerStyles.drawer}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation Index"
              data-testid="mobile-nav-drawer"
            >
              <div className={headerStyles.drawerTop}>
                <div className={headerStyles.drawerHeader}>
                  <div className={headerStyles.drawerBrand}>
                    <BrandEye size="sm" />
                    <span className={headerStyles.drawerTitle}>Navigation Index</span>
                  </div>
                  <button
                    ref={drawerCloseRef}
                    type="button"
                    className={headerStyles.drawerClose}
                    onClick={() => setIsMobileOpen(false)}
                    aria-label="Close Navigation Menu"
                    data-testid="mobile-nav-close"
                  >
                    &times;
                  </button>
                </div>

                <nav className={headerStyles.drawerLinks} aria-label="Mobile Navigation">
                  {activeWorldProject && (
                    <Link
                      href="/work"
                      className={headerStyles.drawerLinkAccent}
                      onClick={(event) => {
                        setIsMobileOpen(false);
                        handleBackToWall(event);
                      }}
                    >
                      &larr; Back to the wall
                    </Link>
                  )}
                  {MAIN_NAV_LINKS.map((link) => (
                    <Link
                      key={link.href}
                      href={link.label === 'Work' ? '/work' : link.href}
                      className={headerStyles.drawerLink}
                      onClick={() => setIsMobileOpen(false)}
                    >
                      {link.label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileOpen(false);
                      setIsCommandOpen(true);
                    }}
                    className={headerStyles.drawerCommandBtn}
                  >
                    <span>Brandmania Command Palette</span>
                    <span aria-hidden="true">&#8984;K</span>
                  </button>
                </nav>
              </div>

              <div className={headerStyles.drawerFooter}>
                <Link
                  href="/consultation"
                  className={headerStyles.drawerPrimaryCta}
                  onClick={() => setIsMobileOpen(false)}
                  data-testid="mobile-nav-consultation-cta"
                >
                  Request Strategic Consultation &rarr;
                </Link>
                <span className={headerStyles.drawerTagline}>{BRAND.tagline}</span>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <header
        className={`${headerStyles.header} ${chromeTheme ? headerStyles.headerAdaptive : ''}`}
        style={adaptiveHeaderVars}
        data-chrome-mode={chromeTheme ? (chromeTheme.isLight ? 'light' : 'dark') : 'brandmania'}
      >
        <Container>
          <div className={headerStyles.inner}>
            <Link href="/" className={`${headerStyles.brandLink} hit-slop`}>
              <BrandEye size="sm" color={chromeTheme ? chromeTheme.ink : '#FFFFFF'} />
              <span className={headerStyles.wordmark}>{BRAND.name}</span>
            </Link>

            <nav className={headerStyles.navDesktop} aria-label="Main Navigation">
              {MAIN_NAV_LINKS.map((link) => {
                const targetHref =
                  link.label === 'Work' && isWorkContext ? '/work' : link.href;
                const isCurrent =
                  (link.label === 'Work' && isWorkContext) || pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={targetHref}
                    className={`${headerStyles.navLink} ${isCurrent ? headerStyles.navLinkActive : ''} hit-slop`}
                    aria-current={isCurrent ? 'page' : undefined}
                  >
                    {link.label}
                  </Link>
                );
              })}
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
                {chromeTheme ? (
                  <Link href="/consultation" className={`${headerStyles.adaptiveCta} hit-slop`}>
                    Request Strategic Consultation
                  </Link>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    className="hit-slop"
                    onClick={() => {
                      const el = document.getElementById('qualification');
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth' });
                      } else {
                        window.location.href = '/consultation';
                      }
                    }}
                  >
                    Request Strategic Consultation
                  </Button>
                )}
              </div>

              <button
                ref={mobileToggleRef}
                type="button"
                className={`${headerStyles.mobileToggle} hit-slop`}
                onClick={() => setIsMobileOpen(true)}
                aria-label={isMobileOpen ? 'Menu — Close Navigation' : 'Menu — Open Navigation'}
                aria-expanded={isMobileOpen}
                aria-controls="mobile-navigation-drawer"
                data-testid="mobile-nav-toggle"
              >
                <span className={headerStyles.mobileToggleLabel}>MENU &darr;</span>
              </button>
            </div>
          </div>
        </Container>

        {hasWayfinding && (
          <div className={headerStyles.wayfindingBar}>
            <Container>
              <div className={headerStyles.wayfindingInner}>
                <div className={headerStyles.wayfindingLeft}>
                  {activeWorldProject ? (
                    <>
                      <Link
                        href="/work"
                        className={headerStyles.backToWallLink}
                        onClick={handleBackToWall}
                      >
                        &larr; Back to the wall
                      </Link>
                      <span className={headerStyles.wayfindingSep} aria-hidden="true">
                        /
                      </span>
                      <span className={headerStyles.wayfindingTrail}>
                        WORK / {activeWorldProject.catalogueNumber} · {activeWorldProject.title}
                      </span>
                    </>
                  ) : (
                    <span className={headerStyles.wayfindingTrail}>
                      WORK / GALLERY WALL · 17 HUNG FRAMES
                    </span>
                  )}
                </div>

                <div className={headerStyles.wayfindingRight}>
                  {activeWorldProject ? (
                    <span className={headerStyles.wayfindingMeta}>
                      ESC TO WALL · {activeWorldProject.discipline}
                    </span>
                  ) : (
                    <Link href="/consultation" className={headerStyles.wayfindingCta}>
                      Start a Conversation &rarr;
                    </Link>
                  )}
                </div>
              </div>
            </Container>
          </div>
        )}
      </header>

      {isCommandOpen && (
        <CommandMenu isOpen={isCommandOpen} onClose={() => setIsCommandOpen(false)} />
      )}

      {mobileDrawerPortal}
    </>
  );
}
