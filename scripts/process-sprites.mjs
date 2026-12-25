import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const RAW_DIR = path.resolve('raw-sprites');
const OUT_DIR = path.resolve('public/sprites');

function isLargeSprite(baseName) {
  return (
    baseName === 'enemy_boss' ||
    baseName.startsWith('obj_') ||
    baseName.startsWith('castle_') ||
    baseName.startsWith('tower_') ||
    baseName.startsWith('wall_')
  );
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function isMagentaLike(r, g, b) {
  return r > 150 && b > 150 && g < Math.min(r, b) - 45;
}

/**
 * Corner-seeded BFS flood-fill background removal with 1-px soft edge feathering
 * and magenta spill suppression so interior colors stay untouched.
 */
async function processOne(fileName) {
  const baseName = path.basename(fileName, path.extname(fileName));
  const inputPath = path.join(RAW_DIR, fileName);
  const outputPath = path.join(OUT_DIR, `${baseName}.webp`);

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const buf = Buffer.from(data);

  // Sample average corner background color from the 4 corners
  const corners = [
    0,
    (width - 1) * channels,
    (height - 1) * width * channels,
    ((height - 1) * width + (width - 1)) * channels,
  ];
  const alreadyTransparent = corners.every((idx) => buf[idx + 3] < 20);
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const idx of corners) {
    bgR += buf[idx];
    bgG += buf[idx + 1];
    bgB += buf[idx + 2];
  }
  bgR = Math.round(bgR / 4);
  bgG = Math.round(bgG / 4);
  bgB = Math.round(bgB / 4);

  const visited = new Uint8Array(width * height);
  const removed = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  if (!alreadyTransparent) {
    const tryPush = (x, y) => {
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      const p = y * width + x;
      if (visited[p]) return;
      const i = p * channels;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const dist = colorDist(r, g, b, bgR, bgG, bgB);
      const magentaBg = isMagentaLike(bgR, bgG, bgB) && isMagentaLike(r, g, b);
      if (dist < 88 || (magentaBg && dist < 145)) {
        visited[p] = 1;
        removed[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      tryPush(x, 0);
      tryPush(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      tryPush(0, y);
      tryPush(width - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;
      tryPush(x - 1, y);
      tryPush(x + 1, y);
      tryPush(x, y - 1);
      tryPush(x, y + 1);
    }

    // Also clear enclosed interior pure-magenta holes (e.g. gaps between legs, arches, handles)
    for (let p = 0; p < width * height; p++) {
      if (removed[p]) continue;
      const i = p * channels;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      if (r > 165 && b > 165 && g < Math.min(r, b) - 52) {
        removed[p] = 1;
      }
    }

    // Zero out removed background pixels
    for (let p = 0; p < width * height; p++) {
      if (removed[p]) {
        buf[p * channels + 3] = 0;
      }
    }

    // Soft-feather + despill 2px boundary touching removed background
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        const p = y * width + x;
        if (removed[p]) continue;
        let minDistBg = 99;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (removed[(y + dy) * width + (x + dx)]) {
              minDistBg = Math.min(minDistBg, Math.abs(dx) + Math.abs(dy));
            }
          }
        }
        if (minDistBg > 3) continue;

        const i = p * channels;
        const r = buf[i];
        const g = buf[i + 1];
        const b = buf[i + 2];

        if (isMagentaLike(r, g, b)) {
          const dist = colorDist(r, g, b, bgR, bgG, bgB);
          if (minDistBg === 1 && dist < 165) {
            buf[i + 3] = Math.round(buf[i + 3] * 0.15);
          } else if (minDistBg <= 2 && dist < 185) {
            buf[i + 3] = Math.round(buf[i + 3] * 0.55);
          }
          // Suppress magenta spill into neutral/dark outline
          const cap = Math.min(255, g + 14);
          buf[i] = Math.min(r, cap);
          buf[i + 2] = Math.min(b, cap);
        }
      }
    }
  }

  // Find bounding box of opaque pixels
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = buf[(y * width + x) * channels + 3];
      if (a > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`Sprite ${fileName} became completely empty after cutout!`);
  }

  const pad = 4;
  const extractLeft = Math.max(0, minX - pad);
  const extractTop = Math.max(0, minY - pad);
  const extractWidth = Math.min(width - extractLeft, maxX - minX + 1 + pad * 2);
  const extractHeight = Math.min(height - extractTop, maxY - minY + 1 + pad * 2);

  const maxSize = isLargeSprite(baseName) ? 192 : 128;

  let pipeline = sharp(buf, { raw: { width, height, channels } })
    .extract({
      left: extractLeft,
      top: extractTop,
      width: extractWidth,
      height: extractHeight,
    })
    .resize(maxSize, maxSize, {
      fit: 'inside',
      withoutEnlargement: true,
    });

  if (baseName.startsWith('tower_') || baseName.startsWith('wall_')) {
    pipeline = pipeline.modulate({ saturation: 1.12, brightness: 1.04 });
  }

  await pipeline
    .webp({ quality: 88, alphaQuality: 95 })
    .toFile(outputPath);

  const stat = await fs.stat(outputPath);
  const transparentCount = removed.reduce((acc, v) => acc + v, 0);
  const bgPct = ((transparentCount / (width * height)) * 100).toFixed(1);
  console.log(
    `Processed ${baseName}.webp (${(stat.size / 1024).toFixed(1)} KB, bg removed: ${bgPct}%)`
  );
  return stat.size;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const filterArgs = process.argv.slice(2);
  const entries = await fs.readdir(RAW_DIR);
  const imgs = entries
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .filter((f) => filterArgs.length === 0 || filterArgs.includes(f))
    .sort();
  if (imgs.length === 0) {
    throw new Error(`No matching PNG/JPG files found in ${RAW_DIR}`);
  }
  let totalBytes = 0;
  for (const file of imgs) {
    totalBytes += await processOne(file);
  }
  console.log(
    `Done: ${imgs.length} sprites processed, total size ${(totalBytes / 1024).toFixed(1)} KB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
