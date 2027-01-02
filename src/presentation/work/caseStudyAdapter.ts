import type { CaseStudy } from '@/content/caseStudies';
import type { GalleryProject } from '@/data/projects';

export function adaptCaseStudyToWorld(study: CaseStudy): GalleryProject {
  const aspectRatio =
    study.imageHeight > 0 ? Number((study.imageWidth / study.imageHeight).toFixed(3)) : 1.5;

  return {
    slug: study.slug,
    catalogueNumber: study.catalogNumber,
    status: 'published',
    title: study.title,
    discipline: study.flagship,
    year: study.updatedAt.slice(0, 4),
    aspectRatio,
    frameStyle: 'dark-wood',
    cover: study.imageSrc,
    coverAlt: study.imageAlt,
    wallRect: { left: 46.2, top: 33.96, width: 7.85, height: 19.91 },
    world: {
      palette: {
        bg: '#0D0118',
        surface: '#160429',
        text: '#FAF7FF',
        accent: '#C882FF',
      },
      typePair: {
        display: 'var(--font-serif), Georgia, serif',
        body: 'var(--font-sans), sans-serif',
        displayWeight: 400,
      },
      imageTreatment: 'raw',
      motionGesture: {
        kind: 'vertical-settle',
        durationMs: 520,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
    blocks: [
      {
        type: 'opening',
        eyebrow: `${study.catalogNumber} · ILLUSTRATIVE ARCHITECTURAL MODEL`,
        headline: study.title,
        subline: study.executiveSummary,
        media: {
          src: study.imageSrc,
          alt: study.imageAlt,
          aspectRatio,
          caption: `${study.catalogNumber} — ${study.scenarioDisclosure}`,
        },
      },
      {
        type: 'text',
        eyebrow: 'DIAGNOSTIC CHALLENGE',
        heading: 'Root cause of margin compression',
        paragraphs: [study.challenge, study.strategicIntervention],
        meta: [
          { label: 'SCOPE', value: study.clientSector },
          { label: 'TRACK', value: study.engagementTrack },
          { label: 'FLOOR', value: study.qualificationFloor },
          { label: 'STATUS', value: 'NON-CLIENT MODEL' },
        ],
      },
      {
        type: 'big',
        eyebrow: 'ARCHITECTURAL THESIS',
        statement: study.subtitle,
        bg: '#160429',
      },
      {
        type: 'colors',
        heading: 'BRANDMANIA Reference System Palette',
        swatches: [
          { name: 'Velvet Plum', hex: '#0D0118', role: 'Primary Ground' },
          { name: 'Imperial Surface', hex: '#160429', role: 'Elevated Stage' },
          { name: 'Ultraviolet White', hex: '#FAF7FF', role: 'Display Ink' },
          { name: 'Electric Lilac', hex: '#C882FF', role: 'Signal Accent' },
        ],
      },
    ],
  };
}

