import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

sharp.cache(false);

function isMagentaStrict(r, g, b) {
  return r > 100 && b > 100 && g < Math.min(r, b) - 35;
}

const OUT_DIR = path.resolve('public/sprites');
const SCRATCH_DIR = path.resolve(
  '/home/nejc/.gemini/antigravity/scratch/teamwork_tmp/bdb7d74e-bab6-4a6e-a199-6c17f959a6c4'
);

const SHEETS = [
  {
    src: 'raw-spritesheets/static/icon_sheet_core.png',
    cols: 4,
    rows: 4,
    outSize: 128,
    quality: 92,
    padRatio: 0.06,
    contactSheet: 'contact_icons_core.png',
    names: [
      'icon_coins',
      'icon_wood',
      'icon_stone',
      'icon_gems',
      'icon_trophy',
      'icon_mana',
      'icon_keep',
      'icon_gate',
      'icon_swords',
      'icon_shield',
      'icon_wave',
      'icon_boss',
      'icon_cards',
      'icon_map',
      'icon_scroll',
      'icon_crown',
    ],
  },
  {
    src: 'raw-spritesheets/static/icon_sheet_decrees.png',
    cols: 4,
    rows: 4,
    outSize: 128,
    quality: 92,
    padRatio: 0.06,
    contactSheet: 'contact_icons_decrees.png',
    names: [
      'icon_axe',
      'icon_leaf',
      'icon_sun',
      'icon_flame',
      'icon_bow',
      'icon_target',
      'icon_bomb',
      'icon_keg',
      'icon_spark',
      'icon_ice',
      'icon_bolt',
      'icon_blast',
      'icon_chest',
      'icon_feather',
      'icon_gauntlet',
      'icon_phoenix',
    ],
  },
  {
    src: 'raw-spritesheets/static/icon_sheet_extra.jpg',
    cols: 4,
    rows: 4,
    outSize: 128,
    quality: 92,
    padRatio: 0.06,
    contactSheet: 'contact_icons_extra.png',
    names: [
      'icon_spyglass',
      'icon_paw',
      'icon_heal_gold',
      'icon_heal_green',
      'icon_feast',
      'icon_hammer',
      'icon_dawn_cross',
      'icon_gear',
      'icon_hourglass',
      'icon_heart',
      'icon_flag',
      'icon_radius',
      'icon_lock',
      'icon_unlock',
      'icon_warning',
      'icon_pointer',
    ],
  },
  {
    src: 'raw-spritesheets/static/framing_props_nature.png',
    cols: 2,
    rows: 2,
    outSize: 192,
    quality: 90,
    padRatio: 0.04,
    contactSheet: 'contact_props_nature.png',
    names: [
      'prop_frame_pine',
      'prop_frame_shrub_rock',
      'prop_frame_ivy_ruin',
      'prop_frame_marsh_fern',
    ],
  },
  {
    src: 'raw-spritesheets/static/framing_props_stone.png',
    cols: 2,
    rows: 2,
    outSize: 192,
    quality: 90,
    padRatio: 0.04,
    contactSheet: 'contact_props_stone.png',
    names: [
      'prop_frame_quarry_cliff',
      'prop_frame_quarry_rubble',
      'prop_frame_crystal_outcrop',
      'prop_frame_crystal_rubble',
    ],
  },
];

function isMagentaLike(r, g, b) {
  return r > 140 && b > 140 && g < Math.min(r, b) - 36;
}

function isSoftPinkFringe(r, g, b) {
  return r > 84 && b > 84 && g < Math.min(r, b) - 14;
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function cleanPostResizeFringe(buf, width, height, channels) {
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    const a = buf[p + 3];
    if (a <= 10) {
      buf[p] = 0;
      buf[p + 1] = 0;
      buf[p + 2] = 0;
      buf[p + 3] = 0;
      continue;
    }
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (isSoftPinkFringe(r, g, b)) {
      if (a <= 96 && (isMagentaStrict(r, g, b) || (r > 155 && b > 130 && g < Math.min(r, b) - 22))) {
        buf[p] = 0;
        buf[p + 1] = 0;
        buf[p + 2] = 0;
        buf[p + 3] = 0;
      } else {
        const cap = Math.min(255, g + 10);
        buf[p] = Math.min(r, cap);
        buf[p + 2] = Math.min(b, cap);
      }
    }
  }
}

function chromaKeyMagenta(buf, width, height, channels) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const push = (x, y) => {
    const idx = y * width + x;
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
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    buf[idx * channels + 3] = 0;
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  // Clear interior pure-magenta & pale-pink holes (bow gaps, handle loops, chest lid gap, etc.)
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    if (buf[p + 3] === 0) continue;
    const r = buf[p];
    const g = buf[p + 1];
    const b = buf[p + 2];
    if (
      colorDist(r, g, b, 255, 0, 255) < 105 ||
      (r > 175 && b > 135 && g < Math.min(r, b) - 34)
    ) {
      buf[p + 3] = 0;
    }
  }

  // Edge despill (2 passes for softer dark-outline edges against magenta)
  for (let pass = 0; pass < 2; pass++) {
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
        if (isSoftPinkFringe(r, g, b)) {
          const strength = pass === 0 ? 0.88 : 0.65;
          const drop = Math.min(r - g, b - g) * strength;
          buf[p] = Math.max(0, Math.round(r - drop));
          buf[p + 2] = Math.max(0, Math.round(b - drop));
        }
      }
    }
  }

  // Final strict-magenta + soft-pink hygiene clamp across all remaining opaque pixels
  for (let i = 0; i < width * height; i++) {
    const p = i * channels;
    const a = buf[p + 3];
    if (a <= 10) continue;
    if (
      isMagentaStrict(buf[p], buf[p + 1], buf[p + 2]) ||
      isSoftPinkFringe(buf[p], buf[p + 1], buf[p + 2])
    ) {
      const cap = Math.min(255, buf[p + 1] + 10);
      buf[p] = Math.min(buf[p], cap);
      buf[p + 2] = Math.min(buf[p + 2], cap);
      if (a < 90) buf[p + 3] = 0;
    }
  }
}

/** Remove tiny disconnected opaque specks (< minSize px) inside a cell buffer. */
function dropSmallSpecks(buf, width, height, channels, minSize = 10) {
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    if (seen[i] || buf[i * channels + 3] <= 24) continue;
    let head = 0;
    let tail = 0;
    seen[i] = 1;
    queue[tail++] = i;
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;
      if (x > 0 && !seen[idx - 1] && buf[(idx - 1) * channels + 3] > 24) {
        seen[idx - 1] = 1;
        queue[tail++] = idx - 1;
      }
      if (x < width - 1 && !seen[idx + 1] && buf[(idx + 1) * channels + 3] > 24) {
        seen[idx + 1] = 1;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && !seen[idx - width] && buf[(idx - width) * channels + 3] > 24) {
        seen[idx - width] = 1;
        queue[tail++] = idx - width;
      }
      if (y < height - 1 && !seen[idx + width] && buf[(idx + width) * channels + 3] > 24) {
        seen[idx + width] = 1;
        queue[tail++] = idx + width;
      }
    }
    if (tail < minSize) {
      for (let k = 0; k < tail; k++) {
        buf[queue[k] * channels + 3] = 0;
      }
    }
  }
}

async function processSheet(sheet, onlyFilter) {
  const srcPath = path.resolve(sheet.src);
  if (onlyFilter && !onlyFilter.includes(path.basename(srcPath)) && !onlyFilter.includes(sheet.contactSheet)) {
    return;
  }

  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const fullBuf = Buffer.from(data);

  // Chroma-key whole sheet first so seams/edges flood cleanly from borders
  chromaKeyMagenta(fullBuf, width, height, channels);

  const cellW = Math.floor(width / sheet.cols);
  const cellH = Math.floor(height / sheet.rows);
  const contactComposites = [];
  const tileSize = sheet.outSize <= 128 ? 96 : 192;
  const contactGap = 16;
  const contactW = sheet.cols * tileSize + (sheet.cols + 1) * contactGap;
  const contactH = sheet.rows * tileSize + (sheet.rows + 1) * contactGap;

  console.log(`\n=== ${sheet.src} (${width}x${height}, ${sheet.cols}x${sheet.rows}, cell ${cellW}x${cellH}) ===`);

  for (let r = 0; r < sheet.rows; r++) {
    for (let c = 0; c < sheet.cols; c++) {
      const idx = r * sheet.cols + c;
      const name = sheet.names[idx];
      const left = c * cellW;
      const top = r * cellH;
      const cw = c === sheet.cols - 1 ? width - left : cellW;
      const ch = r === sheet.rows - 1 ? height - top : cellH;

      // Copy cell raw buffer
      const cellBuf = Buffer.alloc(cw * ch * channels);
      for (let y = 0; y < ch; y++) {
        const srcOff = ((top + y) * width + left) * channels;
        fullBuf.copy(cellBuf, y * cw * channels, srcOff, srcOff + cw * channels);
      }

      // Drop tiny stray specks (<16px for props, <10px for icons)
      dropSmallSpecks(cellBuf, cw, ch, channels, sheet.outSize >= 128 ? 20 : 12);

      // Compute tight opaque bounding box and border-touch warnings
      let minX = cw;
      let minY = ch;
      let maxX = -1;
      let maxY = -1;
      let opaqueCount = 0;
      let touchesBorder = false;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          if (cellBuf[(y * cw + x) * channels + 3] > 24) {
            opaqueCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            if (x === 0 || x === cw - 1 || y === 0 || y === ch - 1) {
              touchesBorder = true;
            }
          }
        }
      }

      if (maxX < minX || maxY < minY) {
        console.warn(`  [WARN] ${name}: EMPTY CELL!`);
        continue;
      }

      const coverage = ((opaqueCount / (cw * ch)) * 100).toFixed(1);
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const innerSize = Math.max(8, Math.round(sheet.outSize * (1 - sheet.padRatio * 2)));

      const trimmedBuf = await sharp(cellBuf, { raw: { width: cw, height: ch, channels } })
        .extract({ left: minX, top: minY, width: bw, height: bh })
        .resize(innerSize, innerSize, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();

      const outPath = path.join(OUT_DIR, `${name}.webp`);
      const compositedRaw = await sharp({
        create: {
          width: sheet.outSize,
          height: sheet.outSize,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite([{ input: trimmedBuf, gravity: 'centre' }])
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      const cleanBuf = Buffer.from(compositedRaw.data);
      cleanPostResizeFringe(
        cleanBuf,
        compositedRaw.info.width,
        compositedRaw.info.height,
        compositedRaw.info.channels
      );

      await sharp(cleanBuf, {
        raw: {
          width: compositedRaw.info.width,
          height: compositedRaw.info.height,
          channels: compositedRaw.info.channels,
        },
      })
        .webp({ quality: sheet.quality, alphaQuality: 100, smartSubsample: true, effort: 6 })
        .toFile(outPath);

      // Post-WebP strict-magenta & soft-pink check + lossy VP8X re-encode if chroma subsampling drifted
      for (let fixPass = 0; fixPass < 2; fixPass++) {
        const outRaw = await sharp(outPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const outBuf = Buffer.from(outRaw.data);
        let postFringe = 0;
        for (let i = 0; i < outRaw.info.width * outRaw.info.height; i++) {
          const p = i * 4;
          if (
            outBuf[p + 3] > 10 &&
            (isMagentaStrict(outBuf[p], outBuf[p + 1], outBuf[p + 2]) ||
              isSoftPinkFringe(outBuf[p], outBuf[p + 1], outBuf[p + 2]))
          ) {
            postFringe++;
          }
        }
        if (postFringe === 0) break;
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
          if (
            a > 10 &&
            (isMagentaStrict(r, g, b) ||
              isSoftPinkFringe(r, g, b) ||
              (r > 70 && b > 60 && g < Math.min(r, b) - 8))
          ) {
            const capB = Math.max(0, Math.min(64, g - 16));
            outBuf[p + 2] = Math.min(b, capB);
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
        await sharp(outBuf, {
          raw: { width: outRaw.info.width, height: outRaw.info.height, channels: 4 },
        })
          .webp({ quality: 96, alphaQuality: 100, smartSubsample: false, effort: 6 })
          .toFile(outPath);
      }

      const stat = await fs.stat(outPath);
      const flags = [];
      if (Number(coverage) < 5) flags.push('LOW_COV');
      if (touchesBorder) flags.push('TOUCHES_CELL_BORDER');
      console.log(
        `  ${name.padEnd(28)} ${sheet.outSize}x${sheet.outSize}  ${(stat.size / 1024).toFixed(1).padStart(5)} KB  cov=${coverage.padStart(4)}%  bbox=${bw}x${bh}${flags.length ? '  [WARN: ' + flags.join(', ') + ']' : ''}`
      );

      // Prepare contact sheet tile
      const tileBuf = await sharp(outPath)
        .resize(tileSize - 8, tileSize - 8, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .toBuffer();
      const tx = contactGap + c * (tileSize + contactGap) + 4;
      const ty = contactGap + r * (tileSize + contactGap) + 4;
      contactComposites.push({ input: tileBuf, left: tx, top: ty });
    }
  }

  // Write dark-background contact sheet for visual QA
  await fs.mkdir(SCRATCH_DIR, { recursive: true });
  const bgSvgCells = [];
  for (let r = 0; r < sheet.rows; r++) {
    for (let c = 0; c < sheet.cols; c++) {
      const idx = r * sheet.cols + c;
      const x = contactGap + c * (tileSize + contactGap);
      const y = contactGap + r * (tileSize + contactGap);
      const label = sheet.names[idx].replace(/^icon_|^prop_frame_/, '');
      bgSvgCells.push(
        `<rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="10" fill="#231d1b" stroke="#5a4938" stroke-width="1.5"/>` +
          `<text x="${x + tileSize / 2}" y="${y + tileSize + 12}" font-family="sans-serif" font-size="10" fill="#e6d6b5" text-anchor="middle">${label}</text>`
      );
    }
  }
  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${contactW}" height="${contactH + 10}">${
    `<rect width="${contactW}" height="${contactH + 10}" fill="#141115"/>`
  }${bgSvgCells.join('')}</svg>`;

  const contactPath = path.join(SCRATCH_DIR, sheet.contactSheet);
  await sharp(Buffer.from(bgSvg))
    .composite(contactComposites)
    .png()
    .toFile(contactPath);
  console.log(`  Contact sheet: ${contactPath}`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const args = process.argv.slice(2);
  const only = args.length > 0 ? args : null;
  for (const sheet of SHEETS) {
    await processSheet(sheet, only);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
