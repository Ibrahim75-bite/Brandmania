import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const buildDir = path.join(rootDir, '.next');

function collectHtmlFiles(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectHtmlFiles(full, results);
    } else if (entry.name.endsWith('.html')) {
      results.push(full);
    }
  }
  return results;
}

function isExecutableInlineScript(attrs) {
  if (/\bsrc\s*=/.test(attrs)) return false;
  const typeMatch = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
  const type = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').toLowerCase();
  if (!type) return true;
  return type === 'module' || type === 'text/javascript' || type === 'application/javascript';
}

function extractScriptHashes(html) {
  const hashes = new Set();
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptPattern.exec(html)) !== null) {
    const attrs = match[1];
    const content = match[2];
    if (!content || !isExecutableInlineScript(attrs)) continue;
    hashes.add(`'sha256-${crypto.createHash('sha256').update(content, 'utf8').digest('base64')}'`);
  }
  return Array.from(hashes).sort();
}

function routeFromHtmlRelative(relativePath) {
  const posix = relativePath.split(path.sep).join('/');
  if (posix === '_not-found.html') return null;
  if (posix === 'index.html') return '/';
  return `/${posix.replace(/\.html$/, '')}`;
}

function escapeRouteForRegex(route) {
  return route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function routeRegex(route) {
  if (route === '/') return '^/(?:/)?$';
  return `^${escapeRouteForRegex(route)}(?:/)?$`;
}

function addHashesToCsp(baseCsp, hashes) {
  if (hashes.length === 0) return baseCsp;
  const directives = baseCsp.split(';').map((directive) => directive.trim()).filter(Boolean);
  const scriptIndex = directives.findIndex((directive) => directive.startsWith('script-src '));
  if (scriptIndex === -1) {
    throw new Error('Base CSP is missing script-src directive');
  }
  const tokens = directives[scriptIndex].split(/\s+/);
  const existing = new Set(tokens.slice(1));
  for (const hash of hashes) {
    if (!existing.has(hash)) tokens.push(hash);
  }
  directives[scriptIndex] = tokens.join(' ');
  return directives.join('; ');
}

function findBaseCsp(manifest) {
  for (const rule of manifest.headers || []) {
    const cspHeader = (rule.headers || []).find(
      (header) => header.key.toLowerCase() === 'content-security-policy'
    );
    if (cspHeader) return cspHeader.value;
  }
  throw new Error('No Content-Security-Policy header found in routes-manifest.json');
}

function scanStaticPages(serverAppDir) {
  const pageHashes = new Map();
  let notFoundHashes = [];
  for (const htmlPath of collectHtmlFiles(serverAppDir)) {
    const relativePath = path.relative(serverAppDir, htmlPath);
    const html = fs.readFileSync(htmlPath, 'utf8');
    const hashes = extractScriptHashes(html);
    if (relativePath === '_not-found.html') {
      notFoundHashes = hashes;
      continue;
    }
    const route = routeFromHtmlRelative(relativePath);
    if (route) pageHashes.set(route, hashes);
  }
  return { pageHashes, notFoundHashes };
}

function patchRoutesManifest(manifestPath, pages) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const baseCsp = findBaseCsp(manifest);

  const normalizedManifestPath = manifestPath.split(path.sep).join('/');
  const manifestKey = normalizedManifestPath.includes('/standalone/') ? 'standalone' : 'primary';
  const existingRules = manifest.headers || [];
  const baseRuleCount = existingRules.length;

  const patchedRules = existingRules.map((rule) => {
    if (rule.source === '/:path*') {
      return {
        ...rule,
        headers: rule.headers.map((header) =>
          header.key.toLowerCase() === 'content-security-policy'
            ? { ...header, value: addHashesToCsp(baseCsp, pages.notFoundHashes) }
            : header
        ),
      };
    }
    return rule;
  });

  const appended = [];
  for (const [route, hashes] of Array.from(pages.pageHashes.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    const csp = addHashesToCsp(baseCsp, hashes);
    appended.push({
      source: route,
      regex: routeRegex(route),
      headers: [{ key: 'Content-Security-Policy', value: csp }],
    });
  }

  manifest.headers = [...patchedRules, ...appended];
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));

  const longestCsp = appended.reduce((max, rule) => Math.max(max, rule.headers[0].value.length), 0);
  return {
    manifestKey,
    baseRuleCount,
    patchedRouteCount: appended.length,
    notFoundHashCount: pages.notFoundHashes.length,
    longestCsp,
  };
}

const primaryAppDir = path.join(buildDir, 'server', 'app');
if (!fs.existsSync(primaryAppDir)) {
  console.log('[generate-static-csp-hashes] no prerendered HTML found; skipping');
  process.exit(0);
}

const primaryPages = scanStaticPages(primaryAppDir);
const manifests = [path.join(buildDir, 'routes-manifest.json')];
const standaloneDir = path.join(buildDir, 'standalone');
if (fs.existsSync(path.join(standaloneDir, '.next', 'routes-manifest.json'))) {
  manifests.push(path.join(standaloneDir, '.next', 'routes-manifest.json'));
}

const summaries = [];
for (const manifestPath of manifests) {
  let pages = primaryPages;
  if (manifestPath.includes(`${path.sep}standalone${path.sep}`)) {
    const standaloneAppDir = path.join(path.dirname(manifestPath), 'server', 'app');
    if (fs.existsSync(standaloneAppDir)) {
      pages = scanStaticPages(standaloneAppDir);
    }
  }
  summaries.push({ manifestPath, ...patchRoutesManifest(manifestPath, pages) });
}

for (const summary of summaries) {
  console.log(
    `[generate-static-csp-hashes] ${summary.manifestKey}: ${summary.patchedRouteCount} route CSP rules patched, ${summary.notFoundHashCount} fallback hashes, longest CSP ${summary.longestCsp} bytes`
  );
}
