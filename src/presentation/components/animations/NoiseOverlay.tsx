'use client';

import React, { useRef, useEffect } from 'react';

interface NoiseOverlayProps {
  patternAlpha?: number;
}

export const NoiseOverlay: React.FC<NoiseOverlayProps> = ({
  patternAlpha = 11,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    let executed = false;
    const drawGrain = () => {
      if (executed) return;
      executed = true;

      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const canvasSize = 128;

      canvas.width = canvasSize * dpr;
      canvas.height = canvasSize * dpr;
      canvas.style.width = `${canvasSize}px`;
      canvas.style.height = `${canvasSize}px`;
      ctx.scale(dpr, dpr);

      const imageData = ctx.createImageData(canvasSize, canvasSize);
      const data = imageData.data;
      const len = data.length;

      for (let i = 0; i < len; i += 4) {
        const val = (Math.random() * 255) | 0;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = patternAlpha;
      }

      ctx.putImageData(imageData, 0, 0);
    };

    window.addEventListener('scroll', drawGrain, { once: true, passive: true });
    window.addEventListener('wheel', drawGrain, { once: true, passive: true });
    window.addEventListener('touchstart', drawGrain, { once: true, passive: true });
    window.addEventListener('pointermove', drawGrain, { once: true, passive: true });
    window.addEventListener('keydown', drawGrain, { once: true, passive: true });

    return () => {
      window.removeEventListener('scroll', drawGrain);
      window.removeEventListener('wheel', drawGrain);
      window.removeEventListener('touchstart', drawGrain);
      window.removeEventListener('pointermove', drawGrain);
      window.removeEventListener('keydown', drawGrain);
    };
  }, [patternAlpha]);

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, zIndex: 0, opacity: 0.03, pointerEvents: 'none' }}
      aria-hidden="true"
    />
  );
};
