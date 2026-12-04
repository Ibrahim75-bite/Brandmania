'use client';

import { useEffect, useRef } from 'react';
import type Lenis from 'lenis';

export function SmoothScroll() {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let disposed = false;
    let frameId = 0;
    let instance: Lenis | null = null;

    const raf = (time: number) => {
      if (!instance || disposed) {
        return;
      }
      if (document.visibilityState === 'visible') {
        instance.raf(time);
      }
      frameId = requestAnimationFrame(raf);
    };

    const start = async () => {
      const { default: LenisConstructor } = await import('lenis');
      if (disposed || lenisRef.current) {
        return;
      }
      instance = new LenisConstructor({
        duration: 1.2,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        orientation: 'vertical',
        gestureOrientation: 'vertical',
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 2,
      });
      lenisRef.current = instance;
      frameId = requestAnimationFrame(raf);
    };

    const onFirstInteraction = () => {
      void start();
    };

    window.addEventListener('wheel', onFirstInteraction, { once: true, passive: true });
    window.addEventListener('touchstart', onFirstInteraction, { once: true, passive: true });
    window.addEventListener('keydown', onFirstInteraction, { once: true });

    return () => {
      disposed = true;
      window.removeEventListener('wheel', onFirstInteraction);
      window.removeEventListener('touchstart', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
      if (frameId) {
        cancelAnimationFrame(frameId);
      }
      if (instance) {
        instance.destroy();
      }
      lenisRef.current = null;
    };
  }, []);

  return null;
}
