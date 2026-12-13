import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

function read(rel: string): string {
  return fs.readFileSync(path.join(__dirname, '../..', rel), 'utf-8');
}

const SECTION_FILES = [
  'src/presentation/components/sections/HeroSection.tsx',
  'src/presentation/components/sections/WorldviewSection.tsx',
  'src/presentation/components/sections/DilemmaSection.tsx',
  'src/presentation/components/sections/SystemSection.tsx',
  'src/presentation/components/sections/BrandDirectionSection.tsx',
  'src/presentation/components/sections/MarginRecoverySection.tsx',
  'src/presentation/components/sections/ConsumerScopeSection.tsx',
  'src/presentation/components/sections/ArtifactGallery.tsx',
  'src/presentation/components/sections/CapabilitiesSection.tsx',
  'src/presentation/components/sections/QualificationSection.tsx',
];

describe('home page anchor integrity', () => {
  it('renders exactly one section per id — no duplicates', () => {
    const ids: string[] = [];
    for (const file of SECTION_FILES) {
      const matches = read(file).match(/<section[^>]*\bid="([^"]+)"/g) ?? [];
      for (const m of matches) {
        const idMatch = m.match(/id="([^"]+)"/);
        if (idMatch) ids.push(idMatch[1]);
      }
    }
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(duplicates).toEqual([]);
    expect(ids).toContain('dilemma');
    expect(ids).toContain('disciplines');
  });

  it('satisfies every navigation scroll target with a rendered section id', () => {
    const commandMenu = read('src/presentation/components/navigation/CommandMenu.tsx');
    const targets = [...commandMenu.matchAll(/scrollToId\('([^']+)'\)/g)].map((m) => m[1]);
    const rendered = SECTION_FILES.map((f) => read(f).match(/<section[^>]*\bid="([^"]+)"/)?.[1]);
    for (const target of targets) {
      expect(rendered).toContain(target);
    }
  });
});

