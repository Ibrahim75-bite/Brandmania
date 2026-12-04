import React from 'react';
import Link from 'next/link';
import { Container } from './Container';
import { BrandEye } from '../primitives/BrandEye';
import { FOOTER_SECTIONS } from '@/content/navigation';
import { BRAND } from '@/content/brand';
import { LEGAL_CONTENT } from '@/content/legal';
import footerStyles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={footerStyles.footer} style={{ backgroundColor: '#0D0118', color: '#FAF7FF' }}>
      <Container>
        <div className={footerStyles.grid}>
          <div className={footerStyles.brandCol}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <BrandEye size="sm" />
              <span className={footerStyles.brandTitle} style={{ color: '#FAF7FF', fontFamily: 'var(--font-serif), Georgia, serif' }}>{BRAND.name}</span>
            </div>
            <p className={footerStyles.brandManifesto} style={{ color: '#C4B8D8', lineHeight: 1.65 }}>
              {BRAND.tagline}. Strategic premium consultancy engineering Margin Recovery, Brand Direction, and Consumer Scope for ambitious market leaders.
            </p>
            <span style={{ fontSize: 'var(--font-size-xs)', color: '#A8A0B8' }}>
              &ldquo;{BRAND.internalPhilosophy}&rdquo;
            </span>
            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '13px', color: '#C4B8D8' }}>
              <span>Operating Locations: <strong style={{ color: '#FAF7FF' }}>London &bull; New York &bull; Dubai / Cairo</strong></span>
              <span>Direct Inquiries: <a href="mailto:contact@brandmania.com" style={{ color: '#C882FF', textDecoration: 'none' }}>contact@brandmania.com</a></span>
            </div>
          </div>

          {FOOTER_SECTIONS.map((section) => (
            <div key={section.title}>
              <h3 className={footerStyles.columnTitle} style={{ color: '#C882FF', fontFamily: 'var(--font-mono), monospace' }}>{section.title}</h3>
              <ul className={footerStyles.linkList} style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {section.links.map((link) => (
                  <li key={link.href} style={{ listStyle: 'none' }}>
                    <Link
                      href={link.href}
                      className={footerStyles.link}
                      style={{ color: '#C4B8D8', textDecoration: 'none', fontSize: '14px' }}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className={footerStyles.bottomBar} style={{ borderTop: '1px solid rgba(200, 130, 255, 0.16)', paddingTop: '1.5rem', paddingBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', fontSize: '11px', color: '#A8A0B8', fontFamily: 'var(--font-mono), monospace' }}>
          <span>&copy; {new Date().getFullYear()} {BRAND.name}. All rights reserved.</span>
          <span style={{ color: '#C4B8D8' }} data-protocol-ref={LEGAL_CONTENT.businessDetails.protocolRef}>
            Operating Brand &amp; Commercial Entity: {LEGAL_CONTENT.businessDetails.operatingEntity}
          </span>
          <span style={{ color: '#C882FF', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Commanding Category Leadership
          </span>
        </div>
      </Container>
    </footer>
  );
}
