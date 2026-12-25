import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const DIST_DIR = path.resolve('dist');
const OUT_ZIP_DIR = path.resolve('dist-playable');
const OUT_ZIP_PATH = path.join(OUT_ZIP_DIR, 'crownward-playable.zip');

const MAX_FILES = 8000;
const MAX_SINGLE_FILE_BYTES = 30 * 1024 * 1024; // 30 MiB
const MAX_TOTAL_BYTES = 250 * 1024 * 1024; // 250 MiB

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'www.youtube.com',
  'www.w3.org', // SVG/XML namespace URIs inside bundled React/Vite code
  'react.dev', // Static React minified error documentation URLs in react-dom
]);

async function walkFiles(dir) {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  const html = await fs.readFile(indexHtmlPath, 'utf8');

  // 1. Validate YouTube Playables SDK is the very first synchronous <script>
  const firstScriptMatch = html.match(/<script\b([^>]*)>/i);
  if (!firstScriptMatch) {
    throw new Error('Validation failed: No <script> tag found in dist/index.html');
  }
  const firstAttrs = firstScriptMatch[1];
  if (
    !firstAttrs.includes('https://www.youtube.com/game_api/v1') ||
    /\basync\b|\bdefer\b|\btype\s*=\s*["']module["']/i.test(firstAttrs)
  ) {
    throw new Error(
      `Validation failed: First <script> in dist/index.html must be synchronous https://www.youtube.com/game_api/v1, got: <script${firstAttrs}>`
    );
  }

  // 2. Validate bundle limits & scan for absolute paths / external URLs
  const files = await walkFiles(DIST_DIR);
  if (files.length >= MAX_FILES) {
    throw new Error(`Validation failed: File count ${files.length} >= ${MAX_FILES}`);
  }

  let totalBytes = 0;
  const warnings = [];

  for (const file of files) {
    const stat = await fs.stat(file);
    totalBytes += stat.size;
    if (stat.size >= MAX_SINGLE_FILE_BYTES) {
      throw new Error(
        `Validation failed: ${path.relative(DIST_DIR, file)} exceeds 30 MiB (${stat.size} bytes)`
      );
    }

    if (/\.(html|js|css)$/i.test(file)) {
      const text = await fs.readFile(file, 'utf8');

      // Check for orientation lock calls
      if (/orientation\.lock\s*\(/i.test(text)) {
        throw new Error(
          `Validation failed: Disallowed orientation.lock() in ${path.relative(DIST_DIR, file)}`
        );
      }

      // Check for external http/https URLs
      const urlMatches = text.match(/https?:\/\/([a-zA-Z0-9.-]+)/g) || [];
      for (const rawUrl of urlMatches) {
        const host = rawUrl.replace(/^https?:\/\//, '');
        if (!ALLOWED_EXTERNAL_HOSTS.has(host)) {
          warnings.push(
            `External URL reference in ${path.relative(DIST_DIR, file)}: ${rawUrl}`
          );
        }
      }

      // Check index.html for absolute /assets/ or /sprites/ paths
      if (file === indexHtmlPath && /["']\/(assets|sprites)\//i.test(text)) {
        throw new Error(
          'Validation failed: Absolute /assets/ or /sprites/ path found in dist/index.html'
        );
      }
    }
  }

  if (totalBytes >= MAX_TOTAL_BYTES) {
    throw new Error(
      `Validation failed: Total bundle size ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB >= 250 MiB`
    );
  }

  if (warnings.length > 0) {
    throw new Error(`Validation failed with external URLs:\n${warnings.join('\n')}`);
  }

  // 3. Package dist/ into dist-playable/crownward-playable.zip using Python stdlib zipfile
  await fs.mkdir(OUT_ZIP_DIR, { recursive: true });
  const pyScript = `
import os, zipfile
dist_dir = ${JSON.stringify(DIST_DIR)}
out_zip = ${JSON.stringify(OUT_ZIP_PATH)}
with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for root, _, filenames in os.walk(dist_dir):
        for fn in sorted(filenames):
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, dist_dir)
            zf.write(full, rel)
with zipfile.ZipFile(out_zip, 'r') as zf:
    assert 'index.html' in zf.namelist(), 'index.html missing from zip root'
    bad = zf.testzip()
    assert bad is None, f'Corrupt zip entry: {bad}'
    print('ZIP_ENTRIES=' + str(len(zf.namelist())))
`;
  const pyOut = execFileSync('python3', ['-c', pyScript], { encoding: 'utf8' });
  const zipStat = await fs.stat(OUT_ZIP_PATH);

  console.log('=== YouTube Playables Preflight Report ===');
  console.log(`Files: ${files.length} / ${MAX_FILES}`);
  console.log(
    `Unzipped Size: ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB / 250 MiB`
  );
  console.log(`Zip Package: ${OUT_ZIP_PATH} (${(zipStat.size / 1024).toFixed(1)} KB)`);
  console.log(pyOut.trim());
  console.log('Status: PASS (YT Playables compliant)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
