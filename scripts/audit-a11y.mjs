import { readFileSync } from 'fs';
import { createRequire } from 'module';
import puppeteer from 'puppeteer';
import AxePuppeteer from '@axe-core/puppeteer';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core'), 'utf8');

const BASE = process.env.A11Y_BASE_URL ?? 'http://localhost:3999';
const routes = ['/', '/consultation', '/contact', '/privacy', '/faq', '/cookies'];

const browser = await puppeteer.launch({
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
});

let violations = 0;
try {
  for (const route of routes) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle0', timeout: 30000 });
    const { violations: found } = await new AxePuppeteer(page, axeSource).analyze();
    const serious = found.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    for (const v of serious) {
      violations++;
      console.error(`[${route}] ${v.impact}: ${v.id} — ${v.help} (${v.nodes.length} nodes)`);
    }
    const moderate = found.filter((v) => v.impact === 'moderate' || v.impact === 'minor');
    if (moderate.length > 0) {
      console.log(`[${route}] ${moderate.length} non-critical a11y notices (${moderate.map((m) => m.id).join(', ')})`);
    } else {
      console.log(`[${route}] 0 axe violations`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}

if (violations > 0) {
  process.exitCode = 1;
}

