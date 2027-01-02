import fs from 'node:fs';
import path from 'node:path';

const targets = [
  'node_modules/next/dist/build/webpack/loaders/next-metadata-route-loader.js',
  'node_modules/next/dist/esm/build/webpack/loaders/next-metadata-route-loader.js',
];

const replacements = [
  [
    "throw new Error('Default export is missing in ${JSON.stringify(resourcePath)}')",
    'throw new Error(${JSON.stringify(`Default export is missing in ${JSON.stringify(resourcePath)}`)})',
  ],
  [
    "throw new Error('File size for ${imgName} image ${JSON.stringify(resourcePath)} exceeds ${fileSizeLimit}MB. ' +",
    'throw new Error(${JSON.stringify(`File size for ${imgName} image ${JSON.stringify(resourcePath)} exceeds ${fileSizeLimit}MB. `)} +',
  ],
];

let patchedCount = 0;

for (const rel of targets) {
  const fullPath = path.resolve(process.cwd(), rel);
  if (!fs.existsSync(fullPath)) continue;
  let content = fs.readFileSync(fullPath, 'utf8');
  let changed = false;
  for (const [from, to] of replacements) {
    if (content.includes(from)) {
      content = content.replaceAll(from, to);
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(fullPath, content, 'utf8');
    patchedCount++;
  }
}

console.log(`[patch-next-metadata-loader] patched ${patchedCount} file(s).`);

