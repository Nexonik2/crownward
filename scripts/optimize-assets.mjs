import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SPRITES_DIR = path.resolve('public/sprites');
const AUDIO_DIR = path.resolve('public/audio');
const ARCHIVE_SPRITES_DIR = path.resolve('asset-archive/sprites');
const ARCHIVE_AUDIO_DIR = path.resolve('asset-archive/audio');

function getWebpDims(buf) {
  if (buf.length < 30) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { w, h, chunk };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1, chunk };
  }
  if (chunk === 'VP8 ') {
    return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, chunk };
  }
  return { w: 0, h: 0, chunk };
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function archiveOriginal(srcPath, archivePath) {
  await fs.mkdir(path.dirname(archivePath), { recursive: true });
  if (!(await exists(archivePath))) {
    await fs.copyFile(srcPath, archivePath);
    return true;
  }
  return false;
}

async function measureSprites() {
  const files = (await fs.readdir(SPRITES_DIR)).filter((f) => f.endsWith('.webp')).sort();
  let totalBytes = 0;
  let totalVram = 0;
  let vp8lCount = 0;
  for (const f of files) {
    const buf = await fs.readFile(path.join(SPRITES_DIR, f));
    totalBytes += buf.length;
    const d = getWebpDims(buf);
    if (d) {
      totalVram += d.w * d.h * 4;
      if (d.chunk === 'VP8L') vp8lCount++;
    }
  }
  return { count: files.length, totalBytes, totalVram, vp8lCount };
}

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const WORLD_THUMB_SOURCES = [
  ['bg_elven_greatwood.webp', 'thumb_elven_greatwood.webp'],
  ['bg_spartan_sun_gorge.webp', 'thumb_spartan_sun_gorge.webp'],
  ['bg_orc_war_marsh.webp', 'thumb_orc_war_marsh.webp'],
  ['bg_wizard_ember_spire.webp', 'thumb_wizard_ember_spire.webp'],
];

async function generateWorldThumbs() {
  let generated = 0;
  for (const [srcFile, outFile] of WORLD_THUMB_SOURCES) {
    const srcPath = path.join(SPRITES_DIR, srcFile);
    const outPath = path.join(SPRITES_DIR, outFile);
    if (!(await exists(srcPath))) {
      console.warn(`WARN missing source for thumbnail: ${srcFile}`);
      continue;
    }
    const outBuf = await sharp(srcPath)
      .resize(360, 120, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82, effort: 6 })
      .toBuffer();
    await fs.writeFile(outPath, outBuf);
    generated++;
    console.log(`THUMB ${outFile.padEnd(31)} 360x120  ${(outBuf.length / 1024).toFixed(1)} KB`);
  }
  console.log(`World thumbnails generated: ${generated}/${WORLD_THUMB_SOURCES.length}`);
}

async function optimizeSprites() {
  const before = await measureSprites();
  const files = (await fs.readdir(SPRITES_DIR)).filter((f) => f.endsWith('.webp')).sort();
  let reencodedVp8l = 0;
  let resizedBgs = 0;
  let resizedGates = 0;
  let archivedCount = 0;

  for (const file of files) {
    if (file.startsWith('thumb_')) continue;
    const srcPath = path.join(SPRITES_DIR, file);
    const archivePath = path.join(ARCHIVE_SPRITES_DIR, file);
    const buf = await fs.readFile(srcPath);
    const d = getWebpDims(buf);
    if (!d) continue;

    // Step B: 5 backgrounds -> 1600x900 exact 16:9
    if (file.startsWith('bg_') && (d.w > 1600 || d.h > 900)) {
      if (await archiveOriginal(srcPath, archivePath)) archivedCount++;
      const masterPath = archivePath;
      const outBuf = await sharp(masterPath)
        .resize(1600, 900, { fit: 'fill' })
        .webp({ quality: 84, effort: 6 })
        .toBuffer();
      await fs.writeFile(srcPath, outBuf);
      resizedBgs++;
      console.log(`BG   ${file.padEnd(32)} ${d.w}x${d.h} -> 1600x900  ${(buf.length / 1024).toFixed(1)} KB -> ${(outBuf.length / 1024).toFixed(1)} KB`);
      continue;
    }

    // Step C: 12 gates -> max width 512px
    if (file.startsWith('gate_') && d.w > 512) {
      if (await archiveOriginal(srcPath, archivePath)) archivedCount++;
      const masterPath = archivePath;
      const outBuf = await sharp(masterPath)
        .resize({ width: 512, withoutEnlargement: true })
        .webp({ quality: 86, alphaQuality: 100, effort: 6 })
        .toBuffer();
      await fs.writeFile(srcPath, outBuf);
      const outDims = getWebpDims(outBuf);
      resizedGates++;
      console.log(`GATE ${file.padEnd(32)} ${d.w}x${d.h} -> ${outDims?.w}x${outDims?.h}  ${(buf.length / 1024).toFixed(1)} KB -> ${(outBuf.length / 1024).toFixed(1)} KB`);
      continue;
    }

    // Step A: Lossless VP8L -> lossy VP8X (zero transparent RGB, smartSubsample, lossless alpha)
    if (d.chunk === 'VP8L') {
      if (await archiveOriginal(srcPath, archivePath)) archivedCount++;
      const masterPath = archivePath;
      const raw = await sharp(masterPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const cleanBuf = Buffer.from(raw.data);
      for (let i = 0; i < raw.info.width * raw.info.height; i++) {
        const p = i * 4;
        const a = cleanBuf[p + 3];
        if (a === 0) {
          cleanBuf[p] = 0;
          cleanBuf[p + 1] = 0;
          cleanBuf[p + 2] = 0;
          continue;
        }
        const r = cleanBuf[p];
        const g = cleanBuf[p + 1];
        const b = cleanBuf[p + 2];
        // Pull residual near-magenta edge fringe down so 4:2:0 lossy encoding cannot push pixels back past magenta thresholds
        if (r > 70 && b > 70 && g < Math.min(r, b) - 14) {
          const drop = Math.min(r - g, b - g) - 10;
          cleanBuf[p] = Math.max(0, Math.round(r - drop));
          cleanBuf[p + 2] = Math.max(0, Math.round(b - drop));
        }
      }
      const outBuf = await sharp(cleanBuf, {
        raw: { width: raw.info.width, height: raw.info.height, channels: 4 },
      })
        .webp({ quality: 88, alphaQuality: 100, smartSubsample: true, effort: 6 })
        .toBuffer();
      await fs.writeFile(srcPath, outBuf);
      const outDims = getWebpDims(outBuf);
      reencodedVp8l++;
      console.log(`VP8L ${file.padEnd(32)} ${d.w}x${d.h} (${outDims?.chunk})  ${(buf.length / 1024).toFixed(1)} KB -> ${(outBuf.length / 1024).toFixed(1)} KB`);
    }
  }

  const after = await measureSprites();
  console.log('\n=== SPRITE OPTIMIZATION SUMMARY ===');
  console.log(`Archived originals (new): ${archivedCount} (dir: asset-archive/sprites/)`);
  console.log(`Actions: ${reencodedVp8l} VP8L re-encoded, ${resizedBgs} BGs resized, ${resizedGates} gates resized`);
  console.log(`Before: ${before.count} files | ${(before.totalBytes / 1024 / 1024).toFixed(2)} MiB disk | ${(before.totalVram / 1024 / 1024).toFixed(1)} MiB RGBA VRAM | ${before.vp8lCount} VP8L`);
  console.log(`After : ${after.count} files | ${(after.totalBytes / 1024 / 1024).toFixed(2)} MiB disk | ${(after.totalVram / 1024 / 1024).toFixed(1)} MiB RGBA VRAM | ${after.vp8lCount} VP8L`);
  console.log(`Saved : ${((before.totalBytes - after.totalBytes) / 1024).toFixed(1)} KB disk | ${((before.totalVram - after.totalVram) / 1024 / 1024).toFixed(1)} MiB RGBA VRAM`);
}

async function optimizeAudio() {
  if (!hasFfmpeg()) {
    console.log(
      "\n[Audio] ffmpeg not found — install via 'sudo apt install -y ffmpeg' and re-run 'node scripts/optimize-assets.mjs --audio'."
    );
    return;
  }
  const files = (await fs.readdir(AUDIO_DIR)).filter((f) => /^music_.*\.mp3$/i.test(f)).sort();
  let beforeBytes = 0;
  let afterBytes = 0;
  for (const file of files) {
    const srcPath = path.join(AUDIO_DIR, file);
    const archivePath = path.join(ARCHIVE_AUDIO_DIR, file);
    const origStat = await fs.stat(srcPath);
    beforeBytes += origStat.size;
    await archiveOriginal(srcPath, archivePath);
    const tmpOut = path.join(AUDIO_DIR, `.tmp_${file}`);
    execFileSync(
      'ffmpeg',
      ['-y', '-i', archivePath, '-codec:a', 'libmp3lame', '-b:a', '128k', '-ac', '2', tmpOut],
      { stdio: 'ignore' }
    );
    await fs.rename(tmpOut, srcPath);
    const newStat = await fs.stat(srcPath);
    afterBytes += newStat.size;
    console.log(`MP3  ${file.padEnd(24)} ${(origStat.size / 1024).toFixed(1)} KB -> ${(newStat.size / 1024).toFixed(1)} KB`);
  }
  console.log(`Audio total: ${(beforeBytes / 1024 / 1024).toFixed(2)} MiB -> ${(afterBytes / 1024 / 1024).toFixed(2)} MiB`);
}

async function main() {
  await optimizeSprites();
  await generateWorldThumbs();
  if (process.argv.includes('--audio')) {
    await optimizeAudio();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
