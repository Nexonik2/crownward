import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const WIDE_W = 2380;
const WIDE_H = 1340;
const CENTER_W = 840;
const CENTER_LEFT = Math.round((WIDE_W - CENTER_W) / 2); // 770
const CITADEL_CENTER_W = 695;
const CITADEL_CENTER_LEFT = 842; // 842..1537 inside 2380x1340
const FEATHER_PX = 36;

const BACKUP_DIR = path.resolve('raw-spritesheets/static/portrait_centers');
const RAW_STATIC_DIR = path.resolve('raw-spritesheets/static');
const OUT_DIR = path.resolve('public/sprites');

const ALL_ARENAS = [
  'elven_greatwood',
  'spartan_sun_gorge',
  'orc_war_marsh',
  'wizard_ember_spire',
];

const LEGACY_ARENA_ID_MAP = {
  elven_greatwood: 'timber_camp',
  spartan_sun_gorge: 'granite_quarry',
  orc_war_marsh: 'sunken_mint',
  wizard_ember_spire: 'crystal_spire',
};

async function resolveFirstExisting(paths) {
  for (const p of paths) {
    try {
      await fs.access(p);
      return p;
    } catch {
      // try next fallback
    }
  }
  return paths[0];
}

async function compositeFeatheredCenter(wideSrc, centerSrc, outWebp, centerW, centerLeft) {
  // Resize Nano Banana widescreen output to exact 2380x1340
  const wideBuf = await sharp(wideSrc)
    .resize(WIDE_W, WIDE_H, { fit: 'fill' })
    .ensureAlpha()
    .toBuffer();

  // Load crisp backed-up portrait center and apply 36px horizontal linear alpha feather on left & right edges
  const { data: cData, info: cInfo } = await sharp(centerSrc)
    .resize(centerW, WIDE_H, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const centerBuf = Buffer.from(cData);
  const { width, height, channels } = cInfo;
  for (let x = 0; x < width; x++) {
    let alphaScale = 1;
    if (x < FEATHER_PX) {
      alphaScale = x / FEATHER_PX;
    } else if (x >= width - FEATHER_PX) {
      alphaScale = (width - 1 - x) / FEATHER_PX;
    }
    if (alphaScale < 1) {
      const aVal = Math.round(255 * alphaScale);
      for (let y = 0; y < height; y++) {
        centerBuf[(y * width + x) * channels + 3] = aVal;
      }
    }
  }

  const featheredCenter = await sharp(centerBuf, {
    raw: { width, height, channels },
  })
    .png()
    .toBuffer();

  await sharp(wideBuf)
    .composite([{ input: featheredCenter, left: centerLeft, top: 0 }])
    .webp({ quality: 82 })
    .toFile(outWebp);

  const stat = await fs.stat(outWebp);
  const meta = await sharp(outWebp).metadata();
  console.log(
    `Processed widescreen ${path.basename(outWebp)} (${meta.width}x${meta.height}, ${(stat.size / 1024).toFixed(1)} KB, center=${centerW}x${WIDE_H} @ x=${centerLeft}, feather=${FEATHER_PX}px)`
  );
}

async function processArena(id) {
  const legacyId = LEGACY_ARENA_ID_MAP[id];
  const wideSrc = await resolveFirstExisting([
    path.join(RAW_STATIC_DIR, `bg_${id}_wide.png`),
    ...(legacyId ? [path.join(RAW_STATIC_DIR, `bg_${legacyId}_wide.png`)] : []),
  ]);
  const centerSrc = await resolveFirstExisting([
    path.join(BACKUP_DIR, `bg_${id}.png`),
    ...(legacyId ? [path.join(BACKUP_DIR, `bg_${legacyId}.png`)] : []),
  ]);
  const outWebp = path.join(OUT_DIR, `bg_${id}.webp`);
  await compositeFeatheredCenter(wideSrc, centerSrc, outWebp, CENTER_W, CENTER_LEFT);
}

async function processCitadel() {
  const wideSrc = await resolveFirstExisting([
    path.join(RAW_STATIC_DIR, 'bg_citadel_hub_wide.png'),
    path.join(RAW_STATIC_DIR, 'bg_citadel_hub_wide.jpg'),
  ]);
  const centerSrc = await resolveFirstExisting([
    path.join(BACKUP_DIR, 'bg_citadel_hub.png'),
    path.join(RAW_STATIC_DIR, 'bg_citadel_hub_portrait.png'),
  ]);
  const outWebp = path.join(OUT_DIR, 'bg_citadel_hub.webp');
  await compositeFeatheredCenter(wideSrc, centerSrc, outWebp, CITADEL_CENTER_W, CITADEL_CENTER_LEFT);
}

async function main() {
  const args = process.argv.slice(2);
  const list = args.length > 0 ? args : ALL_ARENAS;
  for (const id of list) {
    if (id === 'bg_citadel_hub' || id === 'citadel_hub') {
      await processCitadel();
    } else {
      await processArena(id);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
