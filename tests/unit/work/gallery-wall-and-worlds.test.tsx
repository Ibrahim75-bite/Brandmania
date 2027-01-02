import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import {
  GALLERY_WALL_IMAGE,
  PROJECTS,
  getAdjacentProjects,
  getProjectBySlug,
  getPublishedProjects,
} from '@/data/projects';
import {
  buildBlockBgCssVars,
  buildChromeTheme,
  buildWorldCssVars,
  computeContrastRatio,
  computeOnColor,
  isSafeGoogleFontUrl,
} from '@/presentation/work/worldTheme';
import {
  consumeFrameOpenIntent,
  resetTransitionStore,
  setFrameOpenIntent,
} from '@/presentation/work/transitionStore';
import { GalleryWallStage } from '@/presentation/components/work/GalleryWallStage';
import { ProjectWorldView } from '@/presentation/components/work/ProjectWorldView';
import { Header } from '@/presentation/components/layout/Header';
import WorkProjectWorldPage, {
  dynamicParams,
  generateMetadata,
} from '@/app/work/[slug]/page';
import WorkProjectNotFound from '@/app/work/[slug]/not-found';

const mockPush = vi.fn();
const mockNotFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});
let mockPathname = '/work';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname,
  notFound: () => mockNotFound(),
}));

const publicDir = path.resolve(process.cwd(), 'public');
const galleryCssPath = path.resolve(
  process.cwd(),
  'src/presentation/components/work/GalleryWall.module.css'
);

function mockMatchMediaReducedMotion(reduced: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion: reduce'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe('BRANDMANIA Interactive Art Gallery Wall & Project Worlds', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockNotFound.mockClear();
    mockPathname = '/work';
    window.history.replaceState({}, '', '/work');
    resetTransitionStore();
    document.head
      .querySelectorAll('link[data-world-font="true"]')
      .forEach((node) => node.remove());
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.head
      .querySelectorAll('link[data-world-font="true"]')
      .forEach((node) => node.remove());
  });

  describe('Data Integrity (src/data/projects.ts)', () => {
    it('defines all 17 gallery frames with valid wall percentage coordinates and unique identifiers', () => {
      expect(PROJECTS.length).toBe(17);

      const slugs = new Set<string>();
      const catNums = new Set<string>();

      for (const project of PROJECTS) {
        expect(slugs.has(project.slug)).toBe(false);
        slugs.add(project.slug);
        expect(catNums.has(project.catalogueNumber)).toBe(false);
        catNums.add(project.catalogueNumber);

        expect(project.aspectRatio).toBeGreaterThan(0.4);
        expect(project.aspectRatio).toBeLessThan(2.5);

        const { left, top, width, height } = project.wallRect;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(width).toBeGreaterThan(2);
        expect(height).toBeGreaterThan(4);
        expect(left + width).toBeLessThanOrEqual(100);
        expect(top + height).toBeLessThanOrEqual(100);
      }
    });

    it('seeds 4 distinct contrasting prototype worlds and 13 honest unset frames with zero fabricated copy', () => {
      const published = getPublishedProjects();
      const unset = PROJECTS.filter((p) => p.status === 'unset');

      expect(published.length).toBe(4);
      expect(unset.length).toBe(13);

      const bgs = new Set(published.map((p) => p.world.palette.bg));
      const treatments = new Set(published.map((p) => p.world.imageTreatment));
      const gestures = new Set(published.map((p) => p.world.motionGesture.kind));
      const fonts = new Set(published.map((p) => p.world.typePair.display));

      expect(bgs.size).toBe(4);
      expect(treatments.size).toBe(4);
      expect(gestures.size).toBe(4);
      expect(fonts.size).toBe(4);

      for (const project of PROJECTS) {
        expect(project.title).toContain('[COPY]');
        expect(project.discipline).toContain('[COPY]');
      }

      for (const slot of unset) {
        expect(slot.cover).toBeNull();
      }
    });

    it('verifies gallery room photograph and every referenced cover/block asset exist on disk in public/', () => {
      const wallFile = path.join(publicDir, GALLERY_WALL_IMAGE.src.replace(/^\//, ''));
      expect(fs.existsSync(wallFile)).toBe(true);

      for (const project of PROJECTS) {
        if (project.cover) {
          const coverFile = path.join(publicDir, project.cover.replace(/^\//, ''));
          expect(fs.existsSync(coverFile)).toBe(true);
        }
        for (const block of project.blocks) {
          if (block.type === 'opening' || block.type === 'full') {
            if (block.media.src) {
              expect(
                fs.existsSync(path.join(publicDir, block.media.src.replace(/^\//, '')))
              ).toBe(true);
            }
          }
          if (block.type === 'two' || block.type === 'three') {
            for (const item of block.items) {
              if (item.src) {
                expect(
                  fs.existsSync(path.join(publicDir, item.src.replace(/^\//, '')))
                ).toBe(true);
              }
            }
          }
          if (block.type === 'slider') {
            for (const slide of block.slides) {
              if (slide.src) {
                expect(
                  fs.existsSync(path.join(publicDir, slide.src.replace(/^\//, '')))
                ).toBe(true);
              }
            }
          }
        }
      }
    });

    it('wraps getAdjacentProjects seamlessly across frames 01 and 17', () => {
      const first = PROJECTS[0];
      const second = PROJECTS[1];
      const penultimate = PROJECTS[PROJECTS.length - 2];
      const last = PROJECTS[PROJECTS.length - 1];

      expect(first.catalogueNumber).toBe('01');
      expect(last.catalogueNumber).toBe('17');

      const aroundFirst = getAdjacentProjects(first.slug);
      expect(aroundFirst.previous.slug).toBe(last.slug);
      expect(aroundFirst.previous.catalogueNumber).toBe('17');
      expect(aroundFirst.next.slug).toBe(second.slug);
      expect(aroundFirst.next.catalogueNumber).toBe('02');

      const aroundLast = getAdjacentProjects(last.slug);
      expect(aroundLast.previous.slug).toBe(penultimate.slug);
      expect(aroundLast.previous.catalogueNumber).toBe('16');
      expect(aroundLast.next.slug).toBe(first.slug);
      expect(aroundLast.next.catalogueNumber).toBe('01');

      const fallback = getAdjacentProjects('non-existent-slug');
      expect(fallback.previous.slug).toBe(last.slug);
      expect(fallback.next.slug).toBe(first.slug);
    });
  });

  describe('WCAG Luminance Contrast, Chrome Adaptation & Google Font Guard', () => {
    it('computes high-contrast foreground colors for every world palette, swatch, and block override', () => {
      expect(computeOnColor('#CCFF00')).toBe('#0D0B0E');
      expect(computeOnColor('#F4EFE6')).toBe('#0D0B0E');
      expect(computeOnColor('#0B0B0D')).toBe('#FAF9F7');
      expect(computeOnColor('#0A192F')).toBe('#FAF9F7');

      for (const project of PROJECTS) {
        const chrome = buildChromeTheme(project.world.palette);
        expect(computeContrastRatio(chrome.bg, chrome.ink)).toBeGreaterThanOrEqual(7);
        expect(computeContrastRatio(chrome.accent, chrome.onAccent)).toBeGreaterThanOrEqual(4.5);

        const vars = buildWorldCssVars(project.world.palette, project.world.typePair) as Record<
          string,
          string
        >;
        expect(vars['--world-hairline']).toContain('color-mix(in srgb');

        for (const block of project.blocks) {
          if (block.bg) {
            const override = buildBlockBgCssVars(block.bg) as Record<string, string>;
            expect(computeContrastRatio(block.bg, override.color)).toBeGreaterThanOrEqual(7);
          }
        }
      }
    });

    it('accepts strictly https://fonts.googleapis.com/css2 URLs and rejects untrusted URLs', () => {
      expect(
        isSafeGoogleFontUrl('https://fonts.googleapis.com/css2?family=Syne:wght@700&display=swap')
      ).toBe(true);
      expect(isSafeGoogleFontUrl('http://fonts.googleapis.com/css2?family=Syne')).toBe(false);
      expect(isSafeGoogleFontUrl('https://evil.example/css2?family=Syne')).toBe(false);
      expect(isSafeGoogleFontUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeGoogleFontUrl(undefined)).toBe(false);
    });
  });

  describe('Reduced Motion & FLIP Transition Store', () => {
    const sampleIntent = {
      slug: 'atelier-monolith-acid',
      catalogueNumber: '09',
      title: '[COPY] Nocturnal Print Monolith',
      bg: '#0B0B0D',
      surface: '#16161A',
      text: '#F4F3EE',
      accent: '#CCFF00',
      cover: '/brand/textures/brandmania-poster.jpg',
      aspectRatio: 0.701,
      rect: { left: 100, top: 100, width: 120, height: 180 },
    };

    it('skips frame expansion intent when prefers-reduced-motion: reduce is active', () => {
      mockMatchMediaReducedMotion(true);

      setFrameOpenIntent(sampleIntent);
      expect(consumeFrameOpenIntent('atelier-monolith-acid')).toBeNull();
    });

    it('delivers setFrameOpenIntent in normal motion strictly once so refresh never replays expansion', () => {
      mockMatchMediaReducedMotion(false);

      setFrameOpenIntent(sampleIntent);

      expect(consumeFrameOpenIntent('different-slug')).toBeNull();

      const firstConsume = consumeFrameOpenIntent('atelier-monolith-acid');
      expect(firstConsume).not.toBeNull();
      expect(firstConsume?.direction).toBe('open');
      expect(firstConsume?.slug).toBe('atelier-monolith-acid');
      expect(firstConsume?.rect).toEqual(sampleIntent.rect);

      const secondConsume = consumeFrameOpenIntent('atelier-monolith-acid');
      expect(secondConsume).toBeNull();
    });

    it('expires stale open intents past TTL without replaying them', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
      mockMatchMediaReducedMotion(false);

      setFrameOpenIntent(sampleIntent);
      vi.advanceTimersByTime(3000);

      expect(consumeFrameOpenIntent('atelier-monolith-acid')).toBeNull();
      expect(consumeFrameOpenIntent('atelier-monolith-acid')).toBeNull();
    });

    it('consumes open intent once in ProjectWorldView so remounting/refreshing never replays the overlay', () => {
      mockMatchMediaReducedMotion(false);

      const finishRef: { resolve?: () => void } = {};
      const mockAnimate = vi.fn(() => ({
        finished: new Promise<void>((resolve) => {
          finishRef.resolve = resolve;
        }),
        cancel: vi.fn(),
      }));
      vi.spyOn(HTMLElement.prototype, 'animate').mockImplementation(
        mockAnimate as unknown as typeof HTMLElement.prototype.animate
      );

      const project = getProjectBySlug('atelier-monolith-acid')!;
      const { previous, next } = getAdjacentProjects(project.slug);

      setFrameOpenIntent(sampleIntent);

      const firstMount = render(
        <ProjectWorldView project={project} previousProject={previous} nextProject={next} />
      );
      expect(firstMount.queryByTestId('frame-transition-open')).not.toBeNull();
      firstMount.unmount();

      const refreshedMount = render(
        <ProjectWorldView project={project} previousProject={previous} nextProject={next} />
      );
      expect(refreshedMount.queryByTestId('frame-transition-open')).toBeNull();
      refreshedMount.unmount();
    });
  });

  describe('Interactive Gallery Wall Stage, Mobile Walk & Calibration Helper', () => {
    it('renders 17 focusable desktop frame links and updates the fixed gallery placard on focus', () => {
      const { container } = render(
        <GalleryWallStage
          projects={PROJECTS}
          wallBackdrop={<img src={GALLERY_WALL_IMAGE.src} alt={GALLERY_WALL_IMAGE.alt} />}
        />
      );

      const desktopSlots = container.querySelectorAll('a[data-frame-slug]');
      const mobileSlots = container.querySelectorAll('a[data-mobile-frame-slug]');
      expect(desktopSlots.length).toBe(17);
      expect(mobileSlots.length).toBe(17);

      const heroFrame = container.querySelector<HTMLAnchorElement>(
        'a[data-frame-slug="atelier-monolith-acid"]'
      );
      expect(heroFrame).not.toBeNull();
      expect(heroFrame?.getAttribute('aria-label')).toContain('Catalogue 09');

      fireEvent.focus(heroFrame!);
      const placard = screen.getByLabelText('Gallery wall active frame placard');
      expect(within(placard).getByText('CAT. 09')).toBeTruthy();
      expect(within(placard).getByText('[COPY] Nocturnal Print Monolith')).toBeTruthy();
    });

    it('isolates desktop (data-frame-slug) and mobile (data-mobile-frame-slug) links in mutually exclusive display:none containers across breakpoints so Tab order only visits 17 links', () => {
      const { container } = render(
        <GalleryWallStage
          projects={PROJECTS}
          wallBackdrop={<img src={GALLERY_WALL_IMAGE.src} alt={GALLERY_WALL_IMAGE.alt} />}
        />
      );

      const desktopWrapper = screen.getByTestId('gallery-desktop-wall');
      const mobileWrapper = screen.getByTestId('gallery-mobile-walk');

      expect(desktopWrapper.querySelectorAll('a[data-frame-slug]').length).toBe(17);
      expect(desktopWrapper.querySelectorAll('a[data-mobile-frame-slug]').length).toBe(0);
      expect(mobileWrapper.querySelectorAll('a[data-mobile-frame-slug]').length).toBe(17);
      expect(mobileWrapper.querySelectorAll('a[data-frame-slug]').length).toBe(0);
      expect(container.querySelectorAll('a[data-frame-slug]').length).toBe(17);
      expect(container.querySelectorAll('a[data-mobile-frame-slug]').length).toBe(17);

      const css = fs.readFileSync(galleryCssPath, 'utf8');
      const mediaIdx = css.indexOf('@media (min-width: 900px)');
      expect(mediaIdx).toBeGreaterThan(0);

      const baseCss = css.slice(0, mediaIdx);
      const desktopMediaCss = css.slice(mediaIdx);

      expect(baseCss).toMatch(/\.desktopWallWrapper\s*\{[^}]*display:\s*none;/);
      expect(baseCss).toMatch(/\.mobileWalk\s*\{[^}]*display:\s*flex;/);
      expect(desktopMediaCss).toMatch(
        /@media\s*\(min-width:\s*900px\)\s*\{[\s\S]*\.desktopWallWrapper\s*\{[^}]*display:\s*flex;[\s\S]*\.mobileWalk\s*\{[^}]*display:\s*none;/
      );
    });

    it('never mounts calibrator overlay in production even when ?calibrate=1 is set', () => {
      vi.stubEnv('NODE_ENV', 'production');
      window.history.replaceState({}, '', '/work?calibrate=1');

      const { queryByTestId } = render(
        <GalleryWallStage
          projects={PROJECTS}
          wallBackdrop={<img src={GALLERY_WALL_IMAGE.src} alt={GALLERY_WALL_IMAGE.alt} />}
        />
      );

      expect(queryByTestId('wall-calibrator-overlay')).toBeNull();
    });
  });

  describe('Self-Contained Project World, Font & Variable Isolation, Unset Slots & 404 Handling', () => {
    it('renders composable world blocks, keyboard-focusable slider, auto-contrast swatches, and Escape-to-wall navigation', () => {
      const project = getProjectBySlug('atelier-monolith-acid')!;
      const { previous, next } = getAdjacentProjects(project.slug);

      const { container } = render(
        <ProjectWorldView
          project={project}
          previousProject={previous}
          nextProject={next}
        />
      );

      const worldRoot = container.querySelector('[data-project-world="atelier-monolith-acid"]');
      expect(worldRoot).not.toBeNull();
      expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();

      const sliderRegion = screen.getByRole('region', { name: /Print & Campaign Sequence/i });
      expect(sliderRegion.getAttribute('aria-roledescription')).toBe('carousel');
      const focusableTrack = container.querySelector('[tabindex="0"][role="group"]');
      expect(focusableTrack).not.toBeNull();

      expect(screen.getByText('#CCFF00')).toBeTruthy();
      expect(screen.getByText(/Back to the wall/i)).toBeTruthy();
      expect(screen.getByText(/Start a Conversation/i)).toBeTruthy();

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(mockPush).toHaveBeenCalledWith('/work');
    });

    it('cleans up dynamically injected Google Font <link> and keeps scoped --world-* variables isolated on unmount with zero bleed back to /work', () => {
      const acidWorld = getProjectBySlug('atelier-monolith-acid')!;
      const paperWorld = getProjectBySlug('maison-archival-paper')!;
      const acidAdj = getAdjacentProjects(acidWorld.slug);
      const paperAdj = getAdjacentProjects(paperWorld.slug);

      expect(acidWorld.world.typePair.fontUrl).toBeTruthy();
      expect(paperWorld.world.typePair.fontUrl).toBeTruthy();
      expect(document.head.querySelectorAll('link[data-world-font="true"]').length).toBe(0);

      const { container, rerender, unmount } = render(
        <ProjectWorldView
          project={acidWorld}
          previousProject={acidAdj.previous}
          nextProject={acidAdj.next}
        />
      );

      const injectedAfterAcid = document.head.querySelectorAll<HTMLLinkElement>(
        'link[data-world-font="true"]'
      );
      expect(injectedAfterAcid.length).toBe(1);
      expect(injectedAfterAcid[0].getAttribute('href')).toBe(acidWorld.world.typePair.fontUrl);

      const article = container.querySelector<HTMLElement>(
        '[data-project-world="atelier-monolith-acid"]'
      );
      expect(article?.style.getPropertyValue('--world-bg')).toBe(acidWorld.world.palette.bg);
      expect(article?.style.getPropertyValue('--world-accent')).toBe(acidWorld.world.palette.accent);
      expect(document.documentElement.style.getPropertyValue('--world-bg')).toBe('');
      expect(document.body.style.getPropertyValue('--world-bg')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--world-display-font')).toBe('');

      rerender(
        <ProjectWorldView
          project={paperWorld}
          previousProject={paperAdj.previous}
          nextProject={paperAdj.next}
        />
      );

      const injectedAfterPaper = document.head.querySelectorAll<HTMLLinkElement>(
        'link[data-world-font="true"]'
      );
      expect(injectedAfterPaper.length).toBe(1);
      expect(injectedAfterPaper[0].getAttribute('href')).toBe(paperWorld.world.typePair.fontUrl);

      unmount();

      expect(document.head.querySelectorAll('link[data-world-font="true"]').length).toBe(0);
      expect(document.documentElement.style.getPropertyValue('--world-bg')).toBe('');
      expect(document.body.style.getPropertyValue('--world-bg')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--world-accent')).toBe('');

      const wallMount = render(
        <GalleryWallStage
          projects={PROJECTS}
          wallBackdrop={<img src={GALLERY_WALL_IMAGE.src} alt={GALLERY_WALL_IMAGE.alt} />}
        />
      );
      expect(wallMount.container.querySelector('[data-project-world]')).toBeNull();
      expect(document.head.querySelectorAll('link[data-world-font="true"]').length).toBe(0);
      wallMount.unmount();
    });

    it('adapts BRANDMANIA Header chrome to light project worlds and clears all --chrome-* vars when returning to /work', () => {
      mockPathname = '/work/maison-archival-paper';
      const { container, rerender } = render(<Header />);

      const header = container.querySelector('header');
      expect(header?.getAttribute('data-chrome-mode')).toBe('light');
      expect(header?.style.getPropertyValue('--chrome-bg')).toContain('rgba(');
      expect(screen.getByText(/Back to the wall/i)).toBeTruthy();
      expect(screen.getByText(/WORK \/ 05/i)).toBeTruthy();
      expect(screen.getByText('Request Strategic Consultation')).toBeTruthy();

      mockPathname = '/work';
      rerender(<Header />);

      const wallHeader = container.querySelector('header');
      expect(wallHeader?.getAttribute('data-chrome-mode')).toBe('brandmania');
      expect(wallHeader?.style.getPropertyValue('--chrome-bg')).toBe('');
      expect(wallHeader?.style.getPropertyValue('--chrome-ink')).toBe('');
      expect(wallHeader?.style.getPropertyValue('--chrome-accent')).toBe('');
    });

    it('renders an unset project in ProjectWorldView as an honest [COPY] placeholder world with zero invented metrics and wrapped prev/next links', () => {
      const slot01 = getProjectBySlug('slot-01')!;
      expect(slot01.status).toBe('unset');
      const adj01 = getAdjacentProjects(slot01.slug);

      const { container, unmount } = render(
        <ProjectWorldView
          project={slot01}
          previousProject={adj01.previous}
          nextProject={adj01.next}
        />
      );

      expect(container.querySelector('[data-project-world="slot-01"]')).not.toBeNull();
      expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('[COPY]');
      expect(screen.getByText(/SLOT 01 · UNSET/i)).toBeTruthy();
      expect(screen.getByText('PERMISSION PENDING')).toBeTruthy();
      expect(screen.getByText('[COPY] Permission Pending')).toBeTruthy();
      expect(container.querySelectorAll('img').length).toBe(0);
      expect(document.head.querySelectorAll('link[data-world-font="true"]').length).toBe(0);

      const fullText = container.textContent ?? '';
      expect(fullText).not.toMatch(/\$\d/);
      expect(fullText).not.toMatch(/\b\d+%/);
      expect(fullText).not.toMatch(/\b(ARR|ROAS|ROI)\b/);

      const nav = screen.getByRole('navigation', { name: 'Adjacent gallery projects' });
      const navLinks = within(nav).getAllByRole('link');
      expect(navLinks[0].getAttribute('href')).toBe('/work/slot-17');
      expect(navLinks[1].getAttribute('href')).toBe('/work/slot-02');
      unmount();

      const slot17 = getProjectBySlug('slot-17')!;
      const adj17 = getAdjacentProjects(slot17.slug);
      render(
        <ProjectWorldView
          project={slot17}
          previousProject={adj17.previous}
          nextProject={adj17.next}
        />
      );
      const nav17 = screen.getByRole('navigation', { name: 'Adjacent gallery projects' });
      const nav17Links = within(nav17).getAllByRole('link');
      expect(nav17Links[0].getAttribute('href')).toBe('/work/slot-16');
      expect(nav17Links[1].getAttribute('href')).toBe('/work/slot-01');
    });

    it('handles unknown slugs via dynamicParams=false, notFound(), noIndex metadata, and the /work/[slug] 404 view', async () => {
      expect(dynamicParams).toBe(false);

      const unknownMeta = await generateMetadata({
        params: Promise.resolve({ slug: 'uncatalogued-ghost-frame' }),
      });
      expect(unknownMeta.title).toEqual({
        default: 'Frame Not Found | BRANDMANIA',
        template: '%s | BRANDMANIA',
      });
      expect(unknownMeta.robots).toEqual({ index: false, follow: false });
      expect(String(unknownMeta.alternates?.canonical)).toContain('/work');

      await expect(
        WorkProjectWorldPage({
          params: Promise.resolve({ slug: 'uncatalogued-ghost-frame' }),
        })
      ).rejects.toThrow('NEXT_NOT_FOUND');
      expect(mockNotFound).toHaveBeenCalledTimes(1);

      render(<WorkProjectNotFound />);
      expect(screen.getByText('This frame is not hung on the gallery wall.')).toBeTruthy();
      expect(screen.getByText(/Back to the wall/i).closest('a')?.getAttribute('href')).toBe('/work');
      expect(screen.getByText(/Start a Conversation/i).closest('a')?.getAttribute('href')).toBe(
        '/consultation'
      );
    });
  });
});
