import {
  ARCH_CHAPTERS,
  BENTO_SUBSYSTEMS,
  DeviceRelease,
  FALLBACK_DEVICES,
  FALLBACK_REPOS,
  HERO_SPEC,
  NAV_ITEMS,
  PRIVACY_CHAPTERS,
  RepoEntry,
  SECURITY_ROWS,
} from '../data/content';
import { detectSoftwareWebGL } from '../engine/glUtils';
import { InputController } from '../engine/input';
import {
  buildHitTargets,
  computePageLayout,
  HitTarget,
  hitTestLayout,
  PageLayout,
  Rect,
} from '../engine/layout';
import {
  generateM3Palette,
  M3Palette,
  RGBA,
  SeedId,
  ThemeMode,
  withAlpha,
  YASVARA_SEEDS,
} from '../engine/m3Color';
import { computeScrollChoreography, ScrollChoreography, ScrollController } from '../engine/scroll';
import { SdfBatchRenderer, SdfIconId, SdfShapeType } from '../engine/sdfBatch';
import { clamp, lerp, Spring, SPRING_PRESETS } from '../engine/spring';
import { TextEngine, TextStyle } from '../engine/textEngine';
import { getYasvaraWasmKernel } from '../engine/wasmKernel';
import { probeWebGpuCompute, WebGpuComputeReport } from '../engine/webgpuCompute';
import type { CompiledComposeBundle } from '../compose/composeIR';
import { ComposeWebGLSurface } from '../compose/ComposeSurface';
import { registerNetworkWakeListener } from '../compose/kotlinStdlibNetwork';
import { ArchSchematicRenderer } from '../scenes/archSchematicShader';
import { BentoMicroShaderRenderer } from '../scenes/bentoMicroShaders';
import { BootRevealRenderer } from '../scenes/bootShader';
import { PhoneHardwareRenderer } from '../scenes/phoneRenderer';
import { PrivacySchematicRenderer } from '../scenes/privacySchematicShader';
import { RadialWaveTransition } from '../scenes/waveTransition';
import { SandboxOverlayRenderer } from './SandboxOverlay';
import {
  applyCompiledBundle,
  createDefaultSandboxState,
  getActiveApp,
  SandboxAppId,
  SandboxState,
  selectSandboxApp,
} from './sandboxState';

export interface YasvaraHost {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly viewportW: number;
  readonly viewportH: number;
  readonly dpr: number;
  readonly reducedMotion: boolean;
  readonly autostart: boolean;
  readonly baseUrl: string;
  readonly thread: 'worker' | 'main';
  readonly onCursor: (cursor: string) => void;
  readonly onOpenUrl: (url: string) => void;
  readonly onCopyText: (text: string) => void;
  readonly onThemeColor: (rgb: string) => void;
  readonly onStateSync: (dataset: Record<string, string>, state: Record<string, unknown>) => void;
}

const FONT_KICKER: TextStyle = { family: 'mono', weight: 400, size: 12.5 };
const FONT_MONO_SM: TextStyle = { family: 'mono', weight: 400, size: 12 };
const FONT_MONO_MD: TextStyle = { family: 'mono', weight: 600, size: 13 };
const FONT_NAV: TextStyle = { family: 'sans', weight: 600, size: 13.5 };
const FONT_BRAND: TextStyle = { family: 'sans', weight: 700, size: 16 };
const FONT_BTN: TextStyle = { family: 'sans', weight: 600, size: 14 };
const FONT_BODY: TextStyle = { family: 'sans', weight: 400, size: 16 };
const FONT_BODY_SM: TextStyle = { family: 'sans', weight: 400, size: 14 };
const FONT_CARD_TITLE: TextStyle = { family: 'sans', weight: 700, size: 19 };
const FONT_SECTION_TITLE: TextStyle = { family: 'sans', weight: 700, size: 32 };
const FONT_SECTION_TITLE_SM: TextStyle = { family: 'sans', weight: 700, size: 25 };

export class YasvaraApp {
  private readonly host: YasvaraHost;
  private readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  private readonly gl: WebGL2RenderingContext;
  private readonly isSoftwareGl: boolean;
  private readonly rendererName: string;

  private readonly sdf: SdfBatchRenderer;
  private readonly text: TextEngine;
  private readonly boot: BootRevealRenderer;
  private readonly wave: RadialWaveTransition;
  private readonly phone: PhoneHardwareRenderer;
  private readonly archShader: ArchSchematicRenderer;
  private readonly privacyShader: PrivacySchematicRenderer;
  private readonly bentoShader: BentoMicroShaderRenderer;
  private readonly composeSurface: ComposeWebGLSurface;
  private readonly sandboxOverlay = new SandboxOverlayRenderer();
  private readonly sandbox: SandboxState = createDefaultSandboxState();

  private readonly scroll = new ScrollController();
  private readonly input: InputController;

  private palette: M3Palette = generateM3Palette('rimba', 'light');
  private devices: readonly DeviceRelease[] = FALLBACK_DEVICES;
  private repos: readonly RepoEntry[] = FALLBACK_REPOS;
  private webgpuReport: WebGpuComputeReport = {
    available: false,
    adapterName: 'none',
    workgroups: 0,
    threads: 0,
    computeMs: 0,
  };

  private viewportW = 1440;
  private viewportH = 900;
  private pixelW = 1440;
  private pixelH = 900;
  private rawDpr = 1;
  private dpr = 1;
  private layout: PageLayout;
  private hitTargets: HitTarget[] = [];

  private reducedMotion = false;
  private hidden = false;
  private rafId: number | null = null;
  private lastTs = 0;
  private lastStepDt = 1 / 60;
  private elapsedSec = 0;
  private idleCooldown = 1.2;

  private bootProgress = 0;

  private readonly modeIconSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private readonly navLeadX = new Spring(0, SPRING_PRESETS.snappy);
  private readonly navTrailX = new Spring(0, SPRING_PRESETS.liquidNav);
  private readonly navPillW = new Spring(92, SPRING_PRESETS.liquidNav);
  private navSpringInit = false;

  private readonly hoverSprings = new Map<string, Spring>();

  private readonly phoneYawOffset = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private readonly phonePitchOffset = new Spring(0.06, SPRING_PRESETS.expressiveSpatial);

  private archImpulseUvX = 0.5;
  private archImpulseUvY = 0.5;
  private archImpulseAge = 5.0;

  private samarPinX = 0.56;
  private samarPinY = 0.42;

  private modalCardIndex: number | null = null;
  private modalSourceRect: Rect | null = null;
  private readonly modalSpring = new Spring(0, SPRING_PRESETS.sharedElement);
  private modalShaderPulse = 0;

  private toastText = '';
  private toastTimer = 0;
  private readonly toastSpring = new Spring(0, SPRING_PRESETS.snappy);

  // Collapsed by default for a calm, uncluttered footer
  private telemetryExpanded = false;
  private lastDrawCalls = 0;
  private lastFrameMs = 0;
  private smoothedFps = 60;
  private activeShadersCount = 0;

  private lastPinnedHeroY = 0;
  private lastArchVisible = false;
  private lastArchPinY = 0;
  private lastPrivacyVisible = false;
  private lastPrivacyPinY = 0;
  private lastChoreo: ScrollChoreography;

  private destroyed = false;

  constructor(host: YasvaraHost) {
    this.host = host;
    this.canvas = host.canvas;
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) {
      throw new Error('WebGL2 context unavailable in this browser.');
    }
    this.gl = gl;

    const sw = detectSoftwareWebGL(gl);
    this.isSoftwareGl = sw.isSoftware;
    this.rendererName = sw.rendererName;

    this.reducedMotion = host.reducedMotion;
    if (host.autostart || this.reducedMotion) {
      this.bootProgress = 1;
    }

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    this.rawDpr = Math.max(1, host.dpr || 1);
    this.dpr = this.isSoftwareGl ? 1 : Math.min(this.rawDpr, 2.0);
    const atlasDpr = this.isSoftwareGl ? 1.5 : Math.min(this.rawDpr, 2.5);

    this.sdf = new SdfBatchRenderer(gl);
    this.text = new TextEngine(gl, atlasDpr);
    this.boot = new BootRevealRenderer(gl);
    this.wave = new RadialWaveTransition(gl);
    this.phone = new PhoneHardwareRenderer(gl, this.isSoftwareGl);
    this.archShader = new ArchSchematicRenderer(gl);
    this.privacyShader = new PrivacySchematicRenderer(gl);
    this.bentoShader = new BentoMicroShaderRenderer(gl);
    this.composeSurface = new ComposeWebGLSurface(gl);

    this.layout = computePageLayout(host.viewportW, host.viewportH, this.repos.length);
    this.lastChoreo = computeScrollChoreography(0, this.layout.height, this.layout.bounds);

    this.input = new InputController({
      hitTest: (x, y) => this.hitTest(x, y),
      onWheel: (dy) => {
        if (this.modalCardIndex !== null) return;
        this.skipBootIfRunning();
        this.scroll.addWheelDelta(dy);
      },
      onTouchScrollStart: () => {
        if (this.modalCardIndex !== null) return;
        this.skipBootIfRunning();
        this.scroll.beginTouchDrag();
      },
      onTouchScrollMove: (dy) => {
        if (this.modalCardIndex !== null) return;
        this.scroll.moveTouchDrag(dy);
      },
      onTouchScrollEnd: () => {
        this.scroll.endTouchDrag();
      },
      onClick: (target, cx, cy) => this.handleClick(target, cx, cy),
      onPhoneDrag: (dx, dy) => {
        this.skipBootIfRunning();
        this.phoneYawOffset.setTarget(clamp(this.phoneYawOffset.target + dx * 0.012, -3.14, 3.14));
        this.phonePitchOffset.setTarget(clamp(this.phonePitchOffset.target + dy * 0.008, -0.55, 0.55));
      },
      onSamarDrag: (nx, ny) => {
        this.samarPinX = clamp(nx, 0.08, 0.92);
        this.samarPinY = clamp(ny, 0.08, 0.92);
      },
      onKeyDown: (key, shiftKey) => this.handleKeyDown(key, shiftKey),
      onCursorChange: (cursor) => this.host.onCursor(cursor),
      onAnyActivity: () => this.wake(1.2),
    });

    if ('addEventListener' in this.canvas) {
      this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    }

    this.setViewport(host.viewportW, host.viewportH, this.rawDpr);
    void this.loadData();
    void this.text.loadWebFonts(() => this.wake(0.6));
    registerNetworkWakeListener(() => this.wake(0.8));
    void probeWebGpuCompute().then((report) => {
      this.webgpuReport = report;
      if (report.available) {
        this.wake(0.4);
      }
      this.syncDataAttributes();
    });
    this.syncDataAttributes();
    this.wake(1.4);
  }

  private skipBootIfRunning(): void {
    if (this.bootProgress < 1) {
      this.bootProgress = 1;
    }
  }

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    if (this.rafId !== null) {
      globalThis.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  };

  public setViewport(width: number, height: number, dpr: number): void {
    const w = Math.max(320, width);
    const h = Math.max(540, height);
    this.viewportW = w;
    this.viewportH = h;
    this.rawDpr = Math.max(1, dpr || 1);
    this.dpr = this.isSoftwareGl ? 1 : Math.min(this.rawDpr, 2.0);
    this.pixelW = Math.round(w * this.dpr);
    this.pixelH = Math.round(h * this.dpr);

    this.canvas.width = this.pixelW;
    this.canvas.height = this.pixelH;
    this.text.setAtlasDpr(this.isSoftwareGl ? 1.5 : Math.min(this.rawDpr, 2.5));

    this.layout = computePageLayout(w, h, this.repos.length);
    this.scroll.setBounds(this.layout.bounds.totalHeight, h);
    this.rebuildHitTargets();
    this.wake(0.8);
  }

  public setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) {
      if (this.rafId !== null) {
        globalThis.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else {
      this.lastTs = performance.now();
      this.wake(0.8);
    }
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.wake(0.4);
  }

  public onWheel(deltaY: number): void {
    if (this.sandbox.open) {
      if (this.sandboxOverlay.handleWheel(deltaY, this.sandbox)) {
        this.wake(0.8);
      }
      return;
    }
    this.input.handleWheel(deltaY);
  }

  public onPointerDown(pointerId: number, x: number, y: number, pointerType: string): void {
    if (this.sandbox.open) {
      this.skipBootIfRunning();
      if (this.sandboxOverlay.handlePointerDown(x, y, this.sandbox)) {
        this.wake(1.0);
      }
      return;
    }
    this.input.handlePointerDown(pointerId, x, y, pointerType);
  }

  public onPointerMove(pointerId: number, x: number, y: number): void {
    if (this.sandbox.open) {
      const res = this.sandboxOverlay.handlePointerMove(x, y, this.sandbox);
      this.host.onCursor(res.cursor);
      if (res.changed) this.wake(0.8);
      return;
    }
    this.input.handlePointerMove(pointerId, x, y);
  }

  public onPointerUp(pointerId: number, x: number, y: number): void {
    if (this.sandbox.open) {
      if (this.sandboxOverlay.handlePointerUp()) {
        this.wake(1.0);
      }
      return;
    }
    this.input.handlePointerUp(pointerId, x, y);
  }

  public onPointerLeave(): void {
    if (this.sandbox.open) {
      this.sandboxOverlay.handlePointerUp();
      this.host.onCursor('default');
      return;
    }
    this.input.handlePointerLeave();
  }

  public onKeyDown(key: string, shiftKey: boolean): boolean {
    if (this.sandbox.open) {
      if (this.sandboxOverlay.handleKeyDown(key, shiftKey, this.sandbox)) {
        this.wake(0.6);
        return true;
      }
      if (key === 'Escape') {
        this.closeSandbox();
        return true;
      }
      return false;
    }
    return this.input.handleKeyDown(key, shiftKey);
  }

  public scrollTo(y: number, immediate = true): void {
    this.skipBootIfRunning();
    this.scroll.scrollTo(y, immediate);
    this.wake(0.5);
  }

  public scrollToAct(actIndex: number, immediate = true): void {
    this.skipBootIfRunning();
    const y = this.layout.navScrollTargets[clamp(actIndex, 0, this.layout.navScrollTargets.length - 1)] ?? 0;
    this.scroll.scrollTo(y, immediate);
    this.wake(0.5);
  }

  public setSeed(seed: SeedId): void {
    const dot = this.layout.nav.seedDots.find((d) => d.id === seed);
    const ox = dot ? dot.rect.x + dot.rect.w * 0.5 : this.viewportW * 0.8;
    const oy = dot ? dot.rect.y + dot.rect.h * 0.5 : 40;
    this.switchTheme(seed, this.palette.mode, ox, oy);
  }

  public setMode(mode: ThemeMode): void {
    const mt = this.layout.nav.modeToggle;
    this.switchTheme(this.palette.seed, mode, mt.x + mt.w * 0.5, mt.y + mt.h * 0.5);
  }

  public openBento(index: number): void {
    this.openBentoModal(index);
  }

  public closeModal(): void {
    this.closeBentoModal();
  }

  public openSandbox(app?: SandboxAppId): void {
    this.skipBootIfRunning();
    this.modalCardIndex = null;
    this.modalSourceRect = null;
    this.sandbox.open = true;
    if (app) {
      selectSandboxApp(this.sandbox, app);
    } else if (!this.sandbox.activeAppId && this.sandbox.bundle.apps.length > 0) {
      selectSandboxApp(this.sandbox, this.sandbox.bundle.apps[0].appId);
    }
    this.sandbox.seed = this.palette.seed;
    this.sandbox.mode = this.palette.mode;
    this.host.onCursor('default');
    this.wake(1.2);
  }

  public closeSandbox(): void {
    if (!this.sandbox.open) return;
    this.sandbox.open = false;
    this.sandboxOverlay.handlePointerUp();
    this.host.onCursor('default');
    this.wake(0.8);
  }

  private rebuildHitTargets(): void {
    this.hitTargets = buildHitTargets(this.layout, this.repos, this.modalCardIndex !== null);
  }

  private async loadData(): Promise<void> {
    try {
      const devicesUrl = new URL('data/devices.json', this.host.baseUrl).href;
      const reposUrl = new URL('data/repos.json', this.host.baseUrl).href;
      const compiledUrl = new URL('data/compiled-apps.json', this.host.baseUrl).href;
      const [devRes, repoRes, compiledRes] = await Promise.all([
        fetch(devicesUrl),
        fetch(reposUrl),
        fetch(compiledUrl),
      ]);
      if (devRes.ok) {
        const json = (await devRes.json()) as { devices?: DeviceRelease[] };
        if (Array.isArray(json.devices) && json.devices.length > 0) {
          this.devices = json.devices;
        }
      }
      if (repoRes.ok) {
        const json = (await repoRes.json()) as { repositories?: RepoEntry[] };
        if (Array.isArray(json.repositories) && json.repositories.length > 0) {
          this.repos = json.repositories;
          this.layout = computePageLayout(this.viewportW, this.viewportH, this.repos.length);
          this.scroll.setBounds(this.layout.bounds.totalHeight, this.viewportH);
          this.rebuildHitTargets();
        }
      }
      if (compiledRes.ok) {
        const bundle = (await compiledRes.json()) as CompiledComposeBundle;
        if (Array.isArray(bundle?.apps) && bundle.apps.length > 0) {
          applyCompiledBundle(this.sandbox, bundle);
        }
      }
      this.wake(0.6);
    } catch {
      // Fallback / bundled compiled data already active
    }
  }

  private getHoverSpring(id: string): Spring {
    let s = this.hoverSprings.get(id);
    if (!s) {
      s = new Spring(0, SPRING_PRESETS.snappy);
      this.hoverSprings.set(id, s);
    }
    return s;
  }

  private showToast(message: string): void {
    this.toastText = message;
    this.toastTimer = 2.6;
    this.toastSpring.setTarget(1);
    this.wake(2.8);
  }

  private switchTheme(nextSeed: SeedId, nextMode: ThemeMode, originX: number, originY: number): void {
    if (nextSeed === this.palette.seed && nextMode === this.palette.mode) return;
    this.sandbox.seed = nextSeed;
    this.sandbox.mode = nextMode;
    this.syncPaletteFromSandbox(originX, originY);
  }

  private syncPaletteFromSandbox(waveX?: number, waveY?: number): void {
    if (waveX !== undefined && waveY !== undefined) {
      this.wave.start(
        waveX,
        waveY,
        this.viewportW,
        this.viewportH,
        this.pixelW,
        this.pixelH,
        () => this.renderSceneContents(null),
        this.reducedMotion,
      );
    }
    const s = this.sandbox;
    this.palette = generateM3Palette(s.seed, s.mode, {
      style: s.style,
      vividness: s.vividness,
      contrast: s.contrast,
      pureBlack: s.pureBlack,
    });
    this.modeIconSpring.setTarget(s.mode === 'dark' ? 1 : 0);
    const surf = this.palette.surface;
    this.host.onThemeColor(
      `rgb(${Math.round(surf[0] * 255)}, ${Math.round(surf[1] * 255)}, ${Math.round(surf[2] * 255)})`,
    );
    this.wake(1.6);
  }

  private openBentoModal(index: number): void {
    const card = this.layout.bento.cards[index];
    if (!card) return;
    const screenY = card.rect.y - this.scroll.renderY;
    this.modalCardIndex = index;
    this.modalSourceRect = { x: card.rect.x, y: screenY, w: card.rect.w, h: card.rect.h };
    this.modalSpring.snap(0);
    this.modalSpring.setTarget(1);
    this.modalShaderPulse = 1;
    this.rebuildHitTargets();
    this.wake(1.4);
  }

  private closeBentoModal(): void {
    if (this.modalCardIndex === null) return;
    this.modalSpring.setTarget(0);
    this.wake(1.2);
  }

  private hitTest(x: number, y: number): HitTarget | null {
    return hitTestLayout(
      x,
      y,
      this.scroll.renderY,
      this.layout,
      this.hitTargets,
      this.modalCardIndex !== null,
      this.lastPinnedHeroY,
      this.lastArchVisible,
      this.lastArchPinY,
      this.lastPrivacyVisible,
      this.lastPrivacyPinY,
    );
  }

  private handleClick(target: HitTarget, cx: number, cy: number): void {
    this.skipBootIfRunning();
    switch (target.kind) {
      case 'nav-brand':
        this.scroll.scrollTo(0);
        break;
      case 'nav-item':
        if (target.index !== undefined) {
          this.scroll.scrollTo(this.layout.navScrollTargets[target.index] ?? 0);
        }
        break;
      case 'seed-dot':
        if (target.seedId) {
          this.switchTheme(target.seedId, this.palette.mode, cx, cy);
        }
        break;
      case 'mode-toggle': {
        const nextMode: ThemeMode = this.palette.mode === 'dark' ? 'light' : 'dark';
        this.switchTheme(this.palette.seed, nextMode, cx, cy);
        break;
      }
      case 'hero-download':
        this.scroll.scrollTo(this.layout.navScrollTargets[4]);
        break;
      case 'sandbox-launch':
        this.openSandbox();
        break;
      case 'hero-github':
      case 'footer-github':
      case 'repo-row': {
        const url = target.url ?? 'https://github.com/Yasvara';
        this.showToast(`Opening ${url.replace('https://', '')}`);
        this.host.onOpenUrl(url);
        break;
      }
      case 'arch-tab':
        if (target.index !== undefined) {
          const travel = Math.max(1, this.layout.bounds.archEnd - this.layout.bounds.archStart - this.viewportH);
          const frac = target.index / 3;
          this.scroll.scrollTo(this.layout.bounds.archStart + travel * frac + 2);
        }
        break;
      case 'arch-stage': {
        const r = target.rect;
        this.archImpulseUvX = clamp((cx - r.x) / Math.max(1, r.w), 0, 1);
        this.archImpulseUvY = clamp((cy - r.y) / Math.max(1, r.h), 0, 1);
        this.archImpulseAge = 0;
        this.wake(1.6);
        break;
      }
      case 'privacy-tab':
        if (target.index !== undefined) {
          const travel = Math.max(1, this.layout.bounds.privacyEnd - this.layout.bounds.privacyStart - this.viewportH);
          const frac = target.index / 2;
          this.scroll.scrollTo(this.layout.bounds.privacyStart + travel * frac + 2);
        }
        break;
      case 'privacy-stage': {
        const r = target.rect;
        this.samarPinX = clamp((cx - r.x) / Math.max(1, r.w), 0.08, 0.92);
        this.samarPinY = clamp((cy - r.y) / Math.max(1, r.h), 0.08, 0.92);
        this.wake(1.2);
        break;
      }
      case 'bento-card':
        if (target.index !== undefined) {
          this.openBentoModal(target.index);
        }
        break;
      case 'modal-close':
      case 'modal-backdrop':
        this.closeBentoModal();
        break;
      case 'modal-shader':
        this.modalShaderPulse = 1.0;
        this.wake(1.2);
        break;
      case 'release-download': {
        const dev = this.devices[0];
        this.showToast(`Opening ${dev.name} (${dev.branch})`);
        this.host.onOpenUrl(dev.downloadUrl);
        break;
      }
      case 'release-copy-sha': {
        const dev = this.devices[0];
        this.host.onCopyText(dev.sha256);
        this.showToast('Copied repo init command');
        break;
      }
      case 'telemetry-toggle':
        this.telemetryExpanded = !this.telemetryExpanded;
        this.wake(0.6);
        break;
      default:
        break;
    }
  }

  private handleKeyDown(key: string, shiftKey: boolean): boolean {
    this.skipBootIfRunning();
    if (key === 'Escape' && this.modalCardIndex !== null) {
      this.closeBentoModal();
      return true;
    }
    if (this.modalCardIndex !== null) return false;
    return this.scroll.handleKey(key, this.viewportH, shiftKey);
  }

  private wake(cooldownSec = 0.8): void {
    this.idleCooldown = Math.max(this.idleCooldown, cooldownSec);
    if (this.rafId === null && !this.hidden && !this.destroyed) {
      this.lastTs = performance.now();
      this.rafId = globalThis.requestAnimationFrame(this.frame);
    }
  }

  private readonly frame = (ts: number): void => {
    this.rafId = null;
    if (this.destroyed || this.hidden) return;

    const rawDt = Math.max(0.001, Math.min(0.05, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.lastStepDt = rawDt;
    this.elapsedSec += rawDt;

    const frameStart = performance.now();
    const stillAnimating = this.update(rawDt);
    this.render();
    const frameMs = performance.now() - frameStart;
    this.lastFrameMs = this.lastFrameMs * 0.8 + frameMs * 0.2;
    this.smoothedFps = this.smoothedFps * 0.85 + Math.min(120, 1 / rawDt) * 0.15;
    this.syncDataAttributes();

    this.idleCooldown = Math.max(0, this.idleCooldown - rawDt);

    const hasAnimatedSceneInView =
      !this.reducedMotion &&
      !this.isSoftwareGl &&
      !this.sandbox.open &&
      (this.lastChoreo.activeAct <= 4 || this.modalCardIndex !== null);

    const sandboxHasAnims =
      this.sandbox.open && (this.sandboxOverlay.getLastVmResult().activeAnimCount ?? 0) > 0;

    if (stillAnimating || this.idleCooldown > 0 || hasAnimatedSceneInView || sandboxHasAnims) {
      this.rafId = globalThis.requestAnimationFrame(this.frame);
    }
  };

  private update(dt: number): boolean {
    let active = false;

    if (this.bootProgress < 1) {
      this.bootProgress = Math.min(1, this.bootProgress + dt / 0.9);
      active = true;
    }

    if (this.sandbox.open) {
      if (this.sandboxOverlay.step(dt, this.sandbox)) {
        active = true;
      }
    } else if (this.scroll.step(dt, this.reducedMotion)) {
      active = true;
      this.input.refreshHover();
    }

    if (this.input.stepRipple(dt)) active = true;
    if (this.wave.step(dt)) active = true;
    if (this.modeIconSpring.step(dt, this.reducedMotion)) active = true;
    if (this.phoneYawOffset.step(dt, this.reducedMotion)) active = true;
    if (this.phonePitchOffset.step(dt, this.reducedMotion)) active = true;

    const choreo = computeScrollChoreography(this.scroll.renderY, this.viewportH, this.layout.bounds);
    this.lastChoreo = choreo;

    const activeNavRect = this.layout.nav.items[choreo.activeNavIndex];
    if (activeNavRect) {
      const targetCenter = activeNavRect.x + activeNavRect.w * 0.5;
      if (!this.navSpringInit) {
        this.navLeadX.snap(targetCenter);
        this.navTrailX.snap(targetCenter);
        this.navPillW.snap(activeNavRect.w);
        this.navSpringInit = true;
      } else {
        this.navLeadX.setTarget(targetCenter);
        this.navTrailX.setTarget(targetCenter);
        this.navPillW.setTarget(activeNavRect.w);
      }
      if (this.navLeadX.step(dt, this.reducedMotion)) active = true;
      if (this.navTrailX.step(dt, this.reducedMotion)) active = true;
      if (this.navPillW.step(dt, this.reducedMotion)) active = true;
    }

    const hoveredId = this.input.hoveredTarget?.id ?? '';
    for (const [id, spring] of this.hoverSprings) {
      spring.setTarget(id === hoveredId ? 1 : 0);
      if (spring.step(dt, this.reducedMotion)) active = true;
    }
    if (hoveredId && !this.hoverSprings.has(hoveredId)) {
      const s = this.getHoverSpring(hoveredId);
      s.setTarget(1);
      s.step(dt, this.reducedMotion);
      active = true;
    }

    if (this.archImpulseAge < 2.2) {
      this.archImpulseAge += dt;
      active = true;
    }

    if (this.modalCardIndex !== null) {
      if (this.modalSpring.step(dt, this.reducedMotion)) {
        active = true;
      } else if (this.modalSpring.target === 0 && this.modalSpring.value < 0.01) {
        this.modalCardIndex = null;
        this.modalSourceRect = null;
        this.rebuildHitTargets();
      }
      if (this.modalShaderPulse > 0.01) {
        this.modalShaderPulse = Math.max(0, this.modalShaderPulse - dt * 1.4);
        active = true;
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastSpring.setTarget(0);
      }
      active = true;
    }
    if (this.toastSpring.step(dt, this.reducedMotion)) active = true;

    return active;
  }

  private render(): void {
    const gl = this.gl;
    let calls = 0;

    if (this.wave.active) {
      this.wave.bindCurrentTarget(this.pixelW, this.pixelH);
      calls += this.renderSceneContents(this.wave.currentFbo);
      calls += this.wave.compositeToScreen(
        this.viewportW,
        this.viewportH,
        this.pixelW,
        this.pixelH,
        this.palette.primary,
      );
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.pixelW, this.pixelH);
      calls += this.renderSceneContents(null);
    }

    this.lastDrawCalls = calls;
  }

  private renderSceneContents(currentFbo: WebGLFramebuffer | null): number {
    const gl = this.gl;
    const p = this.palette;
    const w = this.viewportW;
    const h = this.viewportH;
    const sy = this.scroll.renderY;
    const choreo = this.lastChoreo;
    const bp = this.layout.breakpoint;

    let drawCalls = 0;
    let activeShaders = 1;

    gl.clearColor(p.surface[0], p.surface[1], p.surface[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (this.sandbox.open) {
      drawCalls += this.sandboxOverlay.render(
        this.sandbox,
        p,
        w,
        h,
        this.elapsedSec,
        this.sdf,
        this.text,
        this.composeSurface,
        {
          onClose: () => this.closeSandbox(),
          onSyncPalette: (wx, wy) => this.syncPaletteFromSandbox(wx, wy),
          onOpenUrl: (url) => {
            this.showToast(`Opening ${url.replace('https://', '')}`);
            this.host.onOpenUrl(url);
          },
          onToast: (msg) => this.showToast(msg),
          onWake: () => this.wake(0.8),
        },
        this.lastStepDt,
      );

      if (this.toastSpring.value > 0.02 && this.toastText) {
        this.sdf.begin();
        this.text.begin();
        const tv = clamp(this.toastSpring.value, 0, 1);
        const tw = Math.min(w - 32, Math.max(240, this.text.measureWidth(this.toastText, FONT_MONO_SM) + 60));
        const th = 42;
        const tx = Math.round((w - tw) * 0.5);
        const ty = h - 26 - th * tv;
        this.sdf.push({
          x: tx,
          y: ty,
          w: tw,
          h: th,
          radius: th * 0.5,
          fill: withAlpha(p.inverseSurface, tv),
        });
        this.sdf.pushIcon(SdfIconId.Check, tx + 22, ty + th * 0.5, 13, withAlpha(p.inversePrimary, tv));
        this.text.drawText(
          this.toastText,
          tx + 40,
          ty + (th - 12) * 0.5,
          FONT_MONO_SM,
          withAlpha(p.inverseOnSurface, tv),
          'left',
          tw - 54,
        );
        drawCalls += this.sdf.flush(w, h, this.elapsedSec);
        drawCalls += this.text.flush(w, h);
      }

      this.activeShadersCount = 1;
      return drawCalls;
    }

    this.sdf.begin();
    this.text.begin();

    // ---- ACT 1: HERO & POCO F7 ----
    const heroPinMax = Math.max(0, this.layout.bounds.heroEnd - this.layout.bounds.heroStart - h);
    const heroPinnedScroll = clamp(sy - this.layout.bounds.heroStart, 0, heroPinMax);
    const heroOffsetY = this.layout.bounds.heroStart + heroPinnedScroll - sy;
    this.lastPinnedHeroY = heroOffsetY;
    const heroVisible = heroOffsetY > -h && heroOffsetY < h;

    if (heroVisible) {
      const hl = this.layout.hero.leftCol;
      const hx = hl.x;
      const hy = hl.y + heroOffsetY;

      this.text.drawText(HERO_SPEC.kicker, hx, hy, FONT_KICKER, p.primary, 'left', hl.w);

      const headStyle: TextStyle = {
        family: 'sans',
        weight: 700,
        size: bp === 'desktop' ? 64 : bp === 'tablet' ? 52 : 42,
        letterSpacing: -1.5,
      };
      this.text.drawText(HERO_SPEC.headline, hx, hy + 26, headStyle, p.onSurface);

      const subY = hy + (bp === 'desktop' ? 110 : bp === 'tablet' ? 96 : 82);
      this.text.drawWrappedText(
        HERO_SPEC.subline,
        hx,
        subY,
        hl.w,
        { family: 'sans', weight: 400, size: bp === 'mobile' ? 15 : 17 },
        p.onSurfaceVariant,
        1.55,
        3,
      );

      // Expressive Pill CTAs
      const pCta = this.layout.hero.primaryCta;
      const h1 = this.getHoverSpring('hero-download').value;
      const widen1 = h1 * 8;
      this.pushInteractivePill(
        'hero-download',
        pCta.x - widen1 * 0.25,
        pCta.y + heroOffsetY,
        pCta.w + widen1,
        pCta.h,
        lerp(pCta.h * 0.5, 16, h1),
        p.primary,
      );
      this.sdf.pushIcon(SdfIconId.Download, pCta.x + 26, pCta.y + heroOffsetY + pCta.h * 0.5, 16, p.onPrimary);
      this.text.drawText(
        HERO_SPEC.primaryCta,
        pCta.x + 44,
        pCta.y + heroOffsetY + (pCta.h - 15) * 0.5,
        FONT_BTN,
        p.onPrimary,
      );

      const sCta = this.layout.hero.secondaryCta;
      const h2 = this.getHoverSpring('hero-github').value;
      const widen2 = h2 * 6;
      this.pushInteractivePill(
        'hero-github',
        sCta.x + widen1 * 0.5,
        sCta.y + heroOffsetY,
        sCta.w + widen2,
        sCta.h,
        lerp(sCta.h * 0.5, 16, h2),
        p.surfaceContainerHigh,
        p.outlineVariant,
        1.0,
      );
      this.text.drawText(
        HERO_SPEC.secondaryCta,
        sCta.x + widen1 * 0.5 + 24,
        sCta.y + heroOffsetY + (sCta.h - 15) * 0.5,
        FONT_BTN,
        p.onSurface,
      );
      this.sdf.pushIcon(
        SdfIconId.ExternalArrow,
        sCta.x + widen1 * 0.5 + sCta.w + widen2 - 24,
        sCta.y + heroOffsetY + sCta.h * 0.5,
        14,
        p.onSurfaceVariant,
      );

      // Interactive Laras & Pentas Live Sandbox launcher pill beneath POCO F7
      const sb = this.layout.hero.sandboxBtn;
      const sbHover = this.getHoverSpring('sandbox-launch').value;
      const sbY = sb.y + heroOffsetY;
      this.pushInteractivePill(
        'sandbox-launch',
        sb.x - sbHover * 4,
        sbY,
        sb.w + sbHover * 8,
        sb.h,
        lerp(sb.h * 0.5, 14, sbHover),
        sbHover > 0.2 ? p.primaryContainer : p.surfaceContainerHigh,
        sbHover > 0.2 ? p.primary : p.outlineVariant,
        1.0,
      );
      this.sdf.pushIcon(
        SdfIconId.Emblem,
        sb.x - sbHover * 4 + 20,
        sbY + sb.h * 0.5,
        15,
        p.primary,
      );
      this.text.drawText(
        'Open Laras & Pentas Live',
        sb.x + sb.w * 0.5 + 4,
        sbY + (sb.h - 13) * 0.5,
        FONT_NAV,
        sbHover > 0.2 ? p.onPrimaryContainer : p.onSurface,
        'center',
        sb.w - 48,
      );
      this.sdf.pushIcon(
        SdfIconId.ChevronRight,
        sb.x + sb.w + sbHover * 4 - 18,
        sbY + sb.h * 0.5,
        12,
        sbHover > 0.2 ? p.onPrimaryContainer : p.onSurfaceVariant,
      );
    }

    // ---- ACT 2: framefx VULKAN PIPELINE ----
    const archPinMax = Math.max(0, this.layout.bounds.archEnd - this.layout.bounds.archStart - h);
    const archPinScroll = clamp(sy - this.layout.bounds.archStart, 0, archPinMax);
    const archOffsetY = this.layout.bounds.archStart + archPinScroll - sy;
    const archVisible = archOffsetY > -h * 0.9 && archOffsetY < h * 0.98;
    this.lastArchVisible = archVisible;
    this.lastArchPinY = archOffsetY;

    if (archVisible) {
      this.pushSplitStageUI(
        this.layout.archStage,
        archOffsetY,
        ARCH_CHAPTERS,
        choreo.archChapterIndex,
        'arch-tab',
      );
    }

    // ---- ACT 3: RUST NATIVE CORE & PRIVACY ----
    const privPinMax = Math.max(0, this.layout.bounds.privacyEnd - this.layout.bounds.privacyStart - h);
    const privPinScroll = clamp(sy - this.layout.bounds.privacyStart, 0, privPinMax);
    const privOffsetY = this.layout.bounds.privacyStart + privPinScroll - sy;
    const privVisible = privOffsetY > -h * 0.9 && privOffsetY < h * 0.98;
    this.lastPrivacyVisible = privVisible;
    this.lastPrivacyPinY = privOffsetY;

    if (privVisible) {
      this.pushSplitStageUI(
        this.layout.privacyStage,
        privOffsetY,
        PRIVACY_CHAPTERS,
        choreo.privacyChapterIndex,
        'privacy-tab',
      );
    }

    // ---- ACT 4: PLATFORM SUBSYSTEMS BENTO ----
    const bentoTopScreen = this.layout.bento.headerY - sy;
    const bentoBottomScreen = this.layout.bounds.bentoEnd - sy;
    const bentoVisible = bentoBottomScreen > -40 && bentoTopScreen < h + 40;
    const visibleBentoShaders: { index: number; rect: Rect }[] = [];

    if (bentoVisible) {
      const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
      this.text.drawText('Subsystems', this.layout.contentX, bentoTopScreen, titleStyle, p.onSurface);

      for (let i = 0; i < BENTO_SUBSYSTEMS.length; i++) {
        const sub = BENTO_SUBSYSTEMS[i];
        const card = this.layout.bento.cards[i];
        const cy = card.rect.y - sy;
        if (cy + card.rect.h < -20 || cy > h + 20) continue;

        const hover = this.getHoverSpring(`bento-${sub.id}`).value;
        this.pushInteractivePill(
          `bento-${sub.id}`,
          card.rect.x,
          cy - hover * 3,
          card.rect.w,
          card.rect.h,
          28,
          hover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainer,
          p.outlineVariant,
          0,
        );

        visibleBentoShaders.push({
          index: sub.shaderIndex,
          rect: {
            x: card.shaderRect.x,
            y: card.shaderRect.y - sy - hover * 3,
            w: card.shaderRect.w,
            h: card.shaderRect.h,
          },
        });

        const textTop = cy + card.shaderRect.h + 28 - hover * 3;
        this.text.drawText(sub.title, card.rect.x + 20, textTop, FONT_CARD_TITLE, p.onSurface);
        this.sdf.pushIcon(
          SdfIconId.ChevronRight,
          card.rect.x + card.rect.w - 26,
          textTop + 11,
          13,
          hover > 0.2 ? p.primary : p.onSurfaceVariant,
        );
        this.text.drawWrappedText(
          sub.shortSpec,
          card.rect.x + 20,
          textTop + 28,
          card.rect.w - 40,
          FONT_BODY_SM,
          p.onSurfaceVariant,
          1.42,
          2,
        );
      }
    }

    // ---- ACT 5: RULE 0 & SECURITY SPEC TABLE ----
    const secTopScreen = this.layout.security.headerY - sy;
    const secBotScreen = this.layout.bounds.securityEnd - sy;
    if (secBotScreen > -40 && secTopScreen < h + 40) {
      const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
      this.text.drawText('Rule 0 & Security', this.layout.contentX, secTopScreen, titleStyle, p.onSurface);

      const tr = this.layout.security.tableRect;
      this.sdf.push({
        x: tr.x,
        y: tr.y - sy,
        w: tr.w,
        h: tr.h,
        radius: 28,
        borderWidth: 0,
        fill: p.surfaceContainerLow,
      });

      for (let i = 0; i < SECURITY_ROWS.length; i++) {
        const row = SECURITY_ROWS[i];
        const rr = this.layout.security.rows[i];
        const ry = rr.rect.y - sy;
        if (ry + rr.rect.h < -40 || ry > h + 40) continue;

        if (i > 0) {
          this.sdf.push({
            x: rr.rect.x + 20,
            y: ry,
            w: rr.rect.w - 40,
            h: 1,
            fill: withAlpha(p.outlineVariant, 0.7),
          });
        }

        const pad = bp === 'mobile' ? 18 : 24;
        this.text.drawText(row.domain, rr.rect.x + pad, ry + 16, { family: 'sans', weight: 600, size: 15 }, p.onSurface);
        this.text.drawText(
          row.enforcement,
          rr.rect.x + pad,
          ry + 38,
          FONT_MONO_SM,
          p.primary,
          'left',
          bp === 'mobile' ? rr.rect.w - pad * 2 : rr.leftW - pad * 1.4,
        );

        const detailX = bp === 'mobile' ? rr.rect.x + pad : rr.rect.x + rr.leftW + 10;
        const detailY = bp === 'mobile' ? ry + 62 : ry + 18;
        const detailW = bp === 'mobile' ? rr.rect.w - pad * 2 : rr.rect.w - rr.leftW - pad - 10;
        this.text.drawWrappedText(row.detail, detailX, detailY, detailW, FONT_BODY_SM, p.onSurfaceVariant, 1.45, 3);
      }
    }

    // ---- ACT 6: POCO F7 & REAL REPOSITORIES ----
    const relTopScreen = this.layout.releases.headerY - sy;
    const relBotScreen = this.layout.bounds.releasesEnd - sy;
    if (relBotScreen > -40 && relTopScreen < h + 40) {
      const dev = this.devices[0];
      const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
      this.text.drawText(`${dev.name} (${dev.codename})`, this.layout.contentX, relTopScreen, titleStyle, p.onSurface);

      const rc = this.layout.releases.releaseCard;
      const rcy = rc.y - sy;
      this.sdf.push({
        x: rc.x,
        y: rcy,
        w: rc.w,
        h: rc.h,
        radius: 28,
        borderWidth: 0,
        fill: p.surfaceContainer,
      });

      const pad = bp === 'mobile' ? 20 : 32;
      this.text.drawText(
        `${dev.branch}  ·  ${dev.androidVersion}  ·  ${dev.securityPatch}  ·  ${dev.size}`,
        rc.x + pad,
        rcy + 24,
        FONT_MONO_MD,
        p.primary,
        'left',
        rc.w - pad * 2,
      );
      this.text.drawText(
        dev.installPath,
        rc.x + pad,
        rcy + 52,
        FONT_BODY_SM,
        p.onSurface,
        'left',
        rc.w - pad * 2,
      );
      this.text.drawText(
        dev.sha256,
        rc.x + pad,
        rcy + 78,
        FONT_MONO_SM,
        p.onSurfaceVariant,
        'left',
        rc.w - pad * 2,
      );

      const dl = this.layout.releases.downloadBtn;
      const dlHover = this.getHoverSpring('release-download').value;
      this.pushInteractivePill(
        'release-download',
        dl.x,
        dl.y - sy,
        dl.w + dlHover * 8,
        dl.h,
        lerp(dl.h * 0.5, 16, dlHover),
        p.primary,
      );
      this.sdf.pushIcon(SdfIconId.Download, dl.x + 24, dl.y - sy + dl.h * 0.5, 16, p.onPrimary);
      this.text.drawText('View Manifest', dl.x + 42, dl.y - sy + (dl.h - 15) * 0.5, FONT_BTN, p.onPrimary);

      const cp = this.layout.releases.copyShaBtn;
      const cpHover = this.getHoverSpring('release-copy-sha').value;
      this.pushInteractivePill(
        'release-copy-sha',
        cp.x + (bp === 'mobile' ? 0 : dlHover * 6),
        cp.y - sy,
        cp.w + cpHover * 6,
        cp.h,
        lerp(cp.h * 0.5, 16, cpHover),
        p.primaryContainer,
        p.outlineVariant,
        1.0,
      );
      this.sdf.pushIcon(
        SdfIconId.Copy,
        cp.x + (bp === 'mobile' ? 0 : dlHover * 6) + 22,
        cp.y - sy + cp.h * 0.5,
        15,
        p.onPrimaryContainer,
      );
      this.text.drawText(
        'Copy repo init',
        cp.x + (bp === 'mobile' ? 0 : dlHover * 6) + 40,
        cp.y - sy + (cp.h - 15) * 0.5,
        FONT_BTN,
        p.onPrimaryContainer,
      );

      const reposHdrY = this.layout.releases.reposHeaderY - sy;
      this.text.drawText('Repositories', this.layout.contentX, reposHdrY, FONT_CARD_TITLE, p.onSurface);

      for (let i = 0; i < this.repos.length; i++) {
        const repo = this.repos[i];
        const rr = this.layout.releases.repoRows[i];
        if (!rr) continue;
        const rry = rr.y - sy;
        if (rry + rr.h < -20 || rry > h + 20) continue;

        const hover = this.getHoverSpring(`repo-${i}`).value;
        this.pushInteractivePill(
          `repo-${i}`,
          rr.x,
          rry,
          rr.w,
          rr.h,
          20,
          hover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainerLow,
          p.outlineVariant,
          0,
        );

        if (bp === 'mobile') {
          this.text.drawText(
            repo.name.replace('Yasvara/', ''),
            rr.x + 18,
            rry + 14,
            FONT_MONO_MD,
            hover > 0.2 ? p.primary : p.onSurface,
            'left',
            rr.w - 64,
          );
          this.text.drawText(
            repo.role,
            rr.x + 18,
            rry + 40,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            'left',
            rr.w - 36,
          );
          this.sdf.pushIcon(SdfIconId.ExternalArrow, rr.x + rr.w - 24, rry + 22, 13, hover > 0.2 ? p.primary : p.onSurfaceVariant);
        } else {
          const nameW = Math.min(370, rr.w * 0.36);
          const midY = rry + (rr.h - 14) * 0.5;
          this.text.drawText(
            repo.name,
            rr.x + 20,
            midY,
            FONT_MONO_MD,
            hover > 0.2 ? p.primary : p.onSurface,
            'left',
            nameW,
          );
          this.text.drawText(
            repo.role,
            rr.x + 20 + nameW + 16,
            midY,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            'left',
            rr.w - nameW - 165,
          );
          this.text.drawText(
            repo.branch,
            rr.x + rr.w - 44,
            midY + 1,
            FONT_MONO_SM,
            p.onSurfaceVariant,
            'right',
          );
          this.sdf.pushIcon(SdfIconId.ExternalArrow, rr.x + rr.w - 24, rry + rr.h * 0.5, 13, hover > 0.2 ? p.primary : p.onSurfaceVariant);
        }
      }
    }

    // ---- ACT 7: QUIET MINIMAL FOOTER ----
    const footY = this.layout.footer.y - sy;
    if (footY < h + 60) {
      this.sdf.push({
        x: this.layout.contentX,
        y: this.layout.footer.dividerY - sy,
        w: this.layout.contentW,
        h: 1,
        fill: withAlpha(p.outlineVariant, 0.7),
      });

      this.text.drawText(
        'Yasvara Project  ·  Apache-2.0 & IRedDragonICY-NC-1.0 (framefx)',
        this.layout.contentX,
        footY,
        FONT_BODY_SM,
        p.onSurface,
        'left',
        this.layout.contentW,
      );

      const ghHover = this.getHoverSpring('footer-github').value;
      this.text.drawText(
        'github.com/Yasvara',
        this.layout.footer.githubBtn.x,
        this.layout.footer.githubBtn.y - sy + 4,
        FONT_MONO_SM,
        ghHover > 0.2 ? p.primary : p.onSurfaceVariant,
      );

      const tp = this.layout.footer.telemetryPill;
      const tHover = this.getHoverSpring('telemetry-toggle').value;
      const kernel = getYasvaraWasmKernel();
      const threadTag = this.host.thread === 'worker' ? 'Worker' : 'Main';
      const wgslTag = this.webgpuReport.available ? '+WGSL' : '';
      const simdTag = kernel.simdEnabled ? 'SIMD ' : '';
      const tLabel = this.telemetryExpanded
        ? `${threadTag} · WebGL2${wgslTag} · WAT ${simdTag}${kernel.byteLength}B · ${this.lastFrameMs.toFixed(1)} ms`
        : `${threadTag} · WebGL2${wgslTag} · WAT ${simdTag}${kernel.byteLength}B · ${this.lastDrawCalls} draws`;
      this.pushInteractivePill(
        'telemetry-toggle',
        tp.x,
        tp.y - sy,
        tp.w,
        tp.h,
        tp.h * 0.5,
        tHover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainerLow,
        tHover > 0.2 ? p.primary : p.outlineVariant,
        1.0,
      );
      this.sdf.pushIcon(SdfIconId.Telemetry, tp.x + 18, tp.y - sy + tp.h * 0.5, 14, p.primary);
      this.text.drawText(
        tLabel,
        tp.x + 34,
        tp.y - sy + (tp.h - 12) * 0.5,
        FONT_MONO_SM,
        p.onSurfaceVariant,
        'left',
        tp.w - 44,
      );
    }

    drawCalls += this.sdf.flush(w, h, this.elapsedSec);

    if (heroVisible) {
      const ps = this.layout.hero.phoneStage;
      const stageRect: Rect = { x: ps.x, y: ps.y + heroOffsetY, w: ps.w, h: ps.h - 52 };
      const baseYaw = lerp(-0.26, 0.34, choreo.heroProgress);
      drawCalls += this.phone.render(
        stageRect,
        w,
        h,
        this.pixelW,
        this.pixelH,
        this.elapsedSec,
        choreo.heroProgress,
        baseYaw + this.phoneYawOffset.value,
        this.phonePitchOffset.value,
        p,
        currentFbo,
      );
      activeShaders += 2;
    }

    if (archVisible) {
      const sr = this.layout.archStage.rightSchematic;
      const rect: Rect = { x: sr.x, y: sr.y + archOffsetY, w: sr.w, h: sr.h };
      drawCalls += this.archShader.render(
        rect,
        w,
        h,
        this.elapsedSec,
        choreo.archChapterFloat,
        this.archImpulseUvX,
        this.archImpulseUvY,
        this.archImpulseAge,
        p,
      );
      activeShaders++;
    }

    if (privVisible) {
      const sr = this.layout.privacyStage.rightSchematic;
      const rect: Rect = { x: sr.x, y: sr.y + privOffsetY, w: sr.w, h: sr.h };
      drawCalls += this.privacyShader.render(
        rect,
        w,
        h,
        this.elapsedSec,
        choreo.privacyChapterFloat,
        this.samarPinX,
        this.samarPinY,
        p,
      );
      activeShaders++;
      // Only show quiet live coordinates when on the interactive Tabir/Samar coordinate grid
      if (choreo.privacyChapterIndex === 2) {
        const lat = (-6.12 - (this.samarPinY - 0.5) * 0.35).toFixed(4);
        const lng = (106.84 + (this.samarPinX - 0.5) * 0.45).toFixed(4);
        this.text.drawText(`${lat}, ${lng}`, rect.x + 18, rect.y + rect.h - 28, FONT_MONO_SM, p.onSurfaceVariant);
      }
    }

    for (const bs of visibleBentoShaders) {
      drawCalls += this.bentoShader.render(bs.rect, w, h, this.elapsedSec, bs.index, 0, p);
      activeShaders++;
    }

    drawCalls += this.text.flush(w, h);

    // =========================================================================
    // LAYER 2: FLOATING PILL NAVBAR + EXPANDED MODAL + GPU TOAST
    // =========================================================================
    this.sdf.begin();
    this.text.begin();

    this.pushFloatingNavbar(choreo);

    let modalShaderDrawRect: Rect | null = null;
    if (this.modalCardIndex !== null && this.modalSourceRect) {
      const t = clamp(this.modalSpring.value, 0, 1);
      const sub = BENTO_SUBSYSTEMS[this.modalCardIndex];
      const src = this.modalSourceRect;
      const dst = this.layout.modal.sheet;

      this.sdf.push({ x: 0, y: 0, w, h, fill: withAlpha(p.scrim, p.scrim[3] * t) });

      const mx = lerp(src.x, dst.x, t);
      const my = lerp(src.y, dst.y, t);
      const mw = lerp(src.w, dst.w, t);
      const mh = lerp(src.h, dst.h, t);

      this.sdf.push({
        x: mx,
        y: my,
        w: mw,
        h: mh,
        radius: 28,
        borderWidth: 0,
        fill: p.surfaceContainerHigh,
      });

      if (t > 0.35) {
        const alpha = clamp((t - 0.35) / 0.65, 0, 1);
        const closeBtn = this.layout.modal.closeBtn;
        const cHover = this.getHoverSpring('modal-close').value;
        this.pushInteractivePill(
          'modal-close',
          closeBtn.x,
          closeBtn.y,
          closeBtn.w,
          closeBtn.h,
          closeBtn.h * 0.5,
          cHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerHigh,
          p.outlineVariant,
          1.0,
        );
        this.sdf.pushIcon(SdfIconId.Close, closeBtn.x + closeBtn.w * 0.5, closeBtn.y + closeBtn.h * 0.5, 14, p.onSurface);

        this.text.drawText(
          sub.title,
          mx + 24,
          my + 24,
          FONT_CARD_TITLE,
          withAlpha(p.onSurface, alpha),
          'left',
          mw - 92,
        );

        modalShaderDrawRect = {
          x: mx + 24,
          y: my + 68,
          w: mw - 48,
          h: this.layout.modal.shaderRect.h * t,
        };

        const bodyTop = my + 68 + this.layout.modal.shaderRect.h + 22;
        const afterSum = this.text.drawWrappedText(
          sub.detailSummary,
          mx + 24,
          bodyTop,
          mw - 48,
          FONT_BODY_SM,
          withAlpha(p.onSurface, alpha),
          1.55,
          3,
        );

        // Clean hairline separator + 2 concise mono spec lines (no nested boxed cards!)
        this.sdf.push({
          x: mx + 24,
          y: afterSum + 16,
          w: mw - 48,
          h: 1,
          fill: withAlpha(p.outlineVariant, alpha * 0.7),
        });
        this.text.drawText(sub.service, mx + 24, afterSum + 30, FONT_MONO_MD, withAlpha(p.primary, alpha), 'left', mw - 48);
        this.text.drawText(sub.permission, mx + 24, afterSum + 52, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, alpha), 'left', mw - 48);
      }
    }

    if (this.toastSpring.value > 0.02 && this.toastText) {
      const tv = clamp(this.toastSpring.value, 0, 1);
      const tw = Math.min(w - 32, Math.max(240, this.text.measureWidth(this.toastText, FONT_MONO_SM) + 60));
      const th = 42;
      const tx = Math.round((w - tw) * 0.5);
      const ty = h - 26 - th * tv;
      this.sdf.push({
        x: tx,
        y: ty,
        w: tw,
        h: th,
        radius: th * 0.5,
        fill: withAlpha(p.inverseSurface, tv),
      });
      this.sdf.pushIcon(SdfIconId.Check, tx + 22, ty + th * 0.5, 13, withAlpha(p.inversePrimary, tv));
      this.text.drawText(
        this.toastText,
        tx + 40,
        ty + (th - 12) * 0.5,
        FONT_MONO_SM,
        withAlpha(p.inverseOnSurface, tv),
        'left',
        tw - 54,
      );
    }

    drawCalls += this.sdf.flush(w, h, this.elapsedSec);

    if (modalShaderDrawRect && this.modalCardIndex !== null) {
      drawCalls += this.bentoShader.render(
        modalShaderDrawRect,
        w,
        h,
        this.elapsedSec,
        BENTO_SUBSYSTEMS[this.modalCardIndex].shaderIndex,
        this.modalShaderPulse,
        p,
      );
      activeShaders++;
    }

    drawCalls += this.text.flush(w, h);

    if (this.bootProgress < 1.0) {
      drawCalls += this.boot.render(w, h, this.bootProgress, p);
      activeShaders++;
    }

    this.activeShadersCount = activeShaders;
    return drawCalls;
  }

  private pushFloatingNavbar(choreo: ScrollChoreography): void {
    const p = this.palette;
    const nav = this.layout.nav;

    this.sdf.push({
      x: nav.pill.x,
      y: nav.pill.y,
      w: nav.pill.w,
      h: nav.pill.h,
      radius: nav.pill.h * 0.5,
      borderWidth: 1.0,
      fill: withAlpha(p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh, 0.97),
      stroke: withAlpha(p.outlineVariant, 0.55),
    });

    const brandCy = nav.brand.y + nav.brand.h * 0.5;
    this.sdf.pushIcon(SdfIconId.Emblem, nav.brand.x + 14, brandCy, 22, p.primary);
    this.text.drawText('Yasvara', nav.brand.x + 34, brandCy - 9.5, FONT_BRAND, p.onSurface);

    if (!nav.compact && nav.items.length > 0) {
      const leadX = this.navLeadX.value;
      const trailX = this.navTrailX.value;
      const pillW = this.navPillW.value;
      const pillH = nav.items[0].h;
      const pillY = nav.items[0].y;
      const stretchDist = Math.abs(leadX - trailX);
      const smoothK = clamp(8 + stretchDist * 0.22, 8, 28);

      this.sdf.push({
        x: leadX - pillW * 0.5,
        y: pillY,
        w: pillW,
        h: pillH,
        radius: pillH * 0.5,
        shapeType: SdfShapeType.LiquidMetaball,
        fill: p.primaryContainer,
        extra0: trailX - leadX,
        extra1: pillW * 0.44,
        extra2: smoothK,
      });

      for (let i = 0; i < nav.items.length; i++) {
        const r = nav.items[i];
        const active = i === choreo.activeNavIndex;
        const hover = this.getHoverSpring(`nav-item-${i}`).value;
        const col = active ? p.onPrimaryContainer : hover > 0.2 ? p.onSurface : p.onSurfaceVariant;
        this.text.drawText(
          NAV_ITEMS[i].label,
          r.x + r.w * 0.5,
          r.y + (r.h - 14) * 0.5,
          FONT_NAV,
          col,
          'center',
          r.w - 8,
        );
      }
    }

    for (let i = 0; i < nav.seedDots.length; i++) {
      const dot = nav.seedDots[i];
      const spec = YASVARA_SEEDS[i];
      const selected = spec.id === p.seed;
      const hover = this.getHoverSpring(`seed-${dot.id}`).value;
      const shrink = selected ? 3 : lerp(4.5, 2.5, hover);

      if (selected) {
        this.sdf.push({
          x: dot.rect.x,
          y: dot.rect.y,
          w: dot.rect.w,
          h: dot.rect.h,
          radius: dot.rect.w * 0.5,
          borderWidth: 2.0,
          fill: [0, 0, 0, 0],
          stroke: p.primary,
        });
      }
      this.sdf.push({
        x: dot.rect.x + shrink,
        y: dot.rect.y + shrink,
        w: dot.rect.w - shrink * 2,
        h: dot.rect.h - shrink * 2,
        radius: (dot.rect.w - shrink * 2) * 0.5,
        fill: spec.swatch,
      });
    }

    const mt = nav.modeToggle;
    const mHover = this.getHoverSpring('mode-toggle').value;
    this.pushInteractivePill(
      'mode-toggle',
      mt.x,
      mt.y,
      mt.w,
      mt.h,
      mt.h * 0.5,
      mHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerHigh,
      p.outlineVariant,
      0,
    );
    this.sdf.pushIcon(
      SdfIconId.SunMoon,
      mt.x + mt.w * 0.5,
      mt.y + mt.h * 0.5,
      18,
      p.primary,
      this.modeIconSpring.value,
    );
  }

  private pushSplitStageUI(
    stage: { readonly leftPanel: Rect; readonly rightSchematic: Rect; readonly chapterTabs: readonly Rect[] },
    offsetY: number,
    chapters: readonly {
      readonly tab: string;
      readonly title: string;
      readonly summary: string;
      readonly spec: string;
    }[],
    activeIndex: number,
    tabPrefix: string,
  ): void {
    const p = this.palette;
    const ch = chapters[activeIndex] ?? chapters[0];
    const bp = this.layout.breakpoint;

    // Clean segmented chapter tabs (no 01/02 mechanical prefixes)
    for (let i = 0; i < stage.chapterTabs.length; i++) {
      const r = stage.chapterTabs[i];
      const ry = r.y + offsetY;
      const isAct = i === activeIndex;
      const h = this.getHoverSpring(`${tabPrefix}-${i}`).value;
      this.pushInteractivePill(
        `${tabPrefix}-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        r.h * 0.5,
        isAct ? p.primaryContainer : h > 0.2 ? p.surfaceContainerHigh : p.surfaceContainerLow,
        isAct ? p.primary : p.outlineVariant,
        1.0,
      );
      this.text.drawText(
        chapters[i].tab,
        r.x + r.w * 0.5,
        ry + (r.h - 13) * 0.5,
        FONT_NAV,
        isAct ? p.onPrimaryContainer : p.onSurfaceVariant,
        'center',
        r.w - 10,
      );
    }

    // Calm, concise left panel: Title + 1 crisp sentence + 1 monospace spec line
    const lp = stage.leftPanel;
    const lx = lp.x;
    const ly = lp.y + offsetY;
    const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
    this.text.drawText(ch.title, lx, ly, titleStyle, p.onSurface, 'left', lp.w);

    const afterSum = this.text.drawWrappedText(
      ch.summary,
      lx,
      ly + (bp === 'mobile' ? 40 : 52),
      lp.w,
      bp === 'mobile' ? FONT_BODY_SM : FONT_BODY,
      p.onSurfaceVariant,
      1.6,
      4,
    );

    this.text.drawText(ch.spec, lx, afterSum + 18, FONT_MONO_SM, p.primary, 'left', lp.w);
  }

  private pushInteractivePill(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    fill: RGBA,
    stroke?: RGBA,
    borderWidth = 0,
  ): void {
    const rip = this.input.ripple;
    const useRip = rip.active && rip.targetId === id;
    this.sdf.push({
      x,
      y,
      w,
      h,
      radius,
      borderWidth,
      fill,
      stroke,
      rippleX: useRip ? rip.originX : 0,
      rippleY: useRip ? rip.originY : 0,
      rippleRadius: useRip ? rip.radius : 0,
      rippleAlpha: useRip ? rip.alpha : 0,
    });
  }

  public getState(): Record<string, unknown> {
    const kernel = getYasvaraWasmKernel();
    const activeApp = getActiveApp(this.sandbox);
    const vmRes = this.sandboxOverlay.getLastVmResult();
    return {
      thread: this.host.thread,
      seed: this.palette.seed,
      mode: this.palette.mode,
      act: this.lastChoreo.activeAct,
      scrollY: Math.round(this.scroll.y),
      maxScroll: Math.round(this.scroll.maxScroll),
      drawCalls: this.lastDrawCalls,
      activeShaders: this.activeShadersCount,
      wasmBytes: kernel.byteLength,
      wasmSimd: kernel.simdEnabled,
      webgpuCompute: this.webgpuReport.available,
      webgpuAdapter: this.webgpuReport.adapterName,
      isSoftwareGl: this.isSoftwareGl,
      fontsLoaded: this.text.fontsLoaded,
      modal: this.modalCardIndex !== null ? BENTO_SUBSYSTEMS[this.modalCardIndex].id : null,
      sandboxOpen: this.sandbox.open,
      sandboxApp: this.sandbox.activeAppId,
      sandboxScreen: this.sandbox.activeScreenId,
      compiledApps: this.sandbox.bundle.apps.map((a) => ({
        appId: a.appId,
        displayName: a.displayName,
        commit: a.commit,
        screens: a.screens.length,
        composables: Object.keys(a.composables).length,
        astNodes: a.totalAstNodes,
      })),
      activeAppCommit: activeApp?.commit ?? '',
      executedComposables: vmRes.executedComposables,
      liveSlots: vmRes.liveSlots,
      toast: this.toastTimer > 0 ? this.toastText : null,
      navDots: this.layout.nav.seedDots,
      modeToggle: this.layout.nav.modeToggle,
      sandboxBtn: this.layout.hero.sandboxBtn,
      sandboxControls: this.sandbox.open ? this.sandboxOverlay.getControlRects() : {},
      bentoCards: this.layout.bento.cards,
      copyShaBtn: this.layout.releases.copyShaBtn,
    };
  }

  private syncDataAttributes(): void {
    const kernel = getYasvaraWasmKernel();
    const dataset: Record<string, string> = {
      ready: this.bootProgress >= 1 ? 'true' : 'booting',
      thread: this.host.thread,
      wasmSimd: kernel.simdEnabled ? 'true' : 'false',
      wasmBytes: String(kernel.byteLength),
      webgpu: this.webgpuReport.available ? 'true' : 'false',
      seed: this.palette.seed,
      mode: this.palette.mode,
      act: String(this.lastChoreo.activeAct),
      scroll: String(Math.round(this.scroll.y)),
      drawCalls: String(this.lastDrawCalls),
      modal: this.modalCardIndex !== null ? BENTO_SUBSYSTEMS[this.modalCardIndex].id : 'none',
      sandbox: this.sandbox.open ? this.sandbox.activeAppId : 'closed',
      sandboxRoute: this.sandbox.open ? this.sandbox.activeScreenId : 'none',
      toast: this.toastTimer > 0 ? this.toastText : '',
      telemetry: this.telemetryExpanded ? 'expanded' : 'compact',
      renderer: this.rendererName,
    };
    this.host.onStateSync(dataset, this.getState());
  }

  public dispose(): void {
    this.destroyed = true;
    if (this.rafId !== null) globalThis.cancelAnimationFrame(this.rafId);
    if ('removeEventListener' in this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    }
    this.sdf.dispose();
    this.text.dispose();
    this.boot.dispose();
    this.wave.dispose();
    this.phone.dispose();
    this.archShader.dispose();
    this.privacyShader.dispose();
    this.bentoShader.dispose();
  }
}
