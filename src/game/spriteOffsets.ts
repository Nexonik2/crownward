import rawOffsets from './spriteOffsets.json';

export interface FrameOffset {
  dx: number;
  dy: number;
}

export interface SheetOffsetConfig {
  /** Sheet-level horizontal offset in cell-local pixels (positive = forward/right, flips when facingLeft). */
  dx?: number;
  /** Sheet-level vertical offset in cell-local pixels (positive = down). */
  dy?: number;
  /** Sheet-level uniform scale multiplier (default 1). */
  scale?: number;
  /** Per-frame additive pixel offsets keyed by 0-based frame index string ("0", "1", ...). */
  frames?: Record<string, FrameOffset>;
}

export type SpriteOffsetMap = Record<string, SheetOffsetConfig>;

let runtimeOffsets: SpriteOffsetMap = cloneOffsetMap(rawOffsets as SpriteOffsetMap);

function cloneOffsetMap(map: SpriteOffsetMap): SpriteOffsetMap {
  const out: SpriteOffsetMap = {};
  for (const [key, cfg] of Object.entries(map ?? {})) {
    if (!cfg || typeof cfg !== 'object') continue;
    const entry: SheetOffsetConfig = {};
    if (typeof cfg.dx === 'number' && cfg.dx !== 0) entry.dx = cfg.dx;
    if (typeof cfg.dy === 'number' && cfg.dy !== 0) entry.dy = cfg.dy;
    if (typeof cfg.scale === 'number' && cfg.scale !== 1) entry.scale = cfg.scale;
    if (cfg.frames && typeof cfg.frames === 'object') {
      const cleanFrames: Record<string, FrameOffset> = {};
      for (const [fIdx, fOff] of Object.entries(cfg.frames)) {
        if (!fOff || typeof fOff !== 'object') continue;
        const dx = typeof fOff.dx === 'number' ? fOff.dx : 0;
        const dy = typeof fOff.dy === 'number' ? fOff.dy : 0;
        if (dx !== 0 || dy !== 0) {
          cleanFrames[fIdx] = { dx, dy };
        }
      }
      if (Object.keys(cleanFrames).length > 0) entry.frames = cleanFrames;
    }
    if (Object.keys(entry).length > 0) {
      out[key] = entry;
    }
  }
  return out;
}

export function getSpriteOffsets(): SpriteOffsetMap {
  return runtimeOffsets;
}

export function getSheetOffset(spriteKey?: string): SheetOffsetConfig | undefined {
  if (!spriteKey) return undefined;
  return runtimeOffsets[spriteKey];
}

export function getEffectiveFrameTransform(
  spriteKey: string | undefined,
  frameIdx: number
): { dx: number; dy: number; scale: number } {
  if (!spriteKey) return { dx: 0, dy: 0, scale: 1 };
  const cfg = runtimeOffsets[spriteKey];
  if (!cfg) return { dx: 0, dy: 0, scale: 1 };
  const frame = cfg.frames?.[String(frameIdx)];
  return {
    dx: (cfg.dx ?? 0) + (frame?.dx ?? 0),
    dy: (cfg.dy ?? 0) + (frame?.dy ?? 0),
    scale: typeof cfg.scale === 'number' && cfg.scale > 0 ? cfg.scale : 1,
  };
}

export function setRuntimeSpriteOffsets(next: SpriteOffsetMap): void {
  runtimeOffsets = cloneOffsetMap(next);
}

export function pruneEmptyOffsets(map: SpriteOffsetMap): SpriteOffsetMap {
  return cloneOffsetMap(map);
}
