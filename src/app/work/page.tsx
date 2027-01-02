import React from 'react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/presentation/components/primitives/Button';
import { GALLERY_WALL_IMAGE, PROJECTS } from '@/data/projects';
import { GalleryWallStage } from '@/presentation/components/work/GalleryWallStage';
import { constructMetadata } from '@/infrastructure/seo/metadata';
import styles from '@/presentation/components/work/GalleryWall.module.css';

export const metadata: Metadata = constructMetadata({
  title: 'Selected Work — Exhibition Gallery Wall | BRANDMANIA',
  description:
    'Interactive BRANDMANIA exhibition wall housing 17 framed client and permission-pending archival project worlds across Brand Direction, Margin Recovery, and Consumer Scope.',
  canonicalPath: '/work',
});

export default function WorkPage() {
  const publishedCount = PROJECTS.filter((project) => project.status === 'published').length;
  const unsetCount = PROJECTS.length - publishedCount;

  const wallBackdrop = (
    <Image
      key="gallery-wall-backdrop"
      src={GALLERY_WALL_IMAGE.src}
      alt={GALLERY_WALL_IMAGE.alt}
      width={GALLERY_WALL_IMAGE.width}
      height={GALLERY_WALL_IMAGE.height}
      priority
      sizes="(max-width: 1480px) 100vw, 1480px"
      className={styles.wallPhoto}
    />
  );

  return (
    <div className={styles.galleryRoot}>
      <section className={styles.exhibitionIntro} aria-label="Exhibition wall summary">
        <div className={styles.exhibitionIntroInner}>
          <div className={styles.exhibitionTitleGroup}>
            <span className={styles.exhibitionEyebrow}>
              EXHIBITION INDEX · {String(PROJECTS.length).padStart(2, '0')} HUNG FRAMES
            </span>
            <h1 className={styles.exhibitionHeading}>The Gallery Wall</h1>
          </div>

          <div className={styles.exhibitionMeta}>
            <span>{String(publishedCount).padStart(2, '0')} PROTOTYPE WORLDS</span>
            <span>·</span>
            <span>{String(unsetCount).padStart(2, '0')} UNSET ARCHIVAL SLOTS</span>
            <span>·</span>
            <span>PERMISSION-FIRST POLICY</span>
          </div>
        </div>
      </section>

      <GalleryWallStage projects={PROJECTS} wallBackdrop={wallBackdrop} />

      <section className={styles.wallFooterCta} aria-label="Strategic consultation inquiry">
        <div className={styles.wallFooterCtaInner}>
          <div className={styles.wallFooterCtaCopy}>
            <h2 className={styles.wallFooterCtaHeading}>
              Private client dossiers are reviewed under mutual NDA.
            </h2>
            <p className={styles.wallFooterCtaSub}>
              No confidential client work is hung publicly until written permission is cleared. Reserve a private 30-minute briefing to review relevant commercial architecture for your category.
            </p>
          </div>

          <Link href="/consultation" style={{ textDecoration: 'none' }}>
            <Button variant="primary" size="lg">
              Start a Conversation &rarr;
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
