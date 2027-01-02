'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { GalleryProject, ImageTreatment } from '@/data/projects';
import { buildWorldCssVars } from '@/presentation/work/worldTheme';
import { useWorldFont } from '@/presentation/work/useWorldFont';
import {
  consumeFrameOpenIntent,
  markVisitedSlug,
  prefersReducedMotion,
  setWallReturnIntent,
} from '@/presentation/work/transitionStore';
import { FrameTransitionLayer } from './FrameTransitionLayer';
import { WorldBlockRenderer } from './WorldBlocks';
import styles from './ProjectWorld.module.css';

interface ProjectWorldViewProps {
  project: GalleryProject;
  previousProject: GalleryProject;
  nextProject: GalleryProject;
}

const TREATMENT_CLASS: Record<ImageTreatment, string> = {
  raw: styles.treatmentRaw,
  'archival-grain': styles.treatmentArchivalGrain,
  'high-contrast-mono': styles.treatmentHighContrastMono,
  'halftone-plate': styles.treatmentHalftonePlate,
  'warm-editorial': styles.treatmentWarmEditorial,
};

export function ProjectWorldView({
  project,
  previousProject,
  nextProject,
}: ProjectWorldViewProps) {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [openOverlay, setOpenOverlay] = useState<{
    bg: string;
    cover: string | null;
    rect: { left: number; top: number; width: number; height: number };
  } | null>(null);

  useWorldFont(project.world.typePair.fontUrl);

  const navigateBackToWall = useCallback(() => {
    setWallReturnIntent({
      slug: project.slug,
      catalogueNumber: project.catalogueNumber,
      title: project.title,
      bg: project.world.palette.bg,
      surface: project.world.palette.surface,
      text: project.world.palette.text,
      accent: project.world.palette.accent,
      cover: project.cover,
      aspectRatio: project.aspectRatio,
    });
    router.push('/work');
  }, [project, router]);

  useEffect(() => {
    markVisitedSlug(project.slug);
    const openIntent = consumeFrameOpenIntent(project.slug);
    if (openIntent && !prefersReducedMotion()) {
      setOpenOverlay({
        bg: openIntent.bg,
        cover: openIntent.cover,
        rect: openIntent.rect,
      });
    } else if (headingRef.current) {
      headingRef.current.focus({ preventScroll: true });
    }
  }, [project.slug]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          (typeof target.closest === 'function' && Boolean(target.closest('[role="dialog"]'))))
      ) {
        return;
      }
      event.preventDefault();
      navigateBackToWall();
    };

    window.addEventListener('keydown', handleKeyDown);
    const handlePopState = () => {
      setWallReturnIntent({
        slug: project.slug,
        catalogueNumber: project.catalogueNumber,
        title: project.title,
        bg: project.world.palette.bg,
        surface: project.world.palette.surface,
        text: project.world.palette.text,
        accent: project.world.palette.accent,
        cover: project.cover,
        aspectRatio: project.aspectRatio,
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [navigateBackToWall, project]);

  const worldVars = buildWorldCssVars(project.world.palette, project.world.typePair);
  const treatmentClass = TREATMENT_CLASS[project.world.imageTreatment];

  return (
    <article
      className={`${styles.worldRoot} ${treatmentClass}`}
      style={worldVars}
      data-project-world={project.slug}
      data-image-treatment={project.world.imageTreatment}
      data-motion-gesture={project.world.motionGesture.kind}
    >
      {openOverlay && (
        <FrameTransitionLayer
          mode="open"
          bg={openOverlay.bg}
          cover={openOverlay.cover}
          frameRect={openOverlay.rect}
          onComplete={() => {
            setOpenOverlay(null);
            if (headingRef.current) {
              headingRef.current.focus({ preventScroll: true });
            }
          }}
        />
      )}

      {project.blocks.map((block, index) => (
        <WorldBlockRenderer
          key={`${project.slug}-block-${index}-${block.type}`}
          block={block}
          gesture={project.world.motionGesture}
          headingRef={block.type === 'opening' ? headingRef : undefined}
        />
      ))}

      <section className={styles.worldClosingBar} aria-label="Project world navigation">
        <div className={styles.worldClosingInner}>
          <nav className={styles.worldPrevNextGrid} aria-label="Adjacent gallery projects">
            <Link
              href={`/work/${previousProject.slug}`}
              className={styles.worldNavCard}
            >
              <span className={styles.worldNavDir}>
                &larr; Previous · Cat. {previousProject.catalogueNumber}
              </span>
              <span className={styles.worldNavTitle}>{previousProject.title}</span>
            </Link>

            <Link
              href={`/work/${nextProject.slug}`}
              className={`${styles.worldNavCard} ${styles.worldNavCardRight}`}
            >
              <span className={styles.worldNavDir}>
                Next · Cat. {nextProject.catalogueNumber} &rarr;
              </span>
              <span className={styles.worldNavTitle}>{nextProject.title}</span>
            </Link>
          </nav>

          <div className={styles.worldClosingActions}>
            <Link
              href="/work"
              className={styles.worldBackBtn}
              onClick={(event) => {
                if (
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey &&
                  event.button === 0
                ) {
                  event.preventDefault();
                  navigateBackToWall();
                }
              }}
            >
              &larr; Back to the wall
            </Link>

            <Link href="/consultation" className={styles.worldCtaBtn}>
              Start a Conversation &rarr;
            </Link>
          </div>
        </div>
      </section>
    </article>
  );
}
