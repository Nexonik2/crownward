import { getEffectiveFrameTransform } from './spriteOffsets';
import { spriteRegistry } from './sprites';

export interface Point2D {
  x: number;
  y: number;
}

export interface WalkAnimConfig {
  frameCount: number;
  pixelsPerCycle: number;
  bouncePx: number;
  swayRad: number;
  squashAmp: number;
  idleFrameIndex: number;
}

export const DEFAULT_VILLAGER_WALK_ANIM: WalkAnimConfig = {
  frameCount: 6,
  pixelsPerCycle: 56,
  bouncePx: 4.2,
  swayRad: 0.08,
  squashAmp: 0.09,
  idleFrameIndex: 1,
};

export const MONARCH_WALK_ANIM: WalkAnimConfig = {
  frameCount: 6,
  pixelsPerCycle: 72,
  bouncePx: 4.6,
  swayRad: 0.075,
  squashAmp: 0.085,
  idleFrameIndex: 1,
};

export const SOLDIER_WALK_ANIM: WalkAnimConfig = {
  frameCount: 6,
  pixelsPerCycle: 44,
  bouncePx: 4.3,
  swayRad: 0.082,
  squashAmp: 0.092,
  idleFrameIndex: 1,
};

export const ENEMY_WALK_ANIM: WalkAnimConfig = {
  frameCount: 6,
  pixelsPerCycle: 46,
  bouncePx: 4.5,
  swayRad: 0.088,
  squashAmp: 0.096,
  idleFrameIndex: 1,
};

export const BOSS_WALK_ANIM: WalkAnimConfig = {
  frameCount: 6,
  pixelsPerCycle: 62,
  bouncePx: 5.4,
  swayRad: 0.076,
  squashAmp: 0.105,
  idleFrameIndex: 1,
};

export const MIN_WALK_CYCLES_PER_SEC = 1.55;
export const MIN_BOSS_WALK_CYCLES_PER_SEC = 1.2;

export interface WalkAnimState {
  phase: number; // 0..1 continuous cycle
  isMoving?: boolean;
}

export interface SpriteTintOverlay {
  color: string;
  alpha: number;
  composite?: GlobalCompositeOperation;
}

export interface DrawWalkSpriteOptions {
  overlayTint?: SpriteTintOverlay;
  shadowScale?: number;
  isMoving?: boolean;
  spriteKey?: string;
  forcedFrameIdx?: number;
  disableSecondaryMotion?: boolean;
  teamOutline?: 'player' | 'enemy';
  elapsed?: number;
  animSeed?: number;
}

export interface OutlinedSheetEntry {
  canvas: HTMLCanvasElement;
  cellW: number;
  cellH: number;
  pad: number;
  srcW: number;
  srcH: number;
}

const OUTLINE_PAD = 8;
const MAX_TINT_CACHE_ENTRIES = 128;
const MAX_OUTLINED_CACHE_ENTRIES = 128;
const outlinedSheetCache = new Map<string, OutlinedSheetEntry>();
const tintSheetCache = new Map<string, HTMLCanvasElement>();
let scratchInkCanvas: HTMLCanvasElement | null = null;
let scratchRimCanvas: HTMLCanvasElement | null = null;
let scratchHighlightCanvas: HTMLCanvasElement | null = null;
let groundShadowStamp: HTMLCanvasElement | null = null;
const teamRingStampCache = new Map<string, HTMLCanvasElement>();
const shieldBubbleStampCache = new Map<'crownward' | 'frost', HTMLCanvasElement>();

export function getGroundShadowStamp(): HTMLCanvasElement | null {
  if (groundShadowStamp) return groundShadowStamp;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const sCtx = canvas.getContext('2d');
  if (!sCtx) return null;
  sCtx.fillStyle = 'rgba(26, 18, 12, 0.28)';
  sCtx.beginPath();
  sCtx.ellipse(32, 16, 26, 11, 0, 0, Math.PI * 2);
  sCtx.fill();
  groundShadowStamp = canvas;
  return groundShadowStamp;
}

export function getTeamRingStamp(
  team: 'player' | 'enemy',
  isBoss?: boolean,
  isPhalanx?: boolean
): HTMLCanvasElement | null {
  const key = `${team}:${isBoss ? 'boss' : 'std'}:${isPhalanx ? 'phalanx' : 'norm'}`;
  const cached = teamRingStampCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const rCtx = canvas.getContext('2d');
  if (!rCtx) return null;
  rCtx.strokeStyle = isPhalanx
    ? 'rgba(255, 213, 79, 0.85)'
    : team === 'player'
    ? 'rgba(74, 168, 255, 0.9)'
    : 'rgba(255, 90, 82, 0.85)';
  rCtx.lineWidth = isBoss ? 4.5 : 3.2;
  rCtx.beginPath();
  rCtx.ellipse(32, 16, 26, 11, 0, 0, Math.PI * 2);
  rCtx.stroke();
  teamRingStampCache.set(key, canvas);
  return canvas;
}

export function getShieldBubbleStamp(
  variant: 'crownward' | 'frost'
): HTMLCanvasElement | null {
  const cached = shieldBubbleStampCache.get(variant);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const bCtx = canvas.getContext('2d');
  if (!bCtx) return null;
  bCtx.fillStyle =
    variant === 'frost' ? 'rgba(155, 232, 255, 0.14)' : 'rgba(255, 224, 130, 0.14)';
  bCtx.strokeStyle = variant === 'frost' ? '#9be8ff' : '#ffe082';
  bCtx.lineWidth = 3.4;
  bCtx.beginPath();
  bCtx.arc(48, 48, 40, 0, Math.PI * 2);
  bCtx.fill();
  bCtx.stroke();

  bCtx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  bCtx.lineWidth = 3.2;
  bCtx.lineCap = 'round';
  bCtx.beginPath();
  bCtx.arc(48, 48, 29, Math.PI * 1.08, Math.PI * 1.48);
  bCtx.stroke();

  shieldBubbleStampCache.set(variant, canvas);
  return canvas;
}

export function clearTintedSheetCache(): void {
  tintSheetCache.clear();
}

function getSolidTintedSheet(
  sheet: HTMLImageElement,
  spriteKey: string,
  color: string
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !sheet.complete || sheet.width <= 0 || sheet.height <= 0) {
    return null;
  }
  const cacheKey = `sheet:${spriteKey}:${sheet.width}x${sheet.height}:${color}`;
  const existing = tintSheetCache.get(cacheKey);
  if (existing) return existing;

  if (tintSheetCache.size >= MAX_TINT_CACHE_ENTRIES) {
    const oldestKey = tintSheetCache.keys().next().value;
    if (oldestKey !== undefined) tintSheetCache.delete(oldestKey);
  }

  const canvas = document.createElement('canvas');
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const tctx = canvas.getContext('2d');
  if (!tctx) return null;

  tctx.globalCompositeOperation = 'source-over';
  tctx.drawImage(sheet, 0, 0, sheet.width, sheet.height);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = color;
  tctx.fillRect(0, 0, canvas.width, canvas.height);
  tctx.globalCompositeOperation = 'source-over';

  tintSheetCache.set(cacheKey, canvas);
  return canvas;
}

export function drawCompositeFlashMask(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  color = '#ffffff',
  alpha = 0.55,
  composite: GlobalCompositeOperation = 'lighter',
  cacheKey?: string
): void {
  if (
    alpha <= 0 ||
    typeof document === 'undefined' ||
    !img.complete ||
    img.width <= 0 ||
    img.height <= 0
  ) {
    return;
  }

  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const mw = Math.max(1, Math.round(img.width * scale));
  const mh = Math.max(1, Math.round(img.height * scale));
  const key = `static:${cacheKey ?? img.src}:${mw}x${mh}:${color}`;
  let mask = tintSheetCache.get(key);
  if (!mask) {
    if (tintSheetCache.size >= MAX_TINT_CACHE_ENTRIES) {
      const oldestKey = tintSheetCache.keys().next().value;
      if (oldestKey !== undefined) tintSheetCache.delete(oldestKey);
    }
    mask = document.createElement('canvas');
    mask.width = mw;
    mask.height = mh;
    const mctx = mask.getContext('2d');
    if (!mctx) return;
    mctx.globalCompositeOperation = 'source-over';
    mctx.drawImage(img, 0, 0, mw, mh);
    mctx.globalCompositeOperation = 'source-in';
    mctx.fillStyle = color;
    mctx.fillRect(0, 0, mw, mh);
    mctx.globalCompositeOperation = 'source-over';
    tintSheetCache.set(key, mask);
  }

  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));
  ctx.globalCompositeOperation = composite;
  ctx.drawImage(mask, 0, 0, mask.width, mask.height, dx, dy, dw, dh);
  ctx.restore();
}

function ensureScratchCanvas(existing: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const canvas = existing ?? document.createElement('canvas');
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return canvas;
}

function bakeSolidMask(
  target: HTMLCanvasElement,
  sheet: HTMLImageElement,
  srcX: number,
  srcW: number,
  srcH: number,
  color: string
): void {
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(sheet, srcX, 0, srcW, srcH, 0, 0, srcW, srcH);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.globalCompositeOperation = 'source-over';
}

function getOutlinedSpriteSheet(
  sheet: HTMLImageElement,
  spriteKey: string,
  frameCount: number,
  team: 'player' | 'enemy'
): OutlinedSheetEntry | null {
  if (typeof document === 'undefined' || !sheet.complete || sheet.width <= 0 || sheet.height <= 0) {
    return null;
  }
  const cacheKey = `${spriteKey}:${frameCount}:${team}`;
  const existing = outlinedSheetCache.get(cacheKey);
  if (existing && existing.srcW === sheet.width && existing.srcH === sheet.height) {
    outlinedSheetCache.delete(cacheKey);
    outlinedSheetCache.set(cacheKey, existing);
    return existing;
  }

  const srcCellW = sheet.width / frameCount;
  const srcCellH = sheet.height;
  const maskW = Math.max(1, Math.ceil(srcCellW));
  const maskH = Math.max(1, Math.ceil(srcCellH));
  const outCellW = maskW + OUTLINE_PAD * 2;
  const outCellH = maskH + OUTLINE_PAD * 2;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outCellW * frameCount;
  outCanvas.height = outCellH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  scratchInkCanvas = ensureScratchCanvas(scratchInkCanvas, maskW, maskH);
  scratchRimCanvas = ensureScratchCanvas(scratchRimCanvas, maskW, maskH);
  scratchHighlightCanvas = ensureScratchCanvas(scratchHighlightCanvas, maskW, maskH);
  const hCtx = scratchHighlightCanvas.getContext('2d');

  const rimColor = team === 'player' ? '#4fc3ff' : '#ff5252';
  const inkColor = '#1a110e';
  const rimR = 5.5;
  const inkR = 3.5;

  for (let f = 0; f < frameCount; f++) {
    const srcX = f * srcCellW;
    const dstX = f * outCellW + OUTLINE_PAD;
    const dstY = OUTLINE_PAD;

    bakeSolidMask(scratchRimCanvas, sheet, srcX, srcCellW, srcCellH, rimColor);
    bakeSolidMask(scratchInkCanvas, sheet, srcX, srcCellW, srcCellH, inkColor);

    // Subtle team-tinted outer rim
    outCtx.globalAlpha = 0.55;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      outCtx.drawImage(
        scratchRimCanvas,
        0,
        0,
        srcCellW,
        srcCellH,
        dstX + Math.cos(ang) * rimR,
        dstY + Math.sin(ang) * rimR,
        srcCellW,
        srcCellH
      );
    }

    // Crisp dark-ink outline
    outCtx.globalAlpha = 0.92;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      outCtx.drawImage(
        scratchInkCanvas,
        0,
        0,
        srcCellW,
        srcCellH,
        dstX + Math.cos(ang) * inkR,
        dstY + Math.sin(ang) * inkR,
        srcCellW,
        srcCellH
      );
    }

    // Crisp original sprite on top
    outCtx.globalAlpha = 1.0;
    outCtx.drawImage(sheet, srcX, 0, srcCellW, srcCellH, dstX, dstY, srcCellW, srcCellH);

    // Baked top-left directional daylight rim reflection
    if (hCtx) {
      hCtx.globalCompositeOperation = 'source-over';
      hCtx.clearRect(0, 0, maskW, maskH);
      hCtx.drawImage(sheet, srcX, 0, srcCellW, srcCellH, 0, 0, srcCellW, srcCellH);
      hCtx.globalCompositeOperation = 'source-atop';
      const grad = hCtx.createLinearGradient(0, 0, srcCellW * 0.65, srcCellH * 0.65);
      grad.addColorStop(0, 'rgba(255, 246, 212, 0.32)');
      grad.addColorStop(1, 'rgba(255, 246, 212, 0)');
      hCtx.fillStyle = grad;
      hCtx.fillRect(0, 0, maskW, maskH);
      hCtx.globalCompositeOperation = 'destination-out';
      hCtx.drawImage(sheet, srcX, 0, srcCellW, srcCellH, 2.5, 2.5, srcCellW, srcCellH);
      hCtx.globalCompositeOperation = 'source-over';

      outCtx.globalAlpha = 0.28;
      outCtx.drawImage(
        scratchHighlightCanvas,
        0,
        0,
        srcCellW,
        srcCellH,
        dstX,
        dstY,
        srcCellW,
        srcCellH
      );
      outCtx.globalAlpha = 1.0;
    }
  }

  const entry: OutlinedSheetEntry = {
    canvas: outCanvas,
    cellW: outCellW,
    cellH: outCellH,
    pad: OUTLINE_PAD,
    srcW: sheet.width,
    srcH: sheet.height,
  };
  if (!outlinedSheetCache.has(cacheKey) && outlinedSheetCache.size >= MAX_OUTLINED_CACHE_ENTRIES) {
    const oldestKey = outlinedSheetCache.keys().next().value;
    if (oldestKey !== undefined) outlinedSheetCache.delete(oldestKey);
  }
  outlinedSheetCache.set(cacheKey, entry);
  return entry;
}

export interface StaticOutlineOptions {
  rimRadius?: number;
  inkRadius?: number;
  rimAlpha?: number;
  inkAlpha?: number;
  highlightAlpha?: number;
}

export function getOutlinedStaticSprite(
  img: HTMLImageElement,
  cacheKey: string,
  rimColor = '#ffd54f',
  opts?: StaticOutlineOptions
): OutlinedSheetEntry | null {
  if (typeof document === 'undefined' || !img.complete || img.width <= 0 || img.height <= 0) {
    return null;
  }
  const rimR = opts?.rimRadius ?? 5.5;
  const inkR = opts?.inkRadius ?? 3.5;
  const rimAlpha = opts?.rimAlpha ?? 0.55;
  const inkAlpha = opts?.inkAlpha ?? 0.92;
  const highlightAlpha = opts?.highlightAlpha ?? 0.28;
  const fullKey = opts
    ? `static:${cacheKey}:${rimColor}:${rimR}:${inkR}:${rimAlpha}:${inkAlpha}:${highlightAlpha}`
    : `static:${cacheKey}:${rimColor}`;
  const existing = outlinedSheetCache.get(fullKey);
  if (existing && existing.srcW === img.width && existing.srcH === img.height) {
    outlinedSheetCache.delete(fullKey);
    outlinedSheetCache.set(fullKey, existing);
    return existing;
  }

  const srcW = img.width;
  const srcH = img.height;
  const maskW = Math.max(1, Math.ceil(srcW));
  const maskH = Math.max(1, Math.ceil(srcH));
  const outW = maskW + OUTLINE_PAD * 2;
  const outH = maskH + OUTLINE_PAD * 2;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  const inkColor = '#1a110e';
  const dstX = OUTLINE_PAD;
  const dstY = OUTLINE_PAD;

  outCtx.globalCompositeOperation = 'source-over';
  if (rimAlpha > 0 && rimR > 0) {
    scratchRimCanvas = ensureScratchCanvas(scratchRimCanvas, maskW, maskH);
    bakeSolidMask(scratchRimCanvas, img, 0, srcW, srcH, rimColor);
    outCtx.globalAlpha = rimAlpha;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      outCtx.drawImage(
        scratchRimCanvas,
        0,
        0,
        srcW,
        srcH,
        dstX + Math.cos(ang) * rimR,
        dstY + Math.sin(ang) * rimR,
        srcW,
        srcH
      );
    }
  }

  if (inkAlpha > 0 && inkR > 0) {
    scratchInkCanvas = ensureScratchCanvas(scratchInkCanvas, maskW, maskH);
    bakeSolidMask(scratchInkCanvas, img, 0, srcW, srcH, inkColor);
    outCtx.globalAlpha = inkAlpha;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      outCtx.drawImage(
        scratchInkCanvas,
        0,
        0,
        srcW,
        srcH,
        dstX + Math.cos(ang) * inkR,
        dstY + Math.sin(ang) * inkR,
        srcW,
        srcH
      );
    }
  }

  outCtx.globalAlpha = 1.0;
  outCtx.drawImage(img, 0, 0, srcW, srcH, dstX, dstY, srcW, srcH);

  if (highlightAlpha > 0) {
    scratchHighlightCanvas = ensureScratchCanvas(scratchHighlightCanvas, maskW, maskH);
    const hCtx = scratchHighlightCanvas.getContext('2d');
    if (hCtx) {
      hCtx.globalCompositeOperation = 'source-over';
      hCtx.clearRect(0, 0, maskW, maskH);
      hCtx.drawImage(img, 0, 0, srcW, srcH, 0, 0, srcW, srcH);
      hCtx.globalCompositeOperation = 'source-atop';
      const grad = hCtx.createLinearGradient(0, 0, srcW * 0.65, srcH * 0.65);
      grad.addColorStop(0, 'rgba(255, 246, 212, 0.32)');
      grad.addColorStop(1, 'rgba(255, 246, 212, 0)');
      hCtx.fillStyle = grad;
      hCtx.fillRect(0, 0, maskW, maskH);
      hCtx.globalCompositeOperation = 'destination-out';
      hCtx.drawImage(img, 0, 0, srcW, srcH, 2.5, 2.5, srcW, srcH);
      hCtx.globalCompositeOperation = 'source-over';

      outCtx.globalAlpha = highlightAlpha;
      outCtx.drawImage(scratchHighlightCanvas, 0, 0, srcW, srcH, dstX, dstY, srcW, srcH);
    }
  }

  outCtx.globalAlpha = 1.0;
  outCtx.globalCompositeOperation = 'source-over';

  const entry: OutlinedSheetEntry = {
    canvas: outCanvas,
    cellW: outW,
    cellH: outH,
    pad: OUTLINE_PAD,
    srcW,
    srcH,
  };
  if (!outlinedSheetCache.has(fullKey) && outlinedSheetCache.size >= MAX_OUTLINED_CACHE_ENTRIES) {
    const oldestKey = outlinedSheetCache.keys().next().value;
    if (oldestKey !== undefined) outlinedSheetCache.delete(oldestKey);
  }
  outlinedSheetCache.set(fullKey, entry);
  return entry;
}

export function isOutlinedSheetCached(
  spriteKey: string,
  team: 'player' | 'enemy',
  frameCount?: number
): boolean {
  const sheet = spriteRegistry.get(spriteKey);
  if (!sheet || !sheet.complete || sheet.width <= 0 || sheet.height <= 0) {
    return false;
  }
  const frames =
    frameCount ?? Math.max(1, Math.round(sheet.width / Math.max(1, sheet.height)));
  const cacheKey = `${spriteKey}:${frames}:${team}`;
  const existing = outlinedSheetCache.get(cacheKey);
  return Boolean(existing && existing.srcW === sheet.width && existing.srcH === sheet.height);
}

export interface OutlinedSheetPrewarmEntry {
  spriteKey: string;
  team: 'player' | 'enemy';
  frameCount?: number;
}

function yieldAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

export async function prewarmOutlinedSheetsAsync(
  entries: readonly OutlinedSheetPrewarmEntry[],
  onProgress?: (ratio: number) => void,
  budgetMs = 6
): Promise<void> {
  const total = entries.length;
  if (total === 0) {
    onProgress?.(1);
    return;
  }
  if (typeof document === 'undefined') {
    onProgress?.(1);
    return;
  }

  let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  for (let i = 0; i < total; i++) {
    const entry = entries[i];
    if (!isOutlinedSheetCached(entry.spriteKey, entry.team, entry.frameCount)) {
      prewarmOutlinedSheet(entry.spriteKey, entry.team, entry.frameCount);
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - sliceStart >= budgetMs && i + 1 < total) {
      onProgress?.((i + 1) / total);
      await yieldAnimationFrame();
      sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
  }
  onProgress?.(1);
}

export function prewarmOutlinedSheet(
  spriteKey: string,
  team: 'player' | 'enemy',
  frameCount?: number
): boolean {
  if (typeof document === 'undefined') return false;
  const sheet = spriteRegistry.get(spriteKey);
  if (!sheet || !sheet.complete || sheet.width <= 0 || sheet.height <= 0) {
    return false;
  }
  const frames =
    frameCount ?? Math.max(1, Math.round(sheet.width / Math.max(1, sheet.height)));
  return Boolean(getOutlinedSpriteSheet(sheet, spriteKey, frames, team));
}

/**
 * Advances walk animation phase strictly from world-space distance traveled
 * so feet never skate on slow/fast segments.
 */
export function advanceWalkState(
  state: WalkAnimState,
  distMovedPx: number,
  cfg: WalkAnimConfig = DEFAULT_VILLAGER_WALK_ANIM,
  dt?: number
): void {
  if (distMovedPx <= 0.0001) {
    state.isMoving = false;
    return;
  }
  state.isMoving = true;
  const distDelta = distMovedPx / Math.max(12, cfg.pixelsPerCycle);
  const minCyclesPerSec =
    cfg === BOSS_WALK_ANIM ? MIN_BOSS_WALK_CYCLES_PER_SEC : MIN_WALK_CYCLES_PER_SEC;
  const phaseDelta =
    dt !== undefined && dt > 0 && distMovedPx > 0.01
      ? Math.max(distDelta, minCyclesPerSec * dt)
      : distDelta;
  state.phase = (state.phase + phaseDelta) % 1;
}

/**
 * Arc-length constant-speed closed-path sampler so walking NPCs never speed up
 * on longer road segments or slow down on shorter ones.
 */
export function sampleClosedPathByDistance(
  path: Point2D[],
  distanceTravelled: number
): { x: number; y: number; dirX: number; dirY: number; totalLength: number } {
  const n = path.length;
  if (n === 0) return { x: 0, y: 0, dirX: 1, dirY: 0, totalLength: 1 };
  if (n === 1) return { x: path[0].x, y: path[0].y, dirX: 1, dirY: 0, totalLength: 1 };

  const segLens: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < n; i++) {
    const a = path[i];
    const b = path[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segLens.push(len);
    totalLength += len;
  }

  if (totalLength <= 0.001) {
    return { x: path[0].x, y: path[0].y, dirX: 1, dirY: 0, totalLength: 1 };
  }

  let rem = ((distanceTravelled % totalLength) + totalLength) % totalLength;
  for (let i = 0; i < n; i++) {
    const len = segLens[i];
    if (rem <= len || i === n - 1) {
      const a = path[i];
      const b = path[(i + 1) % n];
      const t = len > 0.001 ? rem / len : 0;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const inv = len > 0.001 ? 1 / len : 1;
      return {
        x: a.x + dx * t,
        y: a.y + dy * t,
        dirX: dx * inv,
        dirY: dy * inv,
        totalLength,
      };
    }
    rem -= len;
  }

  return { x: path[0].x, y: path[0].y, dirX: 1, dirY: 0, totalLength };
}

/**
 * Renders a bottom-center anchored spritesheet frame with subtle secondary bounce,
 * gentle torso sway, contact squash/stretch, and breathing ground shadow when moving.
 * When stationary (`isMoving === false`), rests cleanly on the idle frame without bouncing.
 */
export function drawAnimatedWalkSprite(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  x: number,
  y: number,
  drawSize: number,
  facingLeft: boolean,
  state: WalkAnimState,
  cfg: WalkAnimConfig = DEFAULT_VILLAGER_WALK_ANIM,
  options?: DrawWalkSpriteOptions
): void {
  const moving = options?.isMoving ?? state.isMoving ?? true;
  const frameIdx =
    options?.forcedFrameIdx !== undefined
      ? ((options.forcedFrameIdx % cfg.frameCount) + cfg.frameCount) % cfg.frameCount
      : moving
      ? Math.floor(state.phase * cfg.frameCount) % cfg.frameCount
      : cfg.idleFrameIndex % cfg.frameCount;

  const secondary = !options?.disableSecondaryMotion && moving;
  const idleBreathing = !options?.disableSecondaryMotion && !moving;
  const twoSteps = state.phase * Math.PI * 2;
  const breath = idleBreathing
    ? Math.sin((options?.elapsed ?? 0) * 3.2 + (options?.animSeed ?? 0))
    : 0;
  const bounce = secondary
    ? Math.abs(Math.sin(twoSteps)) * cfg.bouncePx
    : idleBreathing
    ? breath * 1.0
    : 0;
  const sway = secondary ? Math.sin(twoSteps) * cfg.swayRad : 0;
  const contact = secondary ? Math.cos(twoSteps * 2) : 0;
  const scaleX = secondary
    ? 1 + contact * cfg.squashAmp
    : idleBreathing
    ? 1 - breath * 0.02
    : 1;
  const scaleY = secondary
    ? 1 - contact * cfg.squashAmp
    : idleBreathing
    ? 1 + breath * 0.03
    : 1;

  const baseShadow = options?.shadowScale ?? 1;
  const shadowPulse = (1 - bounce * 0.04) * baseShadow;
  const shadowStamp = getGroundShadowStamp();
  if (shadowStamp && shadowStamp.width > 0 && shadowStamp.height > 0) {
    const sw = 32 * shadowPulse;
    const sh = 16 * shadowPulse;
    ctx.drawImage(shadowStamp, x - sw * 0.5, y - sh * 0.5, sw, sh);
  } else {
    ctx.fillStyle = 'rgba(26, 18, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, 13 * shadowPulse, 5.5 * shadowPulse, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const offset = getEffectiveFrameTransform(options?.spriteKey, frameIdx);
  const cellW = sheet.width / cfg.frameCount;
  const cellH = sheet.height;
  const ratio = cellW / Math.max(1, cellH);
  const baseW = ratio >= 1 ? drawSize : drawSize * ratio;
  const baseH = ratio >= 1 ? drawSize / ratio : drawSize;
  const dw = baseW * offset.scale;
  const dh = baseH * offset.scale;
  const dxPx = offset.dx * (baseW / Math.max(1, cellW));
  const dyPx = offset.dy * (baseH / Math.max(1, cellH));

  const drawLeft = -dw / 2 + dxPx;
  const drawTop = -dh + 3 + dyPx;
  const outlined =
    options?.teamOutline && options?.spriteKey
      ? getOutlinedSpriteSheet(sheet, options.spriteKey, cfg.frameCount, options.teamOutline)
      : null;

  ctx.save();
  ctx.translate(x, y - bounce);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.rotate(sway);
  ctx.scale(scaleX, scaleY);
  if (outlined) {
    const padX = outlined.pad * (dw / Math.max(1, cellW));
    const padY = outlined.pad * (dh / Math.max(1, cellH));
    ctx.drawImage(
      outlined.canvas,
      frameIdx * outlined.cellW,
      0,
      cellW + outlined.pad * 2,
      cellH + outlined.pad * 2,
      drawLeft - padX,
      drawTop - padY,
      dw + padX * 2,
      dh + padY * 2
    );
  } else {
    ctx.drawImage(sheet, frameIdx * cellW, 0, cellW, cellH, drawLeft, drawTop, dw, dh);
  }
  if (options?.overlayTint && options.overlayTint.alpha > 0) {
    const tinted = getSolidTintedSheet(
      sheet,
      options.spriteKey ?? sheet.src ?? 'walk',
      options.overlayTint.color
    );
    if (tinted) {
      ctx.save();
      ctx.globalAlpha *= Math.max(0, Math.min(1, options.overlayTint.alpha));
      if (options.overlayTint.composite) {
        ctx.globalCompositeOperation = options.overlayTint.composite;
      }
      ctx.drawImage(tinted, frameIdx * cellW, 0, cellW, cellH, drawLeft, drawTop, dw, dh);
      ctx.restore();
    }
  }
  ctx.restore();
}

export type AttackAnimStyle = 'melee' | 'ranged' | 'siege' | 'caster' | 'recoil';

export interface DrawAttackSpriteOptions {
  overlayTint?: SpriteTintOverlay;
  shadowScale?: number;
  frameCount?: number;
  teamRingColor?: string;
  spriteKey?: string;
  forcedFrameIdx?: number;
  disableSecondaryMotion?: boolean;
  teamOutline?: 'player' | 'enemy';
  attackStyle?: AttackAnimStyle;
}

/**
 * Renders a 1x4 attack spritesheet strip (typically 192x192 square cells matched to 128x128
 * walk body height) using exaggerated StarCrafts-inspired 4-phase slapstick timing:
 *   0.00..0.34 -> Frame 0 (Coil-back anticipation crouch + pull-back)
 *   0.34..0.50 -> Frame 1 (Snap-lunge + smear stretch)
 *   0.50..0.76 -> Frame 2 (Impact follow-through overshoot rebound)
 *   0.76..1.00 -> Frame 3 (Spring recovery easing back to neutral stance)
 */
export function drawAnimatedAttackSprite(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  x: number,
  footY: number,
  walkDrawSize: number,
  facingLeft: boolean,
  attackProgress: number,
  options?: DrawAttackSpriteOptions
): void {
  const frameCount = options?.frameCount ?? Math.max(1, Math.round(sheet.width / Math.max(1, sheet.height)));
  const cellW = sheet.width / frameCount;
  const cellH = sheet.height;
  const p = Math.max(0, Math.min(1, attackProgress));
  const style: AttackAnimStyle = options?.attackStyle ?? 'melee';

  let frameIdx = 0;
  let lungeX = 0;
  let liftY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let tiltRad = 0;

  if (style === 'ranged') {
    if (p < 0.34) {
      frameIdx = 0;
      const t = p / 0.34;
      lungeX = -4 * t;
      scaleX = 1 - 0.06 * t;
      scaleY = 1 + 0.07 * t;
      tiltRad = -0.08 * t;
    } else if (p < 0.5) {
      frameIdx = Math.min(frameCount - 1, 1);
      lungeX = -5;
      scaleX = 1.08;
      scaleY = 0.94;
      tiltRad = -0.04;
    } else if (p < 0.76) {
      frameIdx = Math.min(frameCount - 1, 2);
      const t = (p - 0.5) / 0.26;
      lungeX = -5 + 3 * t;
      scaleX = 1.08 - 0.07 * t;
      scaleY = 0.94 + 0.06 * t;
      tiltRad = -0.04 * (1 - t);
    } else {
      frameIdx = Math.min(frameCount - 1, 3);
      const t = (p - 0.76) / 0.24;
      lungeX = -2 * (1 - t);
      scaleX = 1 + 0.01 * (1 - t);
      scaleY = 1 - 0.01 * (1 - t);
      tiltRad = 0;
    }
  } else if (style === 'recoil') {
    if (p < 0.34) {
      frameIdx = 0;
      const t = p / 0.34;
      lungeX = 2 * t;
      scaleX = 1 - 0.04 * t;
      scaleY = 1 + 0.04 * t;
      tiltRad = 0.05 * t;
    } else if (p < 0.5) {
      frameIdx = Math.min(frameCount - 1, 1);
      lungeX = -14;
      scaleX = 1.18;
      scaleY = 0.84;
      tiltRad = -0.18;
    } else if (p < 0.76) {
      frameIdx = Math.min(frameCount - 1, 2);
      const t = (p - 0.5) / 0.26;
      lungeX = -14 + 9 * t;
      scaleX = 1.18 - 0.14 * t;
      scaleY = 0.84 + 0.13 * t;
      tiltRad = -0.18 * (1 - 0.65 * t);
    } else {
      frameIdx = Math.min(frameCount - 1, 3);
      const t = (p - 0.76) / 0.24;
      lungeX = -5 * (1 - t);
      scaleX = 1.04 - 0.04 * t;
      scaleY = 0.97 + 0.03 * t;
      tiltRad = -0.063 * (1 - t);
    }
  } else if (style === 'siege') {
    if (p < 0.34) {
      frameIdx = 0;
      const t = p / 0.34;
      lungeX = -6 * t;
      scaleX = 1 + 0.12 * t;
      scaleY = 1 - 0.12 * t;
      tiltRad = -0.10 * t;
    } else if (p < 0.5) {
      frameIdx = Math.min(frameCount - 1, 1);
      lungeX = 12;
      scaleX = 1.22;
      scaleY = 0.82;
      tiltRad = 0.12;
    } else if (p < 0.76) {
      frameIdx = Math.min(frameCount - 1, 2);
      const t = (p - 0.5) / 0.26;
      lungeX = 7 - 4 * t;
      scaleX = 0.92 + 0.1 * t;
      scaleY = 1.09 - 0.1 * t;
      tiltRad = 0.06 * (1 - t);
    } else {
      frameIdx = Math.min(frameCount - 1, 3);
      const t = (p - 0.76) / 0.24;
      lungeX = 3 * (1 - t);
      scaleX = 1 + 0.02 * (1 - t);
      scaleY = 1 - 0.02 * (1 - t);
      tiltRad = 0;
    }
  } else if (style === 'caster') {
    if (p < 0.34) {
      frameIdx = 0;
      const t = p / 0.34;
      lungeX = -2 * t;
      liftY = 3 * t;
      scaleX = 1 - 0.05 * t;
      scaleY = 1 + 0.10 * t;
      tiltRad = -0.06 * t;
    } else if (p < 0.5) {
      frameIdx = Math.min(frameCount - 1, 1);
      lungeX = 5;
      liftY = 2.5;
      scaleX = 1.14;
      scaleY = 0.92;
      tiltRad = 0.08;
    } else if (p < 0.76) {
      frameIdx = Math.min(frameCount - 1, 2);
      const t = (p - 0.5) / 0.26;
      lungeX = 5 * (1 - 0.6 * t);
      liftY = 2.5 * (1 - t);
      scaleX = 1.14 - 0.14 * t;
      scaleY = 0.92 + 0.08 * t;
      tiltRad = 0.06 * (1 - t);
    } else {
      frameIdx = Math.min(frameCount - 1, 3);
      const t = (p - 0.76) / 0.24;
      lungeX = 2 * (1 - t);
      liftY = 0;
      scaleX = 1 + 0.02 * (1 - t);
      scaleY = 1 - 0.02 * (1 - t);
      tiltRad = 0;
    }
  } else {
    // 'melee' (default)
    if (p < 0.34) {
      frameIdx = 0;
      const t = p / 0.34;
      lungeX = -8 * t;
      scaleX = 1 + 0.14 * t;
      scaleY = 1 - 0.16 * t;
      tiltRad = -0.14 * t;
    } else if (p < 0.5) {
      frameIdx = Math.min(frameCount - 1, 1);
      lungeX = 15;
      scaleX = 1.18;
      scaleY = 0.86;
      tiltRad = 0.16;
    } else if (p < 0.76) {
      frameIdx = Math.min(frameCount - 1, 2);
      const t = (p - 0.5) / 0.26;
      lungeX = 9 - 5 * t;
      scaleX = 0.9 + 0.13 * t;
      scaleY = 1.12 - 0.14 * t;
      tiltRad = 0.08 * (1 - t);
    } else {
      frameIdx = Math.min(frameCount - 1, 3);
      const t = (p - 0.76) / 0.24;
      lungeX = 4 * (1 - t);
      scaleX = 1 + 0.03 * (1 - t);
      scaleY = 1 - 0.02 * (1 - t);
      tiltRad = 0;
    }
  }

  // All 5 Ascended flagship attack sheets (`asc_*_attack`) place Neutral on Frame 0,
  // Windup on Frame 1, Peak Impact/Release on Frame 2, and Recovery on Frame 3.
  // Align Frame 2 cleanly to the exact 0.34 damage/projectile hit phase.
  if (
    frameCount >= 4 &&
    options?.spriteKey?.startsWith('asc_') &&
    options.spriteKey.endsWith('_attack')
  ) {
    frameIdx = p < 0.14 ? 0 : p < 0.34 ? 1 : p < 0.72 ? 2 : 3;
  }

  if (options?.forcedFrameIdx !== undefined) {
    frameIdx = ((options.forcedFrameIdx % frameCount) + frameCount) % frameCount;
  }

  if (options?.disableSecondaryMotion) {
    lungeX = 0;
    liftY = 0;
    scaleX = 1;
    scaleY = 1;
    tiltRad = 0;
  }

  // Match walk body proportions: 192px attack cell renders at 1.5x of 128px walk drawSize
  const offset = getEffectiveFrameTransform(options?.spriteKey, frameIdx);
  const scaledSize = walkDrawSize * (cellH / 128);
  const ratio = cellW / Math.max(1, cellH);
  const baseW = ratio >= 1 ? scaledSize : scaledSize * ratio;
  const baseH = ratio >= 1 ? scaledSize / ratio : scaledSize;
  const dw = baseW * offset.scale;
  const dh = baseH * offset.scale;
  const dxPx = offset.dx * (baseW / Math.max(1, cellW));
  const dyPx = offset.dy * (baseH / Math.max(1, cellH));

  const baseShadow = options?.shadowScale ?? 1;
  const shadowX = x + (facingLeft ? -lungeX * 0.4 : lungeX * 0.4);
  const shadowStamp = getGroundShadowStamp();
  if (shadowStamp && shadowStamp.width > 0 && shadowStamp.height > 0) {
    const sw = 32 * baseShadow;
    const sh = 16 * baseShadow;
    ctx.drawImage(shadowStamp, shadowX - sw * 0.5, footY - sh * 0.5, sw, sh);
  } else {
    ctx.fillStyle = 'rgba(26, 18, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(shadowX, footY, 13 * baseShadow, 5.5 * baseShadow, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const footOffset = Math.round(baseH * (8 / Math.max(1, cellH))) + 2;
  const drawLeft = -dw / 2 + dxPx;
  const drawTop = -dh + footOffset + dyPx;
  const outlined =
    options?.teamOutline && options?.spriteKey
      ? getOutlinedSpriteSheet(sheet, options.spriteKey, frameCount, options.teamOutline)
      : null;

  ctx.save();
  ctx.translate(x + (facingLeft ? -lungeX : lungeX), footY - liftY);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.rotate(tiltRad);
  ctx.scale(scaleX, scaleY);
  if (outlined) {
    const padX = outlined.pad * (dw / Math.max(1, cellW));
    const padY = outlined.pad * (dh / Math.max(1, cellH));
    ctx.drawImage(
      outlined.canvas,
      frameIdx * outlined.cellW,
      0,
      cellW + outlined.pad * 2,
      cellH + outlined.pad * 2,
      drawLeft - padX,
      drawTop - padY,
      dw + padX * 2,
      dh + padY * 2
    );
  } else {
    ctx.drawImage(sheet, frameIdx * cellW, 0, cellW, cellH, drawLeft, drawTop, dw, dh);
  }
  if (options?.overlayTint && options.overlayTint.alpha > 0) {
    const tinted = getSolidTintedSheet(
      sheet,
      options.spriteKey ?? sheet.src ?? 'attack',
      options.overlayTint.color
    );
    if (tinted) {
      ctx.save();
      ctx.globalAlpha *= Math.max(0, Math.min(1, options.overlayTint.alpha));
      if (options.overlayTint.composite) {
        ctx.globalCompositeOperation = options.overlayTint.composite;
      }
      ctx.drawImage(tinted, frameIdx * cellW, 0, cellW, cellH, drawLeft, drawTop, dw, dh);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Renders Frame 0 of a unit's walk spritesheet tumbling through the air for cartoon KO pops.
 */
export function drawKOUnitSprite(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  x: number,
  y: number,
  drawSize: number,
  facingLeft: boolean,
  rotation: number,
  alpha: number,
  scale: number
): void {
  const cellH = Math.max(1, sheet.height);
  const detectedFrames = sheet.width >= cellH * 2 ? Math.max(1, Math.round(sheet.width / cellH)) : 1;
  const cellW = sheet.width / detectedFrames;
  const ratio = cellW / cellH;
  const dw = ratio >= 1 ? drawSize : drawSize * ratio;
  const dh = ratio >= 1 ? drawSize / ratio : drawSize;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale((facingLeft ? -1 : 1) * scale, scale);
  ctx.drawImage(sheet, 0, 0, cellW, cellH, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}
