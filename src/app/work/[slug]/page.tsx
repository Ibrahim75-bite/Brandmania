import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  getAdjacentProjects,
  getAllProjects,
  getProjectBySlug,
} from '@/data/projects';
import { getAllCaseStudies, getCaseStudyBySlug } from '@/content/caseStudies';
import { adaptCaseStudyToWorld } from '@/presentation/work/caseStudyAdapter';
import { ProjectWorldView } from '@/presentation/components/work/ProjectWorldView';
import { constructMetadata } from '@/infrastructure/seo/metadata';
import { serializeSafeJsonLd } from '@/infrastructure/seo/safe-json-ld';
import { seoConfig } from '@/content/seoConfig';
import { resolveSiteOrigin } from '@/infrastructure/config/site-origin';

interface WorkSlugProps {
  params: Promise<{
    slug: string;
  }>;
}

export const dynamicParams = false;

export async function generateStaticParams() {
  const gallerySlugs = getAllProjects().map((project) => project.slug);
  const legacySlugs = getAllCaseStudies().map((study) => study.slug);
  const uniqueSlugs = Array.from(new Set([...gallerySlugs, ...legacySlugs]));
  return uniqueSlugs.map((slug) => ({ slug }));
}

function resolveWorldEntry(slug: string) {
  const galleryProject = getProjectBySlug(slug);
  if (galleryProject) {
    return galleryProject;
  }
  const legacyStudy = getCaseStudyBySlug(slug);
  if (legacyStudy) {
    return adaptCaseStudyToWorld(legacyStudy);
  }
  return undefined;
}

export async function generateMetadata({ params }: WorkSlugProps): Promise<Metadata> {
  const { slug } = await params;
  const project = resolveWorldEntry(slug);

  if (!project) {
    return constructMetadata({
      title: 'Frame Not Found | BRANDMANIA',
      description: 'The requested gallery frame does not exist on the BRANDMANIA wall.',
      canonicalPath: '/work',
      noIndex: true,
    });
  }

  return constructMetadata({
    title: `${project.title} | Cat. ${project.catalogueNumber} | BRANDMANIA`,
    description: `${project.discipline} — Catalogue ${project.catalogueNumber} inside the BRANDMANIA exhibition gallery wall.`,
    canonicalPath: `/work/${project.slug}`,
    noIndex: project.status === 'unset',
  });
}

export default async function WorkProjectWorldPage({ params }: WorkSlugProps) {
  const { slug } = await params;
  const project = resolveWorldEntry(slug);

  if (!project) {
    notFound();
  }

  const { previous, next } = getAdjacentProjects(project.slug);
  const siteUrl = resolveSiteOrigin();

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
        name: 'The Gallery Wall',
        item: `${siteUrl}/work`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: project.title,
        item: `${siteUrl}/work/${project.slug}`,
      },
    ],
  };

  const creativeWorkSchema = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: project.title,
    description: `${project.discipline} — Catalogue ${project.catalogueNumber}`,
    creator: {
      '@type': 'Organization',
      name: seoConfig.brandName,
      url: siteUrl,
    },
    image: project.cover ? `${siteUrl}${project.cover}` : `${siteUrl}/brand/graphics/og-image.png`,
    genre: project.discipline,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(creativeWorkSchema) }}
      />
      <ProjectWorldView
        project={project}
        previousProject={previous}
        nextProject={next}
      />
    </>
  );
}
