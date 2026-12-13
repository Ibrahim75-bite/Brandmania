import { describe, it, expect, afterEach, vi } from 'vitest';
import { constructMetadata } from '@/infrastructure/seo/metadata';
import {
  generateSchemaGraph,
  buildFaqPageSchema,
  buildBlogPostingSchema,
} from '@/infrastructure/seo/schemaGraph';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';
import { GET as getLlmsTxt } from '@/app/llms.txt/route';
import { GET as getLlmsFullTxt } from '@/app/llms-full.txt/route';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/infrastructure/config/site-origin';

describe('canonical, sitemap, social tags, and structured data domain truth', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('never emits localhost in canonical, og, twitter, JSON-LD, sitemap, robots, or llms even when local env vars are present without opt-in', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
    vi.stubEnv('APP_URL', 'http://localhost:3000');
    vi.stubEnv('ALLOW_LOCAL_ORIGIN', 'false');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '');
    vi.stubEnv('VERCEL_URL', '');

    const meta = constructMetadata({ canonicalPath: '' });
    const og = meta.openGraph as { url: string; images: Array<{ url: string }> };
    const tw = meta.twitter as { images: string[] };

    expect(meta.metadataBase?.origin).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(meta.alternates?.canonical).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(og.url).toBe(CANONICAL_PRODUCTION_ORIGIN);
    expect(og.images[0].url).toBe(`${CANONICAL_PRODUCTION_ORIGIN}/brand/graphics/og-image.png`);
    expect(tw.images[0]).toBe(`${CANONICAL_PRODUCTION_ORIGIN}/brand/graphics/og-image.png`);

    const graphJson = JSON.stringify(generateSchemaGraph());
    expect(graphJson).not.toMatch(/localhost|127\.0\.0\.1/i);
    expect(graphJson).toContain(`${CANONICAL_PRODUCTION_ORIGIN}/#organization`);
    expect(graphJson).toContain(`${CANONICAL_PRODUCTION_ORIGIN}/#work`);
    expect(graphJson).not.toContain('#campaigns');

    const faqJson = JSON.stringify(
      buildFaqPageSchema([{ question: 'Q', answer: 'A' }])
    );
    expect(faqJson).toContain(`${CANONICAL_PRODUCTION_ORIGIN}/#faq`);
    expect(faqJson).not.toMatch(/localhost/i);

    const blogJson = JSON.stringify(
      buildBlogPostingSchema({
        slug: 'test-post',
        headline: 'Test',
        description: 'Desc',
        datePublished: '2026-12-01',
      })
    );
    expect(blogJson).toContain(`${CANONICAL_PRODUCTION_ORIGIN}/briefings/test-post`);
    expect(blogJson).not.toMatch(/localhost/i);

    const entries = sitemap();
    expect(entries.length).toBeGreaterThan(20);
    for (const entry of entries) {
      expect(entry.url.startsWith(CANONICAL_PRODUCTION_ORIGIN)).toBe(true);
      expect(entry.url).not.toMatch(/localhost|127\.0\.0\.1/i);
    }

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toBe(`${CANONICAL_PRODUCTION_ORIGIN}/sitemap.xml`);

    const llmsBody = await (await getLlmsTxt()).text();
    const llmsFullBody = await (await getLlmsFullTxt()).text();
    expect(llmsBody).toContain(CANONICAL_PRODUCTION_ORIGIN);
    expect(llmsBody).not.toMatch(/localhost|127\.0\.0\.1/i);
    expect(llmsFullBody).toContain(CANONICAL_PRODUCTION_ORIGIN);
    expect(llmsFullBody).not.toMatch(/localhost|127\.0\.0\.1/i);
  });

  it('dynamically tracks a custom HTTPS site URL across metadata, JSON-LD, sitemap, and robots', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.brandmania.co');
    vi.stubEnv('ALLOW_LOCAL_ORIGIN', 'false');

    const meta = constructMetadata({ canonicalPath: '/services' });
    const og = meta.openGraph as { url: string; images: Array<{ url: string }> };
    const tw = meta.twitter as { images: string[] };

    expect(meta.alternates?.canonical).toBe('https://www.brandmania.co/services');
    expect(og.url).toBe('https://www.brandmania.co/services');
    expect(og.images[0].url).toBe('https://www.brandmania.co/brand/graphics/og-image.png');
    expect(tw.images[0]).toBe('https://www.brandmania.co/brand/graphics/og-image.png');

    const graphJson = JSON.stringify(generateSchemaGraph({ canonicalPath: '/services' }));
    expect(graphJson).toContain('https://www.brandmania.co/#organization');
    expect(graphJson).toContain('https://www.brandmania.co/#brand-direction');
    expect(graphJson).toContain('https://www.brandmania.co/#qualification');
    expect(graphJson).not.toContain('https://brandmania.co/');

    const entries = sitemap();
    expect(entries.every((e) => e.url.startsWith('https://www.brandmania.co'))).toBe(true);
    expect(robots().sitemap).toBe('https://www.brandmania.co/sitemap.xml');
  });
});

