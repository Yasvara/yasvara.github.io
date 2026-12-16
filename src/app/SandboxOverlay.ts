import {
  ComposeVMResult,
  dispatchComposeKeyDown,
  executeUniversalComposeApp,
  getAppWasmRuntime,
} from '../compose/ComposeIRRuntime';
import {
  type ComposeScrollPhysicsState,
  type KotlinWasmRuntime,
} from '../compose/kotlinWasmCompiler';
import { ComposeRenderContext, ComposeWebGLSurface } from '../compose/ComposeSurface';
import { recompileLiveFromGitHub } from '../compose/liveRecompiler';
import { Rect } from '../engine/layout';
import { M3Palette, RGBA, rgbaToHex, SeedId, withAlpha, YASVARA_SEEDS } from '../engine/m3Color';
import { SdfBatchRenderer, SdfIconId } from '../engine/sdfBatch';
import { clamp } from '../engine/spring';
import { TextEngine, TextStyle } from '../engine/textEngine';
import {
  applyCompiledBundle,
  getActiveApp,
  SandboxState,
  selectSandboxApp,
  selectSandboxScreen,
} from './sandboxState';

export interface SandboxHitControl {
  readonly id: string;
  readonly rect: Rect;
  readonly action: () => void;
  readonly onDrag?: (clientX: number) => void;
  readonly onPressChange?: (pressed: boolean) => void;
}

export interface SandboxCallbacks {
  readonly onClose: () => void;
  readonly onSyncPalette: (waveOriginX?: number, waveOriginY?: number) => void;
  readonly onOpenUrl: (url: string) => void;
  readonly onToast: (msg: string) => void;
  readonly onWake: () => void;
}

const FONT_H2: TextStyle = { family: 'sans', weight: 700, size: 14.5 };
const FONT_LABEL: TextStyle = { family: 'sans', weight: 600, size: 13 };
const FONT_SM: TextStyle = { family: 'sans', weight: 500, size: 11.5 };
const FONT_XS: TextStyle = { family: 'sans', weight: 500, size: 10.5 };
const FONT_MONO: TextStyle = { family: 'mono', weight: 400, size: 11.2 };
const FONT_MONO_BOLD: TextStyle = { family: 'mono', weight: 600, size: 11.5 };

/**
 * 100% Universal Android Jetpack Compose Runtime Studio Overlay.
 * Hosts ANY compiled `UniversalComposeAppIR` inside a POCO F7 WebGL2 glass shell
 * paired with a live, app-agnostic Kotlin AST / VM / MaterialTheme inspector.
 * Contains ZERO hardcoded app names, screen routes, or custom app widgets.
 */
export class SandboxOverlayRenderer {
  private controls: SandboxHitControl[] = [];
  private activeSliderControl: SandboxHitControl | null = null;
  private activePressedControl: SandboxHitControl | null = null;
  private hoveredId = '';
  private maxScrollY = 0;
  private recompiling = false;
  private phoneScreenRect: Rect | null = null;
  private phoneScaleY = 1;
  private lastWasmRuntime: KotlinWasmRuntime | null = null;
  private lastAppScreenKey = '';
  private readonly scrollPhys: ComposeScrollPhysicsState = {
    scrollY: 0,
    sheetScrollY: 0,
    scrollVel: 0,
    sheetScrollVel: 0,
    pullOffset: 0,
    sheetDrag: 0,
    pagerDrag: 0,
  };
  private isTouchDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastY = 0;
  private dragLastTimeMs = 0;
  private dragVelocityDpPerSec = 0;
  private dragMoved = false;
  private pendingTapHit: SandboxHitControl | null = null;
  private lastVmResult: ComposeVMResult = {
    maxScrollY: 0,
    rootComposable: 'Entry',
    executedComposables: [],
    activeScreenId: '',
    liveSlots: [],
  };

  public resetScrollPhysics(): void {
    this.scrollPhys.scrollY = 0;
    this.scrollPhys.scrollVel = 0;
    this.scrollPhys.sheetScrollY = 0;
    this.scrollPhys.sheetScrollVel = 0;
    this.scrollPhys.pullOffset = 0;
    this.scrollPhys.sheetDrag = 0;
    this.scrollPhys.pagerDrag = 0;
    this.isTouchDragging = false;
    this.pendingTapHit = null;
    this.dragMoved = false;
  }

  public hitTest(x: number, y: number): SandboxHitControl | null {
    for (let i = this.controls.length - 1; i >= 0; i--) {
      const c = this.controls[i];
      if (x >= c.rect.x && x <= c.rect.x + c.rect.w && y >= c.rect.y && y <= c.rect.y + c.rect.h) {
        return c;
      }
    }
    return null;
  }

  private isInsidePhoneScreen(x: number, y: number): boolean {
    const r = this.phoneScreenRect;
    return Boolean(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  }

  public handleKeyDown(key: string, shiftKey: boolean, state: SandboxState): boolean {
    if (!state.activeAppId) return false;
    return dispatchComposeKeyDown(state.activeAppId, state.activeScreenId, key, shiftKey);
  }

  public handleWheel(deltaY: number, state: SandboxState): boolean {
    if (this.maxScrollY <= 0) return false;
    const prevY = state.scrollY;
    this.scrollPhys.scrollY = prevY;
    // Instant tactile displacement + smooth WASM SIMD64x2 velocity impulse for 120 FPS easing
    const immediate = clamp(prevY + deltaY * 0.14, 0, this.maxScrollY);
    this.scrollPhys.scrollY = immediate;
    state.scrollY = immediate;
    this.scrollPhys.scrollVel = clamp(this.scrollPhys.scrollVel + deltaY * 6.2, -5200, 5200);
    return immediate !== prevY || Math.abs(this.scrollPhys.scrollVel) > 4;
  }

  public step(dtSec: number, state: SandboxState): boolean {
    const appScreenKey = `${state.activeAppId}:${state.activeScreenId}`;
    if (appScreenKey !== this.lastAppScreenKey) {
      this.lastAppScreenKey = appScreenKey;
      this.resetScrollPhysics();
      this.scrollPhys.scrollY = state.scrollY;
    }

    let scrollActive = false;
    if (!this.isTouchDragging && this.maxScrollY > 0) {
      this.scrollPhys.scrollY = state.scrollY;
      if (this.lastWasmRuntime) {
        scrollActive = this.lastWasmRuntime.stepScrollPhysicsF64x2(
          this.scrollPhys,
          dtSec,
          this.maxScrollY,
          0,
          false,
        );
      } else if (Math.abs(this.scrollPhys.scrollVel) > 4) {
        const dt = Math.max(0.001, Math.min(0.05, dtSec));
        this.scrollPhys.scrollY = clamp(
          this.scrollPhys.scrollY + this.scrollPhys.scrollVel * dt,
          0,
          this.maxScrollY,
        );
        this.scrollPhys.scrollVel *= Math.exp(-5.4 * dt);
        if (Math.abs(this.scrollPhys.scrollVel) <= 4) this.scrollPhys.scrollVel = 0;
        scrollActive = this.scrollPhys.scrollVel !== 0;
      }
      state.scrollY = this.scrollPhys.scrollY;
    }

    const animActive = (this.lastVmResult.activeAnimCount ?? 0) > 0;
    return scrollActive || animActive || this.isTouchDragging;
  }

  public handlePointerMove(x: number, y: number, state?: SandboxState): { cursor: string; changed: boolean } {
    if (this.activeSliderControl?.onDrag) {
      this.activeSliderControl.onDrag(x);
      return { cursor: 'ew-resize', changed: true };
    }
    if (this.isTouchDragging && state) {
      const now = performance.now();
      const totalDist = Math.hypot(x - this.dragStartX, y - this.dragStartY);
      if (totalDist > 6) {
        this.dragMoved = true;
        this.pendingTapHit = null;
        if (this.activePressedControl) {
          this.activePressedControl.onPressChange?.(false);
          this.activePressedControl = null;
        }
      }
      if (this.dragMoved && this.maxScrollY > 0) {
        const dyPx = y - this.dragLastY;
        const dyDp = dyPx / Math.max(0.1, this.phoneScaleY);
        const dtSec = Math.max(0.004, (now - this.dragLastTimeMs) / 1000);
        const instVel = -dyDp / dtSec;
        this.dragVelocityDpPerSec = this.dragVelocityDpPerSec * 0.45 + instVel * 0.55;
        const nextY = clamp(state.scrollY - dyDp, 0, this.maxScrollY);
        state.scrollY = nextY;
        this.scrollPhys.scrollY = nextY;
      }
      this.dragLastY = y;
      this.dragLastTimeMs = now;
      return { cursor: this.dragMoved ? 'grabbing' : 'pointer', changed: this.dragMoved };
    }
    const hit = this.hitTest(x, y);
    const nextId = hit?.id ?? '';
    const changed = nextId !== this.hoveredId;
    this.hoveredId = nextId;
    return { cursor: hit ? (hit.onDrag ? 'ew-resize' : 'pointer') : 'default', changed };
  }

  public handlePointerDown(x: number, y: number, state?: SandboxState): boolean {
    const hit = this.hitTest(x, y);
    if (hit?.onPressChange) {
      this.activePressedControl = hit;
      hit.onPressChange(true);
    }
    if (hit?.onDrag) {
      this.activeSliderControl = hit;
      hit.onDrag(x);
      return true;
    }
    if (state && this.isInsidePhoneScreen(x, y) && this.maxScrollY > 0) {
      this.isTouchDragging = true;
      this.dragStartX = x;
      this.dragStartY = y;
      this.dragLastY = y;
      this.dragLastTimeMs = performance.now();
      this.dragVelocityDpPerSec = 0;
      this.dragMoved = false;
      this.pendingTapHit = hit;
      this.scrollPhys.scrollVel = 0;
      this.scrollPhys.scrollY = state.scrollY;
      return true;
    }
    if (!hit) return false;
    hit.action();
    return true;
  }

  public handlePointerUp(): boolean {
    this.activeSliderControl = null;
    let woke = false;
    if (this.activePressedControl) {
      this.activePressedControl.onPressChange?.(false);
      this.activePressedControl = null;
      woke = true;
    }
    if (this.isTouchDragging) {
      this.isTouchDragging = false;
      if (!this.dragMoved && this.pendingTapHit) {
        this.pendingTapHit.action();
        woke = true;
      } else if (this.dragMoved && Math.abs(this.dragVelocityDpPerSec) > 35) {
        this.scrollPhys.scrollVel = clamp(this.dragVelocityDpPerSec, -5200, 5200);
        woke = true;
      }
      this.pendingTapHit = null;
      this.dragMoved = false;
      return woke;
    }
    return woke;
  }

  public getControlRects(): Record<string, Rect> {
    const out: Record<string, Rect> = {};
    for (const c of this.controls) {
      out[c.id] = c.rect;
    }
    return out;
  }

  public getLastVmResult(): ComposeVMResult {
    return this.lastVmResult;
  }

  public render(
    state: SandboxState,
    palette: M3Palette,
    viewportW: number,
    viewportH: number,
    elapsedSec: number,
    sdf: SdfBatchRenderer,
    text: TextEngine,
    composeSurface: ComposeWebGLSurface,
    cb: SandboxCallbacks,
    dtSec = 1 / 60,
  ): number {
    this.controls = [];
    this.maxScrollY = 0;
    const p = palette;
    const isDesktop = viewportW >= 960;
    const activeApp = getActiveApp(state);
    let drawCalls = 0;

    sdf.begin();
    text.begin();

    // 1. Studio backdrop
    sdf.push({ x: 0, y: 0, w: viewportW, h: viewportH, fill: p.surface });

    // 2. Top Studio Bar (100% dynamic app tabs from `state.bundle.apps`)
    const barH = isDesktop ? 58 : 60;
    const padX = isDesktop ? 36 : 14;
    sdf.push({ x: 0, y: 0, w: viewportW, h: barH, fill: p.surfaceContainerLow });
    sdf.push({ x: 0, y: barH - 1, w: viewportW, h: 1, fill: withAlpha(p.outlineVariant, 0.65) });

    const btnSize = isDesktop ? 38 : 40;
    const btnGap = isDesktop ? 10 : 8;
    const closeRect: Rect = {
      x: viewportW - padX - btnSize,
      y: Math.round((barH - btnSize) * 0.5),
      w: btnSize,
      h: btnSize,
    };
    const modeRect: Rect = { x: closeRect.x - btnSize - btnGap, y: closeRect.y, w: btnSize, h: btnSize };
    const recompileW = isDesktop ? 134 : btnSize;
    const recompileRect: Rect = { x: modeRect.x - recompileW - btnGap, y: closeRect.y, w: recompileW, h: btnSize };

    const apps = state.bundle.apps;
    const availSegW = isDesktop ? 248 : Math.max(128, recompileRect.x - padX - 10);
    const tabW = isDesktop
      ? Math.min(120, Math.max(88, Math.floor(240 / Math.max(1, apps.length))))
      : Math.min(96, Math.max(58, Math.floor((availSegW - 8) / Math.max(1, apps.length))));
    const segW = Math.min(availSegW, Math.max(112, apps.length * tabW + 8));
    const segH = isDesktop ? 38 : 40;
    const segX = padX;
    const segY = Math.round((barH - segH) * 0.5);
    sdf.push({ x: segX, y: segY, w: segW, h: segH, radius: segH * 0.5, fill: p.surfaceContainerHigh });

    for (let i = 0; i < apps.length; i++) {
      const app = apps[i];
      const active = activeApp?.appId === app.appId;
      const bx = segX + 4 + i * tabW;
      const by = segY + 3;
      const bh = segH - 6;
      if (active) {
        sdf.push({ x: bx, y: by, w: tabW, h: bh, radius: bh * 0.5, fill: p.primary });
      }
      text.drawText(
        app.displayName,
        bx + tabW * 0.5,
        by + (bh - 13) * 0.5,
        FONT_LABEL,
        active ? p.onPrimary : p.onSurfaceVariant,
        'center',
        tabW - 10,
      );
      this.controls.push({
        id: `sb-app-${app.appId}`,
        rect: { x: bx, y: by, w: tabW, h: bh },
        action: () => {
          this.resetScrollPhysics();
          selectSandboxApp(state, app.appId);
          cb.onWake();
        },
      });
    }

    if (isDesktop) {
      const b = state.bundle;
      const simdTag = this.lastVmResult.wasmInfo?.simdEnabled ? 'WASM SIMD64x2' : 'WASM';
      const meta = `Universal Kotlin ${simdTag} · ${b.totalComposables} @Composables · ${b.totalAstNodes} AST · ${b.totalVectors} XML Vectors`;
      const metaLeft = segX + segW + 20;
      const metaRight = recompileRect.x - 16;
      if (metaRight - metaLeft > 180) {
        text.drawText(
          meta,
          (metaLeft + metaRight) * 0.5,
          Math.round((barH - 12) * 0.5),
          FONT_MONO,
          p.onSurfaceVariant,
          'center',
          metaRight - metaLeft,
        );
      }
    }

    // Live In-Browser Universal Kotlin Recompiler button
    sdf.push({
      x: recompileRect.x,
      y: recompileRect.y,
      w: recompileRect.w,
      h: recompileRect.h,
      radius: recompileRect.h * 0.5,
      fill: this.recompiling
        ? p.tertiaryContainer
        : this.hoveredId === 'sb-recompile'
          ? p.primary
          : p.primaryContainer,
    });
    text.drawText(
      isDesktop ? (this.recompiling ? 'Compiling…' : '↻ Recompile Live') : this.recompiling ? '…' : '↻',
      recompileRect.x + recompileRect.w * 0.5,
      recompileRect.y + (isDesktop ? 12 : 11),
      isDesktop ? FONT_SM : { family: 'sans', weight: 700, size: 16 },
      this.hoveredId === 'sb-recompile' ? p.onPrimary : p.onPrimaryContainer,
      'center',
    );
    this.controls.push({
      id: 'sb-recompile',
      rect: recompileRect,
      action: () => {
        if (this.recompiling) return;
        this.recompiling = true;
        cb.onToast('Auto-discovering & recompiling .kt from GitHub…');
        cb.onWake();
        void recompileLiveFromGitHub(state.bundle)
          .then(({ bundle, summary }) => {
            applyCompiledBundle(state, bundle);
            this.recompiling = false;
            cb.onToast(
              `Compiled ${summary.appsCompiled} apps · ${summary.totalComposables} @Composables · ${summary.totalAstNodes} AST in ${summary.elapsedMs}ms`,
            );
            cb.onWake();
          })
          .catch((err) => {
            this.recompiling = false;
            cb.onToast(`Live fetch skipped (${err instanceof Error ? err.message : 'offline'}) · using compiled IR`);
            cb.onWake();
          });
      },
    });

    sdf.push({
      x: modeRect.x,
      y: modeRect.y,
      w: modeRect.w,
      h: modeRect.h,
      radius: modeRect.h * 0.5,
      fill: this.hoveredId === 'sb-mode' ? p.surfaceContainerHighest : p.surfaceContainerHigh,
    });
    sdf.pushIcon(
      SdfIconId.SunMoon,
      modeRect.x + modeRect.w * 0.5,
      modeRect.y + modeRect.h * 0.5,
      17,
      p.primary,
      state.mode === 'dark' ? 1 : 0,
    );
    this.controls.push({
      id: 'sb-mode',
      rect: modeRect,
      action: () => {
        state.mode = state.mode === 'dark' ? 'light' : 'dark';
        cb.onSyncPalette(modeRect.x + modeRect.w * 0.5, modeRect.y + modeRect.h * 0.5);
      },
    });

    sdf.push({
      x: closeRect.x,
      y: closeRect.y,
      w: closeRect.w,
      h: closeRect.h,
      radius: closeRect.h * 0.5,
      fill: this.hoveredId === 'sb-close' ? p.surfaceContainerHighest : p.surfaceContainerHigh,
    });
    sdf.pushIcon(SdfIconId.Close, closeRect.x + closeRect.w * 0.5, closeRect.y + closeRect.h * 0.5, 14, p.onSurface);
    this.controls.push({
      id: 'sb-close',
      rect: closeRect,
      action: () => cb.onClose(),
    });

    // 3. Stage Geometry: Portrait POCO F7 Hardware Shell + Right Universal Inspector
    const contentTop = barH + (isDesktop ? 20 : 10);
    const contentH = viewportH - contentTop - (isDesktop ? 20 : 10);
    const phoneW = isDesktop ? Math.min(392, Math.floor(viewportW * 0.34)) : Math.min(378, viewportW - 16);
    const phoneH = Math.min(776, contentH);
    const gap = 36;
    const rightW = isDesktop ? Math.min(548, viewportW - phoneW - gap - 92) : 0;
    const totalW = isDesktop ? phoneW + gap + rightW : phoneW;
    const phoneX = Math.round((viewportW - totalW) * 0.5);
    const phoneY = contentTop + Math.round((contentH - phoneH) * 0.5);

    const bezel = isDesktop ? 10 : 8;
    const outerR = isDesktop ? 38 : 30;
    sdf.push({
      x: phoneX,
      y: phoneY,
      w: phoneW,
      h: phoneH,
      radius: outerR,
      fill: p.mode === 'light' ? [0.14, 0.15, 0.16, 1] : [0.22, 0.23, 0.25, 1],
    });
    const portraitScreenRect: Rect = {
      x: phoneX + bezel,
      y: phoneY + bezel,
      w: phoneW - bezel * 2,
      h: phoneH - bezel * 2,
    };
    const portraitInnerRadius = outerR - bezel;
    this.phoneScreenRect = portraitScreenRect;

    // 4. Execute Universal Kotlin + Jetpack Compose VM BEFORE drawing inspector
    //    so the right-hand inspector displays the exact live execution trace for this frame!
    if (activeApp) {
      const logicalW = 392;
      const logicalH = Math.round((portraitScreenRect.h / Math.max(1, portraitScreenRect.w)) * logicalW);
      const scaleX = portraitScreenRect.w / logicalW;
      const scaleY = portraitScreenRect.h / logicalH;
      this.phoneScaleY = scaleY;
      this.lastWasmRuntime = getAppWasmRuntime(activeApp);
      const { ctx, resized } = composeSurface.prepareContext(logicalW, logicalH, 2);

      const rc: ComposeRenderContext = {
        ctx,
        widthDp: logicalW,
        heightDp: logicalH,
        screenRect: portraitScreenRect,
        hoveredId: this.hoveredId,
        allowPixelReuse: !resized,
        registerHit: (id, xDp, yDp, wDp, hDp, action, onDrag, onPressChange) => {
          this.controls.push({
            id,
            rect: {
              x: portraitScreenRect.x + xDp * scaleX,
              y: portraitScreenRect.y + yDp * scaleY,
              w: wDp * scaleX,
              h: hDp * scaleY,
            },
            action,
            onDrag,
            onPressChange,
          });
        },
      };

      this.lastVmResult = executeUniversalComposeApp(
        rc,
        activeApp,
        state.activeScreenId,
        state.scrollY,
        p,
        state.bundle.vectors,
        cb,
        (targetClass) => {
          const matched = activeApp.screens.find(
            (s) =>
              s.activityClass === targetClass ||
              s.id === targetClass.toLowerCase().replace(/activity$/, ''),
          );
          if (matched) {
            this.resetScrollPhysics();
            selectSandboxScreen(state, matched.id);
          }
          cb.onWake();
        },
        dtSec,
      );
      if (this.lastVmResult.routeChanged) {
        this.resetScrollPhysics();
        state.scrollY = 0;
      }
      this.maxScrollY = this.lastVmResult.maxScrollY;
    } else {
      sdf.push({
        x: portraitScreenRect.x,
        y: portraitScreenRect.y,
        w: portraitScreenRect.w,
        h: portraitScreenRect.h,
        radius: portraitInnerRadius,
        fill: p.surfaceContainer,
      });
      text.drawText(
        'Loading Yasvara Sandbox…',
        portraitScreenRect.x + portraitScreenRect.w * 0.5,
        portraitScreenRect.y + portraitScreenRect.h * 0.46,
        FONT_H2,
        p.onSurface,
        'center',
        portraitScreenRect.w - 36,
      );
      text.drawText(
        'Decompressing Compose IR',
        portraitScreenRect.x + portraitScreenRect.w * 0.5,
        portraitScreenRect.y + portraitScreenRect.h * 0.46 + 26,
        FONT_SM,
        p.onSurfaceVariant,
        'center',
        portraitScreenRect.w - 36,
      );
    }

    // 5. Right Universal Kotlin Compose VM Inspector (desktop)
    if (isDesktop && rightW > 220 && activeApp) {
      this.pushUniversalInspectorPanel(state, p, phoneX + phoneW + gap, phoneY, rightW, phoneH, sdf, text, cb);
    }

    drawCalls += sdf.flush(viewportW, viewportH, elapsedSec);
    drawCalls += text.flush(viewportW, viewportH);

    // 6. Composite Recompiled Kotlin Compose App Surface inside POCO F7 Screen
    if (activeApp) {
      drawCalls += composeSurface.compositeToScreen(
        portraitScreenRect,
        portraitInnerRadius,
        viewportW,
        viewportH,
        !this.lastVmResult.reusedPixelFrame,
      );
    }

    return drawCalls;
  }

  // ===========================================================================
  // 100% UNIVERSAL KOTLIN COMPOSE VM INSPECTOR PANEL
  // Works identically for ANY compiled Android Jetpack Compose repository.
  // ===========================================================================
  private pushUniversalInspectorPanel(
    state: SandboxState,
    p: M3Palette,
    rx: number,
    ry: number,
    rightW: number,
    rh: number,
    sdf: SdfBatchRenderer,
    text: TextEngine,
    cb: SandboxCallbacks,
  ): void {
    const app = getActiveApp(state);
    if (!app) return;

    // --- Card 1: Auto-Discovered Repository & Screens ---
    const screens = app.screens.slice(0, 12);
    const cols = 4;
    const screenRows = Math.max(1, Math.ceil(screens.length / cols));
    const card1H = 104 + screenRows * 36;
    sdf.push({ x: rx, y: ry, w: rightW, h: card1H, radius: 28, fill: p.surfaceContainer });

    text.drawText(`${app.displayName}@${app.commit}`, rx + 24, ry + 18, FONT_H2, p.onSurface, 'left', rightW - 140);
    const repoBtn: Rect = { x: rx + rightW - 114, y: ry + 12, w: 92, h: 28 };
    sdf.push({ x: repoBtn.x, y: repoBtn.y, w: 92, h: 28, radius: 14, fill: p.primaryContainer });
    text.drawText('GitHub ↗', repoBtn.x + 46, repoBtn.y + 7, FONT_SM, p.onPrimaryContainer, 'center');
    this.controls.push({
      id: 'sb-open-repo',
      rect: repoBtn,
      action: () => cb.onOpenUrl(`https://github.com/${app.repo}`),
    });

    const statsLine =
      `${app.ktFilesCompiled} .kt · ${Object.keys(app.composables).length} @Composables · ` +
      `${Object.keys(app.enums).length} enums · ${Object.keys(app.strings).length} strings.xml · ${app.totalAstNodes} AST`;
    text.drawText(statsLine, rx + 24, ry + 46, FONT_MONO, p.onSurfaceVariant, 'left', rightW - 48);

    text.drawText(
      `Auto-Discovered Activities & Screens (${app.screens.length})`,
      rx + 24,
      ry + 72,
      FONT_SM,
      p.primary,
      'left',
      rightW - 48,
    );

    const sGap = 6;
    const sW = Math.floor((rightW - 48 - sGap * (cols - 1)) / cols);
    for (let i = 0; i < screens.length; i++) {
      const sc = screens[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const sx = rx + 24 + col * (sW + sGap);
      const sy = ry + 96 + row * 36;
      const active = state.activeScreenId === sc.id || this.lastVmResult.activeScreenId === sc.id;
      sdf.push({
        x: sx,
        y: sy,
        w: sW,
        h: 28,
        radius: 14,
        fill: active ? p.primary : p.surfaceContainerHigh,
      });
      text.drawText(
        sc.label,
        sx + sW * 0.5,
        sy + 7,
        FONT_XS,
        active ? p.onPrimary : p.onSurface,
        'center',
        sW - 10,
      );
      this.controls.push({
        id: `sb-screen-${sc.id}`,
        rect: { x: sx, y: sy, w: sW, h: 28 },
        action: () => {
          selectSandboxScreen(state, sc.id);
          cb.onWake();
        },
      });
    }

    // --- Card 2: Live Kotlin VM Execution Trace & Remember State Slots ---
    const card2Y = ry + card1H + 16;
    const card2H = 216;
    sdf.push({ x: rx, y: card2Y, w: rightW, h: card2H, radius: 28, fill: p.surfaceContainerLow });

    text.drawText('Live Kotlin VM Execution Trace', rx + 24, card2Y + 18, FONT_H2, p.onSurface);
    text.drawText(
      `root: ${this.lastVmResult.rootComposable}`,
      rx + rightW - 24,
      card2Y + 20,
      FONT_MONO_BOLD,
      p.primary,
      'right',
      rightW * 0.45,
    );

    const traceStr =
      this.lastVmResult.executedComposables.length > 0
        ? this.lastVmResult.executedComposables.slice(0, 10).join(' → ')
        : '(idle)';
    text.drawWrappedText(
      traceStr,
      rx + 24,
      card2Y + 46,
      rightW - 48,
      FONT_MONO,
      p.onSurfaceVariant,
      1.45,
      2,
    );

    sdf.push({
      x: rx + 24,
      y: card2Y + 90,
      w: rightW - 48,
      h: 1,
      fill: withAlpha(p.outlineVariant, 0.55),
    });

    text.drawText('Active remember / mutableStateOf Slots', rx + 24, card2Y + 102, FONT_SM, p.primary);
    const slots = this.lastVmResult.liveSlots.slice(0, 4);
    if (slots.length === 0) {
      text.drawText(
        'Interact with buttons, tabs, or switches inside the phone to mutate live Kotlin state.',
        rx + 24,
        card2Y + 128,
        FONT_SM,
        p.onSurfaceVariant,
        'left',
        rightW - 48,
      );
    } else {
      for (let i = 0; i < slots.length; i++) {
        const sl = slots[i];
        const ly = card2Y + 126 + i * 20;
        text.drawText(sl.key, rx + 24, ly, FONT_MONO, p.onSurfaceVariant, 'left', (rightW - 60) * 0.58);
        text.drawText(sl.value, rx + rightW - 24, ly, FONT_MONO_BOLD, p.onSurface, 'right', (rightW - 60) * 0.4);
      }
    }

    // --- Card 3: Live MaterialTheme.colorScheme (OKLab) + Seed Switcher ---
    const card3Y = card2Y + card2H + 16;
    const card3H = Math.max(180, ry + rh - card3Y);
    sdf.push({ x: rx, y: card3Y, w: rightW, h: card3H, radius: 28, fill: p.surfaceContainerLow });

    text.drawText('MaterialTheme.colorScheme (OKLab)', rx + 24, card3Y + 18, FONT_H2, p.onSurface, 'left', rightW - 168);

    // Compact live seed switcher dots (updates MaterialTheme.colorScheme in real time)
    const dotSize = 22;
    const dotGap = 8;
    const dotsTotalW = YASVARA_SEEDS.length * dotSize + (YASVARA_SEEDS.length - 1) * dotGap;
    const dotsX = rx + rightW - 24 - dotsTotalW;
    const dotsY = card3Y + 15;
    for (let i = 0; i < YASVARA_SEEDS.length; i++) {
      const spec = YASVARA_SEEDS[i];
      const dx = dotsX + i * (dotSize + dotGap);
      const selected = state.seed === spec.id;
      if (selected) {
        sdf.push({
          x: dx - 2,
          y: dotsY - 2,
          w: dotSize + 4,
          h: dotSize + 4,
          radius: (dotSize + 4) * 0.5,
          borderWidth: 2,
          fill: [0, 0, 0, 0],
          stroke: p.primary,
        });
      }
      sdf.push({
        x: dx + 2,
        y: dotsY + 2,
        w: dotSize - 4,
        h: dotSize - 4,
        radius: (dotSize - 4) * 0.5,
        fill: spec.swatch,
      });
      this.controls.push({
        id: `sb-seed-${spec.id}`,
        rect: { x: dx - 2, y: dotsY - 2, w: dotSize + 4, h: dotSize + 4 },
        action: () => {
          state.seed = spec.id as SeedId;
          cb.onSyncPalette(dx + dotSize * 0.5, dotsY + dotSize * 0.5);
        },
      });
    }

    const tokens: readonly { name: string; col: RGBA }[] = [
      { name: 'primary', col: p.primary },
      { name: 'primaryContainer', col: p.primaryContainer },
      { name: 'secondary', col: p.secondary },
      { name: 'secondaryContainer', col: p.secondaryContainer },
      { name: 'tertiary', col: p.tertiary },
      { name: 'tertiaryContainer', col: p.tertiaryContainer },
      { name: 'surface', col: p.surface },
      { name: 'surfaceContainer', col: p.surfaceContainer },
      { name: 'onSurface', col: p.onSurface },
      { name: 'outline', col: p.outline },
    ];
    const tColW = Math.floor((rightW - 60) / 2);
    const rowStep = Math.min(34, Math.max(24, Math.floor((card3H - 64) / 5)));
    for (let i = 0; i < tokens.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const tx = rx + 24 + col * (tColW + 12);
      const ty = card3Y + 52 + row * rowStep;
      if (ty + 22 > card3Y + card3H - 8) break;
      sdf.push({
        x: tx,
        y: ty,
        w: 20,
        h: 20,
        radius: 10,
        fill: tokens[i].col,
        stroke: p.outlineVariant,
        borderWidth: 1,
      });
      text.drawText(tokens[i].name, tx + 28, ty + 3, FONT_MONO, p.onSurface, 'left', tColW - 92);
      text.drawText(rgbaToHex(tokens[i].col), tx + tColW, ty + 3, FONT_MONO_BOLD, p.onSurfaceVariant, 'right');
    }
  }
}
