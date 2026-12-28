import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SPRITES_DIR = path.resolve('public/sprites');
const BACKUP_DIR = path.resolve('raw-spritesheets/static/portrait_centers');
const RAW_STATIC_DIR = path.resolve('raw-spritesheets/static');
const TEMPLATE_DIR = path.resolve('raw-spritesheets/static/outpaint_templates');

const ARENAS = [
  'elven_greatwood',
  'spartan_sun_gorge',
  'orc_war_marsh',
  'wizard_ember_spire',
];
const WIDE_W = 2380;
const WIDE_H = 1340;
const CENTER_W = 840;
const CENTER_LEFT = Math.round((WIDE_W - CENTER_W) / 2); // 770

const CITADEL_CENTER_W = 695;
const CITADEL_CENTER_LEFT = 842; // 842..1537 inside 2380x1340

async function prepareArena(id) {
  const srcWebp = path.join(SPRITES_DIR, `bg_${id}.webp`);
  const backupPng = path.join(BACKUP_DIR, `bg_${id}.png`);
  const templatePng = path.join(TEMPLATE_DIR, `template_bg_${id}.png`);

  const meta = await sharp(srcWebp).metadata();
  if (meta.width !== CENTER_W || meta.height !== WIDE_H) {
    throw new Error(
      `Expected bg_${id}.webp to be ${CENTER_W}x${WIDE_H}, got ${meta.width}x${meta.height}. Refusing to overwrite backup.`
    );
  }

  // Back up crisp portrait center as lossless PNG
  await sharp(srcWebp).png().toFile(backupPng);

  // Create 2380x1340 white-winged template with exact 840x1340 portrait map centered
  const centerBuf = await sharp(backupPng).toBuffer();
  await sharp({
    create: {
      width: WIDE_W,
      height: WIDE_H,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: centerBuf, left: CENTER_LEFT, top: 0 }])
    .png()
    .toFile(templatePng);

  const outMeta = await sharp(templatePng).metadata();
  console.log(
    `Prepared ${id}: backup=${path.relative(process.cwd(), backupPng)}, template=${path.relative(
      process.cwd(),
      templatePng
    )} (${outMeta.width}x${outMeta.height}, center x=${CENTER_LEFT}..${CENTER_LEFT + CENTER_W})`
  );
}

async function prepareCitadel() {
  const rawPortraitCandidates = [
    path.join(RAW_STATIC_DIR, 'bg_citadel_hub_portrait.png'),
    path.join(BACKUP_DIR, 'bg_citadel_hub.png'),
  ];
  let portraitSrc = null;
  for (const p of rawPortraitCandidates) {
    try {
      await fs.access(p);
      portraitSrc = p;
      break;
    } catch {
      // try next
    }
  }
  if (!portraitSrc) {
    throw new Error(
      `Missing Citadel portrait source. Expected one of: ${rawPortraitCandidates.join(', ')}`
    );
  }

  const backupPng = path.join(BACKUP_DIR, 'bg_citadel_hub.png');
  const templatePng = path.join(TEMPLATE_DIR, 'template_bg_citadel_hub.png');

  // Normalize portrait center to exact 695x1340 (preserving 840:1620 aspect ratio)
  const centerBuf = await sharp(portraitSrc)
    .resize(CITADEL_CENTER_W, WIDE_H, { fit: 'fill' })
    .png()
    .toBuffer();

  await fs.writeFile(backupPng, centerBuf);

  await sharp({
    create: {
      width: WIDE_W,
      height: WIDE_H,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([{ input: centerBuf, left: CITADEL_CENTER_LEFT, top: 0 }])
    .png()
    .toFile(templatePng);

  const outMeta = await sharp(templatePng).metadata();
  console.log(
    `Prepared bg_citadel_hub: backup=${path.relative(process.cwd(), backupPng)} (${CITADEL_CENTER_W}x${WIDE_H}), template=${path.relative(
      process.cwd(),
      templatePng
    )} (${outMeta.width}x${outMeta.height}, center x=${CITADEL_CENTER_LEFT}..${CITADEL_CENTER_LEFT + CITADEL_CENTER_W})`
  );
}

async function main() {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  await fs.mkdir(TEMPLATE_DIR, { recursive: true });

  const args = process.argv.slice(2);
  if (args.length === 0) {
    for (const id of ARENAS) {
      await prepareArena(id);
    }
    return;
  }

  for (const arg of args) {
    if (arg === 'bg_citadel_hub' || arg === 'citadel_hub') {
      await prepareCitadel();
    } else if (ARENAS.includes(arg)) {
      await prepareArena(arg);
    } else {
      throw new Error(`Unknown target: ${arg}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
