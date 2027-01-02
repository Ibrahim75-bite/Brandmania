import Image from 'next/image';
import { Container } from '@/presentation/components/layout/Container';
import { CONSULTATION_COPY } from './consultation-copy';
import styles from './Consultation.module.css';

export function ConsultationHero() {
  return (
    <section className={styles.heroSection} data-testid="consultation-hero">
      <Container>
        <div className={styles.heroGrid} data-testid="consultation-hero-grid">
          <div className={styles.heroLeft} data-testid="consultation-hero-left">
            <div className={styles.eyebrow}>{CONSULTATION_COPY.eyebrow}</div>

            <h1 className={styles.headline}>{CONSULTATION_COPY.headline}</h1>

            <p className={styles.subheadline}>{CONSULTATION_COPY.subheadline}</p>

            <div className={styles.founderBar}>
              <div className={styles.founderPortraitFrame}>
                <Image
                  src="/brand/founder/ibrahim-portrait-bw.jpg"
                  alt="Ibrahim Badreldin, Principal Strategic Architect at BRANDMANIA"
                  width={72}
                  height={72}
                  className={styles.founderPortrait}
                  priority
                />
              </div>
              <div className={styles.founderInfo}>
                <div className={styles.founderName}>{CONSULTATION_COPY.founderName}</div>
                <div className={styles.founderRole}>{CONSULTATION_COPY.founderRole}</div>
                <div className={styles.founderTrack}>{CONSULTATION_COPY.founderTrackRecord}</div>
              </div>
            </div>

            <div className={styles.heroCtaWrap}>
              <a href="#booking-stage" className={styles.heroCta}>
                {CONSULTATION_COPY.heroCta}
              </a>
              <div className={styles.heroMicrocopyStrip}>
                {CONSULTATION_COPY.heroMicrocopy.map((item) => (
                  <span key={item} className={styles.heroMicrocopyItem}>
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <aside
            className={styles.heroSpecCard}
            aria-label="Briefing Specification and Qualification Summary"
            data-testid="consultation-hero-spec"
          >
            <div className={styles.heroSpecHeader}>
              <span className={styles.heroSpecEyebrow}>
                {CONSULTATION_COPY.heroSpec.eyebrow}
              </span>
              <span className={styles.heroSpecBadge}>
                {CONSULTATION_COPY.heroSpec.badge}
              </span>
            </div>

            <h2 className={styles.heroSpecHeading}>
              {CONSULTATION_COPY.heroSpec.heading}
            </h2>

            <dl className={styles.heroSpecList}>
              {CONSULTATION_COPY.heroSpec.rows.map((row) => (
                <div key={row.label} className={styles.heroSpecRow}>
                  <dt className={styles.heroSpecLabel}>{row.label}</dt>
                  <dd className={styles.heroSpecValue}>{row.value}</dd>
                  <dd className={styles.heroSpecDetail}>{row.detail}</dd>
                </div>
              ))}
            </dl>

            <p className={styles.heroSpecFooter}>
              {CONSULTATION_COPY.heroSpec.footerNote}
            </p>
          </aside>
        </div>
      </Container>
    </section>
  );
}
