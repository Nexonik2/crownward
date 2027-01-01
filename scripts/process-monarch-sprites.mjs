import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const RAW_DIR = path.resolve('raw-spritesheets/static');
const OUT_DIR = path.resolve('public/sprites');

const MONARCH_READY_KEYS = [
  'king_crossbow_ready',
  'king_longbow_ready',
  'king_warstaff_ready',
  'queen_crossbow_ready',
  'queen_longbow_ready',
  'queen_warstaff_ready',
];

const COMMANDER_READY_KEYS = [
  'cmd_aurelia_ready',
  'cmd_lyra_ready',
  'cmd_oakheart_ready',
  'cmd_leos_ready',
  'cmd_solon_ready',
  'cmd_grimgut_ready',
  'cmd_tinkerspark_ready',
  'cmd_ignis_ready',
  'cmd_vex_ready',
];

const CANVAS_SIZE = 256;
const TARGET_BODY_H = 200;
const MAX_W = 236;
const MAX_H = 232;
const FOOT_X = 128;
const FOOT_Y = 236;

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
  return colorDist(r, g, b, 255, 0, 255) < 88 || (r > 185 && b > 185 && g < 70);
}

/**
 * Corner/border-seeded BFS `#FF00FF` background removal + enclosed pure-magenta loop
 * clearing + 2px magenta fringe despill.
 */
function chromaKeyMagenta2px(buf, width, height, channels) {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryPush = (idx, strict) => {
    if (visited[idx]) return;
    const p = idx * channels;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    const match = strict
      ? isPureMagenta(r, g, b)
      : isMagentaLike(r, g, b) || colorDist(r, g, b, 255, 0, 255) < 115;
    if (match) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed all border pixels (including corners)
  for (let x = 0; x < width; x++) {
    tryPush(x, false);
    tryPush((height - 1) * width + x, false);
  }
  for (let y = 0; y < height; y++) {
    tryPush(y * width, false);
    tryPush(y * width + (width - 1), false);
  }

  const runBfs = () => {
    while (head < tail) {
      const idx = queue[head++];
      buf[idx * channels + 3] = 0;
      const x = idx % width;
      const y = (idx - x) / width;
      if (x > 0) tryPush(idx - 1, false);
      if (x < width - 1) tryPush(idx + 1, false);
      if (y > 0) tryPush(idx - width, false);
      if (y < height - 1) tryPush(idx + width, false);
    }
  };

  runBfs();

  // Clear enclosed pure-magenta loops (e.g. inside bowstrings/crossbow limbs/staff rings)
  // and let BFS clean their immediate anti-aliased fringe.
  for (let i = 0; i < total; i++) {
    if (visited[i] || buf[i * channels + 3] === 0) continue;
    const p = i * channels;
    if (isPureMagenta(buf[p], buf[p + 1], buf[p + 2])) {
      visited[i] = 1;
      queue[tail++] = i;
    }
  }

  runBfs();

  // 2px magenta fringe despill: compute 1px and 2px distance from transparent pixels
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
    if (d === 0) continue;
    const p = i * channels;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (r > g + 20 && b > g + 20) {
      const strength = d === 1 ? 0.85 : 0.55;
      const drop = Math.min(r - g, b - g) * strength;
      buf[p] = Math.max(0, Math.round(r - drop));
      buf[p + 2] = Math.max(0, Math.round(b - drop));
      if (d === 1 && isMagentaLike(r, g, b)) {
        buf[p + 3] = Math.round(buf[p + 3] * 0.4);
      }
    }
  }
}

function cleanPostResizeFringe(buf, width, height, channels) {
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    const a = buf[p + 3];
    if (a <= 12) {
      buf[p] = 0;
      buf[p + 1] = 0;
      buf[p + 2] = 0;
      buf[p + 3] = 0;
      continue;
    }
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (r > 70 && b > 70 && g < Math.min(r, b) - 14) {
      if (a <= 32 && r > 90 && b > 90 && g < Math.min(r, b) - 24) {
        buf[p] = 0;
        buf[p + 1] = 0;
        buf[p + 2] = 0;
        buf[p + 3] = 0;
      } else {
        const drop = Math.min(r - g, b - g) - 10;
        buf[p] = Math.max(0, Math.round(r - drop));
        buf[p + 2] = Math.max(0, Math.round(b - drop));
      }
    }
  }
  // 2px color-bleed into transparent pixels prevents YUV 4:2:0 smartSubsample chroma ringing
  for (let pass = 0; pass < 2; pass++) {
    const src = Buffer.from(buf);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = (y * width + x) * channels;
        if (src[p + 3] > 0 || (src[p] | src[p + 1] | src[p + 2])) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const np = (ny * width + nx) * channels;
            if (src[np + 3] > 0 || (src[np] | src[np + 1] | src[np + 2])) {
              sr += src[np];
              sg += src[np + 1];
              sb += src[np + 2];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          buf[p] = Math.round(sr / cnt);
          buf[p + 1] = Math.round(sg / cnt);
          buf[p + 2] = Math.round(sb / cnt);
        }
      }
    }
  }
}

async function processMonarchReadySprite(key) {
  const srcPath = path.join(RAW_DIR, `${key}.png`);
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

  // Lower-28% opaque foot X-centroid inside tight bbox
  const footStartY = maxY - Math.round(fh * 0.28);
  let footSumX = 0;
  let footCount = 0;
  for (let y = footStartY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (buf[(y * width + x) * channels + 3] > 24) {
        footSumX += x - minX;
        footCount++;
      }
    }
  }
  const footCentroidLocalX = footCount > 0 ? footSumX / footCount : fw / 2;

  // Scale by vertical body height (targetBodyH = 200), clamped to fit within [236 x 232]
  const scale = Math.min(TARGET_BODY_H / fh, MAX_W / fw, MAX_H / fh);
  const rw = Math.max(1, Math.round(fw * scale));
  const rh = Math.max(1, Math.round(fh * scale));

  const scaledFootX = footCentroidLocalX * scale;
  const left = Math.max(0, Math.min(CANVAS_SIZE - rw, Math.round(FOOT_X - scaledFootX)));
  const top = Math.max(0, FOOT_Y - rh);

  const croppedPng = await sharp(buf, { raw: { width, height, channels } })
    .extract({ left: minX, top: minY, width: fw, height: fh })
    .resize(rw, rh, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
    .png()
    .toBuffer();

  const composited = await sharp({
    create: {
      width: CANVAS_SIZE,
      height: CANVAS_SIZE,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: croppedPng, left, top }])
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cleanBuf = Buffer.from(composited.data);
  cleanPostResizeFringe(cleanBuf, composited.info.width, composited.info.height, composited.info.channels);

  await sharp(cleanBuf, {
    raw: { width: composited.info.width, height: composited.info.height, channels: composited.info.channels },
  })
    .webp({ quality: 88, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  console.log(
    `Processed ${key}.webp (${(stat.size / 1024).toFixed(1)} KB) — src=${fw}x${fh}, resized=${rw}x${rh}, pos=(${left},${top}), footX=${Math.round(left + scaledFootX)}, footY=${top + rh}`
  );
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const args = process.argv.slice(2);
  let keys;
  if (args.length === 0) {
    keys = MONARCH_READY_KEYS;
  } else {
    const resolved = [];
    for (const arg of args) {
      if (arg === '--commanders') {
        resolved.push(...COMMANDER_READY_KEYS);
      } else if (arg === '--monarchs') {
        resolved.push(...MONARCH_READY_KEYS);
      } else if (arg === '--all') {
        resolved.push(...MONARCH_READY_KEYS, ...COMMANDER_READY_KEYS);
      } else {
        resolved.push(path.basename(arg, path.extname(arg)));
      }
    }
    keys = [...new Set(resolved)];
  }
  for (const key of keys) {
    await processMonarchReadySprite(key);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
