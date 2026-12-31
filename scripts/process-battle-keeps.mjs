import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

sharp.cache(false);

const RAW_DIR = path.resolve('raw-spritesheets/static');
const OUT_DIR = path.resolve('public/sprites');

const CANVAS_SIZE = 256;
const BOTTOM_PAD = 8;
const MAX_W = 240;
const MAX_H = 240;

// Progressive target widths (in 256x256 space) so higher tiers never shrink horizontally
// relative to lower tiers and scale harmoniously from compact Watch-Bastion to Mythic Citadel.
const TIER_TARGET_W = {
  1: 204,
  2: 214,
  3: 224,
  4: 232,
  5: 240,
};

function isMagentaStrict(r, g, b) {
  return r > 100 && b > 100 && g < Math.min(r, b) - 35;
}

function isMagentaLike(r, g, b) {
  return r > 145 && b > 145 && g < Math.min(r, b) - 42;
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function isPureMagenta(r, g, b) {
  return colorDist(r, g, b, 255, 0, 255) < 92 || (r > 180 && b > 180 && g < 75);
}

/**
 * Border-seeded BFS #FF00FF chroma-key removal + enclosed pure-magenta loop clear + 2px despill.
 */
function chromaKeyMagenta2px(buf, width, height, channels) {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryPush = (idx) => {
    if (visited[idx]) return;
    const p = idx * channels;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (isMagentaLike(r, g, b) || colorDist(r, g, b, 255, 0, 255) < 120) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  const runBfs = () => {
    while (head < tail) {
      const idx = queue[head++];
      buf[idx * channels + 3] = 0;
      const x = idx % width;
      const y = (idx - x) / width;
      if (x > 0) tryPush(idx - 1);
      if (x < width - 1) tryPush(idx + 1);
      if (y > 0) tryPush(idx - width);
      if (y < height - 1) tryPush(idx + width);
    }
  };

  runBfs();

  // Clear enclosed interior pure-magenta pockets (e.g. under portcullis spikes / arrow slits / flag loops)
  for (let i = 0; i < total; i++) {
    if (visited[i] || buf[i * channels + 3] === 0) continue;
    const p = i * channels;
    if (isPureMagenta(buf[p], buf[p + 1], buf[p + 2])) {
      visited[i] = 1;
      queue[tail++] = i;
    }
  }

  runBfs();

  // 2px magenta fringe despill
  const distToBg = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (buf[idx * channels + 3] === 0) continue;
      let touchesBg = false;
      for (let dy = -1; dy <= 1 && !touchesBg; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) {
          touchesBg = true;
          break;
        }
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width || buf[(ny * width + nx) * channels + 3] === 0) {
            touchesBg = true;
            break;
          }
        }
      }
      if (touchesBg) distToBg[idx] = 1;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (buf[idx * channels + 3] === 0 || distToBg[idx] === 1) continue;
      let near1px = false;
      for (let dy = -1; dy <= 1 && !near1px; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx >= 0 && nx < width && distToBg[ny * width + nx] === 1) {
            near1px = true;
            break;
          }
        }
      }
      if (near1px) distToBg[idx] = 2;
    }
  }

  for (let i = 0; i < total; i++) {
    const d = distToBg[i];
    const p = i * channels;
    const a = buf[p + 3];
    if (a === 0) continue;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (d > 0 && r > g + 16 && b > g + 16) {
      const strength = d === 1 ? 0.92 : 0.65;
      const drop = Math.min(r - g, b - g) * strength;
      buf[p] = Math.max(0, Math.round(r - drop));
      buf[p + 2] = Math.max(0, Math.round(b - drop));
      if (d === 1 && isMagentaStrict(r, g, b)) {
        buf[p + 3] = Math.round(a * 0.25);
      }
    }
    // Final safety clamp on any remaining magenta-leaning outline/anti-alias pixel
    if (buf[p + 3] > 0 && isMagentaStrict(buf[p], buf[p + 1], buf[p + 2])) {
      const cap = Math.min(255, buf[p + 1] + 8);
      buf[p] = Math.min(buf[p], cap);
      buf[p + 2] = Math.min(buf[p + 2], cap);
    }
  }
}

/**
 * Inspect processed 256x256 buffer to measure platform bounds, open sky clearance,
 * and clean Commander foot anchor.
 */
function inspectKeepMetrics(buf, width, height, opts = {}) {
  const lumThreshold = opts.lumThreshold ?? 170;
  const minLumThreshold = opts.minLumThreshold ?? 135;
  const brightFrac = opts.brightFrac ?? 0.8;
  const stopMinLum = opts.stopMinLum ?? 125;
  let magentaCount = 0;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const a = buf[i + 3];
      if (a > 10 && isMagentaStrict(r, g, b)) {
        magentaCount++;
      }
      if (a > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Find lower-wall symmetry center X (y in lower 35% of keep)
  const lowerStartY = Math.round(maxY - (maxY - minY) * 0.35);
  let sumX = 0;
  let cntX = 0;
  for (let y = lowerStartY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (buf[(y * width + x) * 4 + 3] > 24) {
        sumX += x;
        cntX++;
      }
    }
  }
  const centerX = cntX > 0 ? Math.round(sumX / cntX) : 128;

  // Along center column (x = centerX), find first opaque y (top of rear parapet at center)
  let centerTopY = -1;
  for (let y = 0; y < height; y++) {
    if (buf[(y * width + centerX) * 4 + 3] > 24) {
      centerTopY = y;
      break;
    }
  }

  // Detect the flat stone terrace floor below the rear parapet dark outline (~10-16px below centerTopY)
  // and stop before the front parapet dark ink wall (tolerate thin gold emblem ink lines inside the floor).
  let terraceStart = -1;
  let terraceEnd = -1;
  let darkRun = 0;
  for (let y = centerTopY + 8; y < maxY - 40; y++) {
    let brightCount = 0;
    let totalSamples = 0;
    let minLum = 999;
    for (let x = centerX - 30; x <= centerX + 30; x += 2) {
      const i = (y * width + x) * 4;
      const a = buf[i + 3];
      const lum = (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
      totalSamples++;
      if (a > 200 && lum > lumThreshold) brightCount++;
      if (lum < minLum) minLum = lum;
    }
    const isFloorRow = brightCount / totalSamples >= brightFrac && minLum >= minLumThreshold;
    if (terraceStart === -1) {
      if (isFloorRow) {
        terraceStart = y;
        terraceEnd = y;
        darkRun = 0;
      }
    } else if (isFloorRow) {
      terraceEnd = y;
      darkRun = 0;
    } else {
      darkRun++;
      if (y - terraceStart >= 30 && (minLum < stopMinLum || darkRun >= 2)) {
        // Hit front parapet outline / drop-off
        break;
      }
    }
  }

  // Center Commander feet on the flat terrace (slightly lower half so boots sit firmly inside)
  const rawFootY =
    terraceStart !== -1 && terraceEnd - terraceStart >= 30
      ? Math.round(terraceStart + (terraceEnd - terraceStart) * 0.51)
      : Math.round(centerTopY + (maxY - minY + 1) * 0.24);

  const normX = Number((centerX / width).toFixed(4));
  const normFootY = Number((rawFootY / height).toFixed(4));

  // Verify opaque support at (centerX, rawFootY), (centerX ± 20, rawFootY), and (centerX ± 40, rawFootY)
  const alphaAt = (x, y) => buf[(y * width + x) * 4 + 3];
  const supportLeft = alphaAt(centerX - 20, rawFootY);
  const supportMid = alphaAt(centerX, rawFootY);
  const supportRight = alphaAt(centerX + 20, rawFootY);
  const supportWideL = alphaAt(centerX - 40, rawFootY);
  const supportWideR = alphaAt(centerX + 40, rawFootY);
  const openSky72 = alphaAt(centerX, Math.max(0, rawFootY - 72));

  return {
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    bbox: { minX, minY, maxX, maxY },
    centerX,
    centerTopY,
    terraceStart,
    terraceEnd,
    terraceDepth: terraceEnd - terraceStart + 1,
    rawFootY,
    normX,
    normFootY,
    magentaCount,
    support: {
      left40: supportWideL,
      left20: supportLeft,
      mid: supportMid,
      right20: supportRight,
      right40: supportWideR,
    },
    openSkyAbove72Alpha: openSky72,
    skyClearancePx: centerTopY,
    stoneBelowFootPx: terraceEnd - rawFootY,
  };
}

const FACTION_BATTLE_KEEPS = ['sylvan', 'solar', 'orcs', 'pyre'];

async function processBattleKeepFile(srcName, outName, targetW, inspectOpts) {
  const srcPath = path.join(RAW_DIR, srcName);
  const outPath = path.join(OUT_DIR, outName);

  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const buf = Buffer.from(data);

  chromaKeyMagenta2px(buf, width, height, channels);

  // Tight opaque bounding box
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (buf[(y * width + x) * channels + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`No opaque pixels found in ${srcPath}`);
  }

  const fw = maxX - minX + 1;
  const fh = maxY - minY + 1;

  // Lower-35% bastion X-centroid so asymmetric rear flags do not shift the keep center off x=128
  const lowerStartY = maxY - Math.round(fh * 0.35);
  let sumX = 0;
  let cntX = 0;
  for (let y = lowerStartY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (buf[(y * width + x) * channels + 3] > 24) {
        sumX += x - minX;
        cntX++;
      }
    }
  }
  const bastionCentroidLocalX = cntX > 0 ? sumX / cntX : fw / 2;

  // Scale to target width while fitting inside MAX_W x MAX_H
  const scale = Math.min(targetW / fw, MAX_W / fw, MAX_H / fh);
  const rw = Math.max(1, Math.round(fw * scale));
  const rh = Math.max(1, Math.round(fh * scale));

  const scaledCenterX = bastionCentroidLocalX * scale;
  const left = Math.max(0, Math.min(CANVAS_SIZE - rw, Math.round(128 - scaledCenterX)));
  const top = Math.max(0, CANVAS_SIZE - BOTTOM_PAD - rh);

  const croppedPng = await sharp(buf, { raw: { width, height, channels } })
    .extract({ left: minX, top: minY, width: fw, height: fh })
    .resize(rw, rh, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: CANVAS_SIZE,
      height: CANVAS_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: croppedPng, left, top }])
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(outPath);

  // Read back final .webp from disk to verify pixel guarantees
  const outRaw = await sharp(outPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const outBuf = Buffer.from(outRaw.data);

  // If WebP lossy compression nudged any fringe pixel into magenta-strict or soft-pink, clean & re-save VP8X
  let postMagenta = 0;
  for (let i = 0; i < outRaw.info.width * outRaw.info.height; i++) {
    const p = i * 4;
    const a = outBuf[p + 3];
    const r = outBuf[p];
    const g = outBuf[p + 1];
    const b = outBuf[p + 2];
    if (a > 10 && (isMagentaStrict(r, g, b) || (r > 85 && b > 85 && g < Math.min(r, b) - 14))) {
      postMagenta++;
    }
  }
  if (postMagenta > 0) {
    for (let i = 0; i < outRaw.info.width * outRaw.info.height; i++) {
      const p = i * 4;
      const a = outBuf[p + 3];
      if (a === 0) {
        outBuf[p] = 0;
        outBuf[p + 1] = 0;
        outBuf[p + 2] = 0;
        continue;
      }
      const r = outBuf[p];
      const g = outBuf[p + 1];
      const b = outBuf[p + 2];
      if (a > 10 && (isMagentaStrict(r, g, b) || (r > 70 && b > 60 && g < Math.min(r, b) - 10))) {
        outBuf[p + 2] = Math.min(b, Math.max(0, Math.min(64, g - 14)));
        if (r > 170 && g < 95) {
          outBuf[p] = Math.min(r, Math.max(0, g + 18));
        }
        if (a < 90) {
          outBuf[p] = 0;
          outBuf[p + 1] = 0;
          outBuf[p + 2] = 0;
          outBuf[p + 3] = 0;
        }
      }
    }
    await sharp(outBuf, { raw: { width: CANVAS_SIZE, height: CANVAS_SIZE, channels: 4 } })
      .webp({ quality: 92, alphaQuality: 100, smartSubsample: false, effort: 6 })
      .toFile(outPath);
  }

  const verifiedRaw = await sharp(outPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const metrics = inspectKeepMetrics(verifiedRaw.data, verifiedRaw.info.width, verifiedRaw.info.height, inspectOpts);
  const stat = await fs.stat(outPath);

  console.log(
    `${outName} (${(stat.size / 1024).toFixed(1)} KB, ${verifiedRaw.info.width}x${verifiedRaw.info.height}) ` +
      `bounds=${metrics.width}x${metrics.height} centerX=${metrics.centerX} skyTopY=${metrics.centerTopY} ` +
      `terrace=[${metrics.terraceStart}..${metrics.terraceEnd}] (${metrics.terraceDepth}px) ` +
      `foot=(${metrics.normX}, ${metrics.normFootY}) [px y=${metrics.rawFootY}, below=${metrics.stoneBelowFootPx}px] ` +
      `supportAlpha=[${metrics.support.left40},${metrics.support.left20},${metrics.support.mid},${metrics.support.right20},${metrics.support.right40}] ` +
      `sky72Alpha=${metrics.openSkyAbove72Alpha} magenta=${metrics.magentaCount}`
  );

  return metrics;
}

function validateKeepMetrics(label, r) {
  if (r.magentaCount > 0) {
    throw new Error(`${label} still has ${r.magentaCount} magenta pixels`);
  }
  if (
    r.support.left40 <= 24 ||
    r.support.left20 <= 24 ||
    r.support.mid <= 24 ||
    r.support.right20 <= 24 ||
    r.support.right40 <= 24
  ) {
    throw new Error(`${label} failed opaque stone support check at foot anchor`);
  }
  if (r.terraceDepth < 32) {
    throw new Error(`${label} terraceDepth ${r.terraceDepth}px < 32px`);
  }
  if (r.stoneBelowFootPx < 16) {
    throw new Error(`${label} stoneBelowFootPx ${r.stoneBelowFootPx}px < 16px`);
  }
  if (r.openSkyAbove72Alpha > 0 || r.skyClearancePx < 72) {
    throw new Error(`${label} failed >=72px open sky clearance above center`);
  }
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const results = [];
  for (const tier of [1, 2, 3, 4, 5]) {
    const metrics = await processBattleKeepFile(
      `battle_keep_lv${tier}.png`,
      `battle_keep_lv${tier}.webp`,
      TIER_TARGET_W[tier] ?? MAX_W
    );
    results.push({ tier, ...metrics });
  }

  // Validate progressive widths & invariants
  for (let i = 1; i < results.length; i++) {
    if (results[i].width < results[i - 1].width) {
      throw new Error(
        `Tier ${results[i].tier} width (${results[i].width}) shrank below Tier ${results[i - 1].tier} (${results[i - 1].width})`
      );
    }
  }
  for (const r of results) {
    validateKeepMetrics(`battle_keep_lv${r.tier}.webp`, r);
  }

  const factionResults = [];
  for (const faction of FACTION_BATTLE_KEEPS) {
    const srcName = `battle_keep_${faction}.png`;
    try {
      await fs.access(path.join(RAW_DIR, srcName));
    } catch {
      console.warn(`[warn] Skipping missing faction keep raw file ${srcName}`);
      continue;
    }
    const metrics = await processBattleKeepFile(
      srcName,
      `battle_keep_${faction}.webp`,
      TIER_TARGET_W[4],
      { lumThreshold: 145, minLumThreshold: 118, brightFrac: 0.62, stopMinLum: 112 }
    );
    validateKeepMetrics(`battle_keep_${faction}.webp`, metrics);
    factionResults.push({ faction, ...metrics });
  }

  console.log('\nBATTLE_KEEP_PLATFORM_ANCHORS:');
  for (const r of results) {
    console.log(`  ${r.tier}: { normX: ${r.normX}, normFootY: ${r.normFootY} },`);
  }

  if (factionResults.length > 0) {
    console.log('\nFACTION_BATTLE_KEEP_ANCHORS:');
    for (const r of factionResults) {
      console.log(`  ${r.faction}: { normX: ${r.normX}, normFootY: ${r.normFootY} },`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
