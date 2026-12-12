import { getYasvaraWasmKernel, YasvaraWasmKernel } from './wasmKernel';

export type OpticalCursorMode = 'default' | 'pointer' | 'text' | 'grab' | 'grabbing';

export interface OpticalCursorSnapshot {
  readonly active: boolean;
  readonly coreX: number;
  readonly coreY: number;
  readonly lensX: number;
  readonly lensY: number;
  readonly velX: number;
  readonly velY: number;
  readonly radius: number;
  readonly alpha: number;
  readonly press: number;
  readonly modeCode: number;
}

const MODE_CODES: Record<OpticalCursorMode, number> = {
  default: 0,
  pointer: 1,
  text: 2,
  grab: 3,
  grabbing: 3,
};

function targetRadiusFor(mode: OpticalCursorMode, pressed: boolean): number {
  const base =
    mode === 'pointer' ? 19.5 : mode === 'text' ? 13.5 : mode === 'grab' || mode === 'grabbing' ? 21.0 : 14.5;
  return pressed ? base * 0.84 : base;
}

/**
 * Hardware-grade Optical Crystal Cursor physics controller backed by hand-written
 * W3C WebAssembly SIMD128 (`f64x2`) implicit backward-Euler integration.
 *
 * - Raw `coreX`/`coreY` stay locked at 0ms latency directly to hardware pointer events.
 * - `lensX`/`lensY`, `velX`/`velY`, `radius`, `alpha`, `press`, and `modeMorph` integrate
 *   in 64-bit SIMD128 (`v128`) without per-frame heap allocations.
 * - Automatically disables itself on touch/pen input or pointer leave.
 */
export class OpticalCursorController {
  private readonly kernel: YasvaraWasmKernel;
  private hasPointer = false;
  private inside = false;
  private pressed = false;
  private mode: OpticalCursorMode = 'default';
  private coreX = 0;
  private coreY = 0;

  constructor(kernel: YasvaraWasmKernel = getYasvaraWasmKernel()) {
    this.kernel = kernel;
    this.kernel.cursorMemF64.fill(0);
    this.kernel.cursorMemF64[6] = 14.5;
    this.kernel.cursorMemF64[8] = 14.5;
  }

  private syncTargets(): void {
    const cm = this.kernel.cursorMemF64;
    cm[4] = this.coreX;
    cm[5] = this.coreY;
    cm[8] = targetRadiusFor(this.mode, this.pressed);
    cm[9] = this.inside ? 1.0 : 0.0;
    cm[12] = this.pressed ? 1.0 : 0.0;
    cm[13] = MODE_CODES[this.mode];
  }

  public onPointerMove(x: number, y: number, pointerType = 'mouse'): void {
    if (pointerType !== 'mouse') {
      this.onPointerLeave();
      return;
    }
    const cm = this.kernel.cursorMemF64;
    this.coreX = x;
    this.coreY = y;
    if (!this.hasPointer || !this.inside) {
      cm[0] = x;
      cm[1] = y;
      cm[2] = 0;
      cm[3] = 0;
      this.hasPointer = true;
    }
    this.inside = true;
    this.syncTargets();
  }

  public onPointerDown(x: number, y: number, pointerType = 'mouse'): void {
    if (pointerType !== 'mouse') {
      this.onPointerLeave();
      return;
    }
    this.onPointerMove(x, y, pointerType);
    this.pressed = true;
    this.syncTargets();
  }

  public onPointerUp(): void {
    if (!this.pressed) return;
    this.pressed = false;
    this.syncTargets();
  }

  public onPointerLeave(): void {
    this.inside = false;
    this.pressed = false;
    this.mode = 'default';
    this.syncTargets();
  }

  public setCursorKind(cursor: string): void {
    const next: OpticalCursorMode =
      cursor === 'pointer' || cursor === 'text' || cursor === 'grab' || cursor === 'grabbing'
        ? cursor
        : 'default';
    if (next === this.mode) return;
    this.mode = next;
    this.syncTargets();
  }

  public step(dtSec: number, reducedMotion: boolean): boolean {
    if (!this.hasPointer && this.kernel.cursorMemF64[7] <= 0.004) {
      return false;
    }
    const active = this.kernel.stepCursorF64x2(dtSec, 620.0, 44.0, reducedMotion);
    if (!this.inside && this.kernel.cursorMemF64[7] <= 0.004) {
      this.kernel.cursorMemF64[7] = 0;
      return false;
    }
    return active;
  }

  public getSnapshot(): OpticalCursorSnapshot {
    const cm = this.kernel.cursorMemF64;
    const alpha = Math.max(0, Math.min(1, cm[7]));
    return {
      active: this.hasPointer && alpha > 0.005,
      coreX: this.coreX,
      coreY: this.coreY,
      lensX: cm[0],
      lensY: cm[1],
      velX: cm[2],
      velY: cm[3],
      radius: Math.max(8, cm[6]),
      alpha,
      press: Math.max(0, Math.min(1, cm[10])),
      modeCode: MODE_CODES[this.mode],
    };
  }
}

/**
 * Pure reference solver matching `applyCursorMirrorReflection(...)` in `sdfBatch.ts`:
 * computes 3D ray-plane intersection of reflected ray R = reflect(-V, N) with cursor plane z = zHover
 * and curved-bevel spectral RGB split magnitude.
 */
export function computeCursorMirrorReflection(
  screenX: number,
  screenY: number,
  cursorX: number,
  cursorY: number,
  cursorRadius: number,
  normalX: number,
  normalY: number,
  bevelCurve: number,
  pressAmt = 0,
): { reflX: number; reflY: number; rgbSplitPx: number; ringIntensity: number } {
  const nXY2 = Math.min(normalX * normalX + normalY * normalY, 0.92);
  const nz = Math.sqrt(1 - nXY2);
  // View vector V = (0, 0, 1) -> R = reflect(-V, N) = (2*Nx*Nz, 2*Ny*Nz, 2*Nz^2 - 1)
  const rx = 2 * normalX * nz;
  const ry = 2 * normalY * nz;
  const rz = Math.max(2 * nz * nz - 1, 0.32);
  const zHover = 15.0 + (9.5 - 15.0) * Math.max(0, Math.min(1, pressAmt));
  const reflX = screenX + (rx / rz) * zHover;
  const reflY = screenY + (ry / rz) * zHover;
  const rgbSplitPx = Math.hypot(normalX, normalY) * bevelCurve * 3.4;
  const ringR = Math.max(8.0, cursorRadius * 0.96);
  const dRing = Math.abs(Math.hypot(reflX - cursorX, reflY - cursorY) - ringR);
  const ringW = 1.95 + (2.75 - 1.95) * bevelCurve;
  const ringIntensity = Math.exp(-Math.pow(dRing / ringW, 2));
  return { reflX, reflY, rgbSplitPx, ringIntensity };
}
