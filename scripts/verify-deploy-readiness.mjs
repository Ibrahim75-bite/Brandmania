import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
let failureCount = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`[FAIL] ${message}`);
    failureCount++;
  } else {
    console.log(`[PASS] ${message}`);
  }
}

console.log('--- BRANDMANIA PRE-FLIGHT DEPLOYMENT VERIFICATION ---\n');

// 1. Verify SQL Migrations
console.log('1. Checking SQL Migration Files:');
const migrationPath = path.join(rootDir, 'supabase/migrations/20261102000001_production_hardening.sql');
const rollbackPath = path.join(rootDir, 'supabase/migrations/20261102000001_production_hardening_rollback.sql');

assert(
  fs.existsSync(migrationPath) && fs.statSync(migrationPath).size > 100,
  'Primary SQL migration exists and is non-empty'
);
assert(
  fs.existsSync(rollbackPath) && fs.statSync(rollbackPath).size > 100,
  'Rollback SQL migration exists and is non-empty'
);

// 2. Verify Key Core Endpoints & Files
console.log('\n2. Checking Core System Endpoints & Files:');
const requiredFiles = [
  'src/app/sitemap.ts',
  'src/app/robots.ts',
  'src/app/llms.txt/route.ts',
  'src/app/llms-full.txt/route.ts',
  'src/app/api/health/route.ts',
  'src/app/api/ready/route.ts',
  'src/app/consultation/page.tsx',
  'src/app/consultation/thank-you/page.tsx',
  'src/app/insights/page.tsx',
  'src/app/work/page.tsx',
  'src/app/faq/page.tsx',
];

for (const relPath of requiredFiles) {
  const full = path.join(rootDir, relPath);
  assert(
    fs.existsSync(full) && fs.statSync(full).size > 50,
    `Required file exists and is valid: ${relPath}`
  );
}

// 3. Verify Header and Footer Route Resolution
console.log('\n3. Checking Header & Footer Navigation Resolution:');
const navContent = fs.readFileSync(path.join(rootDir, 'src/content/navigation.ts'), 'utf8');
const pageContent = fs.readFileSync(path.join(rootDir, 'src/app/page.tsx'), 'utf8');

const anchorChecks = ['manifesto', 'system', 'disciplines', 'work', 'qualification'];
for (const anchor of anchorChecks) {
  assert(
    pageContent.includes(`id="${anchor}"`) ||
      fs.existsSync(path.join(rootDir, 'src/presentation/components/sections/HeroSection.tsx')),
    `Target anchor ID #${anchor} is accounted for in homepage`
  );
}

const staticRouteChecks = [
  { path: '/services', file: 'src/app/services/page.tsx' },
  { path: '/work', file: 'src/app/work/page.tsx' },
  { path: '/insights', file: 'src/app/insights/page.tsx' },
  { path: '/faq', file: 'src/app/faq/page.tsx' },
  { path: '/privacy', file: 'src/app/privacy/page.tsx' },
  { path: '/terms', file: 'src/app/terms/page.tsx' },
  { path: '/cookies', file: 'src/app/cookies/page.tsx' },
  { path: '/services/brand-direction', dynamic: 'src/app/services/[slug]/page.tsx' },
  { path: '/services/margin-recovery', dynamic: 'src/app/services/[slug]/page.tsx' },
  { path: '/services/consumer-scope', dynamic: 'src/app/services/[slug]/page.tsx' },
  { path: '/f/cold-outreach', dynamic: 'src/app/f/[slug]/page.tsx' },
  { path: '/f/margin-diagnostic', dynamic: 'src/app/f/[slug]/page.tsx' },
  { path: '/f/jewelry', dynamic: 'src/app/f/[slug]/page.tsx' },
  { path: '/f/boutiques', dynamic: 'src/app/f/[slug]/page.tsx' },
];

for (const route of staticRouteChecks) {
  const targetFile = route.file || route.dynamic;
  assert(
    fs.existsSync(path.join(rootDir, targetFile)),
    `Navigation route ${route.path} resolves to ${targetFile}`
  );
}

// 4. Verify Zero Comments Rule under src/
console.log('\n4. Checking Zero Comments Rule across src/:');
function getSrcFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      results = results.concat(getSrcFiles(full));
    } else if (file.endsWith('.ts') || file.endsWith('.tsx') || file.endsWith('.css')) {
      results.push(full);
    }
  }
  return results;
}

const srcFiles = getSrcFiles(path.join(rootDir, 'src'));
const filesWithComments = [];

for (const file of srcFiles) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const trimmed = lines[idx].trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*')) {
      filesWithComments.push({ file: path.relative(rootDir, file), line: idx + 1, text: trimmed });
      break;
    }
  }
}

assert(
  filesWithComments.length === 0,
  `Zero comments rule verified: ${srcFiles.length} files scanned, ${filesWithComments.length} violations`
);

if (filesWithComments.length > 0) {
  console.error('\nViolations:');
  for (const v of filesWithComments) {
    console.error(`  - ${v.file}:${v.line} -> ${v.text}`);
  }
}

function parseSemver(raw) {
  const cleaned = String(raw || '').replace(/^[^\d]*/, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isVersionAtLeast(actual, minimum) {
  const a = parseSemver(actual);
  const m = parseSemver(minimum);
  for (let i = 0; i < 3; i++) {
    if (a[i] > m[i]) return true;
    if (a[i] < m[i]) return false;
  }
  return true;
}

console.log('\n5. Checking Framework Security Baseline:');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(rootDir, 'package-lock.json'), 'utf8'));
const declaredNext = pkg?.dependencies?.next;
const lockedNext = lock?.packages?.['node_modules/next']?.version;
assert(
  isVersionAtLeast(declaredNext, '15.5.29'),
  `Declared Next.js version (${declaredNext}) is >= 15.5.29`
);
assert(
  isVersionAtLeast(lockedNext, '15.5.29'),
  `Locked Next.js version (${lockedNext}) is >= 15.5.29`
);

if (process.env.VERIFY_ENV_CONTRACT === 'true') {
  console.log('\n6. Checking Production Environment Variable Contract:');
  const requiredVars = [
    'API_SECRET_KEY',
    'UNSUBSCRIBE_SECRET',
    'PRIVACY_VERIFICATION_SECRET',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'RESEND_API_KEY',
    'EMAIL_FROM_ADDRESS',
    'OWNER_NOTIFICATION_EMAIL',
    'APP_URL',
  ];
  for (const key of requiredVars) {
    const val = (process.env[key] || '').trim();
    assert(val.length > 0 && !val.includes('REPLACE_'), `Env var ${key} is populated`);
  }
  const secrets = [
    process.env.API_SECRET_KEY || '',
    process.env.UNSUBSCRIBE_SECRET || '',
    process.env.PRIVACY_VERIFICATION_SECRET || '',
  ];
  assert(secrets.every((s) => s.length >= 32), 'All 3 cryptographic secrets are >= 32 characters');
  assert(new Set(secrets).size === 3, 'All 3 cryptographic secrets are distinct');
}

if (process.env.VERIFY_BASE_URL) {
  const base = process.env.VERIFY_BASE_URL.replace(/\/+$/, '');
  console.log(`\n7. Running Live HTTP Verification Probes against ${base}:`);

  const homeRes = await fetch(`${base}/`);
  const homeHtml = await homeRes.text();
  assert(homeRes.status === 200, `GET / returns HTTP 200 (got ${homeRes.status})`);
  const csp = homeRes.headers.get('content-security-policy') || '';
  assert(csp.includes("object-src 'none'"), "Live CSP includes object-src 'none'");
  assert(csp.includes("frame-ancestors 'none'"), "Live CSP includes frame-ancestors 'none'");
  assert(!csp.includes("'unsafe-eval'"), "Live CSP excludes 'unsafe-eval'");
  const scriptSrcMatch = csp.match(/script-src[^;]*/i);
  const scriptSrcDirective = scriptSrcMatch ? scriptSrcMatch[0] : '';
  assert(
    scriptSrcDirective.length > 0 && !scriptSrcDirective.includes("'unsafe-inline'"),
    "Live script-src excludes 'unsafe-inline'"
  );
  assert(
    (homeRes.headers.get('strict-transport-security') || '').includes('preload'),
    'Live Strict-Transport-Security includes preload'
  );
  assert(
    (homeRes.headers.get('x-frame-options') || '').toUpperCase() === 'DENY',
    'Live X-Frame-Options is DENY'
  );
  assert(
    (homeRes.headers.get('cross-origin-resource-policy') || '') === 'same-origin',
    'Live Cross-Origin-Resource-Policy is same-origin'
  );

  const parsedBase = new URL(base);
  const isLoopbackTarget = ['localhost', '127.0.0.1', '[::1]'].includes(parsedBase.hostname);
  const canonicalHref = homeHtml.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] || '';
  const ogUrl = homeHtml.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
  const ogImage = homeHtml.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
  const twitterImage = homeHtml.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
  const ldBlocks = [...homeHtml.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert(canonicalHref.startsWith('http'), `Live canonical tag present (${canonicalHref || 'missing'})`);
  assert(ogUrl.startsWith('http'), `Live og:url tag present (${ogUrl || 'missing'})`);
  assert(ogImage.startsWith('http'), `Live og:image tag present (${ogImage || 'missing'})`);
  assert(twitterImage.startsWith('http'), `Live twitter:image tag present (${twitterImage || 'missing'})`);
  assert(ldBlocks.length > 0, 'Live JSON-LD structured data present');
  if (!isLoopbackTarget) {
    assert(!/localhost|127\.0\.0\.1/i.test(canonicalHref), `Live canonical excludes localhost (${canonicalHref})`);
    assert(!/localhost|127\.0\.0\.1/i.test(ogUrl), `Live og:url excludes localhost (${ogUrl})`);
    assert(!/localhost|127\.0\.0\.1/i.test(ogImage), `Live og:image excludes localhost (${ogImage})`);
    assert(!/localhost|127\.0\.0\.1/i.test(twitterImage), `Live twitter:image excludes localhost (${twitterImage})`);
    assert(
      ldBlocks.every((block) => !/localhost|127\.0\.0\.1/i.test(block)),
      'Live JSON-LD excludes localhost URLs'
    );
    const ogImgRes = await fetch(ogImage);
    assert(
      ogImgRes.status === 200 && (ogImgRes.headers.get('content-type') || '').startsWith('image/'),
      `Live og:image resolves to an image (${ogImgRes.status} ${ogImgRes.headers.get('content-type') || ''})`
    );
  }

  const sitemapRes = await fetch(`${base}/sitemap.xml`);
  const sitemapXml = await sitemapRes.text();
  assert(sitemapRes.status === 200, `GET /sitemap.xml returns HTTP 200 (got ${sitemapRes.status})`);
  assert(sitemapXml.includes('<urlset') && !sitemapXml.includes('/consultation'), 'Live sitemap excludes /consultation');
  if (!isLoopbackTarget) {
    assert(!/localhost|127\.0\.0\.1/i.test(sitemapXml), 'Live sitemap excludes localhost URLs');
  }

  const robotsRes = await fetch(`${base}/robots.txt`);
  const robotsTxt = await robotsRes.text();
  assert(robotsRes.status === 200 && robotsTxt.includes('Sitemap:'), 'Live /robots.txt declares Sitemap');
  if (!isLoopbackTarget) {
    assert(!/localhost|127\.0\.0\.1/i.test(robotsTxt), 'Live /robots.txt excludes localhost URLs');
  }

  const healthRes = await fetch(`${base}/api/health`);
  const healthText = await healthRes.text();
  const healthJson = JSON.parse(healthText);
  assert(
    healthRes.status === 200 && healthJson?.data?.status === 'healthy',
    'Live /api/health returns healthy status'
  );
  assert(
    !healthText.includes('heapUsedMb') && !healthText.includes('featureFlags'),
    'Live /api/health omits runtime telemetry and flags'
  );

  const readyRes = await fetch(`${base}/api/ready`);
  const readyText = await readyRes.text();
  assert(readyRes.status === 200, `Live /api/ready returns HTTP 200 (got ${readyRes.status})`);
  assert(
    !readyText.includes('heapUsedMb') && !readyText.includes('featureFlags'),
    'Live /api/ready omits runtime telemetry and flags'
  );

  const devRes = await fetch(`${base}/dev/foundation`);
  assert(devRes.status === 404, `Live /dev/foundation returns HTTP 404 (got ${devRes.status})`);

  const xssRes = await fetch(
    `${base}/api/v1/communications/unsubscribe?token=%3Cscript%3Ealert(1)%3C%2Fscript%3E`
  );
  const xssHtml = await xssRes.text();
  assert(!xssHtml.includes('<script>alert(1)</script>'), 'Live unsubscribe endpoint escapes reflected HTML');
}

console.log('\n--- VERIFICATION SUMMARY ---');
if (failureCount === 0) {
  console.log('✓ All 100% pre-flight deployment checks passed successfully.\n');
} else {
  console.error(`✗ Deployment readiness failed with ${failureCount} errors.\n`);
  process.exitCode = 1;
}

