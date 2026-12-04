'use client';

import dynamic from 'next/dynamic';

const QualificationForm = dynamic(
  () =>
    import('@/presentation/components/forms/QualificationForm').then(
      (mod) => mod.QualificationForm
    ),
  { ssr: false }
);

export function QualificationFormLoader() {
  return <QualificationForm />;
}
