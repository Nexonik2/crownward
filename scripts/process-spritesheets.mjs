import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const RAW_DIR = path.resolve('raw-spritesheets');
const OUT_DIR = path.resolve('public/sprites');

sharp.cache(false);

function isMagentaStrict(r, g, b) {
  return r > 100 && b > 100 && g < Math.min(r, b) - 35;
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

function detectSheetMeta(fileName) {
  const base = path.basename(fileName, path.extname(fileName));
  const m = base.match(/^(.*)_(walk|attack|skill)(\d+)_sheet$/i);
  if (m) {
    const unitPrefix = m[1];
    const action = m[2].toLowerCase();
    const frameCount = Math.max(2, Math.min(16, Number(m[3])));
    return {
      unitPrefix,
      action,
      frameCount,
      outName: `${unitPrefix}_${action}`,
      cellSize: action === 'attack' || action === 'skill' ? 192 : 128,
    };
  }
  const legacyFrames = base.match(/(\d+)frames?/i);
  const frameCount = legacyFrames ? Math.max(2, Math.min(16, Number(legacyFrames[1]))) : 6;
  const unitPrefix = base.replace(/_sheet$/i, '');
  return {
    unitPrefix,
    action: 'walk',
    frameCount,
    outName: `${unitPrefix}_walk`,
    cellSize: 128,
  };
}

/**
 * Reads the median opaque vertical frame height from the unit's existing `*_walk.webp`
 * so attack/skill sheets scale their recovery body height to match walk proportions.
 */
async function measureWalkMedianHeight(unitPrefix) {
  const walkPath = path.join(OUT_DIR, `${unitPrefix}_walk.webp`);
  try {
    await fs.access(walkPath);
  } catch {
    return 101;
  }

  try {
    const { data, info } = await sharp(walkPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = info;
    const cellW = Math.max(1, height);
    const frameCount = Math.max(1, Math.round(width / cellW));
    const heights = [];

    for (let f = 0; f < frameCount; f++) {
      let minY = height;
      let maxY = -1;
      const xStart = f * cellW;
      const xEnd = Math.min(width, (f + 1) * cellW);
      for (let y = 0; y < height; y++) {
        for (let x = xStart; x < xEnd; x++) {
          if (data[(y * width + x) * channels + 3] > 20) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY >= minY) {
        heights.push(maxY - minY + 1);
      }
    }

    if (heights.length === 0) return 101;
    heights.sort((a, b) => a - b);
    const mid = Math.floor(heights.length / 2);
    return heights.length % 2 === 1
      ? heights[mid]
      : Math.round((heights[mid - 1] + heights[mid]) / 2);
  } catch {
    return 101;
  }
}

/**
 * Labels 4-neighbor connected components of opaque pixels (alpha > 24),
 * selects the `frameCount` largest components sorted left-to-right as frame roots,
 * and attaches smaller nearby components (e.g. detached smear sparks) to the closest root.
 */
function extractFramesByConnectedComponents(buf, width, height, channels, frameCount) {
  const totalPixels = width * height;
  const compIds = new Int32Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  const components = [];
  let nextId = 1;

  for (let start = 0; start < totalPixels; start++) {
    if (compIds[start] !== 0) continue;
    if (buf[start * channels + 3] <= 24) continue;

    const id = nextId++;
    let head = 0;
    let tail = 0;
    compIds[start] = id;
    queue[tail++] = start;

    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    const sampleX = [];
    const sampleY = [];

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;
      if (area % 4 === 0) {
        sampleX.push(x);
        sampleY.push(y);
      }
      area++;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0) {
        const nb = p - 1;
        if (compIds[nb] === 0 && buf[nb * channels + 3] > 24) {
          compIds[nb] = id;
          queue[tail++] = nb;
        }
      }
      if (x < width - 1) {
        const nb = p + 1;
        if (compIds[nb] === 0 && buf[nb * channels + 3] > 24) {
          compIds[nb] = id;
          queue[tail++] = nb;
        }
      }
      if (y > 0) {
        const nb = p - width;
        if (compIds[nb] === 0 && buf[nb * channels + 3] > 24) {
          compIds[nb] = id;
          queue[tail++] = nb;
        }
      }
      if (y < height - 1) {
        const nb = p + width;
        if (compIds[nb] === 0 && buf[nb * channels + 3] > 24) {
          compIds[nb] = id;
          queue[tail++] = nb;
        }
      }
    }

    if (area >= 12) {
      components.push({
        id,
        area,
        minX,
        maxX,
        minY,
        maxY,
        cx: sumX / area,
        cy: sumY / area,
        sampleX,
        sampleY,
      });
    }
  }

  if (components.length < frameCount) {
    return null;
  }

  const byArea = [...components].sort((a, b) => b.area - a.area);
  const roots = byArea.slice(0, frameCount).sort((a, b) => a.cx - b.cx);
  const rootIds = new Set(roots.map((r) => r.id));

  const frameGroups = roots.map((root) => ({
    ids: new Set([root.id]),
    minX: root.minX,
    maxX: root.maxX,
    minY: root.minY,
    maxY: root.maxY,
    sparks: 0,
  }));

  for (const comp of components) {
    if (rootIds.has(comp.id)) continue;
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let r = 0; r < roots.length; r++) {
      const root = roots[r];
      const sx = root.sampleX;
      const sy = root.sampleY;
      for (let k = 0; k < sx.length; k++) {
        const dx = comp.cx - sx[k];
        const dy = comp.cy - sy[k];
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = r;
        }
      }
    }
    const group = frameGroups[bestIdx];
    group.ids.add(comp.id);
    if (comp.minX < group.minX) group.minX = comp.minX;
    if (comp.maxX > group.maxX) group.maxX = comp.maxX;
    if (comp.minY < group.minY) group.minY = comp.minY;
    if (comp.maxY > group.maxY) group.maxY = comp.maxY;
    group.sparks++;
  }

  // Expand boxes by 1px to preserve soft despilled fringe pixels belonging to nearby edge alpha
  const frames = frameGroups.map((group) => {
    const minX = Math.max(0, group.minX);
    const maxX = Math.min(width - 1, group.maxX);
    const minY = Math.max(0, group.minY);
    const maxY = Math.min(height - 1, group.maxY);
    const fw = Math.max(1, maxX - minX + 1);
    const fh = Math.max(1, maxY - minY + 1);
    const masked = Buffer.alloc(fw * fh * 4);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p = y * width + x;
        const cid = compIds[p];
        const srcIdx = p * channels;
        const dstIdx = ((y - minY) * fw + (x - minX)) * 4;

        if (group.ids.has(cid)) {
          masked[dstIdx] = buf[srcIdx];
          masked[dstIdx + 1] = buf[srcIdx + 1];
          masked[dstIdx + 2] = buf[srcIdx + 2];
          masked[dstIdx + 3] = buf[srcIdx + 3];
        } else if (cid === 0 && buf[srcIdx + 3] > 0) {
          // Keep low-alpha anti-aliased halo pixels adjacent to this frame's mask
          let touchesGroup = false;
          for (let dy = -1; dy <= 1 && !touchesGroup; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= height) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= width) continue;
              if (group.ids.has(compIds[ny * width + nx])) {
                touchesGroup = true;
                break;
              }
            }
          }
          if (touchesGroup) {
            masked[dstIdx] = buf[srcIdx];
            masked[dstIdx + 1] = buf[srcIdx + 1];
            masked[dstIdx + 2] = buf[srcIdx + 2];
            masked[dstIdx + 3] = buf[srcIdx + 3];
          }
        }
      }
    }

    return {
      minX,
      minY,
      maxX,
      maxY,
      fw,
      fh,
      sparks: group.sparks,
      masked,
    };
  });

  return { frames, totalComponents: components.length };
}

/**
 * Strips solid magenta chroma-key background (border flood-fill + interior holes + 2px despill),
 * slices N frames (X-projection for clean walk strips; 2D connected components for attack/skill
 * or overlapping strips), and normalizes proportions and foot anchors into uniform square cells.
 */
async function processSheet(inputFile) {
  const { unitPrefix, action, frameCount, outName, cellSize } = detectSheetMeta(inputFile);
  const isActionSheet = action === 'attack' || action === 'skill';
  const inputPath = path.join(RAW_DIR, inputFile);
  const outputPath = path.join(OUT_DIR, `${outName}.webp`);

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const buf = Buffer.from(data);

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

  if (!alreadyTransparent) {
    const visited = new Uint8Array(width * height);
    const removed = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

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

    for (let p = 0; p < width * height; p++) {
      if (removed[p]) {
        buf[p * channels + 3] = 0;
      }
    }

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
          const cap = Math.min(255, g + 14);
          buf[i] = Math.min(r, cap);
          buf[i + 2] = Math.min(b, cap);
        } else if (minDistBg <= 2 && r > 170 && b > 140 && g < Math.min(r, b) - 25) {
          // Softly neutralize faint pink/lavender fringe on pale smear borders without eating core pixels
          const targetB = Math.min(b, g + 10);
          buf[i + 2] = Math.round(b * 0.25 + targetB * 0.75);
          buf[i] = Math.min(r, Math.max(g + 16, r - Math.round((b - targetB) * 0.35)));
        }
      }
    }
  }

  // Final strict-magenta hygiene clamp across all remaining opaque pixels
  for (let p = 0; p < width * height; p++) {
    const i = p * channels;
    const a = buf[i + 3];
    if (a <= 10) continue;
    if (isMagentaStrict(buf[i], buf[i + 1], buf[i + 2])) {
      const cap = Math.min(255, buf[i + 1] + 10);
      buf[i] = Math.min(buf[i], cap);
      buf[i + 2] = Math.min(buf[i + 2], cap);
      if (a < 90) buf[i + 3] = 0;
    }
  }

  // Decide between X-projection (walk sheets when clean) and 2D connected components
  let usedMode = 'x-projection';
  let ccResult = null;
  let spans = null;

  if (!isActionSheet) {
    const colCounts = new Int32Array(width);
    for (let x = 0; x < width; x++) {
      let count = 0;
      for (let y = 0; y < height; y++) {
        if (buf[(y * width + x) * channels + 3] > 24) count++;
      }
      colCounts[x] = count;
    }

    const rawSpans = [];
    let inSpan = false;
    let spanStart = 0;
    for (let x = 0; x < width; x++) {
      if (colCounts[x] > 3) {
        if (!inSpan) {
          inSpan = true;
          spanStart = x;
        }
      } else if (inSpan) {
        inSpan = false;
        if (x - 1 - spanStart >= 18) {
          rawSpans.push({ x0: spanStart, x1: x - 1 });
        }
      }
    }
    if (inSpan && width - 1 - spanStart >= 18) {
      rawSpans.push({ x0: spanStart, x1: width - 1 });
    }

    while (rawSpans.length > frameCount) {
      let minGap = Infinity;
      let mergeIdx = 0;
      for (let i = 0; i < rawSpans.length - 1; i++) {
        const gap = rawSpans[i + 1].x0 - rawSpans[i].x1;
        if (gap < minGap) {
          minGap = gap;
          mergeIdx = i;
        }
      }
      rawSpans[mergeIdx].x1 = rawSpans[mergeIdx + 1].x1;
      rawSpans.splice(mergeIdx + 1, 1);
    }

    if (rawSpans.length === frameCount) {
      spans = rawSpans;
    }
  }

  if (isActionSheet || !spans) {
    ccResult = extractFramesByConnectedComponents(buf, width, height, channels, frameCount);
    if (ccResult) {
      usedMode = '2d-cc';
    } else if (!spans) {
      console.warn(
        `[warn] ${inputFile}: 2D connected components found fewer than ${frameCount} frames, falling back to equal slices`
      );
      usedMode = 'equal-slices';
      const qw = Math.floor(width / frameCount);
      spans = Array.from({ length: frameCount }, (_, idx) => ({
        x0: idx * qw,
        x1: idx === frameCount - 1 ? width - 1 : (idx + 1) * qw - 1,
      }));
    }
  }

  const composites = [];
  let uniformScale = 1;
  const frameLogs = [];

  if (usedMode === '2d-cc' && ccResult) {
    const { frames, totalComponents } = ccResult;
    const refH = frames[frameCount - 1].fh;
    const targetBodyH = isActionSheet ? await measureWalkMedianHeight(unitPrefix) : 102;
    let maxFh = 1;
    let maxFw = 1;

    const footAnchors = frames.map((frame) => {
      if (frame.fh > maxFh) maxFh = frame.fh;
      if (frame.fw > maxFw) maxFw = frame.fw;

      const footTopLocal = Math.max(0, frame.fh - Math.round(refH * 0.25));
      let sumX = 0;
      let count = 0;
      for (let ly = footTopLocal; ly < frame.fh; ly++) {
        for (let lx = 0; lx < frame.fw; lx++) {
          if (frame.masked[(ly * frame.fw + lx) * 4 + 3] > 24) {
            sumX += lx;
            count++;
          }
        }
      }
      return count > 0 ? sumX / count : frame.fw / 2;
    });

    if (isActionSheet) {
      uniformScale = targetBodyH / Math.max(1, refH);
      // Clamp scale so every frame fits comfortably with a 2px+ inner margin inside cellSize x cellSize
      const maxVertScale = (cellSize - 14) / Math.max(1, maxFh);
      const maxHorizScale = (cellSize - 6) / Math.max(1, maxFw);
      uniformScale = Math.min(uniformScale, maxVertScale, maxHorizScale);
      const halfPad = Math.floor(cellSize / 2) - 4;
      for (let f = 0; f < frameCount; f++) {
        const leftReach = footAnchors[f];
        const rightReach = frames[f].fw - footAnchors[f];
        if (leftReach > 0) uniformScale = Math.min(uniformScale, halfPad / leftReach);
        if (rightReach > 0) uniformScale = Math.min(uniformScale, halfPad / rightReach);
      }
    } else {
      uniformScale = Math.min(
        102 / maxFh,
        108 / maxFw,
        (cellSize - 14) / Math.max(1, maxFh),
        (cellSize - 6) / Math.max(1, maxFw)
      );
    }

    const baselineY = isActionSheet ? cellSize - 8 : cellSize - 6;

    for (let f = 0; f < frameCount; f++) {
      const frame = frames[f];
      const rw = Math.max(1, Math.min(cellSize - 4, Math.round(frame.fw * uniformScale)));
      const rh = Math.max(1, Math.min(cellSize - 4, Math.round(frame.fh * uniformScale)));

      const frameBuf = await sharp(frame.masked, {
        raw: { width: frame.fw, height: frame.fh, channels: 4 },
      })
        .resize(rw, rh, { fit: 'fill' })
        .png()
        .toBuffer();

      const rawLocalLeft = isActionSheet
        ? Math.round(cellSize / 2 - footAnchors[f] * uniformScale)
        : Math.round((cellSize - rw) / 2);
      const clampedLocalLeft = Math.max(2, Math.min(cellSize - 2 - rw, rawLocalLeft));
      const cellLeft = f * cellSize + clampedLocalLeft;
      const cellTop = Math.max(2, Math.min(cellSize - 2 - rh, baselineY - rh));

      composites.push({
        input: frameBuf,
        left: cellLeft,
        top: cellTop,
      });

      const scaledAnchorInCell = clampedLocalLeft + Math.round(footAnchors[f] * uniformScale);
      frameLogs.push(
        `  frame ${f}: raw=${frame.fw}x${frame.fh} scaled=${rw}x${rh} footAnchorInCell=${scaledAnchorInCell}px sparks=${frame.sparks}`
      );
    }

    console.log(
      `[2d-cc] ${inputFile}: ${totalComponents} components (>=12px), refH=${refH}px, targetBodyH=${targetBodyH}px`
    );
  } else {
    // Classic X-projection path for clean walk sheets
    const boxes = [];
    let maxFw = 1;
    let maxFh = 1;
    for (let f = 0; f < frameCount; f++) {
      const { x0, x1 } = spans[f];
      let minX = x1;
      let maxX = x0;
      let minY = height;
      let maxY = 0;
      for (let y = 0; y < height; y++) {
        for (let x = x0; x <= x1; x++) {
          if (buf[(y * width + x) * channels + 3] > 20) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const fw = Math.max(1, maxX - minX + 1);
      const fh = Math.max(1, maxY - minY + 1);
      boxes.push({ minX, minY, fw, fh });
      if (fw > maxFw) maxFw = fw;
      if (fh > maxFh) maxFh = fh;
    }

    uniformScale = Math.min(
      102 / maxFh,
      108 / maxFw,
      (cellSize - 6) / Math.max(1, maxFw),
      (cellSize - 10) / Math.max(1, maxFh)
    );
    const cleanSheetSharp = sharp(buf, { raw: { width, height, channels } });

    for (let f = 0; f < frameCount; f++) {
      const { minX, minY, fw, fh } = boxes[f];
      const rw = Math.max(1, Math.min(cellSize - 4, Math.round(fw * uniformScale)));
      const rh = Math.max(1, Math.min(cellSize - 4, Math.round(fh * uniformScale)));

      const frameBuf = await cleanSheetSharp
        .clone()
        .extract({ left: minX, top: minY, width: fw, height: fh })
        .resize(rw, rh, { fit: 'fill' })
        .png()
        .toBuffer();

      const localLeft = Math.max(2, Math.min(cellSize - 2 - rw, Math.round((cellSize - rw) / 2)));
      const cellLeft = f * cellSize + localLeft;
      const cellTop = Math.max(2, Math.min(cellSize - 2 - rh, cellSize - 6 - rh));

      composites.push({
        input: frameBuf,
        left: cellLeft,
        top: cellTop,
      });
    }
  }

  await sharp({
    create: {
      width: cellSize * frameCount,
      height: cellSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 90, alphaQuality: 96 })
    .toFile(outputPath);

  // Read back final .webp to catch any lossy compression drift into strict magenta
  const outRaw = await sharp(outputPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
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
    await sharp(outBuf, {
      raw: { width: outRaw.info.width, height: outRaw.info.height, channels: 4 },
    })
      .webp({ lossless: true })
      .toFile(outputPath);
  }

  const stat = await fs.stat(outputPath);
  console.log(
    `Processed spritesheet ${outName}.webp (${(stat.size / 1024).toFixed(1)} KB, mode=${usedMode}, ${frameCount} frames @ ${cellSize}x${cellSize}, uniformScale=${uniformScale.toFixed(3)})`
  );
  for (const line of frameLogs) console.log(line);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const filterArgs = process.argv.slice(2);
  const entries = await fs.readdir(RAW_DIR);
  const sheets = entries
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .filter((f) => filterArgs.length === 0 || filterArgs.includes(f))
    .sort();
  if (sheets.length === 0) {
    throw new Error(`No matching spritesheet files found in ${RAW_DIR}`);
  }
  for (const file of sheets) {
    await processSheet(file);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
