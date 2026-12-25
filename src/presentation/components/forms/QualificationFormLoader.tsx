'use client';

import dynamic from 'next/dynamic';

const EmptyForm = () => null;

const QualificationForm = dynamic(
  () =>
    import('@/presentation/components/forms/QualificationForm')
      .then((mod) => mod.QualificationForm)
      .catch(() =>
        new Promise((resolve) => setTimeout(resolve, 400))
          .then(() =>
            import('@/presentation/components/forms/QualificationForm').then(
              (mod) => mod.QualificationForm
            )
          )
          .catch(() => EmptyForm)
      ),
  { ssr: false }
);

export function QualificationFormLoader() {
  return <QualificationForm />;
}
