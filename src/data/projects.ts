import { BRAND } from '@/content/brand';

export type ProjectStatus = 'published' | 'unset';

export type FrameStyle = 'dark-wood' | 'natural-oak' | 'black-metal' | 'museum-mat';

export type ImageTreatment =
  | 'raw'
  | 'archival-grain'
  | 'high-contrast-mono'
  | 'halftone-plate'
  | 'warm-editorial';

export type MotionGestureKind =
  | 'vertical-settle'
  | 'curtain-wipe'
  | 'ink-stamp-snap'
  | 'slow-parallax-fade';

export interface WallRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WorldPalette {
  bg: string;
  surface: string;
  text: string;
  accent: string;
}

export interface WorldTypePair {
  display: string;
  body: string;
  displayWeight?: number;
  fontUrl?: string;
}

export interface MotionGesture {
  kind: MotionGestureKind;
  durationMs: number;
  easing: string;
}

export interface ProjectWorldConfig {
  palette: WorldPalette;
  typePair: WorldTypePair;
  imageTreatment: ImageTreatment;
  motionGesture: MotionGesture;
}

export interface WorldMediaAsset {
  src: string | null;
  alt: string;
  aspectRatio: number;
  caption?: string;
  placeholderLabel?: string;
}

export interface OpeningBlock {
  type: 'opening';
  eyebrow: string;
  headline: string;
  subline: string;
  media: WorldMediaAsset;
  bg?: string;
}

export interface BigBlock {
  type: 'big';
  eyebrow?: string;
  statement: string;
  bg?: string;
}

export interface TextBlock {
  type: 'text';
  eyebrow: string;
  heading: string;
  paragraphs: string[];
  meta?: Array<{ label: string; value: string }>;
  bg?: string;
}

export interface FullBlock {
  type: 'full';
  media: WorldMediaAsset;
  wide?: boolean;
  bg?: string;
}

export interface TwoBlock {
  type: 'two';
  items: [WorldMediaAsset, WorldMediaAsset];
  bg?: string;
}

export interface ThreeBlock {
  type: 'three';
  items: [WorldMediaAsset, WorldMediaAsset, WorldMediaAsset];
  bg?: string;
}

export interface SliderBlock {
  type: 'slider';
  label: string;
  slides: WorldMediaAsset[];
  bg?: string;
}

export interface ColorsBlock {
  type: 'colors';
  heading: string;
  swatches: Array<{ name: string; hex: string; role: string }>;
  bg?: string;
}

export type WorldBlock =
  | OpeningBlock
  | BigBlock
  | TextBlock
  | FullBlock
  | TwoBlock
  | ThreeBlock
  | SliderBlock
  | ColorsBlock;

export interface GalleryProject {
  slug: string;
  catalogueNumber: string;
  status: ProjectStatus;
  title: string;
  discipline: string;
  year: string;
  aspectRatio: number;
  frameStyle: FrameStyle;
  cover: string | null;
  coverAlt: string;
  wallRect: WallRect;
  world: ProjectWorldConfig;
  blocks: WorldBlock[];
}

export const GALLERY_WALL_IMAGE = {
  src: '/images/work-gallery-wall.webp',
  width: 2000,
  height: 1125,
  aspectRatio: 2000 / 1125,
  alt: 'BRANDMANIA exhibition gallery room with 17 hung frames across a white museum wall above a parquet floor and central viewing bench',
} as const;

function createUnsetProject(params: {
  slotNumber: string;
  aspectRatio: number;
  frameStyle: FrameStyle;
  wallRect: WallRect;
  discipline: string;
  tone: 'parchment' | 'plum';
}): GalleryProject {
  const isPlum = params.tone === 'plum';
  const palette: WorldPalette = isPlum
    ? {
        bg: '#140524',
        surface: '#1F0A36',
        text: '#FAF7FF',
        accent: '#C882FF',
      }
    : {
        bg: '#EFECE6',
        surface: '#E4DFD6',
        text: '#161412',
        accent: '#4A0099',
      };

  return {
    slug: `slot-${params.slotNumber}`,
    catalogueNumber: params.slotNumber,
    status: 'unset',
    title: `[COPY] Frame ${params.slotNumber} — Permission Pending`,
    discipline: params.discipline,
    year: 'PENDING',
    aspectRatio: params.aspectRatio,
    frameStyle: params.frameStyle,
    cover: null,
    coverAlt: `Archival placeholder plate for Catalogue ${params.slotNumber}, permission pending`,
    wallRect: params.wallRect,
    world: {
      palette,
      typePair: {
        display: 'var(--font-serif), Georgia, serif',
        body: 'var(--font-sans), sans-serif',
        displayWeight: 400,
      },
      imageTreatment: 'raw',
      motionGesture: {
        kind: 'vertical-settle',
        durationMs: 480,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
    blocks: [
      {
        type: 'opening',
        eyebrow: `CATALOGUE ${params.slotNumber} · UNSET ARCHIVAL SLOT`,
        headline: `[COPY] Reserved for cleared client exhibition`,
        subline: `[COPY] No client artifact is published in frame ${params.slotNumber} until written publication clearance is granted under mutual NDA.`,
        media: {
          src: null,
          alt: `Unset archival plate for frame ${params.slotNumber}`,
          aspectRatio: params.aspectRatio,
          caption: `[COPY] Frame ${params.slotNumber} · True wall aspect ratio ${params.aspectRatio.toFixed(2)}:1`,
          placeholderLabel: `SLOT ${params.slotNumber} · UNSET`,
        },
      },
      {
        type: 'text',
        eyebrow: '[COPY] EXHIBITION CLEARANCE PROTOCOL',
        heading: '[COPY] What belongs inside this project world',
        paragraphs: [
          `[COPY] This frame (${params.slotNumber}) is reserved in the gallery architecture for a cleared BRANDMANIA engagement. Until explicit client sign-off exists, BRANDMANIA refuses to fabricate client names, revenue metrics, or placeholder case-study results.`,
          '[COPY] Once cleared, flipping this single entry in src/data/projects.ts from unset to published activates its bespoke palette, typography pair, image treatment, and composable block sequence without altering any UI code.',
        ],
        meta: [
          { label: 'CATALOGUE', value: `SLOT ${params.slotNumber}` },
          { label: 'STATUS', value: 'PERMISSION PENDING' },
          { label: 'FRAME RATIO', value: `${params.aspectRatio.toFixed(2)} : 1` },
          { label: 'DISCIPLINE', value: params.discipline },
        ],
      },
      {
        type: 'colors',
        heading: '[COPY] Provisional Archival Palette',
        swatches: [
          { name: 'Ground', hex: palette.bg, role: 'Canvas Base' },
          { name: 'Surface', hex: palette.surface, role: 'Plate Recess' },
          { name: 'Ink', hex: palette.text, role: 'Primary Typography' },
          { name: 'Accent', hex: palette.accent, role: 'Index Signal' },
        ],
      },
    ],
  };
}

export const PROJECTS: GalleryProject[] = [
  createUnsetProject({
    slotNumber: '01',
    aspectRatio: 1.396,
    frameStyle: 'natural-oak',
    wallRect: { left: 6.4, top: 36.53, width: 9.7, height: 12.36 },
    discipline: '[COPY] Brand Direction',
    tone: 'parchment',
  }),
  createUnsetProject({
    slotNumber: '02',
    aspectRatio: 1.362,
    frameStyle: 'dark-wood',
    wallRect: { left: 4.2, top: 54.04, width: 10.15, height: 13.24 },
    discipline: '[COPY] Identity Architecture',
    tone: 'plum',
  }),
  createUnsetProject({
    slotNumber: '03',
    aspectRatio: 1.449,
    frameStyle: 'museum-mat',
    wallRect: { left: 17.75, top: 24.18, width: 5.65, height: 6.93 },
    discipline: '[COPY] Visual Monograph',
    tone: 'parchment',
  }),
  createUnsetProject({
    slotNumber: '04',
    aspectRatio: 0.856,
    frameStyle: 'black-metal',
    wallRect: { left: 18.95, top: 36.98, width: 5.65, height: 11.73 },
    discipline: '[COPY] Consumer Scope',
    tone: 'plum',
  }),
  {
    slug: 'maison-archival-paper',
    catalogueNumber: '05',
    status: 'published',
    title: '[COPY] Archival Monograph System',
    discipline: '[COPY] Brand Direction · Editorial Identity',
    year: `[COPY] ${BRAND.copyrightYear}`,
    aspectRatio: 1.527,
    frameStyle: 'dark-wood',
    cover: '/images/work/world-05-archival.webp',
    coverAlt: 'Archival Monograph System exhibition cover plate',
    wallRect: { left: 18.75, top: 52.71, width: 14.2, height: 16.53 },
    world: {
      palette: {
        bg: '#F4EFE6',
        surface: '#E9E0D1',
        text: '#1C1713',
        accent: '#8B3A2B',
      },
      typePair: {
        display: "'Cormorant Garamond', Georgia, serif",
        body: "'DM Sans', sans-serif",
        displayWeight: 400,
        fontUrl:
          'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=DM+Sans:wght@400;500;600&display=swap',
      },
      imageTreatment: 'warm-editorial',
      motionGesture: {
        kind: 'vertical-settle',
        durationMs: 560,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
    blocks: [
      {
        type: 'opening',
        eyebrow: 'CATALOGUE 05 · [COPY] WARM ARCHIVAL WORLD',
        headline: '[COPY] Restraint as the architecture of perceived permanence',
        subline:
          '[COPY] Prototype world demonstrating light museum paper surfaces, classical serif pacing, warm editorial tonal grading, and automatic dark-ink chrome adaptation.',
        media: {
          src: '/images/work/world-05-archival.webp',
          alt: '[COPY] Archival Monograph System primary artboard',
          aspectRatio: 1.527,
          caption: '[COPY] Plate 01 — Primary Brand Direction composition',
        },
      },
      {
        type: 'text',
        eyebrow: '[COPY] 01 / COMMERCIAL PREMISE',
        heading: '[COPY] Aligning visual tactility with high-ticket buyer scrutiny',
        paragraphs: [
          '[COPY] Replace this block with cleared engagement context describing the commercial perception gap, positioning architecture, and full-price discipline established for the client.',
          '[COPY] No third-party brand names, financial figures, or unverified claims appear here until written publication approval is logged.',
        ],
        meta: [
          { label: 'DISCIPLINE', value: '[COPY] Brand Direction' },
          { label: 'ENGAGEMENT', value: '[COPY] Track I Prototype' },
          { label: 'TREATMENT', value: 'Warm Editorial' },
          { label: 'GESTURE', value: 'Vertical Settle · 560ms' },
        ],
      },
      {
        type: 'full',
        media: {
          src: '/brand/graphics/brandmania-ad-agency-banner.jpg',
          alt: '[COPY] Wide archival exhibition banner plate',
          aspectRatio: 1920 / 1080,
          caption: '[COPY] Plate 02 — Wide horizontal exhibition framing',
        },
      },
      {
        type: 'three',
        items: [
          {
            src: '/images/work/world-05-archival.webp',
            alt: '[COPY] Identity system study one',
            aspectRatio: 1,
            caption: '[COPY] Study A',
          },
          {
            src: '/brand/graphics/artboard-4-brand-eye.jpg',
            alt: '[COPY] Identity system study two',
            aspectRatio: 1,
            caption: '[COPY] Study B',
          },
          {
            src: '/images/work/world-12-cobalt.webp',
            alt: '[COPY] Identity system study three',
            aspectRatio: 1,
            caption: '[COPY] Study C',
          },
        ],
      },
      {
        type: 'colors',
        heading: '[COPY] Archival World Palette',
        swatches: [
          { name: 'Warm Alabaster', hex: '#F4EFE6', role: 'Primary Ground' },
          { name: 'Linen Board', hex: '#E9E0D1', role: 'Plate Surface' },
          { name: 'Espresso Ink', hex: '#1C1713', role: 'Editorial Type' },
          { name: 'Oxide Terracotta', hex: '#8B3A2B', role: 'Signal Accent' },
        ],
      },
      {
        type: 'big',
        eyebrow: '[COPY] CONTRAST OVERRIDE BLOCK',
        statement:
          '[COPY] Every surface override recalculates ink luminance automatically so typography never loses legibility.',
        bg: '#1C1713',
      },
      {
        type: 'two',
        items: [
          {
            src: '/images/work/world-14-monochrome.webp',
            alt: '[COPY] Side-by-side detail left plate',
            aspectRatio: 4 / 3,
            caption: '[COPY] Detail Left — Print proportion',
          },
          {
            src: '/brand/textures/brandmania-cover-clean.jpg',
            alt: '[COPY] Side-by-side detail right plate',
            aspectRatio: 4 / 3,
            caption: '[COPY] Detail Right — Digital continuity',
          },
        ],
      },
    ],
  },
  createUnsetProject({
    slotNumber: '06',
    aspectRatio: 0.859,
    frameStyle: 'dark-wood',
    wallRect: { left: 27.3, top: 32.18, width: 6.1, height: 12.62 },
    discipline: '[COPY] Typographic Identity',
    tone: 'parchment',
  }),
  createUnsetProject({
    slotNumber: '07',
    aspectRatio: 0.795,
    frameStyle: 'museum-mat',
    wallRect: { left: 36.85, top: 25.16, width: 7.0, height: 15.64 },
    discipline: '[COPY] Visual System',
    tone: 'plum',
  }),
  createUnsetProject({
    slotNumber: '08',
    aspectRatio: 1.353,
    frameStyle: 'natural-oak',
    wallRect: { left: 36.0, top: 44.71, width: 7.85, height: 10.31 },
    discipline: '[COPY] Margin Recovery',
    tone: 'parchment',
  }),
  {
    slug: 'atelier-monolith-acid',
    catalogueNumber: '09',
    status: 'published',
    title: '[COPY] Nocturnal Print Monolith',
    discipline: '[COPY] Brand Direction · Kinetic Print',
    year: `[COPY] ${BRAND.copyrightYear}`,
    aspectRatio: 0.701,
    frameStyle: 'dark-wood',
    cover: '/images/work/world-09-acid.webp',
    coverAlt: 'Nocturnal Print Monolith vertical poster cover',
    wallRect: { left: 46.2, top: 33.96, width: 7.85, height: 19.91 },
    world: {
      palette: {
        bg: '#0B0B0D',
        surface: '#16161A',
        text: '#F4F3EE',
        accent: '#CCFF00',
      },
      typePair: {
        display: "'Syne', sans-serif",
        body: "'Space Grotesk', sans-serif",
        displayWeight: 700,
        fontUrl:
          'https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Space+Grotesk:wght@400;500;600&display=swap',
      },
      imageTreatment: 'halftone-plate',
      motionGesture: {
        kind: 'ink-stamp-snap',
        durationMs: 420,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
    blocks: [
      {
        type: 'opening',
        eyebrow: 'CATALOGUE 09 · [COPY] DARK INK & ACID PRINT WORLD',
        headline: '[COPY] Sharp press pressure on nocturnal obsidian stock',
        subline:
          '[COPY] Prototype world testing stark obsidian ink, acid chartreuse signal planes, geometric display typography, halftone image treatment, and crisp stamp-snap block entry.',
        media: {
          src: '/images/work/world-09-acid.webp',
          alt: '[COPY] Nocturnal Print Monolith primary vertical poster',
          aspectRatio: 0.701,
          caption: '[COPY] Plate 01 — Vertical poster monolith',
        },
      },
      {
        type: 'big',
        eyebrow: '[COPY] ACID SIGNAL INTERLUDE',
        statement:
          '[COPY] Category leadership reads cleanly from ten meters across the room before a headline is parsed.',
        bg: '#CCFF00',
      },
      {
        type: 'two',
        items: [
          {
            src: '/images/work/world-05-archival.webp',
            alt: '[COPY] Monolith print plate left',
            aspectRatio: 1,
            caption: '[COPY] Specimen 01 — Density & Contrast',
          },
          {
            src: '/brand/graphics/artboard-4-brand-eye.jpg',
            alt: '[COPY] Monolith print plate right',
            aspectRatio: 1,
            caption: '[COPY] Specimen 02 — Seal Proportions',
          },
        ],
      },
      {
        type: 'text',
        eyebrow: '[COPY] 02 / SYSTEM ARCHITECTURE',
        heading: '[COPY] Engineered for contrast, velocity, and immediate recall',
        paragraphs: [
          '[COPY] Every editorial paragraph in this prototype world is explicitly marked with [COPY] until cleared client prose is supplied.',
          '[COPY] Notice how the block sequence differs completely from Catalogue 05: opening leads directly into a full-bleed acid statement, twin comparison plates, editorial notes, swatches, and a horizontal scroll-snap slider.',
        ],
        meta: [
          { label: 'DISCIPLINE', value: '[COPY] Brand Direction' },
          { label: 'PALETTE', value: 'Obsidian + Acid #CCFF00' },
          { label: 'TREATMENT', value: 'Halftone Plate' },
          { label: 'GESTURE', value: 'Ink Stamp Snap · 420ms' },
        ],
      },
      {
        type: 'colors',
        heading: '[COPY] Press Ink Specification',
        swatches: [
          { name: 'Carbon Stock', hex: '#0B0B0D', role: 'Primary Ground' },
          { name: 'Press Slate', hex: '#16161A', role: 'Recessed Surface' },
          { name: 'Chalk White', hex: '#F4F3EE', role: 'Display Ink' },
          { name: 'Acid Signal', hex: '#CCFF00', role: 'Highlight Accent' },
        ],
      },
      {
        type: 'slider',
        label: '[COPY] Print & Campaign Sequence',
        slides: [
          {
            src: '/images/work/world-05-archival.webp',
            alt: '[COPY] Sequence frame 1 of 4',
            aspectRatio: 16 / 10,
            caption: '[COPY] Frame 01 — Foundation plate',
          },
          {
            src: '/brand/textures/brandmania-poster.jpg',
            alt: '[COPY] Sequence frame 2 of 4',
            aspectRatio: 16 / 10,
            caption: '[COPY] Frame 02 — Brand system specification',
          },
          {
            src: '/brand/textures/brandmania-cover-clean.jpg',
            alt: '[COPY] Sequence frame 3 of 4',
            aspectRatio: 16 / 10,
            caption: '[COPY] Frame 03 — Channel rhythm',
          },
          {
            src: '/brand/graphics/brandmania-ad-agency-banner.jpg',
            alt: '[COPY] Sequence frame 4 of 4',
            aspectRatio: 16 / 10,
            caption: '[COPY] Frame 04 — Environmental scale',
          },
        ],
      },
      {
        type: 'full',
        wide: true,
        media: {
          src: '/brand/textures/brandmania-cover.jpg',
          alt: '[COPY] Full-bleed dark lithographic surface',
          aspectRatio: 16 / 9,
          caption: '[COPY] Closing edge-to-edge bleed plate',
        },
      },
    ],
  },
  createUnsetProject({
    slotNumber: '10',
    aspectRatio: 0.77,
    frameStyle: 'museum-mat',
    wallRect: { left: 56.3, top: 29.07, width: 5.2, height: 12.0 },
    discipline: '[COPY] Campaign Architecture',
    tone: 'parchment',
  }),
  createUnsetProject({
    slotNumber: '11',
    aspectRatio: 1.154,
    frameStyle: 'natural-oak',
    wallRect: { left: 56.3, top: 49.69, width: 6.75, height: 10.4 },
    discipline: '[COPY] Packaging System',
    tone: 'plum',
  }),
  {
    slug: 'foundry-cobalt-brutalist',
    catalogueNumber: '12',
    status: 'published',
    title: '[COPY] Cobalt Structural Ledger',
    discipline: '[COPY] Margin Recovery · Digital System',
    year: `[COPY] ${BRAND.copyrightYear}`,
    aspectRatio: 1.313,
    frameStyle: 'dark-wood',
    cover: '/images/work/world-12-cobalt.webp',
    coverAlt: 'Cobalt Structural Ledger campaign artboard cover',
    wallRect: { left: 65.65, top: 32.89, width: 9.45, height: 12.8 },
    world: {
      palette: {
        bg: '#0A192F',
        surface: '#122645',
        text: '#EAF1FA',
        accent: '#FF5A36',
      },
      typePair: {
        display: "'Anton', sans-serif",
        body: "'IBM Plex Sans', sans-serif",
        displayWeight: 400,
        fontUrl:
          'https://fonts.googleapis.com/css2?family=Anton&family=IBM+Plex+Sans:wght@400;500;600&display=swap',
      },
      imageTreatment: 'archival-grain',
      motionGesture: {
        kind: 'curtain-wipe',
        durationMs: 520,
        easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
      },
    },
    blocks: [
      {
        type: 'opening',
        eyebrow: 'CATALOGUE 12 · [COPY] DEEP NAVY BRUTALIST WORLD',
        headline: '[COPY] CONDENSED ARCHITECTURAL FORCE WITHOUT DECORATION',
        subline:
          '[COPY] Prototype world testing Prussian cobalt surfaces, vermilion orange signal accents, condensed brutalist display headers, archival grain imaging, and curtain-wipe reveals.',
        media: {
          src: '/images/work/world-12-cobalt.webp',
          alt: '[COPY] Cobalt Structural Ledger hero plate',
          aspectRatio: 1.313,
          caption: '[COPY] Plate 01 — Structural signal hierarchy',
        },
      },
      {
        type: 'slider',
        label: '[COPY] Architectural Touchpoint Strip',
        slides: [
          {
            src: '/brand/textures/brandmania-cover-clean.jpg',
            alt: '[COPY] Touchpoint slide 1 of 3',
            aspectRatio: 16 / 10,
            caption: '[COPY] 01 / Acquisition architecture',
          },
          {
            src: '/images/work/world-12-cobalt.webp',
            alt: '[COPY] Touchpoint slide 2 of 3',
            aspectRatio: 16 / 10,
            caption: '[COPY] 02 / Pricing discipline framework',
          },
          {
            src: '/images/work/world-14-monochrome.webp',
            alt: '[COPY] Touchpoint slide 3 of 3',
            aspectRatio: 16 / 10,
            caption: '[COPY] 03 / Executive ledger artifacts',
          },
        ],
      },
      {
        type: 'big',
        eyebrow: '[COPY] STRUCTURAL THESIS',
        statement: '[COPY] SCALE AMPLIFIES STRUCTURE. NEVER SCALE LEAKAGE.',
      },
      {
        type: 'three',
        items: [
          {
            src: '/images/work/world-05-archival.webp',
            alt: '[COPY] Pillar one study',
            aspectRatio: 4 / 5,
            caption: '[COPY] Pillar I',
          },
          {
            src: '/brand/textures/brandmania-poster.jpg',
            alt: '[COPY] Pillar two study',
            aspectRatio: 4 / 5,
            caption: '[COPY] Pillar II',
          },
          {
            src: '/brand/graphics/artboard-4-brand-eye.jpg',
            alt: '[COPY] Pillar three study',
            aspectRatio: 4 / 5,
            caption: '[COPY] Pillar III',
          },
        ],
      },
      {
        type: 'text',
        eyebrow: '[COPY] 03 / CONTRAST LIGHT SURFACE',
        heading: '[COPY] Commercial discipline translated into structural design',
        paragraphs: [
          '[COPY] This editorial block overrides the Prussian navy world ground with crisp glacial paper (#EAF1FA). Relative luminance math automatically switches all typography and hairlines inside this band to deep ink.',
          '[COPY] Populate with verified client briefing notes once written permission is cleared.',
        ],
        bg: '#EAF1FA',
        meta: [
          { label: 'DISCIPLINE', value: '[COPY] Margin Recovery' },
          { label: 'TYPE PAIR', value: 'Anton + IBM Plex Sans' },
          { label: 'TREATMENT', value: 'Archival Grain' },
          { label: 'GESTURE', value: 'Curtain Wipe · 520ms' },
        ],
      },
      {
        type: 'colors',
        heading: '[COPY] Cobalt System Swatches',
        swatches: [
          { name: 'Prussian Navy', hex: '#0A192F', role: 'Primary Ground' },
          { name: 'Deep Blueprint', hex: '#122645', role: 'Surface Grid' },
          { name: 'Glacial Paper', hex: '#EAF1FA', role: 'Contrast Ink' },
          { name: 'Signal Vermilion', hex: '#FF5A36', role: 'Accent Marker' },
        ],
      },
    ],
  },
  createUnsetProject({
    slotNumber: '13',
    aspectRatio: 1.254,
    frameStyle: 'natural-oak',
    wallRect: { left: 66.6, top: 52.27, width: 8.15, height: 11.56 },
    discipline: '[COPY] Digital Flagship',
    tone: 'parchment',
  }),
  {
    slug: 'study-monochrome-plate',
    catalogueNumber: '14',
    status: 'published',
    title: '[COPY] Monochrome Specimen Plate',
    discipline: '[COPY] Consumer Scope · Visual Restraint',
    year: `[COPY] ${BRAND.copyrightYear}`,
    aspectRatio: 0.673,
    frameStyle: 'black-metal',
    cover: '/images/work/world-14-monochrome.webp',
    coverAlt: 'Monochrome Specimen Plate framed emblem cover',
    wallRect: { left: 80.35, top: 21.07, width: 5.75, height: 15.2 },
    world: {
      palette: {
        bg: '#F7F7F5',
        surface: '#EAEAE6',
        text: '#0F0F10',
        accent: '#111111',
      },
      typePair: {
        display: "'Bodoni Moda', Georgia, serif",
        body: "'Inter', sans-serif",
        displayWeight: 400,
        fontUrl:
          'https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,400;0,600;1,400&family=Inter:wght@400;500;600&display=swap',
      },
      imageTreatment: 'high-contrast-mono',
      motionGesture: {
        kind: 'slow-parallax-fade',
        durationMs: 600,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
    blocks: [
      {
        type: 'opening',
        eyebrow: 'CATALOGUE 14 · [COPY] CRISP MONOCHROME WORLD',
        headline: '[COPY] Pure tonal contrast with zero ornamental noise',
        subline:
          '[COPY] Prototype world testing stark Swiss gallery white, obsidian hairline architecture, high-contrast monochrome imagery, Bodoni display typography, and slow parallax fade pacing.',
        media: {
          src: '/images/work/world-14-monochrome.webp',
          alt: '[COPY] Monochrome Specimen Plate geometric emblem',
          aspectRatio: 0.673,
          caption: '[COPY] Plate 01 — Monochrome optical geometry',
        },
      },
      {
        type: 'two',
        items: [
          {
            src: '/brand/textures/brandmania-poster.jpg',
            alt: '[COPY] Monochrome vertical study left',
            aspectRatio: 3 / 4,
            caption: '[COPY] Study I — Vertical cadence',
          },
          {
            src: '/images/work/world-05-archival.webp',
            alt: '[COPY] Monochrome vertical study right',
            aspectRatio: 3 / 4,
            caption: '[COPY] Study II — Tonal balance',
          },
        ],
      },
      {
        type: 'big',
        eyebrow: '[COPY] MONOCHROME DOCTRINE',
        statement:
          '[COPY] Strip color away and only structural hierarchy survives.',
      },
      {
        type: 'full',
        wide: true,
        media: {
          src: '/brand/graphics/brandmania-ad-agency-banner.jpg',
          alt: '[COPY] Monochrome wide edge-to-edge architectural study',
          aspectRatio: 16 / 9,
          caption: '[COPY] Full-bleed monochrome plate',
        },
      },
      {
        type: 'text',
        eyebrow: '[COPY] 04 / BEHAVIORAL CLARITY',
        heading: '[COPY] Cognitive fluency across high-consideration decisions',
        paragraphs: [
          '[COPY] Placeholder monograph text marked explicitly with [COPY]. Replace with verified client narrative upon written clearance.',
          '[COPY] Note how BRANDMANIA chrome automatically adapts its wordmark, BrandEye SVG, navigation links, wayfinding bar, and CTA contrast cleanly on this stark white world.',
        ],
        meta: [
          { label: 'DISCIPLINE', value: '[COPY] Consumer Scope' },
          { label: 'TYPE PAIR', value: 'Bodoni Moda + Inter' },
          { label: 'TREATMENT', value: 'High-Contrast Mono' },
          { label: 'GESTURE', value: 'Slow Parallax Fade · 600ms' },
        ],
      },
      {
        type: 'colors',
        heading: '[COPY] Monochrome Tonal Scale',
        swatches: [
          { name: 'Gallery White', hex: '#F7F7F5', role: 'Canvas Ground' },
          { name: 'Archival Grey', hex: '#EAEAE6', role: 'Surface Plane' },
          { name: 'Carbon Ink', hex: '#0F0F10', role: 'Typography' },
          { name: 'Obsidian Rule', hex: '#111111', role: 'Signal Accent' },
        ],
      },
    ],
  },
  createUnsetProject({
    slotNumber: '15',
    aspectRatio: 1.275,
    frameStyle: 'dark-wood',
    wallRect: { left: 78.05, top: 40.27, width: 6.95, height: 9.69 },
    discipline: '[COPY] Executive Positioning',
    tone: 'plum',
  }),
  createUnsetProject({
    slotNumber: '16',
    aspectRatio: 1.578,
    frameStyle: 'black-metal',
    wallRect: { left: 79.6, top: 54.58, width: 8.6, height: 9.69 },
    discipline: '[COPY] Commercial Systems',
    tone: 'parchment',
  }),
  createUnsetProject({
    slotNumber: '17',
    aspectRatio: 0.729,
    frameStyle: 'black-metal',
    wallRect: { left: 89.9, top: 38.13, width: 4.3, height: 10.49 },
    discipline: '[COPY] Print Monograph',
    tone: 'plum',
  }),
];

export function getAllProjects(): GalleryProject[] {
  return PROJECTS;
}

export function getPublishedProjects(): GalleryProject[] {
  return PROJECTS.filter((project) => project.status === 'published');
}

export function getProjectBySlug(slug: string): GalleryProject | undefined {
  return PROJECTS.find((project) => project.slug === slug);
}

export function getAdjacentProjects(slug: string): {
  previous: GalleryProject;
  next: GalleryProject;
} {
  const index = PROJECTS.findIndex((project) => project.slug === slug);
  if (index === -1) {
    return {
      previous: PROJECTS[PROJECTS.length - 1],
      next: PROJECTS[0],
    };
  }
  const previousIndex = (index - 1 + PROJECTS.length) % PROJECTS.length;
  const nextIndex = (index + 1) % PROJECTS.length;
  return {
    previous: PROJECTS[previousIndex],
    next: PROJECTS[nextIndex],
  };
}

