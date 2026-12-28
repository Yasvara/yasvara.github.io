import { SdfIconId } from './sdfBatch';
import {
  computeLiquidCapsule,
  LiquidCapsuleGeometry,
} from './motionPrimitives';
import { clamp, smoothstep, Spring, SPRING_PRESETS } from './spring';
import { Rect } from './layout';

/**
 * Reusable Material 3 Expressive liquid squash-and-stretch segmented bar controller.
 * Eliminates duplicated lead/trail/width spring boilerplate across every tab bar,
 * segmented control, chapter switcher, and modal tab strip in the application.
 */
export class LiquidBarController {
  public readonly leadX: Spring;
  public readonly trailX: Spring;
  public readonly pillW: Spring;
  private initialized = false;

  constructor(initialCenter = 0, initialWidth = 64) {
    this.leadX = new Spring(initialCenter, SPRING_PRESETS.snappy);
    this.trailX = new Spring(initialCenter, SPRING_PRESETS.liquidNav);
    this.pillW = new Spring(initialWidth, SPRING_PRESETS.rubber);
  }

  public reset(): void {
    this.initialized = false;
  }

  public snapToRect(rect: Rect): void {
    const center = rect.x + rect.w * 0.5;
    this.leadX.snap(center);
    this.trailX.snap(center);
    this.pillW.snap(rect.w);
    this.initialized = true;
  }

  public stepToRect(rect: Rect, dt: number, snapFast: boolean): boolean {
    const center = rect.x + rect.w * 0.5;
    if (!this.initialized) {
      this.snapToRect(rect);
      return false;
    }
    this.leadX.setTarget(center);
    this.trailX.setTarget(center);
    this.pillW.setTarget(rect.w);

    let active = false;
    if (this.leadX.step(dt, snapFast)) active = true;
    if (this.trailX.step(dt, snapFast)) active = true;
    if (this.pillW.step(dt, snapFast)) active = true;
    return active;
  }

  /**
   * Computes a clamped liquid capsule bounded strictly within `[barLeft, barRight]`.
   */
  public getClampedCapsule(
    barLeft: number,
    barRight: number,
    baseHeight: number,
    maxStretchPx = 110,
    minWidth = 12,
  ): LiquidCapsuleGeometry {
    const cap = computeLiquidCapsule(
      this.leadX.value,
      this.trailX.value,
      this.pillW.value,
      baseHeight,
      maxStretchPx,
    );
    const maxW = Math.max(minWidth, barRight - barLeft);
    const w = clamp(cap.w, minWidth, maxW);
    const x = clamp(cap.x, barLeft, Math.max(barLeft, barRight - w));
    return {
      x,
      w,
      h: cap.h,
      stretchRatio: cap.stretchRatio,
    };
  }

  public get isInitialized(): boolean {
    return this.initialized;
  }
}

export interface DirectionalSwapTransform {
  readonly progress: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly alpha: number;
  readonly scale: number;
  readonly direction: -1 | 1;
}

/**
 * Reusable spring-driven directional content transition controller for chapter
 * switchers (Lapis/Luwes/Kelir/Lepas, Rust Core/Saring/Tabir), inspector tabs,
 * and modal views.
 */
export class DirectionalSwapController {
  private activeKey: string | number | null = null;
  private activeOrder = 0;
  private direction: -1 | 1 = 1;
  private readonly spring = new Spring(1, SPRING_PRESETS.expressiveSpatial);

  public setState(key: string | number, order: number, snapImmediate = false): boolean {
    if (this.activeKey === null) {
      this.activeKey = key;
      this.activeOrder = order;
      this.direction = 1;
      this.spring.snap(1);
      return false;
    }
    if (this.activeKey === key) {
      return false;
    }
    this.direction = order >= this.activeOrder ? 1 : -1;
    this.activeKey = key;
    this.activeOrder = order;
    if (snapImmediate) {
      this.spring.snap(1);
      return false;
    }
    this.spring.snap(0);
    this.spring.setTarget(1);
    return true;
  }

  public step(dt: number, snapFast: boolean): boolean {
    return this.spring.step(dt, snapFast);
  }

  public getTransform(slidePx = 26, liftPx = 6): DirectionalSwapTransform {
    const raw = this.spring.value;
    const p = clamp(raw, -0.08, 1.22);
    const alpha = smoothstep(0, 1, clamp(raw * 1.4, 0, 1));
    const rem = 1 - p;
    return {
      progress: clamp(raw, 0, 1),
      offsetX: this.direction * slidePx * rem,
      offsetY: liftPx * rem,
      alpha,
      scale: 0.955 + 0.045 * p,
      direction: this.direction,
    };
  }
}

export interface IconMotionResult {
  /** Scalar parameter passed to `SdfBatchRenderer.pushIcon(..., param)` */
  readonly param: number;
  /** Subtle scale multiplier applied to the vector icon size */
  readonly scale: number;
  /** Subtle X/Y offset in CSS pixels for kinetic directional affordance */
  readonly offsetX: number;
  readonly offsetY: number;
}

/**
 * Pure, unified procedural vector icon motion evaluator.
 * Drives GPU SDF geometry animations for all 17 procedural vector icons without
 * any PNG assets or duplicated hover math across components.
 */
export function evaluateIconMotion(
  iconId: SdfIconId,
  hover: number,
  press: number,
  elapsedSec: number,
  reducedMotion = false,
  customParam?: number,
): IconMotionResult {
  const h = clamp(hover, -0.2, 1.32);
  const pr = clamp(press, -0.35, 1.25);
  const energy = reducedMotion ? 0 : Math.max(Math.max(0, h), Math.abs(pr) * 0.85);
  // Gentle organic breathing wave while hovered (zero when idle so idle CPU/GPU sleeps cleanly)
  const wave = !reducedMotion && h > 0.02 ? Math.sin(elapsedSec * 5.2) * h : 0;

  if (customParam !== undefined) {
    return {
      param: customParam,
      scale: 1 + h * 0.1 - pr * 0.09,
      offsetX: 0,
      offsetY: 0,
    };
  }

  switch (iconId) {
    case SdfIconId.Download: {
      // Arrow plunges smoothly toward the tray and hovers with a gentle downward bounce
      const param = clamp(h + wave * 0.16 + pr * 0.35, 0, 1.4);
      return {
        param,
        scale: 1 + h * 0.09 - pr * 0.08,
        offsetX: 0,
        offsetY: pr * 1.2,
      };
    }
    case SdfIconId.GitHub: {
      // Invertocat head-tilt + ear perk + tail wag encoded into param (0..1+) with smooth phase
      const param = energy > 0.005 ? h * (1.0 + 0.35 * Math.sin(elapsedSec * 7.4)) + pr * 0.25 : 0;
      return {
        param,
        scale: 1 + h * 0.11 - pr * 0.08,
        offsetX: 0,
        offsetY: -h * 0.8 + pr * 0.6,
      };
    }
    case SdfIconId.Play: {
      const param = clamp(h + wave * 0.14 + pr * 0.2, 0, 1.3);
      return {
        param,
        scale: 1 + h * 0.12 - pr * 0.09,
        offsetX: h * 1.4,
        offsetY: 0,
      };
    }
    case SdfIconId.Glass: {
      const param = clamp(h + wave * 0.1 + pr * 0.25, 0, 1.4);
      return {
        param,
        scale: 1 + h * 0.1 - pr * 0.08,
        offsetX: 0,
        offsetY: 0,
      };
    }
    case SdfIconId.Copy: {
      const param = clamp(h + pr * 0.45, 0, 1.4);
      return {
        param,
        scale: 1 + h * 0.09 - pr * 0.07,
        offsetX: 0,
        offsetY: 0,
      };
    }
    case SdfIconId.ExternalArrow: {
      const param = clamp(h + pr * 0.2, 0, 1.25);
      return {
        param,
        scale: 1 + h * 0.1 - pr * 0.07,
        offsetX: h * 1.5,
        offsetY: -h * 1.5,
      };
    }
    case SdfIconId.ChevronRight: {
      const param = clamp(h + pr * 0.2, 0, 1.25);
      return {
        param,
        scale: 1 + h * 0.08 - pr * 0.06,
        offsetX: h * 2.2,
        offsetY: 0,
      };
    }
    case SdfIconId.Close: {
      const param = clamp(h + pr * 0.25, 0, 1.3);
      return {
        param,
        scale: 1 + h * 0.08 - pr * 0.08,
        offsetX: 0,
        offsetY: 0,
      };
    }
    case SdfIconId.Search: {
      const param = clamp(h + wave * 0.12, 0, 1.25);
      return {
        param,
        scale: 1 + h * 0.09 - pr * 0.06,
        offsetX: 0,
        offsetY: 0,
      };
    }
    case SdfIconId.Check: {
      const param = clamp(h + pr * 0.3, 0, 1.25);
      return {
        param,
        scale: 1 + h * 0.1 - pr * 0.06,
        offsetX: 0,
        offsetY: 0,
      };
    }
    case SdfIconId.Android: {
      const param = energy > 0.005 ? h * (1.0 + 0.3 * Math.sin(elapsedSec * 6.5)) : 0;
      return {
        param,
        scale: 1 + h * 0.1 - pr * 0.07,
        offsetX: 0,
        offsetY: -h * 0.9,
      };
    }
    case SdfIconId.Vulkan: {
      const param = clamp(h + wave * 0.18 + pr * 0.2, 0, 1.35);
      return {
        param,
        scale: 1 + h * 0.1 - pr * 0.08,
        offsetX: 0,
        offsetY: -h * 0.6,
      };
    }
    case SdfIconId.PhoneOutline: {
      const param = clamp(h + wave * 0.12, 0, 1.25);
      return {
        param,
        scale: 1 + h * 0.06 - pr * 0.05,
        offsetX: 0,
        offsetY: -h * 1.4,
      };
    }
    case SdfIconId.Saweria:
    case SdfIconId.GitHubSponsors:
    case SdfIconId.Kofi:
    case SdfIconId.PayPal: {
      const param = clamp(h + wave * 0.14 + pr * 0.22, 0, 1.35);
      return {
        param,
        scale: 1 + h * 0.12 - pr * 0.08,
        offsetX: 0,
        offsetY: -h * 1.6 + pr * 0.8,
      };
    }
    case SdfIconId.Clo:
    case SdfIconId.Lineage:
    case SdfIconId.KernelSu:
    case SdfIconId.Magisk:
    case SdfIconId.Lsposed:
    case SdfIconId.Vector:
    case SdfIconId.TrickyStore:
    case SdfIconId.TeeSimulator:
    case SdfIconId.Duck:
    case SdfIconId.Keybox: {
      const param = clamp(h + wave * 0.12 + pr * 0.18, 0, 1.3);
      return {
        param,
        scale: 1 + h * 0.11 - pr * 0.07,
        offsetX: 0,
        offsetY: -h * 1.1 + pr * 0.6,
      };
    }
    default:
      return {
        param: clamp(h, 0, 1.2),
        scale: 1 + h * 0.08 - pr * 0.06,
        offsetX: 0,
        offsetY: 0,
      };
  }
}
