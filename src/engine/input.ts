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
  readonly onKeyDown: (e: KeyboardEvent) => void;
  readonly onAnyActivity: () => void;
}

export class InputManager {
  private readonly canvas: HTMLCanvasElement;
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

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.bind();
  }

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
    this.cb.onWheel(e.deltaY * scale);
    this.cb.onAnyActivity();
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.activePointerId = e.pointerId;
    this.canvas.setPointerCapture?.(e.pointerId);
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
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
      this.canvas.style.cursor = 'grabbing';
    } else if (hit && hit.kind === 'privacy-stage') {
      this.dragMode = 'samar';
      const nx = (x - hit.rect.x) / Math.max(1, hit.rect.w);
      const ny = (y - hit.rect.y) / Math.max(1, hit.rect.h);
      this.cb.onSamarDrag(nx, ny);
    } else if (e.pointerType === 'touch') {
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
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    this.pointerX = x;
    this.pointerY = y;

    if (this.activePointerId === e.pointerId) {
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
      this.canvas.style.cursor = hit ? hit.cursor : 'default';
      this.cb.onAnyActivity();
    }
    this.lastX = x;
    this.lastY = y;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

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
    this.canvas.style.cursor = hit ? hit.cursor : 'default';
    this.cb.onAnyActivity();
  };

  private readonly onPointerLeave = (): void => {
    if (this.activePointerId === null) {
      this.hoveredTarget = null;
      this.canvas.style.cursor = 'default';
      this.cb.onAnyActivity();
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.cb.onKeyDown(e);
    this.cb.onAnyActivity();
  };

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
    this.canvas.style.cursor = hit ? hit.cursor : 'default';
  }

  private bind(): void {
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('keydown', this.onKeyDown);
  }

  public dispose(): void {
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
