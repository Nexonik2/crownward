import {
  drawAnimatedWalkSprite,
  getOutlinedStaticSprite,
  MONARCH_WALK_ANIM,
  Point2D,
  WalkAnimState,
} from './animator';
import { MonarchGender, RoyalKitId } from './saveSchema';
import { spriteRegistry } from './sprites';

export interface DrawMonarchOptions {
  gender: MonarchGender;
  kitId: RoyalKitId;
  x: number;
  footY: number;
  drawSize: number;
  facingLeft: boolean;
  anim: WalkAnimState;
  elapsed: number;
  attackProgress?: number; // 0..1 decaying from 1->0 right after an attack
  shadowScale?: number;
  outfitId?: string; // future-ready modular outfit key: `<gender>_<outfitId>_walk`
  dropOffsetY?: number;
  squashX?: number;
  squashY?: number;
  shimmerProgress?: number;
}

// Per-frame hand anchors in normalized `68px`-scale local space relative to foot-bottom center (0, 0)
const FRONT_HAND_ANCHORS: Point2D[] = [
  { x: -7, y: -19 },
  { x: -3, y: -19.5 },
  { x: -7, y: -19.5 },
  { x: 5, y: -21 },
  { x: -3, y: -19.5 },
  { x: -7, y: -19.5 },
];

const OFF_HAND_ANCHORS: Point2D[] = [
  { x: 11, y: -23 },
  { x: 9.5, y: -22 },
  { x: 11, y: -22.5 },
  { x: 10.5, y: -22.5 },
  { x: 9.5, y: -22 },
  { x: 11, y: -22.5 },
];

/**
 * 3-Layer Modular Monarch Renderer (100% pure AI-sprite assets, zero vector props):
 *   1. Back slot (`weapon_quiver` worn on the back for Sovereign Longbow)
 *   2. Unarmed base/outfit walk spritesheet (`<gender>_<outfit>_walk` or `<gender>_walk`)
 *   3. Hand-anchored weapon sprites (`weapon_crossbow` Heavy Royal Crossbow,
 *      `weapon_longbow`, or `weapon_warstaff`) locked to walk bounce/sway & attack recoil.
 */
export function drawMonarchWithWeapon(
  ctx: CanvasRenderingContext2D,
  opts: DrawMonarchOptions
): void {
  const {
    gender,
    kitId,
    x,
    footY,
    drawSize,
    facingLeft,
    anim,
    elapsed,
    attackProgress = 0,
    shadowScale = 1.45,
    outfitId,
    dropOffsetY = 0,
    squashX = 1,
    squashY = 1,
    shimmerProgress = 0,
  } = opts;

  const moving = anim.isMoving ?? false;
  if (!moving) {
    const readyKey = `${gender}_${kitId}_ready`;
    const readySprite = spriteRegistry.get(readyKey);
    if (readySprite && readySprite.width > 0 && readySprite.height > 0) {
      drawReadyMonarchSprite(ctx, readySprite, {
        kitId,
        cacheKey: readyKey,
        x,
        footY,
        drawSize,
        facingLeft,
        elapsed,
        attackProgress,
        shadowScale,
        dropOffsetY,
        squashX,
        squashY,
        shimmerProgress,
      });
      return;
    }
  }

  const dedicatedSheet = spriteRegistry.get(`${gender}_${kitId}_walk`);
  if (dedicatedSheet && dedicatedSheet.width >= MONARCH_WALK_ANIM.frameCount) {
    drawAnimatedWalkSprite(
      ctx,
      dedicatedSheet,
      x,
      footY,
      drawSize,
      facingLeft,
      anim,
      MONARCH_WALK_ANIM,
      { shadowScale }
    );
    return;
  }

  const outfitSheet = outfitId ? spriteRegistry.get(`${gender}_${outfitId}_walk`) : undefined;
  const sheet =
    outfitSheet && outfitSheet.width >= MONARCH_WALK_ANIM.frameCount
      ? outfitSheet
      : spriteRegistry.get(`${gender}_walk`);

  if (!sheet || sheet.width < MONARCH_WALK_ANIM.frameCount) {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(x, footY, 22, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e54d42';
    ctx.beginPath();
    ctx.arc(x, footY - 21, 18, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const frameIdx = moving
    ? Math.floor(anim.phase * MONARCH_WALK_ANIM.frameCount) % MONARCH_WALK_ANIM.frameCount
    : MONARCH_WALK_ANIM.idleFrameIndex % MONARCH_WALK_ANIM.frameCount;

  const twoSteps = anim.phase * Math.PI * 2;
  const bounce = moving ? Math.abs(Math.sin(twoSteps)) * MONARCH_WALK_ANIM.bouncePx : 0;
  const sway = moving ? Math.sin(twoSteps) * MONARCH_WALK_ANIM.swayRad : 0;
  const contact = moving ? Math.cos(twoSteps * 2) : 0;
  const sx = 1 + contact * MONARCH_WALK_ANIM.squashAmp;
  const sy = 1 - contact * MONARCH_WALK_ANIM.squashAmp;
  const s = drawSize / 68;

  const frontHand = FRONT_HAND_ANCHORS[frameIdx] ?? FRONT_HAND_ANCHORS[1];
  const offHand = OFF_HAND_ANCHORS[frameIdx] ?? OFF_HAND_ANCHORS[1];

  // Pass 1: Back slot AI sprite quiver for Sovereign Longbow
  if (kitId === 'longbow') {
    const quiverImg = spriteRegistry.get('weapon_quiver');
    if (quiverImg && quiverImg.width > 0) {
      const qh = 28;
      const qw = (quiverImg.width / Math.max(1, quiverImg.height)) * qh;
      ctx.save();
      ctx.translate(x, footY - bounce);
      if (facingLeft) ctx.scale(-1, 1);
      ctx.rotate(sway);
      ctx.scale(sx * s, sy * s);
      ctx.translate(-8, -36);
      ctx.rotate(-0.18);
      ctx.drawImage(quiverImg, -qw / 2, -qh / 2, qw, qh);
      ctx.restore();
    }
  }

  // Pass 2: Unarmed Monarch walk body
  drawAnimatedWalkSprite(
    ctx,
    sheet,
    x,
    footY,
    drawSize,
    facingLeft,
    anim,
    MONARCH_WALK_ANIM,
    { shadowScale }
  );

  // Pass 3: Pure AI-sprite weapons anchored to the Monarch's moving hands
  ctx.save();
  ctx.translate(x, footY - bounce);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.rotate(sway);
  ctx.scale(sx * s, sy * s);

  if (kitId === 'crossbow') {
    drawModularCrossbow(ctx, frontHand, offHand, attackProgress);
  } else if (kitId === 'longbow') {
    drawModularLongbow(ctx, offHand, attackProgress);
  } else {
    drawModularWarstaff(ctx, offHand, elapsed, attackProgress);
  }

  ctx.restore();
}

export interface DrawReadyCommanderOptions {
  cacheKey?: string;
  x: number;
  footY: number;
  drawSize: number;
  facingLeft: boolean;
  elapsed: number;
  attackProgress?: number;
  shadowScale?: number;
  dropOffsetY?: number;
  squashX?: number;
  squashY?: number;
  shimmerProgress?: number;
  recoilStyle?: 'crossbow' | 'longbow' | 'warstaff' | 'heavy' | 'caster';
}

export function drawReadyCommanderSprite(
  ctx: CanvasRenderingContext2D,
  readySprite: HTMLImageElement,
  opts: DrawReadyCommanderOptions
): void {
  const {
    cacheKey,
    x,
    footY,
    drawSize,
    facingLeft,
    elapsed,
    attackProgress = 0,
    shadowScale = 1.45,
    dropOffsetY = 0,
    squashX = 1,
    squashY = 1,
    shimmerProgress = 0,
    recoilStyle = 'crossbow',
  } = opts;

  const effectiveShadowScale =
    shadowScale * (1 - Math.min(0.35, Math.abs(dropOffsetY) * 0.009));

  ctx.fillStyle = 'rgba(26, 18, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(
    x,
    footY,
    13 * effectiveShadowScale,
    5.5 * effectiveShadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  const breath = Math.sin(elapsed * 2.6) * 0.015;
  const sx = 1 - breath;
  const sy = 1 + breath;

  const atk = Math.max(0, Math.min(1, attackProgress));
  const atkCurve = atk > 0 ? atk * 0.45 + Math.sin(atk * Math.PI) * 0.55 : 0;
  const pxScale = drawSize / 68;

  let recoilX = 0;
  let liftY = 0;
  let tilt = 0;
  if (atk > 0) {
    if (recoilStyle === 'crossbow') {
      recoilX = -atkCurve * 3.8 * pxScale;
      tilt = -0.075 * atkCurve;
    } else if (recoilStyle === 'longbow') {
      recoilX = -atkCurve * 2.8 * pxScale;
      tilt = -0.06 * atkCurve;
    } else if (recoilStyle === 'heavy') {
      recoilX = -atkCurve * 4.2 * pxScale;
      liftY = -atkCurve * 1.6 * pxScale;
      tilt = -0.1 * atkCurve;
    } else {
      recoilX = atkCurve * 3.0 * pxScale;
      liftY = -atkCurve * 2.2 * pxScale;
      tilt = 0.11 * atkCurve;
    }
  }

  // Ready sprites are normalized to a 256x256 canvas with 200px body height and foot anchor at (128, 236).
  // Matching king_walk body proportions (102/128 of drawSize) keeps Keep & Armory scale consistent.
  const size = drawSize * (104 / 128) * (256 / 200);
  const drawLeft = -size * 0.5;
  const drawTop = -size * (236 / 256);
  const outlined = getOutlinedStaticSprite(
    readySprite,
    cacheKey ?? `${recoilStyle}_ready`,
    '#ffd54f'
  );

  ctx.save();
  ctx.translate(x, footY + dropOffsetY);
  if (facingLeft) ctx.scale(-1, 1);
  ctx.translate(recoilX, liftY);
  ctx.rotate(tilt);
  ctx.scale(sx * squashX, sy * squashY);
  if (outlined) {
    const padX = outlined.pad * (size / Math.max(1, outlined.srcW));
    const padY = outlined.pad * (size / Math.max(1, outlined.srcH));
    ctx.drawImage(
      outlined.canvas,
      drawLeft - padX,
      drawTop - padY,
      size + padX * 2,
      size + padY * 2
    );
  } else {
    ctx.drawImage(readySprite, drawLeft, drawTop, size, size);
  }

  if (shimmerProgress > 0) {
    const shim = Math.max(0, Math.min(1, shimmerProgress));
    const glowAlpha = Math.sin(shim * Math.PI) * 0.45;
    if (glowAlpha > 0.01) {
      const centerY = -size * 0.46;
      const radius = size * 0.56;
      const grad = ctx.createRadialGradient(
        0,
        centerY,
        radius * 0.08,
        0,
        centerY,
        radius
      );
      grad.addColorStop(0, `rgba(255, 245, 190, ${glowAlpha.toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255, 213, 79, ${(glowAlpha * 0.55).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 213, 79, 0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, centerY, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawReadyMonarchSprite(
  ctx: CanvasRenderingContext2D,
  readySprite: HTMLImageElement,
  opts: {
    kitId: RoyalKitId;
    cacheKey?: string;
    x: number;
    footY: number;
    drawSize: number;
    facingLeft: boolean;
    elapsed: number;
    attackProgress: number;
    shadowScale: number;
    dropOffsetY: number;
    squashX: number;
    squashY: number;
    shimmerProgress: number;
  }
): void {
  drawReadyCommanderSprite(ctx, readySprite, {
    ...opts,
    cacheKey: opts.cacheKey ?? `${opts.kitId}_ready`,
    recoilStyle: opts.kitId,
  });
}

function drawModularCrossbow(
  ctx: CanvasRenderingContext2D,
  frontHand: Point2D,
  offHand: Point2D,
  attackProgress: number
): void {
  const xbowImg = spriteRegistry.get('weapon_crossbow');
  if (!xbowImg || xbowImg.width <= 0) return;

  const cw = 28;
  const ch = (xbowImg.height / Math.max(1, xbowImg.width)) * cw;
  const recoilX = attackProgress > 0 ? -Math.sin(attackProgress * Math.PI) * 3.5 : 0;
  const kickTilt = attackProgress > 0 ? -0.14 * attackProgress : 0.02;
  const gripX = (frontHand.x + offHand.x) * 0.5 + 3;
  const gripY = Math.min(-25, (frontHand.y + offHand.y) * 0.5 - 4);

  ctx.save();
  ctx.translate(gripX + recoilX, gripY);
  ctx.rotate(kickTilt);
  ctx.drawImage(xbowImg, -cw * 0.34, -ch * 0.52, cw, ch);
  ctx.restore();
}

function drawModularLongbow(
  ctx: CanvasRenderingContext2D,
  offHand: Point2D,
  attackProgress: number
): void {
  const bowImg = spriteRegistry.get('weapon_longbow');
  if (!bowImg || bowImg.width <= 0) return;

  const bh = 38;
  const bw = (bowImg.width / Math.max(1, bowImg.height)) * bh;
  const recoilX = attackProgress > 0 ? -Math.sin(attackProgress * Math.PI) * 2.5 : 0;

  ctx.save();
  ctx.translate(offHand.x + 2 + recoilX, Math.min(-25, offHand.y - 3));
  ctx.rotate(attackProgress > 0 ? -0.12 * attackProgress : 0.04);
  ctx.drawImage(bowImg, -bw * 0.55, -bh * 0.5, bw, bh);
  ctx.restore();
}

function drawModularWarstaff(
  ctx: CanvasRenderingContext2D,
  hand: Point2D,
  elapsed: number,
  attackProgress: number
): void {
  const staffImg = spriteRegistry.get('weapon_warstaff');
  if (!staffImg || staffImg.width <= 0) return;

  const bob = Math.sin(elapsed * 3.5) * 0.03;
  const tilt = 0.16 + bob + attackProgress * 0.34;
  const sh = 46;
  const sw = (staffImg.width / Math.max(1, staffImg.height)) * sh;

  ctx.save();
  ctx.translate(hand.x + 1, Math.min(-25, hand.y - 3));
  ctx.rotate(tilt);
  ctx.drawImage(staffImg, -sw * 0.5, -sh * 0.68, sw, sh);
  ctx.restore();
}
