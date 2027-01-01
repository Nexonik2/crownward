import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const RAW_DIR = path.resolve('raw-spritesheets/static');
const OUT_DIR = path.resolve('public/sprites');

function isMagentaLike(r, g, b) {
  return r > 145 && b > 145 && g < Math.min(r, b) - 42;
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Flood-fill edge-connected magenta background removal + gentle pink fringe despill
 * for wide static props like faction enemy gates.
 */
function chromaKeyMagenta(buf, width, height, channels) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  // Seed corners & border pixels that look magenta
  const push = (x, y) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const p = idx * channels;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (isMagentaLike(r, g, b) || colorDist(r, g, b, 255, 0, 255) < 115) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const p = idx * channels;
    buf[p] = 0;
    buf[p + 1] = 0;
    buf[p + 2] = 0;
    buf[p + 3] = 0;
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  // Also clear isolated interior pure-magenta holes (e.g., gaps between spikes/battlements)
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    if (buf[p + 3] === 0) continue;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (colorDist(r, g, b, 255, 0, 255) < 88 || (r > 185 && b > 185 && g < 70)) {
      buf[p] = 0;
      buf[p + 1] = 0;
      buf[p + 2] = 0;
      buf[p + 3] = 0;
    }
  }

  // Gentle edge despill against neighboring transparent pixels
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const p = idx * channels;
      if (buf[p + 3] === 0) continue;
      const touchesBg =
        buf[(idx - 1) * channels + 3] === 0 ||
        buf[(idx + 1) * channels + 3] === 0 ||
        buf[(idx - width) * channels + 3] === 0 ||
        buf[(idx + width) * channels + 3] === 0;
      if (!touchesBg) continue;
      const r = buf[p];
      const g = buf[p + 1];
      const b = buf[p + 2];
      if (r > g + 24 && b > g + 24) {
        const drop = Math.min(r - g, b - g) * 0.72;
        buf[p] = Math.max(0, Math.round(r - drop));
        buf[p + 2] = Math.max(0, Math.round(b - drop));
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

async function processIcon(srcPath, outPath) {
  await sharp(srcPath)
    .resize(256, 256, { fit: 'cover', position: 'centre' })
    .webp({ quality: 90 })
    .toFile(outPath);
  const stat = await fs.stat(outPath);
  console.log(`Processed icon ${path.basename(outPath)} (${(stat.size / 1024).toFixed(1)} KB, 256x256)`);
}

async function processGate(srcPath, outPath) {
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const buf = Buffer.from(data);

  chromaKeyMagenta(buf, width, height, channels);

  // Compute tight opaque bounding box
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
    throw new Error(`No opaque pixels found in ${path.basename(srcPath)}`);
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);

  await sharp(buf, { raw: { width, height, channels } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .resize({ width: 512, withoutEnlargement: true })
    .webp({ quality: 86, alphaQuality: 100, effort: 6 })
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  const meta = await sharp(outPath).metadata();
  console.log(
    `Processed gate ${path.basename(outPath)} (${(stat.size / 1024).toFixed(1)} KB, ${meta.width}x${meta.height})`
  );
}

async function processBackground(srcPath, outPath) {
  const srcMeta = await sharp(srcPath).metadata();
  const isWide = (srcMeta.width ?? 0) > (srcMeta.height ?? 0);
  const targetW = isWide ? 1600 : 840;
  const targetH = isWide ? 900 : 1340;
  await sharp(srcPath)
    .resize(targetW, targetH, { fit: 'fill' })
    .webp({ quality: isWide ? 84 : 86, effort: 6 })
    .toFile(outPath);
  const stat = await fs.stat(outPath);
  console.log(`Processed bg ${path.basename(outPath)} (${(stat.size / 1024).toFixed(1)} KB, ${targetW}x${targetH})`);
}

async function processBuilding(srcPath, outPath) {
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const buf = Buffer.from(data);

  chromaKeyMagenta(buf, width, height, channels);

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
    throw new Error(`No opaque pixels found in ${path.basename(srcPath)}`);
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);

  const resized = await sharp(buf, { raw: { width, height, channels } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .resize(256, 256, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cleanBuf = Buffer.from(resized.data);
  cleanPostResizeFringe(cleanBuf, resized.info.width, resized.info.height, resized.info.channels);

  const outKey = path.basename(outPath, '.webp');
  const webpOpts = outKey.startsWith('tower_turret_')
    ? { quality: 88, alphaQuality: 100, smartSubsample: true, effort: 6 }
    : { quality: 90, alphaQuality: 100 };

  await sharp(cleanBuf, {
    raw: { width: resized.info.width, height: resized.info.height, channels: resized.info.channels },
  })
    .webp(webpOpts)
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  console.log(`Processed building ${path.basename(outPath)} (${(stat.size / 1024).toFixed(1)} KB, 256x256)`);
}

const FIXTURE_PROP_DIMS = {
  prop_barricade_sylvan: [256, 160],
  prop_barricade_solar: [256, 160],
  prop_marsh_mire: [256, 192],
  prop_leyline_rune: [224, 224],
};

async function processProp(srcPath, outPath) {
  const key = path.basename(outPath, '.webp');
  const fixtureDims = FIXTURE_PROP_DIMS[key];
  const targetW = fixtureDims ? fixtureDims[0] : 128;
  const targetH = fixtureDims ? fixtureDims[1] : 128;

  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const buf = Buffer.from(data);

  chromaKeyMagenta(buf, width, height, channels);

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
    throw new Error(`No opaque pixels found in ${path.basename(srcPath)}`);
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);

  const resized = await sharp(buf, { raw: { width, height, channels } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .resize(targetW, targetH, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cleanBuf = Buffer.from(resized.data);
  cleanPostResizeFringe(cleanBuf, resized.info.width, resized.info.height, resized.info.channels);

  await sharp(cleanBuf, {
    raw: { width: resized.info.width, height: resized.info.height, channels: resized.info.channels },
  })
    .webp({ quality: fixtureDims ? 86 : 90, alphaQuality: 100, effort: 6 })
    .toFile(outPath);

  const stat = await fs.stat(outPath);
  console.log(`Processed prop ${path.basename(outPath)} (${(stat.size / 1024).toFixed(1)} KB, ${targetW}x${targetH})`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const args = process.argv.slice(2);
  let files;
  if (args.length > 0) {
    files = args;
  } else {
    files = (await fs.readdir(RAW_DIR)).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
  }

  for (const file of files) {
    const srcPath = path.isAbsolute(file)
      ? file
      : file.includes('/') || file.includes('\\')
        ? path.resolve(file)
        : path.join(RAW_DIR, file);
    const key = path.basename(file, path.extname(file));
    const outPath = path.join(OUT_DIR, `${key}.webp`);
    if (key.startsWith('gate_')) {
      await processGate(srcPath, outPath);
    } else if (key.startsWith('bg_')) {
      await processBackground(srcPath, outPath);
    } else if (key.startsWith('bldg_') || key.startsWith('enemy_tower_') || key.startsWith('tower_')) {
      await processBuilding(srcPath, outPath);
    } else if (key.startsWith('prop_')) {
      await processProp(srcPath, outPath);
    } else {
      await processIcon(srcPath, outPath);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
