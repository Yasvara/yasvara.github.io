import { clamp } from './spring';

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

  const heroTravel = Math.max(1, bounds.heroEnd - bounds.heroStart - viewportH);
  const heroProgress = clamp((y - bounds.heroStart) / heroTravel, 0, 1);

  const archTravel = Math.max(1, bounds.archEnd - bounds.archStart - viewportH);
  const archRaw = clamp((y - bounds.archStart) / archTravel, 0, 1);
  const archChapterFloat = archRaw * 3;
  const archChapterIndex = clamp(Math.floor(archChapterFloat + 0.0001), 0, 3);
  const archLocalProgress =
    archChapterIndex === 3
      ? clamp((archRaw - 0.75) / 0.25, 0, 1)
      : clamp(archChapterFloat - archChapterIndex, 0, 1);

  const privacyTravel = Math.max(1, bounds.privacyEnd - bounds.privacyStart - viewportH);
  const privacyRaw = clamp((y - bounds.privacyStart) / privacyTravel, 0, 1);
  const privacyChapterFloat = privacyRaw * 2;
  const privacyChapterIndex = clamp(Math.floor(privacyChapterFloat + 0.0001), 0, 2);
  const privacyLocalProgress =
    privacyChapterIndex === 2
      ? clamp((privacyRaw - 0.666) / 0.334, 0, 1)
      : clamp(privacyChapterFloat - privacyChapterIndex, 0, 1);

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

  public setBounds(totalHeight: number, viewportH: number): void {
    this.maxScroll = Math.max(0, totalHeight - viewportH);
    this.y = clamp(this.y, 0, this.maxScroll);
    this.targetY = clamp(this.targetY, 0, this.maxScroll);
  }

  public addWheelDelta(deltaY: number): void {
    this.programmaticTarget = null;
    const clampedDelta = clamp(deltaY, -280, 280);
    const next = this.targetY + clampedDelta;
    if (next < 0) {
      this.targetY = 0;
      this.overshoot = clamp(this.overshoot + clampedDelta * 0.22, -64, 64);
    } else if (next > this.maxScroll) {
      this.targetY = this.maxScroll;
      this.overshoot = clamp(this.overshoot + clampedDelta * 0.22, -64, 64);
    } else {
      this.targetY = next;
    }
  }

  public beginTouchDrag(): void {
    this.isTouchDragging = true;
    this.programmaticTarget = null;
    this.velocity = 0;
  }

  public moveTouchDrag(deltaY: number): void {
    const next = this.y + deltaY;
    if (next < 0) {
      this.y = 0;
      this.targetY = 0;
      this.overshoot = clamp(this.overshoot + deltaY * 0.35, -72, 72);
    } else if (next > this.maxScroll) {
      this.y = this.maxScroll;
      this.targetY = this.maxScroll;
      this.overshoot = clamp(this.overshoot + deltaY * 0.35, -72, 72);
    } else {
      this.y = next;
      this.targetY = next;
      this.overshoot = 0;
    }
    this.velocity = deltaY * 52;
  }

  public endTouchDrag(): void {
    this.isTouchDragging = false;
    this.targetY = clamp(this.y + this.velocity * 0.22, 0, this.maxScroll);
  }

  public scrollTo(y: number, immediate = false): void {
    const clamped = clamp(y, 0, this.maxScroll);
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
    if (reducedMotion) {
      const moved = Math.abs(this.y - this.targetY) > 0.5 || Math.abs(this.overshoot) > 0.5;
      this.y = this.targetY;
      this.velocity = 0;
      this.overshoot = 0;
      this.programmaticTarget = null;
      return moved;
    }

    const dt = clamp(rawDt, 0.001, 0.05);
    const stiffness = this.programmaticTarget !== null ? 9.5 : 13.5;
    const factor = 1 - Math.exp(-stiffness * dt);
    const diff = this.targetY - this.y;

    let active = false;
    if (Math.abs(diff) > 0.25) {
      const prev = this.y;
      this.y += diff * factor;
      this.velocity = (this.y - prev) / dt;
      active = true;
    } else {
      this.y = this.targetY;
      this.velocity = 0;
      this.programmaticTarget = null;
    }

    if (Math.abs(this.overshoot) > 0.2) {
      this.overshoot *= Math.exp(-14 * dt);
      active = true;
    } else {
      this.overshoot = 0;
    }

    return active;
  }

  public get renderY(): number {
    return this.y + this.overshoot;
  }
}
