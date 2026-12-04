'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import styles from './VSLPlayer.module.css';

export interface VSLPlayerProps {
  posterUrl: string;
  videoUrl?: string;
  durationMinutes?: number;
  headline?: string;
  onPlayStart?: () => void;
  onProgress?: (percent: number) => void;
  onCompleted?: () => void;
  className?: string;
}

export function VSLPlayer({
  posterUrl,
  videoUrl,
  durationMinutes = 6,
  headline = 'Executive Strategic Briefing',
  onPlayStart,
  className = '',
}: VSLPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);

  const handleStartPlay = () => {
    setIsPlaying(true);
    if (onPlayStart) {
      onPlayStart();
    }
  };

  return (
    <div className={`${styles.container} ${className}`}>
      <div className={styles.aspectRatio}>
        {!isPlaying ? (
          <div
            className={styles.posterWrapper}
            onClick={handleStartPlay}
            role="button"
            tabIndex={0}
            aria-label={`Play ${headline}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleStartPlay();
              }
            }}
          >
            <Image
              src={posterUrl}
              alt={headline}
              fill
              className={styles.posterImage}
              sizes="(max-width: 1200px) 100vw, 1200px"
              loading="lazy"
            />

            <div className={styles.overlay}>
              <span className={styles.briefingTag}>CONFIDENTIAL BRIEFING</span>
              <button className={styles.playButton} aria-hidden="true">
                <svg
                  className={styles.playIcon}
                  viewBox="0 0 24 24"
                  width="24"
                  height="24"
                  fill="currentColor"
                  style={{ width: 24, height: 24, display: 'block', flexShrink: 0 }}
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
            </div>

            <div className={styles.durationBadge}>
              <span>{durationMinutes}:00 MIN</span>
            </div>
          </div>
        ) : (
          videoUrl ? (
            <iframe
              className={styles.videoFrame}
              src={videoUrl}
              title={headline}
              allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <div className={styles.fallbackFrame}>
              <span className={styles.fallbackLabel}>Executive Briefing Unavailable</span>
              <span className={styles.fallbackNote}>Strategic briefing video not configured.</span>
            </div>
          )
        )}
      </div>
    </div>
  );
}
