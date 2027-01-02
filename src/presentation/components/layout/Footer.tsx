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
    <footer className={footerStyles.footer}>
      <Container>
        <div className={footerStyles.top}>
          <div className={footerStyles.brandCol}>
            <Link href="/" className={footerStyles.brandMark}>
              <BrandEye size="sm" />
              <span className={footerStyles.brandTitle}>{BRAND.name}</span>
            </Link>
            <p className={footerStyles.brandSummary}>
              {BRAND.tagline}. Brand Direction, Margin Recovery, and Consumer Scope for category-leading enterprises.
            </p>
            <div className={footerStyles.contactRow}>
              <a href="mailto:contact@brandmania.co" className={footerStyles.contactEmail}>
                contact@brandmania.co
              </a>
              <span className={footerStyles.divider} aria-hidden="true">/</span>
              <span className={footerStyles.locations}>London &middot; New York &middot; Dubai</span>
            </div>
          </div>

          <nav className={footerStyles.navGrid} aria-label="Footer navigation">
            {FOOTER_SECTIONS.map((section) => (
              <div key={section.title} className={footerStyles.navColumn}>
                <h2 className={footerStyles.columnTitle}>{section.title}</h2>
                <ul className={footerStyles.linkList}>
                  {section.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className={footerStyles.link}>
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className={footerStyles.bottomBar}>
          <span>&copy; {BRAND.copyrightYear} {BRAND.name}. All rights reserved.</span>
          <span
            className={footerStyles.entity}
            data-protocol-ref={LEGAL_CONTENT.businessDetails.protocolRef}
          >
            {LEGAL_CONTENT.businessDetails.operatingEntity}
          </span>
        </div>
      </Container>
    </footer>
  );
}
