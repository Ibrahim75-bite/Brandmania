'use client';

import React, { useEffect, useState } from 'react';
import styles from './ArtifactGallery.module.css';

export interface ShowcaseItem {
  id: string;
  title: string;
}

export const ArtifactShowcase: React.FC<{ items: ShowcaseItem[] }> = ({ items }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = items[activeIndex] ?? items[0];

  useEffect(() => {
    const targets = items
      .map((item) => document.getElementById(`artwork-${item.id}`))
      .filter((element): element is HTMLElement => Boolean(element));

    if (targets.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const index = targets.indexOf(entry.target as HTMLElement);
            if (index >= 0) {
              setActiveIndex(index);
            }
          }
        }
      },
      { threshold: 0.35 }
    );

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [items]);

  const scrollToArtwork = (id: string, idx: number) => {
    setActiveIndex(idx);
    const element = document.getElementById(`artwork-${id}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  if (!active) {
    return null;
  }

  return (
    <div
      className={styles.stickyHud}
      role="region"
      aria-label="Showcase Navigation HUD"
      data-testid="artifact-showcase-hud"
    >
      <div className={styles.hudLeft}>
        <span className={styles.hudCounter}>
          {active.id} / 0{items.length}
        </span>
        <span className={styles.hudActiveTitle} data-testid="artifact-hud-title">
          {active.title}
        </span>
      </div>

      <div
        className={styles.hudPills}
        role="tablist"
        aria-label="Artifact Selectors"
        data-testid="artifact-hud-pills"
      >
        {items.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === activeIndex}
            onClick={() => scrollToArtwork(item.id, idx)}
            className={`${styles.hudPill} ${idx === activeIndex ? styles.hudPillActive : ''}`}
          >
            {item.id}
          </button>
        ))}
      </div>
    </div>
  );
};
