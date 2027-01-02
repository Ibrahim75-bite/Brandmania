import type { CSSProperties } from 'react';
import type { WorldPalette, WorldTypePair } from '@/data/projects';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface WorldChromeTheme {
  bg: string;
  bgTranslucent: string;
  surface: string;
  ink: string;
  inkMuted: string;
  border: string;
  accent: string;
  onAccent: string;
  isLight: boolean;
}

export function parseHexColor(hex: string): RgbColor | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return null;
}

export function computeRelativeLuminance(hex: string): number {
  const rgb = parseHexColor(hex);
  if (!rgb) {
    return 0;
  }
  const channels = [rgb.r, rgb.g, rgb.b].map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function computeContrastRatio(hexA: string, hexB: string): number {
  const lumA = computeRelativeLuminance(hexA);
  const lumB = computeRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function computeOnColor(
  bgHex: string,
  darkCandidate = '#0D0B0E',
  lightCandidate = '#FAF9F7'
): string {
  const darkContrast = computeContrastRatio(bgHex, darkCandidate);
  const lightContrast = computeContrastRatio(bgHex, lightCandidate);
  return darkContrast >= lightContrast ? darkCandidate : lightCandidate;
}

export function isLightColor(hex: string): boolean {
  return computeRelativeLuminance(hex) > 0.34;
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexColor(hex);
  if (!rgb) {
    return `rgba(13, 1, 24, ${alpha})`;
  }
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function buildWorldCssVars(
  palette: WorldPalette,
  typePair: WorldTypePair
): CSSProperties {
  const onAccent = computeOnColor(palette.accent);
  const isLight = isLightColor(palette.bg);
  const mutedText = isLight ? hexToRgba(palette.text, 0.74) : hexToRgba(palette.text, 0.78);
  const vars: Record<string, string> = {
    '--world-bg': palette.bg,
    '--world-surface': palette.surface,
    '--world-text': palette.text,
    '--world-text-muted': mutedText,
    '--world-accent': palette.accent,
    '--world-on-accent': onAccent,
    '--world-hairline': `color-mix(in srgb, ${palette.text} 22%, transparent)`,
    '--world-hairline-strong': `color-mix(in srgb, ${palette.text} 46%, transparent)`,
    '--world-display-font': typePair.display,
    '--world-body-font': typePair.body,
    '--world-display-weight': String(typePair.displayWeight ?? 400),
  };
  return vars as CSSProperties;
}

export function buildBlockBgCssVars(bgHex: string): CSSProperties {
  const ink = computeOnColor(bgHex, '#0B0B0D', '#FAF9F7');
  const isLight = isLightColor(bgHex);
  const vars: Record<string, string> = {
    backgroundColor: bgHex,
    color: ink,
    '--block-bg': bgHex,
    '--block-ink': ink,
    '--block-ink-muted': hexToRgba(ink, isLight ? 0.74 : 0.78),
    '--world-text': ink,
    '--world-text-muted': hexToRgba(ink, isLight ? 0.74 : 0.78),
    '--world-hairline': `color-mix(in srgb, ${ink} 22%, transparent)`,
    '--world-hairline-strong': `color-mix(in srgb, ${ink} 46%, transparent)`,
  };
  return vars as CSSProperties;
}

export function buildChromeTheme(palette: WorldPalette): WorldChromeTheme {
  const isLight = isLightColor(palette.bg);
  const ink = computeOnColor(palette.bg, palette.text, '#FAF7FF');
  const verifiedInk =
    computeContrastRatio(palette.bg, ink) >= 7
      ? ink
      : computeOnColor(palette.bg, '#0B0B0D', '#FAF7FF');
  const accentContrast = computeContrastRatio(palette.bg, palette.accent);
  const chromeAccent = accentContrast >= 3.2 ? palette.accent : verifiedInk;
  const onAccent = computeOnColor(chromeAccent, '#0B0B0D', '#FAF7FF');

  return {
    bg: palette.bg,
    bgTranslucent: hexToRgba(palette.bg, 0.94),
    surface: palette.surface,
    ink: verifiedInk,
    inkMuted: hexToRgba(verifiedInk, isLight ? 0.72 : 0.78),
    border: hexToRgba(verifiedInk, 0.2),
    accent: chromeAccent,
    onAccent,
    isLight,
  };
}

export function isSafeGoogleFontUrl(url?: string): url is string {
  if (!url) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'fonts.googleapis.com' &&
      parsed.pathname === '/css2'
    );
  } catch {
    return false;
  }
}
