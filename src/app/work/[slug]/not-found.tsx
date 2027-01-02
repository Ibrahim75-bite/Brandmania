import React from 'react';
import Link from 'next/link';
import { Container } from '@/presentation/components/layout/Container';
import { BrandEye } from '@/presentation/components/primitives/BrandEye';
import { Button } from '@/presentation/components/primitives/Button';

export default function WorkProjectNotFound() {
  return (
    <section
      style={{
        minHeight: 'calc(100vh - 120px)',
        backgroundColor: 'var(--ground-primary, #0D0118)',
        color: 'var(--ink-primary, #FAF7FF)',
        display: 'flex',
        alignItems: 'center',
        padding: 'clamp(4rem, 10vw, 8rem) 0',
      }}
    >
      <Container size="sm">
        <div
          style={{
            border: '1px solid var(--line-subtle, rgba(200, 130, 255, 0.16))',
            backgroundColor: 'var(--ground-elevated, #160429)',
            padding: 'clamp(2rem, 5vw, 3.5rem)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <BrandEye size="sm" />
            <span
              style={{
                fontFamily: 'var(--font-mono), monospace',
                fontSize: '11px',
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: 'var(--accent-lilac, #C882FF)',
              }}
            >
              WORK / 404 · UNCATALOGUED FRAME
            </span>
          </div>

          <h1
            style={{
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 'clamp(2rem, 4.5vw, 3.25rem)',
              lineHeight: 1.05,
              margin: 0,
              color: '#FAF7FF',
            }}
          >
            This frame is not hung on the gallery wall.
          </h1>

          <p
            style={{
              color: 'var(--ink-secondary, #C4B8D8)',
              lineHeight: 1.65,
              margin: 0,
              maxWidth: '52ch',
            }}
          >
            The catalogue address you requested does not correspond to any published or reserved frame in the BRANDMANIA exhibition index.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', paddingTop: '0.5rem' }}>
            <Link href="/work" style={{ textDecoration: 'none' }}>
              <Button variant="primary" size="md">
                &larr; Back to the wall
              </Button>
            </Link>
            <Link href="/consultation" style={{ textDecoration: 'none' }}>
              <Button variant="secondary" size="md">
                Start a Conversation &rarr;
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}

