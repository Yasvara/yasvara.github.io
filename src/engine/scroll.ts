import {
  InertialFlingState,
  stepInertialFling,
  TouchVelocityTracker,
} from './motionPrimitives';
import { clamp } from './spring';
import { getYasvaraWasmKernel } from './wasmKernel';

export interface ScrollChoreography {
  readonly scrollY: number;
  readonly activeNavIndex: number;
  readonly activeAct: number;
  readonly heroProgress: number;
  readonly archChapterFloat: number;
  readonly archChapterIndex: number;
  readonly archLocalProgress: number;
  readonly privacyChapterFloat: number;
  readonly privacyChapterIndex: number;
  readonly privacyLocalProgress: number;
}

export interface ActBounds {
  readonly heroStart: number;
  readonly heroEnd: number;
  readonly archStart: number;
  readonly archEnd: number;
  readonly privacyStart: number;
  readonly privacyEnd: number;
  readonly bentoStart: number;
  readonly bentoEnd: number;
  readonly securityStart: number;
  readonly securityEnd: number;
  readonly releasesStart: number;
  readonly releasesEnd: number;
  readonly footerStart: number;
  readonly totalHeight: number;
}

export function computeScrollChoreography(
  scrollY: number,
  viewportH: number,
  bounds: ActBounds,
): ScrollChoreography {
  const y = Math.max(0, scrollY);

  const heroRawTravel = bounds.heroEnd - bounds.heroStart - viewportH;
  const heroProgress = heroRawTravel <= 1 ? 0 : clamp((y - bounds.heroStart) / heroRawTravel, 0, 1);

  const archRawTravel = bounds.archEnd - bounds.archStart - viewportH;
  const archRaw = archRawTravel <= 1 ? 0 : clamp((y - bounds.archStart) / archRawTravel, 0, 1);
  const archChapterFloat = archRaw * 3;
  const archChapterIndex = clamp(Math.floor(archRaw * 4), 0, 3);
  const archLocalProgress = clamp(archRaw * 4 - archChapterIndex, 0, 1);

  const privacyRawTravel = bounds.privacyEnd - bounds.privacyStart - viewportH;
  const privacyRaw = privacyRawTravel <= 1 ? 0 : clamp((y - bounds.privacyStart) / privacyRawTravel, 0, 1);
  const privacyChapterFloat = privacyRaw * 2;
  const privacyChapterIndex = clamp(Math.floor(privacyRaw * 3), 0, 2);
  const privacyLocalProgress = clamp(privacyRaw * 3 - privacyChapterIndex, 0, 1);

  const probe = y + viewportH * 0.32;
  let activeAct = 1;
  let activeNavIndex = 0;

  if (probe >= bounds.releasesStart) {
    activeAct = 6;
    activeNavIndex = 4;
  } else if (probe >= bounds.securityStart) {
    activeAct = 5;
    activeNavIndex = 4;
  } else if (probe >= bounds.bentoStart) {
    activeAct = 4;
    activeNavIndex = 3;
  } else if (probe >= bounds.privacyStart) {
    activeAct = 3;
    activeNavIndex = 2;
  } else if (probe >= bounds.archStart) {
    activeAct = 2;
    activeNavIndex = 1;
  } else {
    activeAct = 1;
    activeNavIndex = 0;
  }

  return {
    scrollY: y,
    activeNavIndex,
    activeAct,
    heroProgress,
    archChapterFloat,
    archChapterIndex,
    archLocalProgress,
    privacyChapterFloat,
    privacyChapterIndex,
    privacyLocalProgress,
  };
}

export class ScrollController {
  public y = 0;
  public targetY = 0;
  public velocity = 0;
  public overshoot = 0;
  public maxScroll = 1000;
  private isTouchDragging = false;
  private programmaticTarget: number | null = null;
  private readonly velocityTracker = new TouchVelocityTracker();
  private readonly fling: InertialFlingState = {
    y: 0,
    velocity: 0,
    overshoot: 0,
    active: false,
  };

  public setBounds(totalHeight: number, viewportH: number): void {
    this.maxScroll = Math.max(0, totalHeight - viewportH);
    this.y = clamp(this.y, 0, this.maxScroll);
    this.targetY = clamp(this.targetY, 0, this.maxScroll);
    this.fling.y = this.y;
    if (this.maxScroll <= 0) {
      this.overshoot = 0;
      this.velocity = 0;
      this.fling.active = false;
      this.fling.velocity = 0;
      this.fling.overshoot = 0;
    }
  }

  public addWheelDelta(deltaY: number): void {
    this.programmaticTarget = null;
    this.fling.active = false;
    if (this.maxScroll <= 0) {
      this.y = 0;
      this.targetY = 0;
      this.overshoot = 0;
      this.velocity = 0;
      return;
    }
    const clampedDelta = clamp(deltaY, -280, 280);
    const next = this.targetY + clampedDelta;
    if (next < 0) {
      this.targetY = 0;
      this.overshoot = clamp(this.overshoot + clampedDelta * 0.16, -28, 0);
    } else if (next > this.maxScroll) {
      this.targetY = this.maxScroll;
      this.overshoot = clamp(this.overshoot + clampedDelta * 0.16, 0, 28);
    } else {
      this.targetY = next;
      this.overshoot = 0;
    }
  }

  public beginTouchDrag(): void {
    this.isTouchDragging = true;
    this.programmaticTarget = null;
    this.fling.active = false;
    this.fling.velocity = 0;
    this.velocity = 0;
    this.targetY = this.y;
    this.velocityTracker.reset();
  }

  public moveTouchDrag(deltaY: number, nowMs = performance.now()): void {
    if (this.maxScroll <= 0) {
      this.y = 0;
      this.targetY = 0;
      this.overshoot = 0;
      this.velocity = 0;
      return;
    }

    // Smoothly absorb rubber-band overshoot before scrolling in-bounds again
    if (this.overshoot !== 0) {
      const nextOver = this.overshoot + deltaY * 0.36;
      if (Math.sign(nextOver) === Math.sign(this.overshoot) && Math.abs(nextOver) > 0.25) {
        this.overshoot = clamp(nextOver, -48, 48);
        this.velocityTracker.push(deltaY, nowMs);
        return;
      }
      this.overshoot = 0;
    }

    const next = this.y + deltaY;
    if (next < 0) {
      this.y = 0;
      this.targetY = 0;
      this.overshoot = clamp(this.overshoot + next * 0.36, -48, 0);
    } else if (next > this.maxScroll) {
      this.y = this.maxScroll;
      this.targetY = this.maxScroll;
      this.overshoot = clamp(this.overshoot + (next - this.maxScroll) * 0.36, 0, 48);
    } else {
      this.y = next;
      this.targetY = next;
      this.overshoot = 0;
    }

    this.velocityTracker.push(deltaY, nowMs);
  }

  public endTouchDrag(nowMs = performance.now()): void {
    this.isTouchDragging = false;
    if (this.maxScroll <= 0) {
      this.fling.active = false;
      this.velocity = 0;
      return;
    }

    const flingVel = this.velocityTracker.computeVelocity(nowMs);
    this.velocity = flingVel;

    // If released while already pulled past top/bottom edge, let elastic spring bounce back
    const pullingFurtherOut =
      (this.overshoot < -0.5 && flingVel < 0) ||
      (this.overshoot > 0.5 && flingVel > 0);

    if (Math.abs(flingVel) > 42 && !pullingFurtherOut) {
      this.fling.y = this.y;
      this.fling.velocity = flingVel;
      this.fling.overshoot = this.overshoot;
      this.fling.active = true;
      this.targetY = this.y;
    } else {
      this.fling.active = false;
      this.targetY = clamp(this.y, 0, this.maxScroll);
    }
  }

  public scrollTo(y: number, immediate = false): void {
    const clamped = clamp(y, 0, this.maxScroll);
    this.fling.active = false;
    if (immediate) {
      this.y = clamped;
      this.targetY = clamped;
      this.velocity = 0;
      this.overshoot = 0;
      this.programmaticTarget = null;
    } else {
      this.programmaticTarget = clamped;
      this.targetY = clamped;
    }
  }

  public handleKey(key: string, viewportH: number, shiftKey: boolean): boolean {
    switch (key) {
      case 'ArrowDown':
        this.scrollTo(this.targetY + 140);
        return true;
      case 'ArrowUp':
        this.scrollTo(this.targetY - 140);
        return true;
      case 'PageDown':
        this.scrollTo(this.targetY + viewportH * 0.85);
        return true;
      case 'PageUp':
        this.scrollTo(this.targetY - viewportH * 0.85);
        return true;
      case ' ':
        this.scrollTo(this.targetY + viewportH * (shiftKey ? -0.82 : 0.82));
        return true;
      case 'Home':
        this.scrollTo(0);
        return true;
      case 'End':
        this.scrollTo(this.maxScroll);
        return true;
      default:
        return false;
    }
  }

  public step(rawDt: number, reducedMotion = false): boolean {
    if (this.isTouchDragging) return true;

    if (this.fling.active) {
      if (reducedMotion) {
        this.fling.active = false;
        this.velocity = 0;
        this.targetY = clamp(this.y, 0, this.maxScroll);
      } else {
        const stillFlinging = stepInertialFling(this.fling, rawDt, this.maxScroll);
        this.y = this.fling.y;
        this.targetY = this.fling.y;
        this.velocity = this.fling.velocity;
        this.overshoot = this.fling.overshoot;
        if (stillFlinging) {
          return true;
        }
      }
    }

    const kernel = getYasvaraWasmKernel();
    const stiffness = this.programmaticTarget !== null ? 9.5 : 13.5;

    let active: boolean;
    if (kernel.simdEnabled) {
      const s64 = kernel.scrollMemF64;
      s64[0] = this.y;
      s64[1] = this.overshoot;
      s64[2] = this.targetY;
      s64[3] = 0;
      s64[4] = this.velocity;
      active = kernel.stepScrollF64x2(rawDt, stiffness, reducedMotion);
      this.y = s64[0];
      this.overshoot = s64[1];
      this.velocity = s64[4];
    } else {
      const sm = kernel.scrollMem;
      sm[0] = this.y;
      sm[1] = this.targetY;
      sm[2] = this.velocity;
      sm[3] = this.overshoot;
      active = kernel.stepScroll(rawDt, stiffness, reducedMotion);
      this.y = sm[0];
      this.velocity = sm[2];
      this.overshoot = sm[3];
    }
    if (!active) {
      this.programmaticTarget = null;
    }
    return active;
  }

  public get renderY(): number {
    return this.y + this.overshoot;
  }
}

