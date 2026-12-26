import React from 'react';
import type { Metadata } from 'next';
import { constructMetadata } from '@/infrastructure/seo/metadata';
import { serializeSafeJsonLd } from '@/infrastructure/seo/safe-json-ld';
import { resolveSiteOrigin } from '@/infrastructure/config/site-origin';
import { FAQS, FAQ_CATEGORIES } from '@/content/faqs';
import { FaqClient } from './FaqClient';

export const metadata: Metadata = constructMetadata({
  title: 'Executive FAQ — Commercial & Brand Advisory',
  description:
    'Direct answers on BRANDMANIA qualification ($700K+ annual revenue), Brand Direction, 6-Stage Margin Recovery, Consumer Scope, and confidential NDA governance.',
  canonicalPath: '/faq',
  keywords: [
    'BRANDMANIA FAQ',
    'Brand Direction advisory',
    'Margin Recovery audit',
    'Consumer Scope architecture',
    'Commercial qualification $700k',
    'Enterprise brand advisory FAQ',
  ],
});

export default function FaqPage() {
  const siteUrl = resolveSiteOrigin();
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQS.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: `${faq.shortAnswer} ${faq.detailedAnswer}`,
      },
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: siteUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Executive FAQ',
        item: `${siteUrl}/faq`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(breadcrumbSchema) }}
      />
      <FaqClient faqs={FAQS} categories={FAQ_CATEGORIES} />
    </>
  );
}
