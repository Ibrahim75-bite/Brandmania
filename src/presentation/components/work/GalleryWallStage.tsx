'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import type { GalleryProject, WallRect } from '@/data/projects';
import {
  captureElementRect,
  consumeLastVisitedSlug,
  consumeWallReturnIntent,
  prefersReducedMotion,
  setFrameOpenIntent,
} from '@/presentation/work/transitionStore';
import { FrameTransitionLayer } from './FrameTransitionLayer';
import { GalleryMobileWalk } from './GalleryMobileWalk';
import styles from './GalleryWall.module.css';

const EmptyDynamic = () => null;

const WallCalibrator = dynamic(
  () =>
    import('./WallCalibrator')
      .then((mod) => mod.WallCalibrator)
      .catch(() => EmptyDynamic),
  { ssr: false, loading: () => null }
);

const WallCalibratorConsole = dynamic(
  () =>
    import('./WallCalibrator')
      .then((mod) => mod.WallCalibratorConsole)
      .catch(() => EmptyDynamic),
  { ssr: false, loading: () => null }
);

interface GalleryWallStageProps {
  projects: GalleryProject[];
  wallBackdrop: React.ReactNode;
}

export function GalleryWallStage({
  projects,
  wallBackdrop,
}: GalleryWallStageProps) {
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [calibratorRects, setCalibratorRects] = useState<Record<string, WallRect>>(() =>
    Object.fromEntries(projects.map((p) => [p.slug, { ...p.wallRect }]))
  );
  const [calibratorKey, setCalibratorKey] = useState(0);
  const [isDevCalibrationEnabled, setIsDevCalibrationEnabled] = useState(false);
  const [returnAnimation, setReturnAnimation] = useState<{
    bg: string;
    cover: string | null;
    targetRect: { left: number; top: number; width: number; height: number };
  } | null>(null);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== 'production' &&
      new URLSearchParams(window.location.search).get('calibrate') === '1'
    ) {
      setIsDevCalibrationEnabled(true);
    }
  }, []);

  useEffect(() => {
    const returnIntent = consumeWallReturnIntent();
    const returnedSlug = returnIntent?.slug ?? consumeLastVisitedSlug();
    if (!returnedSlug) {
      return;
    }

    const desktopAnchor = frameRefs.current[returnedSlug];
    const mobileAnchor = document.querySelector<HTMLAnchorElement>(
      `[data-mobile-frame-slug="${returnedSlug}"]`
    );
    const desktopRect = captureElementRect(desktopAnchor ?? null);
    const mobileRect = captureElementRect(mobileAnchor ?? null);
    const targetAnchor = desktopRect ? desktopAnchor : mobileAnchor;
    const targetRect = desktopRect ?? mobileRect;

    if (targetAnchor) {
      targetAnchor.focus({ preventScroll: true });
      setActiveSlug(returnedSlug);
    }

    if (returnIntent && targetRect && !prefersReducedMotion()) {
      setReturnAnimation({
        bg: returnIntent.bg,
        cover: returnIntent.cover,
        targetRect,
      });
    }
  }, []);

  const handleFrameNavigate = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>, project: GalleryProject) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }

      const rect = captureElementRect(event.currentTarget);
      if (rect) {
        setFrameOpenIntent({
          slug: project.slug,
          catalogueNumber: project.catalogueNumber,
          title: project.title,
          bg: project.world.palette.bg,
          surface: project.world.palette.surface,
          text: project.world.palette.text,
          accent: project.world.palette.accent,
          cover: project.cover,
          aspectRatio: project.aspectRatio,
          rect,
        });
      }

      if (prefersReducedMotion() || !rect) {
        return;
      }

      event.preventDefault();
      router.push(`/work/${project.slug}`);
    },
    [router]
  );

  const activeProject = projects.find((project) => project.slug === activeSlug) ?? null;

  const handleResetCalibrator = useCallback(() => {
    setCalibratorRects(
      Object.fromEntries(projects.map((p) => [p.slug, { ...p.wallRect }]))
    );
    setCalibratorKey((prev) => prev + 1);
  }, [projects]);

  return (
    <>
      {returnAnimation && (
        <FrameTransitionLayer
          mode="close"
          bg={returnAnimation.bg}
          cover={returnAnimation.cover}
          frameRect={returnAnimation.targetRect}
          onComplete={() => setReturnAnimation(null)}
        />
      )}

      <div className={styles.desktopWallWrapper} data-testid="gallery-desktop-wall">
        <div
          ref={stageRef}
          className={styles.stageFrame}
          data-testid="gallery-wall-stage"
        >
          {wallBackdrop}

          <div
            className={`${styles.framesLayer} ${activeSlug ? styles.framesLayerHovering : ''}`}
            onMouseLeave={() => setActiveSlug(null)}
          >
            {projects.map((project) => {
              const rect = isDevCalibrationEnabled
                ? (calibratorRects[project.slug] ?? project.wallRect)
                : project.wallRect;
              const isPublished = project.status === 'published' && Boolean(project.cover);
              const isActive = activeSlug === project.slug;
              const statusCopy = isPublished ? 'Prototype world' : 'Unset, permission pending';
              const ariaLabel = `Catalogue ${project.catalogueNumber} — ${project.title} — ${project.discipline} — ${statusCopy}`;

              return (
                <Link
                  key={project.slug}
                  ref={(node) => {
                    frameRefs.current[project.slug] = node;
                  }}
                  href={`/work/${project.slug}`}
                  className={`${styles.wallSlotLink} ${isActive ? styles.wallSlotActive : ''}`}
                  style={{
                    left: `${rect.left}%`,
                    top: `${rect.top}%`,
                    width: `${rect.width}%`,
                    height: `${rect.height}%`,
                  }}
                  aria-label={ariaLabel}
                  data-frame-slug={project.slug}
                  data-catalogue-number={project.catalogueNumber}
                  onMouseEnter={() => setActiveSlug(project.slug)}
                  onFocus={() => setActiveSlug(project.slug)}
                  onBlur={() => setActiveSlug((current) => (current === project.slug ? null : current))}
                  onClick={(event) => handleFrameNavigate(event, project)}
                >
                  <div
                    className={`${styles.slotRebate} ${isPublished ? styles.slotRebatePublished : ''}`}
                  >
                    {isPublished && project.cover ? (
                      <Image
                        src={project.cover}
                        alt=""
                        aria-hidden="true"
                        fill
                        sizes="(max-width: 1480px) 18vw, 260px"
                        priority
                        decoding="async"
                        className={styles.slotArtwork}
                      />
                    ) : (
                      <div className={styles.unsetPlate} aria-hidden="true">
                        <div className={styles.unsetPlateHeader}>
                          <span>SLOT {project.catalogueNumber}</span>
                          <span>UNSET</span>
                        </div>
                        <div className={styles.unsetPlateHairline} />
                        <div className={styles.unsetPlateBody}>
                          <span className={styles.unsetPlateCode}>[COPY]</span>
                          <span className={styles.unsetPlateStatus}>Permission pending</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <span className={styles.catalogueTag} aria-hidden="true">
                    {project.catalogueNumber}
                  </span>
                </Link>
              );
            })}
          </div>

          {isDevCalibrationEnabled && (
            <WallCalibrator
              key={calibratorKey}
              projects={projects}
              stageRef={stageRef}
              onChangeRects={setCalibratorRects}
            />
          )}
        </div>

        <aside
          className={styles.placardBar}
          aria-live="polite"
          aria-atomic="true"
          aria-label="Gallery wall active frame placard"
        >
          <span className={styles.placardNumber}>
            {activeProject ? `CAT. ${activeProject.catalogueNumber}` : 'WALL INDEX'}
          </span>

          <div className={styles.placardMain}>
            <span className={styles.placardTitle}>
              {activeProject
                ? activeProject.title
                : 'Select any hung frame to enter its project world'}
            </span>
            <span className={styles.placardDiscipline}>
              {activeProject
                ? activeProject.discipline
                : '17 gallery frames · Tab or hover to inspect catalogue · Enter to open'}
            </span>
          </div>

          <span
            className={`${styles.placardStatus} ${
              activeProject?.status === 'published' ? styles.placardStatusPublished : ''
            }`}
          >
            {activeProject
              ? activeProject.status === 'published'
                ? 'Prototype World'
                : 'Unset · Permission Pending'
              : '04 Prototype · 13 Unset'}
          </span>

          {activeProject ? (
            <Link href={`/work/${activeProject.slug}`} className={styles.placardAction}>
              Open World &rarr;
            </Link>
          ) : (
            <Link href="/consultation" className={styles.placardAction}>
              Start a Conversation &rarr;
            </Link>
          )}
        </aside>

        {isDevCalibrationEnabled && (
          <WallCalibratorConsole
            projects={projects}
            rects={calibratorRects}
            onReset={handleResetCalibrator}
          />
        )}
      </div>

      <GalleryMobileWalk projects={projects} onFrameNavigate={handleFrameNavigate} />
    </>
  );
}

