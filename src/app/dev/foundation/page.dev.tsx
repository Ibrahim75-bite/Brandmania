import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { constructMetadata } from '@/infrastructure/seo/metadata';
import FoundationClient from './FoundationClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = constructMetadata({
  title: 'Foundation Verification Harness | BRANDMANIA',
  description: 'Internal architectural boundary and primitive verification harness.',
  canonicalPath: '/dev/foundation',
  noIndex: true,
});

export default function FoundationVerificationPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <FoundationClient />;
}
