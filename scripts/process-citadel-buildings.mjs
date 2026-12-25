#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

sharp.cache(false);

const RAW_DIR = path.resolve('raw-spritesheets/static');
const OUT_DIR = path.resolve('public/sprites');
const METRICS_PATH = path.resolve('src/game/buildingMetrics.json');

const CANVAS_SIZE = 256;
const BOTTOM_PAD = 7;
const MAX_W = 240;
const MAX_H = 240;

const CASTLE_FAMILIES = ['keep', 'forge', 'masons', 'warcollege', 'treasury', 'spire'];
const FACTION_HALLS = [
  'bldg_human_shrine',
  'bldg_orc_hut',
  'bldg_elf_watchtower',
  'bldg_spartan_turret',
  'bldg_wiz_manawell',
];

const TARGET_BASE_FOOTPRINT = {
  castle_keep: [156, 172, 188, 204, 218],
  castle_forge: [150, 162, 174, 186, 198],
  castle_masons: [150, 162, 174, 186, 198],
  castle_warcollege: [150, 162, 174, 186, 198],
  castle_treasury: [150, 162, 174, 186, 198],
  castle_spire: [142, 154, 166, 178, 190],
  faction_hall: 172,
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

  // Clear enclosed interior pure-magenta pockets (e.g. under cranes, windows, arches, railings)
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
    if (buf[p + 3] > 0 && isMagentaStrict(buf[p], buf[p + 1], buf[p + 2])) {
      const cap = Math.min(255, buf[p + 1] + 8);
      buf[p] = Math.min(buf[p], cap);
      buf[p + 2] = Math.min(buf[p + 2], cap);
    }
  }
}

async function measureBuildingMetrics(webpPath) {
  const { data, info } = await sharp(webpPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;

  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`No opaque pixels found in ${path.basename(webpPath)}`);
  }

  const bboxWidth = maxX - minX + 1;
  const bboxHeight = maxY - minY + 1;
  const band25Top = Math.max(minY, maxY - Math.floor(bboxHeight * 0.25));
  const band40Top = Math.max(minY, maxY - Math.floor(bboxHeight * 0.40));

  let baseMinX = width;
  let baseMaxX = -1;
  let sumX = 0;
  let mass = 0;

  for (let y = band25Top; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 24) {
        if (x < baseMinX) baseMinX = x;
        if (x > baseMaxX) baseMaxX = x;
        sumX += x * a;
        mass += a;
      }
    }
  }

  const baseFootprintPx = baseMaxX >= baseMinX ? baseMaxX - baseMinX + 1 : bboxWidth;
  const centroidX = mass > 0 ? sumX / mass : (minX + maxX) / 2;
  const anchorNormX = Number((centroidX / width).toFixed(4));
  const anchorNormFootY = Number(((maxY + 1) / height).toFixed(4));

  // Isolate primary structural base in the lower 40% by taking the widest contiguous
  // opaque horizontal run per row (bridging <= 1px anti-aliased pinholes).
  const rowWidestRuns = [];
  let bestRunW = 0;

  for (let y = band40Top; y <= maxY; y++) {
    let rowBestW = 0;
    let rowBestMinX = -1;
    let rowBestMaxX = -1;
    let inRun = false;
    let curMinX = -1;
    let curMaxX = -1;

    for (let x = minX; x <= maxX; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 24) {
        if (!inRun) {
          inRun = true;
          curMinX = x;
        }
        curMaxX = x;
      } else if (inRun) {
        const nextOpaque = x + 1 <= maxX && data[(y * width + (x + 1)) * 4 + 3] > 24;
        if (!nextOpaque) {
          const runW = curMaxX - curMinX + 1;
          if (runW > rowBestW) {
            rowBestW = runW;
            rowBestMinX = curMinX;
            rowBestMaxX = curMaxX;
          }
          inRun = false;
        }
      }
    }
    if (inRun) {
      const runW = curMaxX - curMinX + 1;
      if (runW > rowBestW) {
        rowBestW = runW;
        rowBestMinX = curMinX;
        rowBestMaxX = curMaxX;
      }
    }

    if (rowBestW > 0) {
      rowWidestRuns.push({ y, minX: rowBestMinX, maxX: rowBestMaxX, runW: rowBestW });
      if (rowBestW > bestRunW) bestRunW = rowBestW;
    }
  }

  const nearWide = rowWidestRuns.filter((r) => r.runW >= bestRunW * 0.98);
  let wideMidX = centroidX;
  let wideY = (band40Top + maxY) / 2;
  if (nearWide.length > 0) {
    let sumMidX = 0;
    let sumY = 0;
    for (const r of nearWide) {
      sumMidX += (r.minX + r.maxX) / 2;
      sumY += r.y;
    }
    wideMidX = sumMidX / nearWide.length;
    wideY = sumY / nearWide.length;
  }

  const baseCenterNormX = Number((wideMidX / width).toFixed(4));
  const baseCenterNormY = Number((wideY / height).toFixed(4));

  return {
    width,
    height,
    bboxWidth,
    bboxHeight,
    baseFootprintPx,
    anchorNormX,
    anchorNormFootY,
    baseCenterNormX,
    baseCenterNormY,
  };
}

function getAllBuildingKeys() {
  const castleKeys = CASTLE_FAMILIES.flatMap((fam) =>
    [1, 2, 3, 4, 5].map((lv) => `castle_${fam}_lv${lv}`)
  );
  return [...castleKeys, ...FACTION_HALLS];
}

function getTargetBaseFootprint(key) {
  if (key.startsWith('bldg_')) return TARGET_BASE_FOOTPRINT.faction_hall;
  const m = key.match(/^(castle_[a-z]+)_lv([1-5])$/);
  if (!m) return 172;
  const arr = TARGET_BASE_FOOTPRINT[m[1]];
  return arr ? arr[Number(m[2]) - 1] : 172;
}

async function resolveSourcePath(key) {
  const candidates = [
    path.join(RAW_DIR, `${key}.png`),
    path.join(RAW_DIR, `${key}.jpg`),
    path.join(RAW_DIR, `${key}.jpeg`),
    path.join(RAW_DIR, `${key}.webp`),
  ];
  for (const c of candidates) {
    try {
      await fs.access(c);
      return c;
    } catch {
      // try next extension
    }
  }
  throw new Error(`Missing raw source sprite for ${key} under ${RAW_DIR}`);
}

async function processBuilding(key) {
  const srcPath = await resolveSourcePath(key);
  const outPath = path.join(OUT_DIR, `${key}.webp`);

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

  // Measure raw bottom-25% footprint width and lower-35% X-centroid
  const band25Top = Math.max(minY, maxY - Math.floor(fh * 0.25));
  let baseMinX = width;
  let baseMaxX = -1;
  for (let y = band25Top; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (buf[(y * width + x) * channels + 3] > 24) {
        if (x < baseMinX) baseMinX = x;
        if (x > baseMaxX) baseMaxX = x;
      }
    }
  }
  const rawBaseFootprintPx = baseMaxX >= baseMinX ? baseMaxX - baseMinX + 1 : fw;

  const lower35Top = Math.max(minY, maxY - Math.round(fh * 0.35));
  let sumX = 0;
  let cntX = 0;
  for (let y = lower35Top; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (buf[(y * width + x) * channels + 3] > 24) {
        sumX += x - minX;
        cntX++;
      }
    }
  }
  const localCentroidX = cntX > 0 ? sumX / cntX : fw / 2;

  const targetBase = getTargetBaseFootprint(key);
  const scale = Math.min(targetBase / Math.max(1, rawBaseFootprintPx), MAX_W / fw, MAX_H / fh);
  const rw = Math.max(1, Math.min(MAX_W, Math.round(fw * scale)));
  const rh = Math.max(1, Math.min(MAX_H, Math.round(fh * scale)));

  const left = Math.max(4, Math.min(CANVAS_SIZE - 4 - rw, Math.round(128 - localCentroidX * scale)));
  const top = Math.max(4, CANVAS_SIZE - BOTTOM_PAD - rh);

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
    .webp({ quality: 92, alphaQuality: 96 })
    .toFile(outPath);

  // Read back final .webp to catch any WebP lossy drift into strict magenta
  const outRaw = await sharp(outPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const outBuf = Buffer.from(outRaw.data);
  let postMagenta = 0;
  for (let i = 0; i < outRaw.info.width * outRaw.info.height; i++) {
    const p = i * 4;
    if (outBuf[p + 3] > 10 && isMagentaStrict(outBuf[p], outBuf[p + 1], outBuf[p + 2])) {
      postMagenta++;
    }
  }
  if (postMagenta > 0) {
    for (let i = 0; i < outRaw.info.width * outRaw.info.height; i++) {
      const p = i * 4;
      if (outBuf[p + 3] > 10 && isMagentaStrict(outBuf[p], outBuf[p + 1], outBuf[p + 2])) {
        const cap = Math.min(255, outBuf[p + 1] + 10);
        outBuf[p] = Math.min(outBuf[p], cap);
        outBuf[p + 2] = Math.min(outBuf[p + 2], cap);
        if (outBuf[p + 3] < 90) outBuf[p + 3] = 0;
      }
    }
    await sharp(outBuf, { raw: { width: CANVAS_SIZE, height: CANVAS_SIZE, channels: 4 } })
      .webp({ lossless: true })
      .toFile(outPath);
  }

  const stat = await fs.stat(outPath);
  const m = await measureBuildingMetrics(outPath);
  console.log(
    `${key.padEnd(24)} ${m.width}x${m.height}  bbox=${String(m.bboxWidth + 'x' + m.bboxHeight).padEnd(8)} ` +
      `base=${String(m.baseFootprintPx + 'px').padEnd(6)} target=${String(targetBase + 'px').padEnd(6)} ` +
      `anchor=(${m.anchorNormX}, ${m.anchorNormFootY})  ${(stat.size / 1024).toFixed(1)} KB`
  );
  return m;
}

async function auditAndWriteMetrics(keys) {
  const metrics = {};
  for (const key of keys) {
    const outPath = path.join(OUT_DIR, `${key}.webp`);
    const { data, info } = await sharp(outPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== 256 || info.height !== 256) {
      throw new Error(`${key}.webp expected 256x256, got ${info.width}x${info.height}`);
    }
    let opaque = 0;
    let magenta = 0;
    for (let i = 0; i < info.width * info.height; i++) {
      const p = i * 4;
      const a = data[p + 3];
      if (a > 20) opaque++;
      if (a > 10 && isMagentaStrict(data[p], data[p + 1], data[p + 2])) magenta++;
    }
    if (opaque < 40) throw new Error(`${key}.webp opaque pixel count too low (${opaque})`);
    if (magenta > 0) throw new Error(`${key}.webp still has ${magenta} strict-magenta pixels`);
    metrics[key] = await measureBuildingMetrics(outPath);
  }

  if (keys.length === 35) {
    for (const fam of CASTLE_FAMILIES) {
      let prev = 0;
      for (let lv = 1; lv <= 5; lv++) {
        const key = `castle_${fam}_lv${lv}`;
        const m = metrics[key];
        if (!m) throw new Error(`Missing metric for ${key}`);
        if (m.baseFootprintPx < 130) {
          throw new Error(`${key}.baseFootprintPx (${m.baseFootprintPx}px) < 130px`);
        }
        if (!(m.anchorNormX > 0.3 && m.anchorNormX < 0.7)) {
          throw new Error(`${key}.anchorNormX (${m.anchorNormX}) out of (0.3..0.7)`);
        }
        if (!(m.anchorNormFootY > 0.85 && m.anchorNormFootY <= 1.0)) {
          throw new Error(`${key}.anchorNormFootY (${m.anchorNormFootY}) out of (0.85..1.0)`);
        }
        if (!(m.baseCenterNormX > 0.3 && m.baseCenterNormX < 0.7)) {
          throw new Error(`${key}.baseCenterNormX (${m.baseCenterNormX}) out of (0.3..0.7)`);
        }
        if (!(m.baseCenterNormY > 0.7 && m.baseCenterNormY < 1.0)) {
          throw new Error(`${key}.baseCenterNormY (${m.baseCenterNormY}) out of (0.7..1.0)`);
        }
        if (lv > 1 && m.baseFootprintPx < prev - 4) {
          throw new Error(`${key}.baseFootprintPx (${m.baseFootprintPx}) shrank below lv${lv - 1} (${prev}) - 4`);
        }
        prev = m.baseFootprintPx;
      }
    }
    for (const key of FACTION_HALLS) {
      const m = metrics[key];
      if (!m || m.baseFootprintPx < 130) {
        throw new Error(`${key}.baseFootprintPx (${m?.baseFootprintPx}) < 130px`);
      }
      if (!(m.baseCenterNormX > 0.3 && m.baseCenterNormX < 0.7)) {
        throw new Error(`${key}.baseCenterNormX (${m.baseCenterNormX}) out of (0.3..0.7)`);
      }
      if (!(m.baseCenterNormY > 0.7 && m.baseCenterNormY < 1.0)) {
        throw new Error(`${key}.baseCenterNormY (${m.baseCenterNormY}) out of (0.7..1.0)`);
      }
    }
    await fs.writeFile(METRICS_PATH, JSON.stringify(metrics, null, 2) + '\n', 'utf8');
    console.log(`\nWrote ${path.relative(process.cwd(), METRICS_PATH)} (35 entries, 0 magenta leaks, all invariants PASS)`);
  }
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const args = process.argv.slice(2);
  const allKeys = getAllBuildingKeys();

  if (args.includes('--metrics-only')) {
    await auditAndWriteMetrics(allKeys);
    return;
  }

  if (args.length > 0) {
    for (const key of args) {
      await processBuilding(key);
    }
    await auditAndWriteMetrics(args);
    return;
  }

  for (const key of allKeys) {
    await processBuilding(key);
  }
  await auditAndWriteMetrics(allKeys);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
