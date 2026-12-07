import { HitTarget } from './layout';

export interface RippleState {
  targetId: string;
  originX: number;
  originY: number;
  radius: number;
  alpha: number;
  active: boolean;
}

export interface InputCallbacks {
  readonly hitTest: (x: number, y: number) => HitTarget | null;
  readonly onWheel: (deltaY: number) => void;
  readonly onTouchScrollStart: () => void;
  readonly onTouchScrollMove: (deltaY: number) => void;
  readonly onTouchScrollEnd: () => void;
  readonly onClick: (target: HitTarget, clientX: number, clientY: number) => void;
  readonly onPhoneDrag: (dx: number, dy: number) => void;
  readonly onSamarDrag: (normX: number, normY: number) => void;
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
    alpha: 0,
    active: false,
  };

  private activePointerId: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private dragMode: 'none' | 'phone' | 'samar' | 'touch-scroll' = 'none';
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
    this.pointerX = x;
    this.pointerY = y;
    this.lastX = x;
    this.lastY = y;
    this.movedDistance = 0;

    const hit = this.cb.hitTest(x, y);
    this.hoveredTarget = hit;
    this.pressedTarget = hit;

    if (hit && hit.kind === 'phone-drag') {
      this.dragMode = 'phone';
      this.setCursor('grabbing');
    } else if (hit && hit.kind === 'privacy-stage') {
      this.dragMode = 'samar';
      const nx = (x - hit.rect.x) / Math.max(1, hit.rect.w);
      const ny = (y - hit.rect.y) / Math.max(1, hit.rect.h);
      this.cb.onSamarDrag(nx, ny);
    } else if (pointerType === 'touch') {
      this.dragMode = 'touch-scroll';
      this.cb.onTouchScrollStart();
    } else {
      this.dragMode = 'none';
    }

    if (hit && hit.kind !== 'phone-drag' && hit.kind !== 'modal-backdrop') {
      this.ripple.targetId = hit.id;
      this.ripple.originX = x;
      this.ripple.originY = y;
      this.ripple.radius = 6;
      this.ripple.alpha = 0.28;
      this.ripple.active = true;
    }

    this.cb.onAnyActivity();
  }

  public handlePointerMove(pointerId: number, x: number, y: number): void {
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.pointerX = x;
    this.pointerY = y;

    if (this.activePointerId === pointerId) {
      this.movedDistance += Math.hypot(dx, dy);
      if (this.dragMode === 'phone') {
        this.cb.onPhoneDrag(dx, dy);
        this.cb.onAnyActivity();
      } else if (this.dragMode === 'samar' && this.pressedTarget) {
        const r = this.pressedTarget.rect;
        const nx = (x - r.x) / Math.max(1, r.w);
        const ny = (y - r.y) / Math.max(1, r.h);
        this.cb.onSamarDrag(nx, ny);
        this.cb.onAnyActivity();
      } else if (this.dragMode === 'touch-scroll') {
        this.cb.onTouchScrollMove(-dy);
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

  public handlePointerUp(pointerId: number, x: number, y: number): void {
    if (this.activePointerId !== pointerId) return;

    if (this.dragMode === 'touch-scroll') {
      this.cb.onTouchScrollEnd();
    }

    const wasClick = this.movedDistance < 12;
    const hit = this.cb.hitTest(x, y);
    if (wasClick && hit) {
      this.cb.onClick(hit, x, y);
    }

    this.activePointerId = null;
    this.dragMode = 'none';
    this.pressedTarget = null;
    this.hoveredTarget = hit;
    this.setCursor(hit ? hit.cursor : 'default');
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
    this.ripple.radius += dt * 420;
    this.ripple.alpha -= dt * 0.62;
    if (this.ripple.alpha <= 0.005) {
      this.ripple.alpha = 0;
      this.ripple.active = false;
      return false;
    }
    return true;
  }

  public refreshHover(): void {
    if (this.pointerX < -1000) return;
    const hit = this.cb.hitTest(this.pointerX, this.pointerY);
    this.hoveredTarget = hit;
    this.setCursor(hit ? hit.cursor : 'default');
  }
}
