import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { ArtifactGallery } from '@/presentation/components/sections/ArtifactGallery';
import { BrandDirectionSection } from '@/presentation/components/sections/BrandDirectionSection';
import { ConsumerScopeReader } from '@/presentation/components/sections/ConsumerScopeReader';
import { Footer } from '@/presentation/components/layout/Footer';

const rootDir = process.cwd();

describe('Homepage Polish & Editorial Cover Cards Suite', () => {
  describe('1. Brand Direction Pillars Mobile Stack & Locked Icons', () => {
    it('renders all 6 pillars with separate meta (index + 18px icon), title, and description and mobile vertical stack CSS', () => {
      render(<BrandDirectionSection />);

      for (const num of ['01', '02', '03', '04', '05', '06']) {
        const row = screen.getByTestId(`pillar-row-${num}`);
        const meta = screen.getByTestId(`pillar-meta-${num}`);
        const title = screen.getByTestId(`pillar-title-${num}`);
        const desc = screen.getByTestId(`pillar-desc-${num}`);

        expect(row.contains(meta)).toBe(true);
        expect(row.contains(title)).toBe(true);
        expect(row.contains(desc)).toBe(true);
        expect(meta.querySelector('svg')).not.toBeNull();
      }

      const css = fs.readFileSync(
        path.join(rootDir, 'src/presentation/components/sections/BrandDirectionSection.module.css'),
        'utf8'
      );
      expect(css).toMatch(/\.pillarIconWrap\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px;[^}]*flex-shrink:\s*0;/);
      expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.pillarRow\s*\{[^}]*flex-direction:\s*column;/);
      expect(css).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*\.pillarDesc\s*\{[^}]*text-align:\s*left;/);
    });
  });

  describe('2. ConsumerScopeReader Vertical Rhythm', () => {
    it('separates DIMENSION badge from .activeName heading via flex gap and vertical spacing rules', () => {
      render(<ConsumerScopeReader />);

      expect(screen.getByTestId('consumer-scope-badge').textContent).toBe('DIMENSION 01');
      expect(screen.getByTestId('consumer-scope-heading').textContent).toBeTruthy();

      const css = fs.readFileSync(
        path.join(rootDir, 'src/presentation/components/sections/ConsumerScopeSection.module.css'),
        'utf8'
      );
      expect(css).toMatch(/\.activeContent\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*gap:\s*0\.95rem;/);
    });
  });

  describe('3. Deliverable Showcase Bespoke Editorial Cover Cards & Purged Typo Assets', () => {
    it('renders 5 distinct bespoke EditorialCoverCard monograph plates with zero cropped artboard images or ASVERTISING typos', () => {
      const { container } = render(<ArtifactGallery />);

      const plates = ['01', '02', '03', '04', '05'];
      const plateTexts = new Set<string>();

      for (const id of plates) {
        const card = screen.getByTestId(`editorial-cover-card-${id}`);
        expect(card.textContent).toContain(`PLATE ${id} / 05`);
        expect(card.textContent).toContain('BRANDMANIA');
        expect(within(card).getByRole('img')).toBeTruthy();
        plateTexts.add(card.textContent ?? '');
      }

      expect(plateTexts.size).toBe(5);
      expect(container.querySelectorAll('img').length).toBe(0);
      expect(container.innerHTML.toUpperCase()).not.toContain('ASVERTISING');
      expect(container.innerHTML).not.toContain('artboard-1-our.jpg');
      expect(container.innerHTML).not.toContain('artboard-2-services-branding.jpg');
      expect(container.innerHTML).not.toContain('artboard-3-services-social.jpg');

      const hudPills = screen.getByTestId('artifact-hud-pills');
      expect(within(hudPills).getAllByRole('tab').length).toBe(5);

      const coverCss = fs.readFileSync(
        path.join(rootDir, 'src/presentation/components/sections/EditorialCoverCard.module.css'),
        'utf8'
      );
      expect(coverCss).toMatch(/aspect-ratio:\s*16\s*\/\s*10;/);
      expect(coverCss).toMatch(/@media\s*\(max-width:\s*768px\)\s*\{[\s\S]*aspect-ratio:\s*4\s*\/\s*3;/);

      const purgedFiles = [
        'artboard-1-our.jpg',
        'artboard-2-services-branding.jpg',
        'artboard-3-services-social.jpg',
        'artboard-carousel-1.jpg',
        'artboard-carousel-2.jpg',
      ];
      for (const filename of purgedFiles) {
        expect(fs.existsSync(path.join(rootDir, 'public/brand/graphics', filename))).toBe(false);
      }
    });
  });

  describe('4. Compact Editorial Footer Layout', () => {
    it('renders all legal/practice/interactive links with 44px tap targets and compact 2-column mobile grid CSS', () => {
      render(<Footer />);

      expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy');
      expect(screen.getByRole('link', { name: 'Terms of Use' }).getAttribute('href')).toBe('/terms');
      expect(screen.getByRole('link', { name: 'Cookie Policy' }).getAttribute('href')).toBe('/cookies');
      expect(screen.getByRole('link', { name: 'Data Deletion' }).getAttribute('href')).toBe('/privacy#data-deletion');

      const css = fs.readFileSync(
        path.join(rootDir, 'src/presentation/components/layout/Footer.module.css'),
        'utf8'
      );
      expect(css).toMatch(/\.navGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
      expect(css).toMatch(/\.link\s*\{[^}]*min-height:\s*44px;/);
    });
  });
});
