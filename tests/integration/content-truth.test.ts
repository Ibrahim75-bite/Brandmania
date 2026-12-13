import { describe, it, expect } from 'vitest';
import { CONSULTATION_COPY } from '@/app/consultation/consultation-copy';
import { CASE_STUDIES } from '@/content/caseStudies';

describe('published content truth (ADR-0003 / D6)', () => {
  it('consultation dossiers name no third-party brand without an attestation marker', () => {
    for (const dossier of CONSULTATION_COPY.caseDossiers) {
      const attested = 'attested' in dossier && dossier.attested === true;
      if (!attested) {
        expect(dossier.brand).not.toMatch(/James Allen|Silvia Tcherassi/i);
      }
    }
  });

  it('published work studies carry explicit illustrative disclosure with zero fabricated metrics', () => {
    expect(CASE_STUDIES.length).toBeGreaterThan(0);
    for (const study of CASE_STUDIES) {
      expect(study.confidentialityStatus).toBe('ILLUSTRATIVE');
      expect(study.scenarioDisclosure.toLowerCase()).toContain('illustrative');
      expect('metrics' in study).toBe(false);
    }
  });
});

