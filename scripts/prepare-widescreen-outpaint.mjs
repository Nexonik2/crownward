import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SPRITES_DIR = path.resolve('public/sprites');
const BACKUP_DIR = path.resolve('raw-spritesheets/static/portrait_centers');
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

async function main() {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  await fs.mkdir(TEMPLATE_DIR, { recursive: true });

  for (const id of ARENAS) {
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
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
