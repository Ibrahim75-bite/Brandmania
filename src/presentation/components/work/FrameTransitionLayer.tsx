'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import type { SerializedFrameRect } from '@/presentation/work/transitionStore';
import { prefersReducedMotion } from '@/presentation/work/transitionStore';

interface FrameTransitionLayerProps {
  mode: 'open' | 'close';
  bg: string;
  cover: string | null;
  frameRect: SerializedFrameRect;
  onComplete: () => void;
}

const TRANSITION_DURATION_OPEN_MS = 520;
const TRANSITION_DURATION_CLOSE_MS = 460;
const TRANSITION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function FrameTransitionLayer({
  mode,
  bg,
  cover,
  frameRect,
  onComplete,
}: FrameTransitionLayerProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const coverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = layerRef.current;
    if (!node || prefersReducedMotion() || typeof node.animate !== 'function') {
      onComplete();
      return;
    }

    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const scaleX = Math.max(0.02, frameRect.width / vw);
    const scaleY = Math.max(0.02, frameRect.height / vh);
    const frameTransform = `translate3d(${frameRect.left}px, ${frameRect.top}px, 0) scale(${scaleX}, ${scaleY})`;
    const fullTransform = 'translate3d(0px, 0px, 0) scale(1, 1)';

    const duration =
      mode === 'open' ? TRANSITION_DURATION_OPEN_MS : TRANSITION_DURATION_CLOSE_MS;

    const keyframes: Keyframe[] =
      mode === 'open'
        ? [
            { transform: frameTransform, opacity: 1, offset: 0 },
            { transform: fullTransform, opacity: 1, offset: 0.78 },
            { transform: fullTransform, opacity: 0, offset: 1 },
          ]
        : [
            { transform: fullTransform, opacity: 0.96, offset: 0 },
            { transform: frameTransform, opacity: 0.96, offset: 0.84 },
            { transform: frameTransform, opacity: 0, offset: 1 },
          ];

    const anim = node.animate(keyframes, {
      duration,
      easing: TRANSITION_EASING,
      fill: 'forwards',
    });

    if (coverRef.current && typeof coverRef.current.animate === 'function') {
      coverRef.current.animate(
        mode === 'open'
          ? [{ opacity: 0.94 }, { opacity: 0.12 }, { opacity: 0 }]
          : [{ opacity: 0.15 }, { opacity: 0.92 }, { opacity: 0.92 }],
        {
          duration,
          easing: TRANSITION_EASING,
          fill: 'forwards',
        }
      );
    }

    let cancelled = false;
    anim.finished
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) {
          onComplete();
        }
      });

    return () => {
      cancelled = true;
      anim.cancel();
    };
  }, [frameRect, mode, onComplete]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      data-testid={`frame-transition-${mode}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 95,
        backgroundColor: bg,
        transformOrigin: '0 0',
        pointerEvents: 'none',
        overflow: 'hidden',
        willChange: 'transform, opacity',
      }}
    >
      {cover && (
        <div ref={coverRef} style={{ position: 'absolute', inset: 0 }}>
          <Image
            src={cover}
            alt=""
            fill
            unoptimized
            sizes="100vw"
            style={{
              objectFit: 'cover',
              display: 'block',
            }}
          />
        </div>
      )}
    </div>
  );
}

