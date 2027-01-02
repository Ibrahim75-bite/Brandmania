export interface SerializedFrameRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface FrameTransitionIntent {
  direction: 'open' | 'close';
  slug: string;
  catalogueNumber: string;
  title: string;
  bg: string;
  surface: string;
  text: string;
  accent: string;
  cover: string | null;
  aspectRatio: number;
  rect: SerializedFrameRect;
  timestamp: number;
}

const INTENT_TTL_MS = 2500;

let activeIntent: FrameTransitionIntent | null = null;
let lastVisitedSlug: string | null = null;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function captureElementRect(element: HTMLElement | null): SerializedFrameRect | null {
  if (!element) {
    return null;
  }
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

export function setFrameOpenIntent(intent: Omit<FrameTransitionIntent, 'direction' | 'timestamp'>): void {
  lastVisitedSlug = intent.slug;
  if (prefersReducedMotion()) {
    activeIntent = null;
    return;
  }
  activeIntent = {
    ...intent,
    direction: 'open',
    timestamp: Date.now(),
  };
}

export function setWallReturnIntent(intent: Omit<FrameTransitionIntent, 'direction' | 'timestamp' | 'rect'>): void {
  lastVisitedSlug = intent.slug;
  if (prefersReducedMotion() || typeof window === 'undefined') {
    activeIntent = null;
    return;
  }
  activeIntent = {
    ...intent,
    direction: 'close',
    rect: {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    timestamp: Date.now(),
  };
}

export function consumeFrameOpenIntent(slug: string): FrameTransitionIntent | null {
  if (!activeIntent || activeIntent.direction !== 'open') {
    return null;
  }
  const isFresh = Date.now() - activeIntent.timestamp <= INTENT_TTL_MS;
  if (!isFresh) {
    activeIntent = null;
    return null;
  }
  if (activeIntent.slug !== slug) {
    return null;
  }
  const intent = activeIntent;
  activeIntent = null;
  return intent;
}

export function consumeWallReturnIntent(): FrameTransitionIntent | null {
  if (!activeIntent || activeIntent.direction !== 'close') {
    return null;
  }
  const isFresh = Date.now() - activeIntent.timestamp <= INTENT_TTL_MS;
  const intent = isFresh ? activeIntent : null;
  activeIntent = null;
  return intent;
}

export function consumeLastVisitedSlug(): string | null {
  const slug = lastVisitedSlug;
  lastVisitedSlug = null;
  return slug;
}

export function markVisitedSlug(slug: string): void {
  lastVisitedSlug = slug;
}

export function resetTransitionStore(): void {
  activeIntent = null;
  lastVisitedSlug = null;
}

