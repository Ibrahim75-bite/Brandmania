'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { FrameStyle, GalleryProject } from '@/data/projects';
import styles from './GalleryWall.module.css';

interface GalleryMobileWalkProps {
  projects: GalleryProject[];
  onFrameNavigate: (
    event: React.MouseEvent<HTMLAnchorElement>,
    project: GalleryProject
  ) => void;
}

const FRAME_STYLE_CLASS: Record<FrameStyle, string> = {
  'dark-wood': styles.vintageDarkWood,
  'natural-oak': styles.vintageNaturalOak,
  'black-metal': styles.vintageBlackMetal,
  'museum-mat': styles.vintageMuseumMat,
};

export function GalleryMobileWalk({
  projects,
  onFrameNavigate,
}: GalleryMobileWalkProps) {
  return (
    <div
      className={styles.mobileWalk}
      aria-label="Exhibition gallery frames vertical walk"
      data-testid="gallery-mobile-walk"
    >
      {projects.map((project, index) => {
        const isPublished = project.status === 'published' && Boolean(project.cover);
        const statusCopy = isPublished ? 'Prototype World' : 'Unset — Permission pending';
        const ariaLabel = `Catalogue ${project.catalogueNumber} — ${project.title} — ${project.discipline} — ${statusCopy}`;

        return (
          <article key={project.slug} className={styles.mobileFrameItem}>
            <Link
              href={`/work/${project.slug}`}
              className={styles.mobileFrameLink}
              aria-label={ariaLabel}
              data-mobile-frame-slug={project.slug}
              onClick={(event) => onFrameNavigate(event, project)}
            >
              <div className={`${styles.mobileFrameHousing} ${FRAME_STYLE_CLASS[project.frameStyle]}`}>
                <div
                  className={styles.mobileAspectBox}
                  style={{ aspectRatio: String(project.aspectRatio) }}
                >
                  {isPublished && project.cover ? (
                    <Image
                      src={project.cover}
                      alt={project.coverAlt}
                      fill
                      sizes="(max-width: 560px) 92vw, 520px"
                      loading={index < 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      className={styles.mobileArtwork}
                    />
                  ) : (
                    <div className={styles.mobileUnsetPlate}>
                      <div className={styles.mobileUnsetTop}>
                        <span>CAT. {project.catalogueNumber}</span>
                        <span>{project.frameStyle.toUpperCase()}</span>
                      </div>
                      <div className={styles.unsetPlateHairline} aria-hidden="true" />
                      <div className={styles.mobileUnsetCenter}>
                        <span className={styles.mobileUnsetLabel}>
                          SLOT {project.catalogueNumber} · UNSET
                        </span>
                        <span className={styles.mobileUnsetSub}>
                          [COPY] — Permission pending
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className={styles.mobilePlacard}>
                <div className={styles.mobilePlacardLeft}>
                  <div className={styles.mobileCatalogueRow}>
                    <span className={styles.mobileCatalogueNum}>
                      CAT. {project.catalogueNumber}
                    </span>
                    <span className={styles.mobileStatusText}>
                      {isPublished ? 'PROTOTYPE WORLD' : 'UNSET · PERMISSION PENDING'}
                    </span>
                  </div>
                  <h2 className={styles.mobileFrameTitle}>{project.title}</h2>
                  <span className={styles.mobileFrameDiscipline}>{project.discipline}</span>
                </div>
                <span className={styles.mobileOpenHint} aria-hidden="true">
                  Enter &rarr;
                </span>
              </div>
            </Link>
          </article>
        );
      })}
    </div>
  );
}

