import { HitTarget } from './layout';
import { evaluateRippleCurve } from './motionPrimitives';

export interface RippleState {
  targetId: string;
  originX: number;
  originY: number;
  radius: number;
  maxRadius: number;
  elapsed: number;
  alpha: number;
  active: boolean;
}

export interface InputCallbacks {
  readonly hitTest: (x: number, y: number) => HitTarget | null;
  readonly onWheel: (deltaY: number) => void;
  readonly onTouchScrollStart: () => void;
  readonly onTouchScrollMove: (deltaY: number, nowMs?: number) => void;
  readonly onTouchScrollEnd: (nowMs?: number) => void;
  readonly onClick: (target: HitTarget, clientX: number, clientY: number) => void;
  readonly onPhoneDrag: (dx: number, dy: number) => void;
  readonly onSamarDrag: (normX: number, normY: number) => void;
  readonly onWallpaperSliderDrag?: (sliderIndex: number, norm01: number) => void;
  readonly onKeyDown: (key: string, shiftKey: boolean) => boolean;
  readonly onCursorChange: (cursor: string) => void;
  readonly onAnyActivity: () => void;
}

/**
 * Pure, DOM-free input & gesture state machine.
 * Runs identically inside a Dedicated OffscreenCanvas Worker or on the main thread.
 */
export class InputController {
  private readonly cb: InputCallbacks;

  public pointerX = -9999;
  public pointerY = -9999;
  public hoveredTarget: HitTarget | null = null;
  public pressedTarget: HitTarget | null = null;
  public readonly ripple: RippleState = {
    targetId: '',
    originX: 0,
    originY: 0,
    radius: 0,
    maxRadius: 210,
    elapsed: 0,
    alpha: 0,
    active: false,
  };

  private activePointerId: number | null = null;
  private activePointerType = 'mouse';
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragMode:
    | 'none'
    | 'phone'
    | 'samar'
    | 'wp-slider'
    | 'touch-scroll'
    | 'touch-pending-phone'
    | 'touch-pending-samar'
    | 'touch-pending-wp-slider' = 'none';
  private movedDistance = 0;
  private lastCursor = 'default';

  constructor(callbacks: InputCallbacks) {
    this.cb = callbacks;
  }

  private setCursor(cursor: string): void {
    if (cursor !== this.lastCursor) {
      this.lastCursor = cursor;
      this.cb.onCursorChange(cursor);
    }
  }

  public handleWheel(deltaY: number): void {
    this.cb.onWheel(deltaY);
    this.cb.onAnyActivity();
  }

  public handlePointerDown(pointerId: number, x: number, y: number, pointerType: string): void {
    this.activePointerId = pointerId;
    this.activePointerType = pointerType;
    this.pointerX = x;
    this.pointerY = y;
    this.startX = x;
    this.startY = y;
    this.lastX = x;
    this.lastY = y;
    this.movedDistance = 0;

    const hit = this.cb.hitTest(x, y);
    this.hoveredTarget = hit;
    this.pressedTarget = hit;

    if (hit && hit.kind === 'phone-drag') {
      if (pointerType === 'touch') {
        // Never hijack vertical page scrolling on touchscreens; wait for axis disambiguation.
        this.dragMode = 'touch-pending-phone';
      } else {
        this.dragMode = 'phone';
        this.setCursor('grabbing');
      }
    } else if (hit && hit.kind === 'privacy-stage') {
      if (pointerType === 'touch') {
        this.dragMode = 'touch-pending-samar';
      } else {
        this.dragMode = 'samar';
        const nx = (x - hit.rect.x) / Math.max(1, hit.rect.w);
        const ny = (y - hit.rect.y) / Math.max(1, hit.rect.h);
        this.cb.onSamarDrag(nx, ny);
      }
    } else if (hit && hit.kind === 'wp-slider') {
      if (pointerType === 'touch') {
        this.dragMode = 'touch-pending-wp-slider';
      } else {
        this.dragMode = 'wp-slider';
        const nx = Math.max(0, Math.min(1, (x - hit.rect.x) / Math.max(1, hit.rect.w)));
        this.cb.onWallpaperSliderDrag?.(hit.index ?? 0, nx);
        this.setCursor('grabbing');
      }
    } else if (pointerType === 'touch') {
      this.dragMode = 'touch-scroll';
      this.cb.onTouchScrollStart();
    } else {
      this.dragMode = 'none';
    }

    if (hit && hit.kind !== 'phone-drag' && hit.kind !== 'modal-backdrop' && hit.kind !== 'wp-slider') {
      const diag = Math.hypot(hit.rect.w, hit.rect.h);
      this.ripple.targetId = hit.id;
      this.ripple.originX = x;
      this.ripple.originY = y;
      this.ripple.radius = 8;
      this.ripple.maxRadius = Math.max(88, Math.min(280, diag * 0.72));
      this.ripple.elapsed = 0;
      this.ripple.alpha = 0.28;
      this.ripple.active = true;
    }

    this.cb.onAnyActivity();
  }

  public handlePointerMove(pointerId: number, x: number, y: number, nowMs?: number): void {
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.pointerX = x;
    this.pointerY = y;

    if (this.activePointerId === pointerId) {
      this.movedDistance += Math.hypot(dx, dy);

      if (
        this.dragMode === 'touch-pending-phone' ||
        this.dragMode === 'touch-pending-samar' ||
        this.dragMode === 'touch-pending-wp-slider'
      ) {
        const totalDx = x - this.startX;
        const totalDy = y - this.startY;
        if (Math.hypot(totalDx, totalDy) >= 6) {
          // Only lock to 3D spin / Samar / slider drag when swipe is decisively horizontal.
          if (Math.abs(totalDx) > Math.abs(totalDy) * 1.35) {
            if (this.dragMode === 'touch-pending-phone') {
              this.dragMode = 'phone';
              this.cb.onPhoneDrag(totalDx, 0);
            } else if (this.dragMode === 'touch-pending-samar') {
              this.dragMode = 'samar';
              if (this.pressedTarget) {
                const r = this.pressedTarget.rect;
                const nx = (x - r.x) / Math.max(1, r.w);
                const ny = (y - r.y) / Math.max(1, r.h);
                this.cb.onSamarDrag(nx, ny);
              }
            } else {
              this.dragMode = 'wp-slider';
              if (this.pressedTarget) {
                const r = this.pressedTarget.rect;
                const nx = Math.max(0, Math.min(1, (x - r.x) / Math.max(1, r.w)));
                this.cb.onWallpaperSliderDrag?.(this.pressedTarget.index ?? 0, nx);
              }
            }
          } else {
            this.dragMode = 'touch-scroll';
            this.pressedTarget = null;
            this.cb.onTouchScrollStart();
            this.cb.onTouchScrollMove(-totalDy, nowMs);
          }
          this.cb.onAnyActivity();
        }
        this.lastX = x;
        this.lastY = y;
        return;
      }

      if (this.dragMode === 'phone') {
        // On touch, lock to horizontal yaw so vertical jitter never fights scrolling
        this.cb.onPhoneDrag(dx, this.activePointerType === 'touch' ? 0 : dy);
        this.cb.onAnyActivity();
      } else if (this.dragMode === 'samar' && this.pressedTarget) {
        const r = this.pressedTarget.rect;
        const nx = (x - r.x) / Math.max(1, r.w);
        const ny = (y - r.y) / Math.max(1, r.h);
        this.cb.onSamarDrag(nx, ny);
        this.cb.onAnyActivity();
      } else if (this.dragMode === 'wp-slider' && this.pressedTarget) {
        const r = this.pressedTarget.rect;
        const nx = Math.max(0, Math.min(1, (x - r.x) / Math.max(1, r.w)));
        this.cb.onWallpaperSliderDrag?.(this.pressedTarget.index ?? 0, nx);
        this.cb.onAnyActivity();
      } else if (this.dragMode === 'touch-scroll') {
        if (this.movedDistance >= 8) {
          this.pressedTarget = null;
        }
        this.cb.onTouchScrollMove(-dy, nowMs);
        this.cb.onAnyActivity();
      }
      this.lastX = x;
      this.lastY = y;
      return;
    }

    const hit = this.cb.hitTest(x, y);
    if (hit?.id !== this.hoveredTarget?.id) {
      this.hoveredTarget = hit;
      this.setCursor(hit ? hit.cursor : 'default');
      this.cb.onAnyActivity();
    }
    this.lastX = x;
    this.lastY = y;
  }

  public handlePointerUp(pointerId: number, x: number, y: number, nowMs?: number): void {
    if (this.activePointerId !== pointerId) return;

    if (this.dragMode === 'touch-scroll') {
      this.cb.onTouchScrollEnd(nowMs);
    }

    const wasClick = this.movedDistance < 12 && this.dragMode !== 'wp-slider';
    const hit = this.cb.hitTest(x, y);
    if (wasClick && hit) {
      this.cb.onClick(hit, x, y);
    } else if (this.dragMode === 'touch-pending-wp-slider' && this.pressedTarget) {
      const r = this.pressedTarget.rect;
      const nx = Math.max(0, Math.min(1, (x - r.x) / Math.max(1, r.w)));
      this.cb.onWallpaperSliderDrag?.(this.pressedTarget.index ?? 0, nx);
    }

    const wasTouch = this.activePointerType === 'touch';
    this.activePointerId = null;
    this.activePointerType = 'mouse';
    this.dragMode = 'none';
    this.pressedTarget = null;
    this.hoveredTarget = wasTouch ? null : hit;
    this.setCursor(!wasTouch && hit ? hit.cursor : 'default');
    this.cb.onAnyActivity();
  }

  public handlePointerCancel(pointerId: number, nowMs?: number): void {
    if (this.activePointerId !== pointerId) return;
    if (this.dragMode === 'touch-scroll') {
      this.cb.onTouchScrollEnd(nowMs);
    }
    this.activePointerId = null;
    this.activePointerType = 'mouse';
    this.dragMode = 'none';
    this.pressedTarget = null;
    this.hoveredTarget = null;
    this.setCursor('default');
    this.cb.onAnyActivity();
  }

  public handlePointerLeave(): void {
    if (this.activePointerId === null) {
      this.hoveredTarget = null;
      this.setCursor('default');
      this.cb.onAnyActivity();
    }
  }

  public handleKeyDown(key: string, shiftKey: boolean): boolean {
    const handled = this.cb.onKeyDown(key, shiftKey);
    this.cb.onAnyActivity();
    return handled;
  }

  public stepRipple(dt: number): boolean {
    if (!this.ripple.active) return false;
    this.ripple.elapsed += dt;
    const duration = 0.48;
    const t = this.ripple.elapsed / duration;
    if (t >= 1) {
      this.ripple.alpha = 0;
      this.ripple.active = false;
      return false;
    }
    const curve = evaluateRippleCurve(t, this.ripple.maxRadius);
    this.ripple.radius = curve.radius;
    this.ripple.alpha = curve.alpha;
    return true;
  }

  public refreshHover(): void {
    if (this.pointerX < -1000) return;
    const hit = this.cb.hitTest(this.pointerX, this.pointerY);
    this.hoveredTarget = hit;
    this.setCursor(hit ? hit.cursor : 'default');
  }
}

