import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import sitemap from '@/app/sitemap';

const rootDir = path.join(__dirname, '../..');

function pageHasNoIndex(relPage: string): boolean {
  const source = fs.readFileSync(path.join(rootDir, relPage), 'utf-8');
  return /noIndex:\s*true/.test(source);
}

describe('sitemap ↔ indexing consistency', () => {
  it('never lists a route whose page is noindex', () => {
    const entries = sitemap().map((e) => new URL(e.url).pathname);
    expect(pageHasNoIndex('src/app/consultation/page.tsx')).toBe(true);
    expect(entries).not.toContain('/consultation');
    expect(entries).not.toContain('/consultation/thank-you');
    expect(entries).not.toContain('/privacy/verify');
    expect(entries).not.toContain('/dev/foundation');
  });

  it('lists the homepage and every static content route', () => {
    const entries = sitemap().map((e) => new URL(e.url).pathname);
    expect(entries).toContain('/');
    for (const route of ['/services', '/work', '/insights', '/faq', '/about', '/contact', '/privacy', '/terms', '/cookies']) {
      expect(entries).toContain(route);
    }
  });

  it('emits x-default alternates only until real localized routes exist', () => {
    const [home] = sitemap().filter((e) => new URL(e.url).pathname === '/');
    expect(Object.keys(home.alternates!.languages!)).toEqual(['x-default']);
  });
});

