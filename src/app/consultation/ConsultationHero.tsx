import Image from 'next/image';
import { CONSULTATION_COPY } from './consultation-copy';
import styles from './Consultation.module.css';

export function ConsultationHero() {
  return (
    <section className={styles.heroSection}>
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
        <a
          href="#booking-stage"
          className={styles.heroCta}
        >
          {CONSULTATION_COPY.heroCta}
        </a>
        <div className={styles.heroMicrocopyStrip}>
          {CONSULTATION_COPY.heroMicrocopy.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
