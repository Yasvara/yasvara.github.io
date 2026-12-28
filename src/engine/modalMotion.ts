import { Rect } from './layout';
import { clamp, lerp, smoothstep } from './spring';

export interface SharedElementFrame {
  readonly rect: Rect;
  readonly radius: number;
  readonly arcLiftPx: number;
  readonly contentAlpha: number;
  readonly sourceFadeAlpha: number;
  readonly scrimAlpha: number;
}

export interface BackgroundFlyAwayTransform {
  readonly rect: Rect;
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
  readonly alpha: number;
  readonly visible: boolean;
}

/**
 * Computes a Material 3 Expressive shared-element container transform from a
 * clicked source card (`src`) to the centered modal sheet (`dst`).
 *
 * Allows slight natural spring overshoot in `springValue` while clamping
 * alpha/arc curves safely to `[0, 1]`.
 */
export function computeSharedElementFrame(
  src: Rect,
  dst: Rect,
  springValue: number,
  srcRadius = 28,
  dstRadius = 32,
  arcLiftMaxPx = 18,
): SharedElementFrame {
  const tClamped = clamp(springValue, 0, 1);
  // Subtle upward arc lift during mid-flight so the card feels lifted off the plane
  const rawLift = -Math.sin(tClamped * Math.PI) * arcLiftMaxPx;
  const arcLiftPx = Math.abs(rawLift) < 1e-4 ? 0 : rawLift;

  const w = Math.max(1, lerp(src.w, dst.w, springValue));
  const h = Math.max(1, lerp(src.h, dst.h, springValue));
  const srcCx = src.x + src.w * 0.5;
  const srcCy = src.y + src.h * 0.5;
  const dstCx = dst.x + dst.w * 0.5;
  const dstCy = dst.y + dst.h * 0.5;

  const cx = lerp(srcCx, dstCx, springValue);
  const cy = lerp(srcCy, dstCy, springValue) + arcLiftPx;

  return {
    rect: {
      x: cx - w * 0.5,
      y: cy - h * 0.5,
      w,
      h,
    },
    radius: Math.max(8, lerp(srcRadius, dstRadius, clamp(springValue, 0, 1.18))),
    arcLiftPx,
    contentAlpha: smoothstep(0.28, 0.78, tClamped),
    sourceFadeAlpha: 1 - smoothstep(0.0, 0.34, tClamped),
    scrimAlpha: smoothstep(0.0, 0.85, tClamped),
  };
}

/**
 * Continuously morphs an inner shared-element sub-region (such as a live WebGL
 * subsystem shader preview) from its exact slot in the source card to its final
 * slot inside the centered modal without squishing or popping.
 */
export function computeMorphedSubRect(
  srcSub: Rect,
  dstSub: Rect,
  springValue: number,
  arcLiftPx = 0,
): Rect {
  const w = Math.max(1, lerp(srcSub.w, dstSub.w, springValue));
  const h = Math.max(1, lerp(srcSub.h, dstSub.h, springValue));
  const srcCx = srcSub.x + srcSub.w * 0.5;
  const srcCy = srcSub.y + srcSub.h * 0.5;
  const dstCx = dstSub.x + dstSub.w * 0.5;
  const dstCy = dstSub.y + dstSub.h * 0.5;

  const cx = lerp(srcCx, dstCx, springValue);
  const cy = lerp(srcCy, dstCy, springValue) + arcLiftPx;

  return {
    x: cx - w * 0.5,
    y: cy - h * 0.5,
    w,
    h,
  };
}

/**
 * Computes radial "fly-away / recede" choreography for non-selected background
 * cards and sections when a modal opens to center focus.
 *
 * Elements drift radially outward away from the viewport center, scale gently
 * down into depth, and fade completely away before the modal settles so the
 * Kaca Glass sheet refracts only calm ambient backdrop geometry with zero
 * text or card clutter behind it.
 */
export function computeBackgroundFlyAway(
  rect: Rect,
  viewportW: number,
  viewportH: number,
  modalProgress: number,
  strength = 1.0,
): BackgroundFlyAwayTransform {
  const t = clamp(modalProgress, 0, 1);
  if (t <= 0.001) {
    return {
      rect,
      dx: 0,
      dy: 0,
      scale: 1,
      alpha: 1,
      visible: true,
    };
  }

  // Smooth outward acceleration curve
  const ease = 1 - Math.pow(1 - t, 2.4);
  const alpha = 1 - smoothstep(0.04, 0.68, t);
  const scale = lerp(1.0, 0.88, ease * clamp(strength, 0.4, 1.3));

  const vCx = viewportW * 0.5;
  const vCy = viewportH * 0.5;
  const rCx = rect.x + rect.w * 0.5;
  const rCy = rect.y + rect.h * 0.5;

  let vx = rCx - vCx;
  let vy = rCy - vCy;
  const len = Math.hypot(vx, vy);

  if (len < 12) {
    // Elements centered directly behind the modal drift gently downward-outward
    vx = 0;
    vy = 1;
  } else {
    vx /= len;
    vy /= len;
  }

  // Bias travel outward smoothly proportional to viewport size
  const baseTravel = clamp(Math.min(viewportW, viewportH) * 0.18, 92, 185) * strength;
  const dx = vx * baseTravel * ease;
  const dy = vy * baseTravel * ease;

  const sw = rect.w * scale;
  const sh = rect.h * scale;
  const nx = rCx + dx - sw * 0.5;
  const ny = rCy + dy - sh * 0.5;

  return {
    rect: { x: nx, y: ny, w: sw, h: sh },
    dx,
    dy,
    scale,
    alpha,
    visible: alpha > 0.012,
  };
}

/**
 * Transforms a child rectangle (e.g. inner shader preview, button, divider) in
 * lockstep with its parent card's fly-away transform around the parent center.
 */
export function transformChildWithFlyAway(
  child: Rect,
  parentOriginal: Rect,
  fly: BackgroundFlyAwayTransform,
): Rect {
  if (fly.scale === 1 && fly.dx === 0 && fly.dy === 0) return child;
  const pCx = parentOriginal.x + parentOriginal.w * 0.5;
  const pCy = parentOriginal.y + parentOriginal.h * 0.5;
  const newPCx = pCx + fly.dx;
  const newPCy = pCy + fly.dy;

  const relX = (child.x - pCx) * fly.scale;
  const relY = (child.y - pCy) * fly.scale;

  return {
    x: newPCx + relX,
    y: newPCy + relY,
    w: child.w * fly.scale,
    h: child.h * fly.scale,
  };
}
