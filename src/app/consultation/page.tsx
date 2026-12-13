import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { constructMetadata } from '@/infrastructure/seo/metadata';
import { ConsultationHero } from './ConsultationHero';
import { ConsultationClient } from './ConsultationClient';

export const metadata: Metadata = constructMetadata({
  title: 'Confidential Executive Briefing | BRANDMANIA',
  description:
    'Proven track record across the UK, US, and UAE. Reserve a confidential 30-minute executive briefing for established businesses ($700,000+ annual revenue) across Brand Direction, Margin Recovery, and Consumer Scope under mutual NDA.',
  canonicalPath: '/consultation',
  noIndex: true,
});

export default function ConsultationPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100vh', backgroundColor: '#0D0118' }} />
      }
    >
      <ConsultationHero />
      <ConsultationClient />
    </Suspense>
  );
}
