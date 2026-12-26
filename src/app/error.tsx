'use client';

import React, { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import { Container } from '@/presentation/components/layout/Container';
import { Alert } from '@/presentation/components/primitives/Alert';
import { Button } from '@/presentation/components/primitives/Button';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    if (process.env.NODE_ENV !== 'production') console.error('App-level runtime error:', error);
  }, [error]);

  const safeMessage =
    process.env.NODE_ENV === 'production'
      ? 'An unexpected client error occurred during processing. Please retry or reload the page.'
      : error.message || 'An unexpected client error occurred during processing.';

  return (
    <Container size="sm" style={{ padding: 'var(--space-16) var(--space-4)' }}>
      <Alert variant="error" title="Application Error Detected">
        <p style={{ marginBottom: 'var(--space-4)', color: 'var(--color-text-secondary)' }}>
          {safeMessage}
          {error.digest ? ` (Ref: ${error.digest})` : ''}
        </p>
        <Button variant="primary" size="sm" onClick={() => reset()}>
          Retry Operation
        </Button>
      </Alert>
    </Container>
  );
}
