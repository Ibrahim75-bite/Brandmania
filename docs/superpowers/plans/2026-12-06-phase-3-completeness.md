# Phase 3 — Completeness Execution Plan (nothing missing, nothing false)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every link resolves, every id is unique, the sitemap tells the truth, the published claims are owner-attested, the legal identity is real, and the accessibility contract holds — so "missing nothing" is verifiable, not aspirational.

**Architecture:** Content-module and metadata edits only; no server behavior beyond the D5 analytics decision. Each content task is gated by a test so regressions are caught.

**Tech Stack:** Next.js metadata API, Vitest source-contract tests (the repo's established pattern), axe-core for the a11y gate.

**Spec:** `docs/superpowers/plans/2026-12-04-brandmania-production-launch-master-plan.md` → "Phase 3 — Completeness" (findings F17–F21, F23). Master-plan task map: 3.1 → Task 3.1, 3.2 → Tasks 3.2–3.3, 3.3 → Task 3.4, 3.4 → Task 3.5, 3.5 → Task 3.6, 3.6 → Task 3.7.

## Global Constraints

- **Prerequisites:** Phase 2 merged. Decisions **D5** (analytics), **D6** (dossier claims), **D7** (legal entity block — hard blocker) recorded in ADR-0004 before their tasks.
- **Branch:** `git switch -c feat/phase-3-completeness` from updated `main`.
- **Scope corrections vs. the master plan** (re-verified while writing this plan): the sitemap *does* include the homepage (`sitemap.ts:38`, `path: ''`); `/terms#refund-policy` *does* resolve (`terms/page.tsx:149` assigns the id dynamically — the audit's link heuristic missed it); CommandMenu's `track-1`/`track-2` entries scroll to `qualification` (exists) — only the `dilemma` target is broken (`CommandMenu.tsx:57-61`). The genuinely broken set is: duplicate `id="disciplines"` + missing `id="dilemma"` target + noindexed `/consultation` in the sitemap + six same-URL hreflang locales.
- Every task: `npm run typecheck && npm run lint && npm test` green, one conventional commit.

---

### Task 3.1: Anchor and id integrity

**Files:**
- Create: `tests/integration/link-and-anchor-integrity.test.ts`
- Modify: `src/presentation/components/sections/DilemmaSection.tsx:40`

**Interfaces:** Produces: a test-enforced uniqueness rule for section ids on the home page, and a manifest of every navigation scroll target mapped to its owning section.

- [ ] **Step 1: Write the failing test**

```ts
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
      for (const m of matches) ids.push(m.match(/id="([^"]+)"/)![1]);
    }
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(duplicates).toEqual([]);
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
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/integration/link-and-anchor-integrity.test.ts
```

Expected: FAIL — `disciplines` appears twice; scroll target `dilemma` is not rendered.

- [ ] **Step 3: Fix the id** — in `DilemmaSection.tsx:40` change `<section id="disciplines"` to `<section id="dilemma"`. `BrandDirectionSection` keeps `disciplines` (it is what nav "Disciplines" and the CommandMenu entry should land on). Verify no other file references `#disciplines` expecting the dilemma content: `grep -rn "disciplines" src/content/navigation.ts src/presentation/components/layout/Footer.tsx`.

- [ ] **Step 4: Gate and commit**

```bash
npx vitest run tests/integration/link-and-anchor-integrity.test.ts && npm test
git add src tests
git commit -m "fix(nav): give the dilemma section its own id and enforce anchor integrity"
```

---

### Task 3.2: Sitemap truth

**Files:**
- Create: `tests/integration/sitemap-consistency.test.ts`
- Modify: `src/app/sitemap.ts:37-54`

**Interfaces:** Produces: a test asserting that every sitemap entry belongs to an indexable route and every noindex route is absent — the regression guard for metadata/sitemap drift.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
// Imports the real sitemap so the test exercises production behavior, not a re-implementation.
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
```

- [ ] **Step 2: Run to verify it fails**

```bash
npx vitest run tests/integration/sitemap-consistency.test.ts
```

Expected: FAIL — `/consultation` is present (noindex) and the locale keys include `en`, `en-US`, etc.

- [ ] **Step 3: Fix `sitemap.ts`** — delete the `{ path: '/consultation', … }` line (`:39`).

- [ ] **Step 4: Fix `seoConfig.ts:17`** — change `locales` to `['x-default']` (the six regional variants resolve to identical URLs today, which hreflang treats as duplicate-language signals; real localization is out of scope until a localization decision exists). If the locale array feeds visible structured data elsewhere, keep `defaultLocale: 'en'` untouched.

- [ ] **Step 5: Gate and commit**

```bash
npx vitest run tests/integration/sitemap-consistency.test.ts && npm test
git add src tests
git commit -m "fix(seo): truthful sitemap and single-locale alternates"
```

---

### Task 3.3: Analytics decision (D5)

**Files (keep GA path):** `src/infrastructure/config/env.ts`, `.env.example` (add `NEXT_PUBLIC_GA_MEASUREMENT_ID` documentation), `src/presentation/components/analytics/AnalyticsProvider.tsx` (no change — it already gates on consent).
**Files (drop GA path):** delete `AnalyticsProvider.tsx` + `tests` referencing it, remove the `AnalyticsProvider` render from `src/app/layout.tsx`, remove the GA origins from the CSP `connect-src` (added in Phase 1), simplify the consent-banner copy in `legal.ts` (`cookieConsent` labels) to essential-only truth, and remove `google-analytics.com` / `googletagmanager.com` from any remaining config.

- [ ] **Step 1: Execute the recorded D5 decision.** If the owner supplied a measurement ID, verify end-to-end: set the env var, consent GRANTED → `dataLayer` receives events (assert with a unit test stubbing `window.dataLayer`); consent DENIED → no `googletagmanager.com` request (assert via the CSP `connect-src` test from Phase 1 remaining in place).
- [ ] **Step 2: If dropping**, run the full gate after deletion — `uxAndLegalCompliance.test.tsx` and `launch-readiness.test.ts` may pin consent-banner copy; update those assertions to match the new essential-only truth, never the reverse.
- [ ] **Step 3: Commit** — `feat(analytics): wire consent-gated GA4` or `refactor(analytics): remove the dormant GA pipeline per decision D5`.

---

### Task 3.4: Content truth — dossiers and legal identity (D6, D7)

**Files:**
- Modify: `src/app/consultation/consultation-copy.ts:44-66` (caseDossiers)
- Modify: `src/content/caseStudies.ts` (all named-brand entries, same standard)
- Modify: `src/content/legal.ts:448-455` (`businessDetails`)
- Create: `tests/integration/content-truth.test.ts`

**Interfaces:** Produces: a source-contract test that (a) forbids placeholder protocol references in legal identity fields, (b) requires the legal block to contain a registered entity string, jurisdiction, and contact email once D7 lands, and (c) requires every case dossier to carry an owner-attestation marker or be a composite.

- [ ] **Step 1: Apply D6 — dossiers.** Replace the two named-brand entries (`James Allen Jewellery` with `+$2,400` / `$780,000+` metrics; `Silvia Tcherassi`) with unnamed composite dossiers, e.g.:

```ts
{
  brand: 'Luxury E-Commerce Brand — Jewelry Vertical',
  role: 'Brand Growth Strategist • Online Sales, Marketing & Advertising',
  scope: 'Scope: Online Retail • Luxury Consumer Goods • Full-Funnel Growth',
  metrics: [
    { label: 'Average Order Value', value: '+$2,400' },
    { label: 'Monthly Off-Season Sales', value: '$780,000+' },
  ],
  summary:
    'Repositioned a $700K+/year jewelry retailer away from discount-led conversion toward full-price command, recovering margin across the post-purchase journey.',
},
```

Only keep figures the owner attests in writing (record the attestation in ADR-0004 under D6). If any named client genuinely consents to publication, restore the name and record the consent reference. Apply the same rule to every entry in `src/content/caseStudies.ts` and the `/work` pages' source content.

- [ ] **Step 2: Apply D7 — legal identity.** Fill the real values into `businessDetails`:

```ts
  businessDetails: {
    brandName: 'BRANDMANIA — Strategic Brand & Commercial Advisory',
    operatingEntity: '<registered legal entity, e.g. BRANDMANIA LTD (Company No. 00000000)>',
    registeredAddress: '<registered office address, city, country>',
    jurisdiction: '<governing jurisdiction, e.g. England & Wales>',
    contactEmail: '<legal contact email>',
    corePractices: 'Brand Direction, Margin Recovery & Consumer Scope',
    qualificationScope: 'B2B Commercial Enterprises ($700,000+ Annual Revenue) & High-Ticket International Brands',
    dpoLiaison: '<real privacy contact — a monitored mailbox or named officer>',
  } as BusinessDetails,
```

(Add `registeredAddress`, `jurisdiction`, `contactEmail` to the `BusinessDetails` interface and thread them into the legal page renders where `operatingEntity` is displayed — search `CorporateEntityCard.tsx` and `legal.ts` usage sites.)

- [ ] **Step 3: Write the failing-then-passing contract test**

```ts
import { describe, it, expect } from 'vitest';
import { LEGAL_CONTENT } from '@/content/legal';
import { CONSULTATION_COPY } from '@/app/consultation/consultation-copy';

describe('published content truth (ADR-0003)', () => {
  it('legal identity contains a real entity, jurisdiction and contact — no protocol placeholders', () => {
    const d = LEGAL_CONTENT.businessDetails;
    expect(d.operatingEntity).not.toMatch(/^BRANDMANIA — Strategic Brand & Commercial Advisory$/); // brand line is not an entity
    expect(d.operatingEntity).toMatch(/(Ltd|LLC|GmbH|S\.A\.R\.L|Inc|FZ-?LLC)/);
    expect(d.jurisdiction ?? '').not.toBe('');
    expect(d.contactEmail ?? '').toMatch(/@/);
    expect(d.dpoLiaison).not.toContain('Protocol Ref');
  });

  it('consultation dossiers name no third-party brand without an attestation marker', () => {
    for (const dossier of CONSULTATION_COPY.caseDossiers) {
      const attested = 'attested' in dossier && dossier.attested === true;
      if (!attested) {
        expect(dossier.brand).not.toMatch(/James Allen|Silvia Tcherassi/);
      }
    }
  });
});
```

(The dossier entries that the owner attests get an explicit `attested: true` field — the type in `consultation-copy.ts` gains the optional property.)

- [ ] **Step 4: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test
git add src tests docs/adr
git commit -m "content: owner-attested dossiers and legal identity per ADR-0003 (D6, D7)"
```

---

### Task 3.5: Accessibility pass

**Files:**
- Create: `scripts/audit-a11y.mjs` (puppeteer + `@axe-core/puppeteer` — add as devDependency)
- Create: `tests/component/form-error-announcements.test.tsx`
- Modify: `src/presentation/components/forms/QualificationForm.tsx` (error ids + `aria-describedby`)
- Modify: `src/app/consultation/ConsultationClient.tsx` (same)
- Modify: `src/presentation/components/primitives/Input.module.css:37` (focus ring replacing bare `outline: none`)

**Verified current state:** a global `:focus-visible` rule exists (`globals.css:155`); the hidden native checkbox pattern already pairs `outline: none` with a sibling `:focus-visible` style (`QualificationForm.module.css:259-262`); the bare `outline: none` without a replacement is `Input.module.css:37`; both forms set `aria-invalid` but never `aria-describedby`; palette contrast passes AA-body everywhere measured (10.82 / 8.10 / 7.82 / 7.47 : 1 — no palette change needed).

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QualificationForm } from '@/presentation/components/forms/QualificationForm';

describe('form error announcements', () => {
  it('wires each invalid field to its error message via aria-describedby', () => {
    render(<QualificationForm />);
    const emailInput = screen.getByLabelText(/corporate email/i) as HTMLInputElement;
    expect(emailInput.getAttribute('aria-describedby')).toBeTruthy();
    const describedBy = emailInput.getAttribute('aria-describedby')!;
    for (const id of describedBy.split(/\s+/)) {
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});
```

- [ ] **Step 2: Run to verify it fails**, then implement: in both forms give each error `<span>` a stable `id` (e.g. `qualification-email-error`), add `aria-describedby={errors.email ? 'qualification-email-error' : undefined}` beside the existing `aria-invalid`, and add `aria-live="polite"` to each form's shared submit-error region (the `role="alert"` instances at `QualificationForm.tsx` / `ConsultationClient.tsx` cover the hard-failure path already).

- [ ] **Step 3: Fix `Input.module.css:37`** — keep `outline: none` only as the default-state reset and add:

```css
.input:focus-visible {
  outline: 2px solid var(--accent-lilac);
  outline-offset: 2px;
}
```

- [ ] **Step 4: Add the axe script and run it against the built site**

```js
// scripts/audit-a11y.mjs
import puppeteer from 'puppeteer';
import AxePuppeteer from '@axe-core/puppeteer';

const BASE = process.env.A11Y_BASE_URL ?? 'http://localhost:3999';
const routes = ['/', '/consultation', '/contact', '/privacy', '/faq', '/cookies'];

const browser = await puppeteer.launch({ headless: 'new' });
let violations = 0;
for (const route of routes) {
  const page = await browser.newPage();
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle0' });
  const { violations: found } = await new AxePuppeteer(page).analyze();
  const serious = found.filter((v) => ['serious', 'critical'].includes(v.impact));
  for (const v of serious) {
    violations++;
    console.error(`[${route}] ${v.impact}: ${v.id} — ${v.help} (${v.nodes.length} nodes)`);
  }
  await page.close();
}
await browser.close();
process.exit(violations > 0 ? 1 : 0);
```

Add `"test:a11y": "node scripts/audit-a11y.mjs"` to `package.json`. Run against a production build (`ALLOW_LOCAL_ORIGIN=true npm run start -- -p 3999` in another shell, then `npm run test:a11y`). Fix every serious/critical finding it reports (expected categories: color-contrast on legacy `#A1A1A6` usages if any survived the palette migration, and landmark order). Moderate findings are recorded in ADR-0004, not silently ignored.

- [ ] **Step 5: Gate and commit**

```bash
npm run typecheck && npm run lint && npm test && npm run test:a11y
git add src tests scripts package.json package-lock.json
git commit -m "fix(a11y): error announcements, focus rings, and an axe regression gate"
```

---

### Task 3.6: Residual surface hardening

**Files:**
- Modify: `src/app/dev/foundation/page.tsx:102` (production branch renders `notFound()` explicitly)
- Modify: `src/app/dev/foundation/page.tsx` (add `export const metadata` with `robots: { index: false, follow: false }`)
- Create: `src/app/loading.tsx`

- [ ] **Step 1:** Verify what `:102` actually does in production (`sed -n '95,115p' src/app/dev/foundation/page.tsx`); replace the gating with `if (process.env.NODE_ENV === 'production') { notFound(); }` (import from `next/navigation`) so the route is a hard 404 in production builds, and add the noindex metadata for non-production.
- [ ] **Step 2:** Create the root loading state:

```tsx
export default function Loading() {
  return <div style={{ minHeight: '100vh', backgroundColor: 'var(--ground-primary, #0D0118)' }} aria-hidden="true" />;
}
```

- [ ] **Step 3:** Gate and commit — `chore(app): hard-fail the dev playground in production, add root loading state`.

---

### Task 3.7: Reconcile the design docs with reality

**Files:**
- Modify: `DESIGN.md` (§5 motion choreography)
- Modify: `README.md` (the "10 Index Frames" table)

**Interfaces:** none — documentation truth. The audit verified: the Birch 2D physics footer described in `DESIGN.md` §5 item 4 was removed (commit `f7a4c5b` "remove sticker footer"), and no Alexandre Rochet-style scroll showcase exists as described in §5 item 3 — `ArtifactGallery` is the actual implementation.

- [ ] **Step 1:** In `DESIGN.md` §5, mark items 3 and 4 with an implementation-status line each (e.g. `> Status: implemented as ArtifactGallery scroll choreography` / `> Status: removed 2026-11 (commit f7a4c5b); reintroduction requires an owner decision`). Do not delete the concepts — they are the spec of record for future work.
- [ ] **Step 2:** In `README.md`, align the frames table with the implemented mechanics (the Amazon Safe Triangle hook was reduced to pure geometry in `45152bf` — update pattern #20's description accordingly).
- [ ] **Step 3:** Commit — `docs: reconcile DESIGN.md and README with implemented reality`.

---

## Acceptance (Phase 3 gate)

| # | Check | Expected |
|---|---|---|
| 1 | Full gate | `typecheck && lint && test` green |
| 2 | `npm run test:a11y` | exit 0 (no serious/critical axe violations) |
| 3 | Link/anchor test | green — duplicate ids impossible to reintroduce |
| 4 | Sitemap test | green — noindex ↔ sitemap drift impossible to reintroduce |
| 5 | Content-truth test | green — no attested-brand or placeholder leakage |
| 6 | `D7` satisfied | legal identity test green; **launch may not proceed without it** |

Merge `feat/phase-3-completeness` → `main`, then proceed to `2026-12-06-phase-4-5-operations-and-launch.md`.
