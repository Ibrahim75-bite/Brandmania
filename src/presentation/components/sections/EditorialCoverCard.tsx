import React from 'react';
import { BrandEye } from '@/presentation/components/primitives/BrandEye';
import styles from './EditorialCoverCard.module.css';

export type EditorialMotifKind =
  | 'typographic-specimen'
  | 'grid-proportion'
  | 'editorial-layout'
  | 'optical-seal'
  | 'positioning-matrix';

export interface EditorialCoverCardProps {
  id: string;
  total: number;
  classification: string;
  plateHeadline: string;
  plateSubline: string;
  disciplineRef: string;
  specCode: string;
  motif: EditorialMotifKind;
}

function PlateMotif({ motif }: { motif: EditorialMotifKind }) {
  if (motif === 'typographic-specimen') {
    return (
      <svg
        viewBox="0 0 640 240"
        className={styles.motifSvg}
        role="img"
        aria-label="Typographic hierarchy and optical ratio specification plate"
      >
        <g stroke="rgba(200, 130, 255, 0.22)" strokeWidth="1">
          <line x1="24" y1="36" x2="616" y2="36" strokeDasharray="4 4" />
          <line x1="24" y1="158" x2="616" y2="158" />
          <line x1="24" y1="206" x2="616" y2="206" strokeDasharray="4 4" />
          <line x1="24" y1="24" x2="24" y2="218" />
          <line x1="616" y1="24" x2="616" y2="218" />
        </g>
        <text
          x="36"
          y="29"
          fill="#C882FF"
          style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.16em' }}
        >
          CAP HEIGHT · 1.618 RATIO
        </text>
        <text
          x="604"
          y="29"
          textAnchor="end"
          fill="#A8A0B8"
          style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.12em' }}
        >
          DISPLAY 400 · LEAD 0.96
        </text>
        <text
          x="320"
          y="134"
          textAnchor="middle"
          fill="#FAF7FF"
          style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: '64px', fontWeight: 400 }}
        >
          Branded for the Best
        </text>
        <g stroke="#C882FF" strokeWidth="1.2">
          <line x1="36" y1="158" x2="36" y2="180" />
          <line x1="312" y1="158" x2="312" y2="180" />
          <line x1="604" y1="158" x2="604" y2="180" />
        </g>
        <text
          x="36"
          y="196"
          fill="#C4B8D8"
          style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '9px', letterSpacing: '0.1em' }}
        >
          AXIS 01 · POSITIONING
        </text>
        <text
          x="312"
          y="196"
          textAnchor="middle"
          fill="#C882FF"
          style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '9px', letterSpacing: '0.1em' }}
        >
          AXIS 02 · PRICING POWER
        </text>
        <text
          x="604"
          y="196"
          textAnchor="end"
          fill="#C4B8D8"
          style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '9px', letterSpacing: '0.1em' }}
        >
          AXIS 03 · AUTHORITY
        </text>
      </svg>
    );
  }

  if (motif === 'grid-proportion') {
    return (
      <svg
        viewBox="0 0 640 240"
        className={styles.motifSvg}
        role="img"
        aria-label="Modular brand architecture grid proportion blueprint"
      >
        <g stroke="rgba(200, 130, 255, 0.2)" strokeWidth="1" fill="none">
          <rect x="28" y="24" width="584" height="192" />
          <line x1="222" y1="24" x2="222" y2="216" />
          <line x1="418" y1="24" x2="418" y2="216" />
          <line x1="28" y1="88" x2="612" y2="88" />
          <line x1="28" y1="152" x2="612" y2="152" />
        </g>
        <rect x="44" y="40" width="162" height="34" fill="rgba(200, 130, 255, 0.14)" stroke="#C882FF" strokeWidth="1" />
        <text x="125" y="61" textAnchor="middle" fill="#FAF7FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11px', letterSpacing: '0.12em' }}>
          01 BRAND DIRECTION
        </text>
        <rect x="238" y="102" width="164" height="34" fill="rgba(200, 130, 255, 0.22)" stroke="#C882FF" strokeWidth="1.2" />
        <text x="320" y="123" textAnchor="middle" fill="#FAF7FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11px', letterSpacing: '0.12em' }}>
          02 MARGIN RECOVERY
        </text>
        <rect x="434" y="166" width="162" height="34" fill="rgba(200, 130, 255, 0.14)" stroke="#C882FF" strokeWidth="1" />
        <text x="515" y="187" textAnchor="middle" fill="#FAF7FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11px', letterSpacing: '0.12em' }}>
          03 CONSUMER SCOPE
        </text>
        <g stroke="#C882FF" strokeWidth="1.2">
          <line x1="206" y1="57" x2="238" y2="119" strokeDasharray="3 3" />
          <line x1="402" y1="119" x2="434" y2="183" strokeDasharray="3 3" />
          <circle cx="222" cy="88" r="4" fill="#0D0118" />
          <circle cx="418" cy="152" r="4" fill="#0D0118" />
        </g>
        <text x="44" y="188" fill="#A8A0B8" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.12em' }}>
          MODULAR GRID · 0PX GEOMETRY
        </text>
      </svg>
    );
  }

  if (motif === 'editorial-layout') {
    return (
      <svg
        viewBox="0 0 640 240"
        className={styles.motifSvg}
        role="img"
        aria-label="Multi-format editorial feed and campaign layout frames"
      >
        <g stroke="rgba(200, 130, 255, 0.36)" strokeWidth="1.2" fill="rgba(13, 1, 24, 0.65)">
          <rect x="38" y="34" width="164" height="164" />
          <rect x="234" y="22" width="160" height="196" />
          <rect x="426" y="22" width="174" height="196" />
        </g>
        <g fill="rgba(200, 130, 255, 0.16)">
          <rect x="52" y="54" width="136" height="10" />
          <rect x="52" y="74" width="96" height="6" />
          <rect x="248" y="42" width="132" height="12" />
          <rect x="248" y="64" width="102" height="6" />
          <rect x="440" y="42" width="146" height="12" />
          <rect x="440" y="64" width="114" height="6" />
        </g>
        <g stroke="rgba(200, 130, 255, 0.25)" strokeWidth="1" fill="none">
          <rect x="52" y="96" width="136" height="64" />
          <rect x="248" y="88" width="132" height="86" />
          <rect x="440" y="88" width="146" height="86" />
        </g>
        <text x="120" y="184" textAnchor="middle" fill="#C882FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '9px', letterSpacing: '0.1em' }}>
          PLATE 1:1 · FEED
        </text>
        <text x="314" y="202" textAnchor="middle" fill="#C882FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '9px', letterSpacing: '0.1em' }}>
          PLATE 4:5 · PORTRAIT
        </text>
        <text x="513" y="202" textAnchor="middle" fill="#C882FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '9px', letterSpacing: '0.1em' }}>
          PLATE 16:10 · MASTER
        </text>
      </svg>
    );
  }

  if (motif === 'optical-seal') {
    return (
      <div className={styles.opticalSealStage} role="img" aria-label="BrandEye optical geometry and symmetry construction plate">
        <svg viewBox="0 0 640 240" className={styles.opticalGuides} aria-hidden="true">
          <g stroke="rgba(200, 130, 255, 0.24)" strokeWidth="1" fill="none">
            <circle cx="320" cy="120" r="96" strokeDasharray="4 4" />
            <circle cx="320" cy="120" r="68" />
            <rect x="224" y="24" width="192" height="192" />
            <line x1="120" y1="120" x2="520" y2="120" />
            <line x1="320" y1="10" x2="320" y2="230" />
            <line x1="224" y1="24" x2="416" y2="216" strokeOpacity="0.45" />
            <line x1="416" y1="24" x2="224" y2="216" strokeOpacity="0.45" />
          </g>
          <text x="436" y="42" fill="#C882FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.14em' }}>
            1X CLEARSPACE
          </text>
          <text x="436" y="206" fill="#A8A0B8" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.14em' }}>
            BILATERAL SYMMETRY
          </text>
        </svg>
        <div className={styles.opticalEyeCenter}>
          <BrandEye size="lg" color="#FAF7FF" />
        </div>
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 640 240"
      className={styles.motifSvg}
      role="img"
      aria-label="Category authority and commercial discipline positioning quadrant matrix"
    >
      <g stroke="rgba(200, 130, 255, 0.28)" strokeWidth="1">
        <line x1="80" y1="120" x2="560" y2="120" />
        <line x1="320" y1="24" x2="320" y2="216" />
        <rect x="80" y="24" width="480" height="192" fill="none" />
      </g>
      <rect x="320" y="24" width="240" height="96" fill="rgba(200, 130, 255, 0.14)" stroke="#C882FF" strokeWidth="1.2" />
      <circle cx="468" cy="64" r="7" fill="#C882FF" />
      <circle cx="468" cy="64" r="15" fill="none" stroke="#C882FF" strokeWidth="1" strokeDasharray="3 3" />
      <text x="440" y="102" textAnchor="middle" fill="#FAF7FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '11px', fontWeight: 600, letterSpacing: '0.14em' }}>
        CATEGORY AUTHORITY
      </text>
      <text x="200" y="176" textAnchor="middle" fill="#A8A0B8" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.12em' }}>
        COMMODITY PRICE TRAP
      </text>
      <text x="320" y="16" textAnchor="middle" fill="#C882FF" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.14em' }}>
        HIGH PERCEIVED RARITY
      </text>
      <text x="560" y="232" textAnchor="end" fill="#C4B8D8" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: '10px', letterSpacing: '0.14em' }}>
        COMMERCIAL DISCIPLINE &rarr;
      </text>
    </svg>
  );
}

export const EditorialCoverCard: React.FC<EditorialCoverCardProps> = ({
  id,
  total,
  classification,
  plateHeadline,
  plateSubline,
  disciplineRef,
  specCode,
  motif,
}) => {
  return (
    <div
      className={styles.coverCard}
      data-testid={`editorial-cover-card-${id}`}
    >
      <span className={`${styles.cornerTick} ${styles.tickTL}`} aria-hidden="true" />
      <span className={`${styles.cornerTick} ${styles.tickTR}`} aria-hidden="true" />
      <span className={`${styles.cornerTick} ${styles.tickBL}`} aria-hidden="true" />
      <span className={`${styles.cornerTick} ${styles.tickBR}`} aria-hidden="true" />

      <div className={styles.topRail}>
        <div className={styles.topRailLeft}>
          <span className={styles.plateIndex}>
            PLATE {id} / 0{total}
          </span>
          <span className={styles.railDivider} aria-hidden="true" />
          <span className={styles.classificationTag}>{classification}</span>
        </div>
        <div className={styles.topRailRight}>
          <span className={styles.specCode}>{specCode}</span>
          <BrandEye size="sm" color="#C882FF" />
        </div>
      </div>

      <div className={styles.centerStage}>
        <div className={styles.motifFrame}>
          <PlateMotif motif={motif} />
        </div>
        <div className={styles.centerMeta}>
          <p className={styles.plateHeadline}>{plateHeadline}</p>
          <p className={styles.plateSubline}>{plateSubline}</p>
        </div>
      </div>

      <div className={styles.bottomFolio}>
        <span className={styles.folioBrand}>BRANDMANIA&reg; &middot; {disciplineRef}</span>
        <span className={styles.folioSpec}>MONOGRAPH SPECIFICATION</span>
      </div>
    </div>
  );
};

