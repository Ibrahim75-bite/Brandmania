'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import type {
  BigBlock,
  ColorsBlock,
  FullBlock,
  MotionGesture,
  OpeningBlock,
  SliderBlock,
  TextBlock,
  ThreeBlock,
  TwoBlock,
  WorldBlock,
  WorldMediaAsset,
} from '@/data/projects';
import {
  buildBlockBgCssVars,
  computeContrastRatio,
  computeOnColor,
} from '@/presentation/work/worldTheme';
import styles from './ProjectWorld.module.css';

function MediaPlate({
  asset,
  priority = false,
  wide = false,
}: {
  asset: WorldMediaAsset;
  priority?: boolean;
  wide?: boolean;
}) {
  return (
    <figure className={styles.mediaFigure}>
      <div
        className={styles.mediaBox}
        style={{
          aspectRatio: String(asset.aspectRatio),
          borderLeft: wide ? 'none' : undefined,
          borderRight: wide ? 'none' : undefined,
        }}
      >
        {asset.src ? (
          <Image
            src={asset.src}
            alt={asset.alt}
            fill
            sizes={wide ? '100vw' : '(max-width: 768px) 94vw, 1360px'}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className={styles.mediaImg}
          />
        ) : (
          <div className={styles.unsetWorldPlate}>
            <div className={styles.unsetWorldPlateTop}>
              <span>{asset.placeholderLabel ?? 'UNSET PLATE'}</span>
              <span>RATIO {asset.aspectRatio.toFixed(2)}:1</span>
            </div>
            <div className={styles.unsetWorldPlateRule} aria-hidden="true" />
            <div className={styles.unsetWorldPlateBody}>
              <span className={styles.unsetWorldPlateTitle}>
                [COPY] Permission Pending
              </span>
              <span className={styles.unsetWorldPlateSub}>
                [COPY] Cleared project artwork mounts directly into this uncropped frame.
              </span>
            </div>
          </div>
        )}
      </div>
      {asset.caption && (
        <figcaption
          className={`${styles.mediaCaption} ${wide ? styles.wideCaptionWrap : ''}`}
        >
          {asset.caption}
        </figcaption>
      )}
    </figure>
  );
}

const GESTURE_PENDING_CLASS: Record<MotionGesture['kind'], string> = {
  'vertical-settle': styles.revealVerticalSettlePending,
  'curtain-wipe': styles.revealCurtainWipePending,
  'ink-stamp-snap': styles.revealInkStampSnapPending,
  'slow-parallax-fade': styles.revealSlowParallaxFadePending,
};

function WorldRevealBand({
  bg,
  gesture,
  immediate = false,
  children,
}: {
  bg?: string;
  gesture: MotionGesture;
  immediate?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(immediate);

  useEffect(() => {
    if (immediate) {
      return;
    }
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [immediate]);

  const overrideStyle = bg ? buildBlockBgCssVars(bg) : undefined;
  const gestureVars = {
    '--gesture-duration': `${gesture.durationMs}ms`,
    '--gesture-easing': gesture.easing,
  } as React.CSSProperties;

  return (
    <div
      ref={ref}
      className={`${styles.worldBand} ${bg ? styles.bandHasOverride : ''} ${styles.revealBlock} ${
        visible ? styles.revealVisible : GESTURE_PENDING_CLASS[gesture.kind]
      }`}
      style={{ ...gestureVars, ...overrideStyle }}
    >
      {children}
    </div>
  );
}

function OpeningBlockView({
  block,
  headingRef,
}: {
  block: OpeningBlock;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
}) {
  const overrideStyle = block.bg ? buildBlockBgCssVars(block.bg) : undefined;

  return (
    <section
      className={`${styles.openingSection} ${block.bg ? styles.bandHasOverride : ''}`}
      style={overrideStyle}
    >
      <div className={styles.openingGrid}>
        <div className={styles.openingCopy}>
          <span className={styles.eyebrow}>{block.eyebrow}</span>
          <h1 ref={headingRef} tabIndex={-1} className={styles.openingTitle}>
            {block.headline}
          </h1>
          <p className={styles.openingSubline}>{block.subline}</p>
        </div>
        <div className={styles.openingMediaFrame}>
          <MediaPlate asset={block.media} priority />
        </div>
      </div>
    </section>
  );
}

function BigBlockView({ block }: { block: BigBlock }) {
  return (
    <div className={styles.worldBandInner}>
      {block.eyebrow && <span className={styles.eyebrow}>{block.eyebrow}</span>}
      <h2 className={styles.bigStatement}>{block.statement}</h2>
    </div>
  );
}

function TextBlockView({ block }: { block: TextBlock }) {
  return (
    <div className={styles.worldBandInner}>
      <div className={styles.textGrid}>
        <div className={styles.textLead}>
          <span className={styles.eyebrow}>{block.eyebrow}</span>
          <h2 className={styles.textHeading}>{block.heading}</h2>
          {block.meta && block.meta.length > 0 && (
            <dl className={styles.metaGrid}>
              {block.meta.map((entry) => (
                <div key={entry.label} className={styles.metaItem}>
                  <dt className={styles.metaLabel}>{entry.label}</dt>
                  <dd className={styles.metaValue} style={{ margin: 0 }}>
                    {entry.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className={styles.textBodyCol}>
          {block.paragraphs.map((paragraph, idx) => (
            <p key={idx} className={styles.textParagraph}>
              {paragraph}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

function FullBlockView({ block }: { block: FullBlock }) {
  if (block.wide) {
    return (
      <div className={styles.worldBandWide}>
        <MediaPlate asset={block.media} wide />
      </div>
    );
  }
  return (
    <div className={styles.worldBandInner}>
      <MediaPlate asset={block.media} />
    </div>
  );
}

function TwoBlockView({ block }: { block: TwoBlock }) {
  return (
    <div className={styles.worldBandInner}>
      <div className={styles.twoGrid}>
        <MediaPlate asset={block.items[0]} />
        <MediaPlate asset={block.items[1]} />
      </div>
    </div>
  );
}

function ThreeBlockView({ block }: { block: ThreeBlock }) {
  return (
    <div className={styles.worldBandInner}>
      <div className={styles.threeGrid}>
        <MediaPlate asset={block.items[0]} />
        <MediaPlate asset={block.items[1]} />
        <MediaPlate asset={block.items[2]} />
      </div>
    </div>
  );
}

function SliderBlockView({ block }: { block: SliderBlock }) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const settleTimerRef = useRef<number | null>(null);

  const slideCount = block.slides.length;

  const scrollToSlide = (targetIndex: number) => {
    const wrapped = (targetIndex + slideCount) % slideCount;
    setActiveIndex(wrapped);
    setAnnouncement(`Slide ${wrapped + 1} of ${slideCount}`);
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const targetChild = track.children.item(wrapped) as HTMLElement | null;
    if (!targetChild) {
      return;
    }
    const delta = targetChild.offsetLeft - track.scrollLeft;
    track.scrollBy({ left: delta });
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }

    const computeNearestSlide = (): number => {
      let nearest = 0;
      let minDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < track.children.length; i++) {
        const child = track.children.item(i) as HTMLElement | null;
        if (!child) continue;
        const dist = Math.abs(child.offsetLeft - track.scrollLeft);
        if (dist < minDist) {
          minDist = dist;
          nearest = i;
        }
      }
      return nearest;
    };

    const handleSettle = () => {
      const idx = computeNearestSlide();
      setActiveIndex(idx);
      setAnnouncement(`Slide ${idx + 1} of ${slideCount}`);
    };

    const supportsScrollEnd = 'onscrollend' in window;
    const handleScroll = () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(handleSettle, 140);
    };

    if (supportsScrollEnd) {
      track.addEventListener('scrollend', handleSettle, { passive: true });
    } else {
      track.addEventListener('scroll', handleScroll, { passive: true });
    }

    return () => {
      if (supportsScrollEnd) {
        track.removeEventListener('scrollend', handleSettle);
      } else {
        track.removeEventListener('scroll', handleScroll);
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, [slideCount]);

  const handleTrackKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      scrollToSlide(activeIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      scrollToSlide(activeIndex - 1);
    }
  };

  return (
    <section
      className={styles.worldBandInner}
      role="region"
      aria-roledescription="carousel"
      aria-label={block.label}
    >
      <div className={styles.sliderHeader}>
        <span className={styles.eyebrow}>{block.label}</span>
        <div className={styles.sliderControls}>
          <button
            type="button"
            className={styles.sliderBtn}
            aria-label="Previous slide"
            onClick={() => scrollToSlide(activeIndex - 1)}
          >
            &larr; Prev
          </button>
          <button
            type="button"
            className={styles.sliderBtn}
            aria-label="Next slide"
            onClick={() => scrollToSlide(activeIndex + 1)}
          >
            Next &rarr;
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className={styles.sliderTrack}
        tabIndex={0}
        role="group"
        aria-label={`${block.label} slides`}
        onKeyDown={handleTrackKeyDown}
      >
        {block.slides.map((slide, idx) => (
          <div
            key={idx}
            className={styles.sliderSlide}
            role="group"
            aria-roledescription="slide"
            aria-label={`${idx + 1} of ${slideCount}`}
          >
            <MediaPlate asset={slide} />
          </div>
        ))}
      </div>

      <p className={styles.visuallyHidden} role="status" aria-live="polite">
        {announcement}
      </p>

      <nav className={styles.sliderMarkers} aria-label="Choose a slide">
        {block.slides.map((_, idx) => (
          <button
            key={idx}
            type="button"
            className={styles.sliderMarkerBtn}
            aria-label={`Go to slide ${idx + 1}`}
            aria-current={idx === activeIndex ? 'true' : undefined}
            onClick={() => scrollToSlide(idx)}
          >
            <span className={styles.sliderMarkerBar} aria-hidden="true" />
          </button>
        ))}
      </nav>
    </section>
  );
}

function ColorsBlockView({ block }: { block: ColorsBlock }) {
  return (
    <div className={styles.worldBandInner}>
      <span className={styles.eyebrow}>IDENTITY CHROMATICS</span>
      <h2 className={styles.colorsHeading}>{block.heading}</h2>
      <div className={styles.colorsStrip}>
        {block.swatches.map((swatch) => {
          const onColor = computeOnColor(swatch.hex, '#0B0B0D', '#FAF9F7');
          const ratio = computeContrastRatio(swatch.hex, onColor);
          return (
            <div
              key={`${swatch.name}-${swatch.hex}`}
              className={styles.colorSwatch}
              style={{
                backgroundColor: swatch.hex,
                color: onColor,
              }}
            >
              <div className={styles.colorSwatchMeta}>
                <span className={styles.colorSwatchName}>{swatch.name}</span>
                <span className={styles.colorSwatchRole}>{swatch.role}</span>
              </div>
              <div className={styles.colorSwatchMeta}>
                <span className={styles.colorSwatchHex}>{swatch.hex.toUpperCase()}</span>
                <span className={styles.colorSwatchRole}>
                  CONTRAST {ratio.toFixed(1)}:1
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WorldBlockRenderer({
  block,
  gesture,
  headingRef,
}: {
  block: WorldBlock;
  gesture: MotionGesture;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
}) {
  if (block.type === 'opening') {
    return <OpeningBlockView block={block} headingRef={headingRef} />;
  }

  return (
    <WorldRevealBand bg={block.bg} gesture={gesture}>
      {block.type === 'big' && <BigBlockView block={block} />}
      {block.type === 'text' && <TextBlockView block={block} />}
      {block.type === 'full' && <FullBlockView block={block} />}
      {block.type === 'two' && <TwoBlockView block={block} />}
      {block.type === 'three' && <ThreeBlockView block={block} />}
      {block.type === 'slider' && <SliderBlockView block={block} />}
      {block.type === 'colors' && <ColorsBlockView block={block} />}
    </WorldRevealBand>
  );
}

