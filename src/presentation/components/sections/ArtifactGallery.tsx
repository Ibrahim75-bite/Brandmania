import React from 'react';
import { Container } from '@/presentation/components/layout/Container';
import { ArtifactShowcase } from './ArtifactShowcase';
import {
  EditorialCoverCard,
  type EditorialMotifKind,
} from './EditorialCoverCard';
import styles from './ArtifactGallery.module.css';

interface Artifact {
  id: string;
  title: string;
  description: string;
  format: string;
  classification: string;
  plateHeadline: string;
  plateSubline: string;
  disciplineRef: string;
  specCode: string;
  motif: EditorialMotifKind;
}

const ARTIFACTS: Artifact[] = [
  {
    id: '01',
    title: 'Brand Mission & Ethos Creative',
    description:
      'The campaign assertion that articulates BRANDMANIA’s ethos of craftsmanship, pricing power, and market leadership.',
    format: 'Campaign Master Visual',
    classification: 'CAMPAIGN MASTER VISUAL',
    plateHeadline: 'Craftsmanship, Pricing Power & Category Authority',
    plateSubline: 'Typographic hierarchy and optical ratio canon',
    disciplineRef: 'BRAND DIRECTION',
    specCode: 'SYS · 01',
    motif: 'typographic-specimen',
  },
  {
    id: '02',
    title: 'Services & Branding Architecture',
    description:
      'A complete view of the Brand Direction system: positioning, frameworks, and visual standards.',
    format: 'Identity Deliverable Artboard',
    classification: 'IDENTITY DELIVERABLE ARTBOARD',
    plateHeadline: 'Integrated Three-Flagship Brand Blueprint',
    plateSubline: 'Modular 0px hairline grid connecting brand and margin',
    disciplineRef: 'COMMERCIAL ARCHITECTURE',
    specCode: 'SYS · 02',
    motif: 'grid-proportion',
  },
  {
    id: '03',
    title: 'Social & Feed Campaign System',
    description:
      'A high-density campaign system designed to create instant category authority and retention across digital feeds.',
    format: 'Social Media Artboard',
    classification: 'SOCIAL FEED SYSTEM',
    plateHeadline: 'Multi-Format Editorial Campaign Plates',
    plateSubline: 'Coherent typographic anchors across 1:1, 4:5, and 16:10 frames',
    disciplineRef: 'CAMPAIGN SYSTEMS',
    specCode: 'SYS · 03',
    motif: 'editorial-layout',
  },
  {
    id: '04',
    title: 'The Brand Eye Cultural Seal',
    description:
      'The Brand Eye as a symbol of focus, symmetry, uncompromising standard, and cultural longevity.',
    format: 'Symbolic Iconography',
    classification: 'CULTURAL SEAL & MARK',
    plateHeadline: 'Optical Geometry & Symmetry Construction',
    plateSubline: 'Concentric clearspace rings and bilateral proportion axis',
    disciplineRef: 'VISUAL IDENTITY',
    specCode: 'SYS · 04',
    motif: 'optical-seal',
  },
  {
    id: '05',
    title: 'Omni-Channel Agency Architecture',
    description:
      'Landscape strategic monograph articulating commercial discipline and uncontested positioning across channels.',
    format: 'Landscape Master Plate',
    classification: 'OMNI-CHANNEL MASTER PLATE',
    plateHeadline: 'Perceived Rarity vs. Commercial Discipline',
    plateSubline: 'Positioning matrix separating category authority from commodity noise',
    disciplineRef: 'OMNI-CHANNEL AUTHORITY',
    specCode: 'SYS · 05',
    motif: 'positioning-matrix',
  },
];

const PlateItem: React.FC<{ artifact: Artifact; total: number }> = ({ artifact, total }) => {
  return (
    <article
      id={`artwork-${artifact.id}`}
      className={styles.plateStage}
      aria-label={`${artifact.id} — ${artifact.title}`}
      data-testid={`artifact-plate-${artifact.id}`}
    >
      <div className={styles.plateFrame}>
        <div className={styles.coverStageWrap}>
          <EditorialCoverCard
            id={artifact.id}
            total={total}
            classification={artifact.classification}
            plateHeadline={artifact.plateHeadline}
            plateSubline={artifact.plateSubline}
            disciplineRef={artifact.disciplineRef}
            specCode={artifact.specCode}
            motif={artifact.motif}
          />
        </div>

        <figcaption className={styles.plateCaption}>
          <span className={styles.plateNum}>
            {artifact.id} / 0{total}
          </span>
          <div className={styles.plateInfo}>
            <h3 className={styles.plateTitle}>{artifact.title}</h3>
            <p className={styles.plateDesc}>{artifact.description}</p>
          </div>
          <span className={styles.plateFormat}>{artifact.format}</span>
        </figcaption>
      </div>
    </article>
  );
};

export const ArtifactGallery: React.FC = () => {
  const items = ARTIFACTS.map((artifact) => ({ id: artifact.id, title: artifact.title }));

  return (
    <section id="work" className={styles.section}>
      <div
        id="artifacts"
        style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
        aria-hidden="true"
      />

      <Container size="full">
        <div>
          <div className={styles.marker}>Selected Artifacts</div>
          <header className={styles.introBlock}>
            <div>
              <h2 className={styles.introTitle}>
                Uncompromised physical and digital materiality
              </h2>
            </div>
            <div>
              <p className={styles.introDesc}>
                Every deliverable produced by Brandmania exists as a verified, high-craft brand
                asset designed to command immediate executive respect and unassailable pricing
                power.
              </p>
            </div>
          </header>
        </div>

        <ArtifactShowcase items={items} />

        <div className={styles.showcaseStack}>
          {ARTIFACTS.map((artifact) => (
            <PlateItem key={artifact.id} artifact={artifact} total={ARTIFACTS.length} />
          ))}
        </div>
      </Container>
    </section>
  );
};
