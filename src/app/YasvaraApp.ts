import {
  ARCH_CHAPTERS,
  BENTO_SUBSYSTEMS,
  ChapterSpec,
  DeviceRelease,
  FALLBACK_DEVICES,
  FALLBACK_REPOS,
  HERO_SPEC,
  LEPAS_SUPPORTED_GAMES,
  NAV_ITEMS,
  PRIVACY_CHAPTERS,
  RepoEntry,
  SECURITY_ROWS,
} from '../data/content';
import { FramefxMediaId, FramefxMediaRenderer } from '../engine/framefxMedia';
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
  private readonly framefxMedia: FramefxMediaRenderer;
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
    this.framefxMedia = new FramefxMediaRenderer(gl, host.baseUrl, () => this.wake(0.8));
    this.privacyShader = new PrivacySchematicRenderer(gl);
    this.bentoShader = new BentoMicroShaderRenderer(gl);
    this.composeSurface = new ComposeWebGLSurface(gl);
    this.framefxMedia.preloadAll();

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
        this.openSandbox('laras');
        break;
      case 'sandbox-pentas':
        this.openSandbox('pentas');
        break;
      case 'phone-drag':
        if (this.layout.breakpoint === 'mobile') {
          this.openSandbox('laras');
        }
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
          const archFracs = [0.08, 0.34, 0.66, 0.96];
          const frac = archFracs[target.index] ?? target.index / 3;
          this.scroll.scrollTo(this.layout.bounds.archStart + travel * frac);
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
          const privacyFracs = [0.05, 0.5, 0.95];
          const frac = privacyFracs[target.index] ?? target.index / 2;
          this.scroll.scrollTo(this.layout.bounds.privacyStart + travel * frac);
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

    const activeArchMedia: FramefxMediaId | null =
      this.lastArchVisible && choreo.archChapterIndex === 1 ? 'luwes' : null;
    if (!this.reducedMotion && this.framefxMedia.step(dt, activeArchMedia)) {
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

      // Editorial Material 3 Expressive Header (no generic AI green monospace kicker above headline!)
      const headStyle: TextStyle = {
        family: 'sans',
        weight: 700,
        size: bp === 'desktop' ? 72 : bp === 'tablet' ? 54 : 42,
        letterSpacing: bp === 'desktop' ? -2.4 : -1.6,
      };
      const headY = bp === 'mobile' ? hy : hy + 26;
      if (bp !== 'mobile') {
        this.text.drawText(HERO_SPEC.kicker, hx, hy, FONT_MONO_SM, p.onSurfaceVariant, 'left', hl.w);
      }
      this.text.drawText(HERO_SPEC.headline, hx, headY, headStyle, p.onSurface);

      if (bp === 'mobile') {
        // Animated WebGL2 Rust Gear + crisp AOSP build line directly under Yasvara AOSP
        const rustAngle = this.reducedMotion ? 0.35 : this.elapsedSec * 0.85;
        this.sdf.pushIcon(SdfIconId.RustGear, hx + 8, hy + 56, 15, p.primary, rustAngle);
        this.text.drawText(
          'Full Rust Build  ·  QSSI 17.0  ·  POCO F7',
          hx + 22,
          hy + 49,
          { family: 'mono', weight: 500, size: 11.5 },
          p.onSurfaceVariant,
          'left',
          hl.w - 22,
        );
      }

      const subY = bp === 'desktop' ? hy + 114 : bp === 'tablet' ? hy + 96 : hy + 74;
      this.text.drawWrappedText(
        HERO_SPEC.subline,
        hx,
        subY,
        hl.w,
        { family: 'sans', weight: 400, size: bp === 'mobile' ? 14 : 17 },
        p.onSurfaceVariant,
        bp === 'mobile' ? 1.48 : 1.54,
        3,
      );

      // M3 Expressive Connected Button Group (outer full-rounded, inner 8px seam, spring-morphing on hover)
      const pCta = this.layout.hero.primaryCta;
      const h1 = this.getHoverSpring('hero-download').value;
      const pOuter = lerp(pCta.h * 0.5, 16, h1);
      const pInner = lerp(8, 16, h1);
      this.pushInteractiveCorners(
        'hero-download',
        pCta.x,
        pCta.y + heroOffsetY,
        pCta.w,
        pCta.h,
        pOuter,
        pInner,
        pInner,
        pOuter,
        p.primary,
      );
      {
        const pLabelW = this.text.measureWidth(HERO_SPEC.primaryCta, FONT_BTN);
        const pGroupW = 16 + 8 + pLabelW;
        const pStartX = pCta.x + (pCta.w - pGroupW) * 0.5;
        this.sdf.pushIcon(SdfIconId.Download, pStartX + 8, pCta.y + heroOffsetY + pCta.h * 0.5, 15, p.onPrimary);
        this.text.drawText(
          HERO_SPEC.primaryCta,
          pStartX + 24,
          pCta.y + heroOffsetY + (pCta.h - 14) * 0.5,
          FONT_BTN,
          p.onPrimary,
        );
      }

      const sCta = this.layout.hero.secondaryCta;
      const h2 = this.getHoverSpring('hero-github').value;
      const sOuter = lerp(sCta.h * 0.5, 16, h2);
      const sInner = lerp(8, 16, h2);
      this.pushInteractiveCorners(
        'hero-github',
        sCta.x,
        sCta.y + heroOffsetY,
        sCta.w,
        sCta.h,
        sInner,
        sOuter,
        sOuter,
        sInner,
        h2 > 0.2 ? p.primaryContainer : p.secondaryContainer,
      );
      {
        const sLabelW = this.text.measureWidth(HERO_SPEC.secondaryCta, FONT_BTN);
        const sGroupW = sLabelW + 8 + 14;
        const sStartX = sCta.x + (sCta.w - sGroupW) * 0.5;
        const sCol = h2 > 0.2 ? p.onPrimaryContainer : p.onSecondaryContainer;
        this.text.drawText(
          HERO_SPEC.secondaryCta,
          sStartX,
          sCta.y + heroOffsetY + (sCta.h - 14) * 0.5,
          FONT_BTN,
          sCol,
        );
        this.sdf.pushIcon(
          SdfIconId.ExternalArrow,
          sStartX + sLabelW + 14,
          sCta.y + heroOffsetY + sCta.h * 0.5,
          13,
          sCol,
        );
      }

      // Desktop/Tablet Animated WebGL2 Rust Build + Vulkan + QSSI Stack Strip (zero fake KPI metrics!)
      const psLedger = this.layout.hero.proofStrip;
      if (psLedger) {
        const ly = psLedger.y + heroOffsetY;
        const rustAngle = this.reducedMotion ? 0.35 : this.elapsedSec * 0.85;
        const stackItems: readonly { icon: SdfIconId; param: number; title: string; sub: string; accent: boolean }[] = [
          { icon: SdfIconId.RustGear, param: rustAngle, title: 'Rust Native', sub: 'Full core build', accent: true },
          { icon: SdfIconId.Vulkan, param: 0, title: 'Vulkan framefx', sub: 'In-process hook', accent: false },
          { icon: SdfIconId.Android, param: 0, title: 'QSSI 17.0', sub: 'POCO F7 · onyx', accent: false },
        ];
        const colW = Math.floor(psLedger.w / stackItems.length);
        for (let i = 0; i < stackItems.length; i++) {
          const item = stackItems[i];
          const mx = psLedger.x + i * colW;
          const iconBox = 36;
          this.sdf.push({
            x: mx,
            y: ly + 4,
            w: iconBox,
            h: iconBox,
            radius: 12,
            fill: item.accent ? p.primaryContainer : p.surfaceContainerHigh,
          });
          this.sdf.pushIcon(
            item.icon,
            mx + iconBox * 0.5,
            ly + 4 + iconBox * 0.5,
            item.accent ? 22 : 18,
            item.accent ? p.primary : p.onSurfaceVariant,
            item.param,
          );
          const tx = mx + iconBox + 10;
          const tw = Math.max(60, colW - iconBox - 16);
          this.text.drawText(
            item.title,
            tx,
            ly + 5,
            { family: 'sans', weight: 700, size: 13.5 },
            p.onSurface,
            'left',
            tw,
          );
          this.text.drawText(
            item.sub,
            tx,
            ly + 23,
            { family: 'sans', weight: 400, size: 11.5 },
            p.onSurfaceVariant,
            'left',
            tw,
          );
        }
      }

      // Framed Material 3 Expressive Hardware Showcase Card (tonal surface container anchoring 3D POCO F7)
      const stage = this.layout.hero.phoneStage;
      const stageY = stage.y + heroOffsetY;
      const cardR = bp === 'mobile' ? 30 : 36;
      this.sdf.push({
        x: stage.x,
        y: stageY,
        w: stage.w,
        h: stage.h,
        radius: cardR,
        fill: p.surfaceContainerLow,
      });

      // Quiet unboxed corner hardware specs inside top of showcase card
      const cardPadX = bp === 'mobile' ? 18 : 24;
      const cardTopY = stageY + (bp === 'mobile' ? 14 : 18);
      this.text.drawText('POCO F7 · onyx', stage.x + cardPadX, cardTopY, FONT_MONO_SM, p.onSurfaceVariant);
      this.text.drawText(
        bp === 'mobile' ? 'Swipe to spin' : 'Drag to inspect',
        stage.x + stage.w - cardPadX,
        cardTopY,
        { family: 'sans', weight: 500, size: 11.5 },
        withAlpha(p.onSurfaceVariant, 0.72),
        'right',
      );

      // Connected Dual-Demo Dock inside bottom of Showcase Card: [ Laras Studio | Pentas HUD ]
      const sb = this.layout.hero.sandboxBtn;
      const sbP = this.layout.hero.sandboxPentasBtn;
      const larasHover = this.getHoverSpring('sandbox-launch').value;
      const pentasHover = this.getHoverSpring('sandbox-pentas').value;
      const sbY = sb.y + heroOffsetY;
      const dockOuterR = bp === 'mobile' ? 18 : 22;
      const dockInnerR = 7;

      // Left Connected Demo Button: Laras Studio
      this.pushInteractiveCorners(
        'sandbox-launch',
        sb.x,
        sbY,
        sb.w,
        sb.h,
        dockOuterR,
        lerp(dockInnerR, 14, larasHover),
        lerp(dockInnerR, 14, larasHover),
        dockOuterR,
        larasHover > 0.2 ? p.primaryContainer : p.surfaceContainerHigh,
      );
      {
        const playSize = bp === 'mobile' ? 30 : 34;
        const px = sb.x + 10;
        const py = sbY + Math.round((sb.h - playSize) * 0.5);
        this.sdf.push({
          x: px,
          y: py,
          w: playSize,
          h: playSize,
          radius: lerp(11, playSize * 0.5, larasHover),
          fill: p.primary,
        });
        this.sdf.pushIcon(SdfIconId.Play, px + playSize * 0.5 + 1, py + playSize * 0.5, 11, p.onPrimary);
        const tx = px + playSize + 10;
        const tw = Math.max(60, sb.x + sb.w - tx - 8);
        this.text.drawText(
          bp === 'mobile' ? 'Laras Demo' : 'Laras Studio',
          tx,
          sbY + (bp === 'mobile' ? 10 : 12),
          { family: 'sans', weight: 700, size: bp === 'mobile' ? 13 : 14 },
          larasHover > 0.2 ? p.onPrimaryContainer : p.onSurface,
          'left',
          tw,
        );
        this.text.drawText(
          'Live OKLab UI',
          tx,
          sbY + (bp === 'mobile' ? 28 : 33),
          { family: 'sans', weight: 400, size: bp === 'mobile' ? 11 : 12 },
          larasHover > 0.2 ? p.onPrimaryContainer : p.onSurfaceVariant,
          'left',
          tw,
        );
      }

      // Right Connected Demo Button: Pentas HUD
      this.pushInteractiveCorners(
        'sandbox-pentas',
        sbP.x,
        sbY,
        sbP.w,
        sbP.h,
        lerp(dockInnerR, 14, pentasHover),
        dockOuterR,
        dockOuterR,
        lerp(dockInnerR, 14, pentasHover),
        pentasHover > 0.2 ? p.primaryContainer : p.surfaceContainerHigh,
      );
      {
        const playSize = bp === 'mobile' ? 30 : 34;
        const px = sbP.x + 10;
        const py = sbY + Math.round((sbP.h - playSize) * 0.5);
        this.sdf.push({
          x: px,
          y: py,
          w: playSize,
          h: playSize,
          radius: lerp(11, playSize * 0.5, pentasHover),
          fill: pentasHover > 0.2 ? p.primary : p.secondaryContainer,
        });
        this.sdf.pushIcon(
          SdfIconId.Play,
          px + playSize * 0.5 + 1,
          py + playSize * 0.5,
          11,
          pentasHover > 0.2 ? p.onPrimary : p.onSecondaryContainer,
        );
        const tx = px + playSize + 10;
        const tw = Math.max(60, sbP.x + sbP.w - tx - 8);
        this.text.drawText(
          bp === 'mobile' ? 'Pentas HUD' : 'Pentas Sidebar',
          tx,
          sbY + (bp === 'mobile' ? 10 : 12),
          { family: 'sans', weight: 700, size: bp === 'mobile' ? 13 : 14 },
          pentasHover > 0.2 ? p.onPrimaryContainer : p.onSurface,
          'left',
          tw,
        );
        this.text.drawText(
          'Live game overlay',
          tx,
          sbY + (bp === 'mobile' ? 28 : 33),
          { family: 'sans', weight: 400, size: bp === 'mobile' ? 11 : 12 },
          pentasHover > 0.2 ? p.onPrimaryContainer : p.onSurfaceVariant,
          'left',
          tw,
        );
      }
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
          30,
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

        const textTop = cy + card.shaderRect.h + 26 - hover * 3;
        this.text.drawText(sub.title, card.rect.x + 20, textTop, FONT_CARD_TITLE, p.onSurface);
        // M3 Expressive Squircle Disclosure Action Button
        const discSize = 32;
        const discX = card.rect.x + card.rect.w - 18 - discSize;
        const discY = textTop - 4;
        this.sdf.push({
          x: discX,
          y: discY,
          w: discSize,
          h: discSize,
          radius: lerp(11, 16, hover),
          fill: hover > 0.2 ? p.primary : p.surfaceContainerHighest,
        });
        this.sdf.pushIcon(
          SdfIconId.ChevronRight,
          discX + discSize * 0.5,
          discY + discSize * 0.5,
          12,
          hover > 0.2 ? p.onPrimary : p.onSurfaceVariant,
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

    // ---- LEPAS 120 FPS COMPATIBILITY TABLE (Clean Material 3 Data Table) ----
    const lepasTopScreen = this.layout.lepasGames.headerY - sy;
    const lepasBotScreen = this.layout.lepasGames.endY - sy;
    if (lepasBotScreen > -40 && lepasTopScreen < h + 40) {
      const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
      this.text.drawText('Lepas 120 FPS Support', this.layout.contentX, lepasTopScreen, titleStyle, p.onSurface);
      if (bp === 'mobile') {
        this.text.drawText(
          'Structural heap fingerprinting · No per-game offsets',
          this.layout.contentX,
          lepasTopScreen + 32,
          FONT_MONO_SM,
          p.onSurfaceVariant,
          'left',
          this.layout.contentW,
        );
      } else {
        this.text.drawText(
          'Structural heap fingerprinting  ·  No per-game offsets',
          this.layout.contentX + this.layout.contentW,
          lepasTopScreen + 12,
          FONT_MONO_SM,
          p.onSurfaceVariant,
          'right',
        );
      }

      const tr = this.layout.lepasGames.tableRect;
      const hr = this.layout.lepasGames.headerRow;
      const ty = tr.y - sy;
      const hyRow = hr.y - sy;

      // Unified Material 3 Table Surface
      this.sdf.push({
        x: tr.x,
        y: ty,
        w: tr.w,
        h: tr.h,
        radius: 24,
        borderWidth: 1,
        fill: p.surfaceContainerLow,
        stroke: withAlpha(p.outlineVariant, 0.55),
      });

      // Tonal Table Header Row
      this.sdf.push({
        x: hr.x,
        y: hyRow,
        w: hr.w,
        h: hr.h,
        shapeType: SdfShapeType.PerCornerRect,
        extra0: 24,
        extra1: 24,
        extra2: 0,
        extra3: 0,
        fill: p.surfaceContainer,
      });

      const padX = bp === 'mobile' ? 16 : 24;
      const hdrFont: TextStyle = { family: 'sans', weight: 700, size: 12 };
      const hdrTextY = hyRow + Math.round((hr.h - 12) * 0.5);
      this.text.drawText('GAME', hr.x + padX, hdrTextY, hdrFont, p.onSurfaceVariant);
      if (bp !== 'mobile') {
        this.text.drawText('ENGINE', hr.x + Math.round(hr.w * 0.42), hdrTextY, hdrFont, p.onSurfaceVariant);
        this.text.drawText('METHOD', hr.x + Math.round(hr.w * 0.64), hdrTextY, hdrFont, p.onSurfaceVariant);
      }
      this.text.drawText('CAP', hr.x + hr.w - padX, hdrTextY, hdrFont, p.onSurfaceVariant, 'right');

      for (let i = 0; i < LEPAS_SUPPORTED_GAMES.length; i++) {
        const game = LEPAS_SUPPORTED_GAMES[i];
        const row = this.layout.lepasGames.rows[i];
        if (!row) continue;
        const ry = row.y - sy;
        if (ry + row.h < -30 || ry > h + 30) continue;

        const isUniversal = Boolean(game.universal);
        const isLast = i === LEPAS_SUPPORTED_GAMES.length - 1;
        if (isUniversal) {
          this.sdf.push({
            x: row.x + 1,
            y: ry,
            w: row.w - 2,
            h: row.h,
            fill: withAlpha(p.primaryContainer, 0.48),
          });
        }
        // Crisp 1px table row divider
        this.sdf.push({
          x: row.x + 1,
          y: ry,
          w: row.w - 2,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.5),
        });
        if (isLast) {
          // keep clean bottom edge inside table border
        }

        if (bp === 'mobile') {
          this.text.drawText(
            game.title,
            row.x + padX,
            ry + 11,
            { family: 'sans', weight: 600, size: 14.5 },
            p.onSurface,
            'left',
            row.w - padX * 2 - 68,
          );
          this.text.drawText(
            `${game.engine} · ${game.method}`,
            row.x + padX,
            ry + 31,
            FONT_MONO_SM,
            p.onSurfaceVariant,
            'left',
            row.w - padX * 2 - 68,
          );
          this.text.drawText(
            game.fps,
            row.x + row.w - padX,
            ry + Math.round((row.h - 13) * 0.5),
            { family: 'mono', weight: 700, size: 13 },
            p.primary,
            'right',
          );
        } else {
          const midY = ry + Math.round((row.h - 14) * 0.5);
          this.text.drawText(
            game.title,
            row.x + padX,
            midY,
            { family: 'sans', weight: isUniversal ? 700 : 600, size: 15 },
            p.onSurface,
            'left',
            Math.round(row.w * 0.38),
          );
          this.text.drawText(
            game.engine,
            row.x + Math.round(row.w * 0.42),
            midY + 1,
            FONT_MONO_SM,
            p.onSurfaceVariant,
            'left',
            Math.round(row.w * 0.2),
          );
          this.text.drawText(
            game.method,
            row.x + Math.round(row.w * 0.64),
            midY + 1,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            'left',
            Math.round(row.w * 0.22),
          );
          this.text.drawText(
            game.fps,
            row.x + row.w - padX,
            midY + 1,
            { family: 'mono', weight: 700, size: 13.5 },
            p.primary,
            'right',
          );
        }
      }
    }

    // ---- ACT 5: RULE 0 & SECURITY (Android 17 M3 Expressive Grouped Cards) ----
    const secTopScreen = this.layout.security.headerY - sy;
    const secBotScreen = this.layout.bounds.securityEnd - sy;
    if (secBotScreen > -40 && secTopScreen < h + 40) {
      const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
      this.text.drawText('Rule 0 & Security', this.layout.contentX, secTopScreen, titleStyle, p.onSurface);

      const totalRows = SECURITY_ROWS.length;
      for (let i = 0; i < totalRows; i++) {
        const row = SECURITY_ROWS[i];
        const rr = this.layout.security.rows[i];
        const ry = rr.rect.y - sy;
        if (ry + rr.rect.h < -40 || ry > h + 40) continue;

        const isFirst = i === 0;
        const isLast = i === totalRows - 1;
        const topR = isFirst ? 26 : 6;
        const botR = isLast ? 26 : 6;
        this.sdf.push({
          x: rr.rect.x,
          y: ry,
          w: rr.rect.w,
          h: rr.rect.h,
          shapeType: SdfShapeType.PerCornerRect,
          extra0: topR,
          extra1: topR,
          extra2: botR,
          extra3: botR,
          fill: p.surfaceContainerLow,
        });

        const pad = bp === 'mobile' ? 18 : 24;
        this.text.drawText(row.domain, rr.rect.x + pad, ry + 18, { family: 'sans', weight: 600, size: 15.5 }, p.onSurface);
        this.text.drawText(
          row.enforcement,
          rr.rect.x + pad,
          ry + 40,
          FONT_MONO_SM,
          p.primary,
          'left',
          bp === 'mobile' ? rr.rect.w - pad * 2 : rr.leftW - pad * 1.4,
        );

        const detailX = bp === 'mobile' ? rr.rect.x + pad : rr.rect.x + rr.leftW + 10;
        const detailY = bp === 'mobile' ? ry + 64 : ry + 20;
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
      const relMeta =
        bp === 'mobile'
          ? `${dev.branch} · ${dev.androidVersion} · ${dev.buildType}`
          : `${dev.branch}  ·  ${dev.androidVersion}  ·  ${dev.securityPatch}  ·  ${dev.size}`;
      this.text.drawText(
        relMeta,
        rc.x + pad,
        rcy + 24,
        bp === 'mobile' ? FONT_MONO_SM : FONT_MONO_MD,
        p.primary,
        'left',
        rc.w - pad * 2,
      );
      this.text.drawText(
        dev.installPath,
        rc.x + pad,
        rcy + 48,
        FONT_BODY_SM,
        p.onSurface,
        'left',
        rc.w - pad * 2,
      );
      // Nested M3 Expressive code well for full repo init command (zero truncation on mobile)
      const codeWellY = rcy + 74;
      const codeWellH = bp === 'mobile' ? 58 : 42;
      this.sdf.push({
        x: rc.x + pad,
        y: codeWellY,
        w: rc.w - pad * 2,
        h: codeWellH,
        radius: 14,
        fill: p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerLow,
      });
      if (bp === 'mobile') {
        this.text.drawWrappedText(
          dev.sha256,
          rc.x + pad + 14,
          codeWellY + 12,
          rc.w - pad * 2 - 28,
          FONT_MONO_SM,
          p.onSurfaceVariant,
          1.45,
          2,
        );
      } else {
        this.text.drawText(
          dev.sha256,
          rc.x + pad + 14,
          codeWellY + 14,
          FONT_MONO_SM,
          p.onSurfaceVariant,
          'left',
          rc.w - pad * 2 - 28,
        );
      }

      const dl = this.layout.releases.downloadBtn;
      const dlHover = this.getHoverSpring('release-download').value;
      const dlOuter = lerp(23, 16, dlHover);
      const dlInner = lerp(7, 14, dlHover);
      this.pushInteractiveCorners(
        'release-download',
        dl.x,
        dl.y - sy,
        dl.w,
        dl.h,
        dlOuter,
        bp === 'mobile' ? dlOuter : dlInner,
        dlInner,
        bp === 'mobile' ? dlInner : dlOuter,
        p.primary,
      );
      {
        const dlLabelW = this.text.measureWidth('View Manifest', FONT_BTN);
        const dlStartX = dl.x + (dl.w - (16 + 8 + dlLabelW)) * 0.5;
        this.sdf.pushIcon(SdfIconId.Download, dlStartX + 8, dl.y - sy + dl.h * 0.5, 15, p.onPrimary);
        this.text.drawText('View Manifest', dlStartX + 24, dl.y - sy + (dl.h - 14) * 0.5, FONT_BTN, p.onPrimary);
      }

      const cp = this.layout.releases.copyShaBtn;
      const cpHover = this.getHoverSpring('release-copy-sha').value;
      const cpOuter = lerp(23, 16, cpHover);
      const cpInner = lerp(7, 14, cpHover);
      this.pushInteractiveCorners(
        'release-copy-sha',
        cp.x,
        cp.y - sy,
        cp.w,
        cp.h,
        cpInner,
        bp === 'mobile' ? cpInner : cpOuter,
        cpOuter,
        bp === 'mobile' ? cpOuter : cpInner,
        cpHover > 0.2 ? p.primaryContainer : p.secondaryContainer,
      );
      {
        const cpLabelW = this.text.measureWidth('Copy repo init', FONT_BTN);
        const cpStartX = cp.x + (cp.w - (15 + 8 + cpLabelW)) * 0.5;
        const cpCol = cpHover > 0.2 ? p.onPrimaryContainer : p.onSecondaryContainer;
        this.sdf.pushIcon(SdfIconId.Copy, cpStartX + 7.5, cp.y - sy + cp.h * 0.5, 15, cpCol);
        this.text.drawText('Copy repo init', cpStartX + 23, cp.y - sy + (cp.h - 14) * 0.5, FONT_BTN, cpCol);
      }

      const reposHdrY = this.layout.releases.reposHeaderY - sy;
      this.text.drawText('Repositories', this.layout.contentX, reposHdrY, FONT_CARD_TITLE, p.onSurface);

      const repoLen = this.repos.length;
      for (let i = 0; i < repoLen; i++) {
        const repo = this.repos[i];
        const rr = this.layout.releases.repoRows[i];
        if (!rr) continue;
        const rry = rr.y - sy;
        if (rry + rr.h < -20 || rry > h + 20) continue;

        const hover = this.getHoverSpring(`repo-${i}`).value;
        const topR = i === 0 ? 24 : lerp(6, 16, hover);
        const botR = i === repoLen - 1 ? 24 : lerp(6, 16, hover);
        this.pushInteractiveCorners(
          `repo-${i}`,
          rr.x,
          rry,
          rr.w,
          rr.h,
          topR,
          topR,
          botR,
          botR,
          hover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainerLow,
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
          this.sdf.pushIcon(SdfIconId.ExternalArrow, rr.x + rr.w - 24, rry + 24, 13, hover > 0.2 ? p.primary : p.onSurfaceVariant);
        } else {
          const nameW = Math.min(370, rr.w * 0.36);
          const midY = rry + (rr.h - 14) * 0.5;
          this.text.drawText(
            repo.name,
            rr.x + 22,
            midY,
            FONT_MONO_MD,
            hover > 0.2 ? p.primary : p.onSurface,
            'left',
            nameW,
          );
          this.text.drawText(
            repo.role,
            rr.x + 22 + nameW + 16,
            midY,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            'left',
            rr.w - nameW - 170,
          );
          this.text.drawText(
            repo.branch,
            rr.x + rr.w - 46,
            midY + 1,
            FONT_MONO_SM,
            p.onSurfaceVariant,
            'right',
          );
          this.sdf.pushIcon(SdfIconId.ExternalArrow, rr.x + rr.w - 24, rry + rr.h * 0.5, 13, hover > 0.2 ? p.primary : p.onSurfaceVariant);
        }
      }
    }

    // ---- ACT 7: CLEAN FOOTER (ZERO TELEMETRY CLUTTER) ----
    const footY = this.layout.footer.y - sy;
    if (footY < h + 60) {
      this.sdf.push({
        x: this.layout.contentX,
        y: this.layout.footer.dividerY - sy,
        w: this.layout.contentW,
        h: 1,
        fill: withAlpha(p.outlineVariant, 0.7),
      });

      if (bp === 'mobile') {
        this.text.drawWrappedText(
          'Yasvara AOSP · Apache-2.0 & IRedDragonICY-NC-1.0 (framefx)',
          this.layout.contentX,
          footY,
          this.layout.contentW,
          FONT_BODY_SM,
          p.onSurface,
          1.4,
          2,
        );
      } else {
        this.text.drawText(
          'Yasvara AOSP  ·  Apache-2.0 & IRedDragonICY-NC-1.0 (framefx)',
          this.layout.contentX,
          footY,
          FONT_BODY_SM,
          p.onSurface,
          'left',
          this.layout.contentW,
        );
      }

      const ghHover = this.getHoverSpring('footer-github').value;
      this.text.drawText(
        'github.com/Yasvara',
        this.layout.footer.githubBtn.x,
        this.layout.footer.githubBtn.y - sy + (bp === 'mobile' ? 10 : 4),
        FONT_MONO_SM,
        ghHover > 0.2 ? p.primary : p.onSurfaceVariant,
      );

      // Clean device/branch attribution only — zero worker/ms/wasm telemetry clutter
      const tp = this.layout.footer.telemetryPill;
      this.text.drawText(
        'POCO F7 (onyx) · yasvara-17.0',
        bp === 'mobile' ? tp.x : tp.x + tp.w,
        tp.y - sy + (tp.h - 12) * 0.5,
        FONT_MONO_SM,
        withAlpha(p.onSurfaceVariant, 0.78),
        bp === 'mobile' ? 'left' : 'right',
        tp.w,
      );
    }

    drawCalls += this.sdf.flush(w, h, this.elapsedSec);

    if (heroVisible) {
      const ps = this.layout.hero.phoneStage;
      const topInset = bp === 'mobile' ? 30 : 38;
      const bottomInset = this.layout.hero.sandboxBtn.h + (bp === 'mobile' ? 22 : 26);
      const stageRect: Rect = {
        x: ps.x + 8,
        y: ps.y + heroOffsetY + topInset,
        w: ps.w - 16,
        h: Math.max(160, ps.h - topInset - bottomInset),
      };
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
      const mediaMap: readonly (FramefxMediaId | null)[] = ['gbuffer', 'luwes', 'hud', null];
      const mediaId = mediaMap[choreo.archChapterIndex] ?? null;

      if (mediaId && this.framefxMedia.isReady(mediaId)) {
        drawCalls += this.framefxMedia.render(mediaId, rect, w, h, p, 24);
        const captions: Record<FramefxMediaId, string> = {
          gbuffer: 'On-device capture · G-Buffer, Depth, Velocity & Ray-Traced AO',
          luwes: 'On-device GIF · 30 FPS native vs 60 FPS HUD-clean frame gen',
          hud: 'On-device capture · Swapchain HUD warp vs framefx clean UI',
        };
        this.text.drawText(
          captions[mediaId],
          rect.x + 16,
          rect.y + rect.h - 24,
          { family: 'mono', weight: 500, size: 11.5 },
          [0.92, 0.96, 0.93, 0.88],
          'left',
          rect.w - 32,
        );
      } else {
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
      }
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
      const bottomBase = this.layout.mobileToolbar ? 84 : 26;
      const ty = h - bottomBase - th * tv;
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

    if (nav.compact) {
      // Mobile: Clean integrated M3 Top App Bar (no cramped bordered floating pill!)
      const scrolled = this.scroll.renderY > 12;
      this.sdf.push({
        x: nav.pill.x,
        y: nav.pill.y,
        w: nav.pill.w,
        h: nav.pill.h,
        radius: 0,
        fill: withAlpha(scrolled ? p.surfaceContainerLow : p.surface, 0.96),
      });
      if (scrolled) {
        this.sdf.push({
          x: 0,
          y: nav.pill.h - 1,
          w: nav.pill.w,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.5),
        });
      }
    } else {
      this.sdf.push({
        x: nav.pill.x,
        y: nav.pill.y,
        w: nav.pill.w,
        h: nav.pill.h,
        radius: nav.pill.h * 0.5,
        borderWidth: 1.0,
        fill: withAlpha(p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh, 0.97),
        stroke: withAlpha(p.outlineVariant, 0.5),
      });
    }

    const brandCy = nav.brand.y + nav.brand.h * 0.5;
    this.sdf.pushIcon(SdfIconId.Emblem, nav.brand.x + 12, brandCy, 22, p.primary);
    this.text.drawText('Yasvara AOSP', nav.brand.x + 32, brandCy - 9.5, FONT_BRAND, p.onSurface);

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

    // Material 3 Expressive Seed Swatches (active swatch morphs into iconic 8-lobe M3 Scalloped Cookie!)
    for (let i = 0; i < nav.seedDots.length; i++) {
      const dot = nav.seedDots[i];
      const spec = YASVARA_SEEDS[i];
      const selected = spec.id === p.seed;
      const hover = this.getHoverSpring(`seed-${dot.id}`).value;

      if (selected) {
        this.sdf.push({
          x: dot.rect.x,
          y: dot.rect.y,
          w: dot.rect.w,
          h: dot.rect.h,
          shapeType: SdfShapeType.ExpressiveMorph,
          morphFactor: 2.0, // Iconic 8-lobe Material 3 Expressive Scallop!
          fill: spec.swatch,
        });
        this.sdf.pushIcon(
          SdfIconId.Check,
          dot.rect.x + dot.rect.w * 0.5,
          dot.rect.y + dot.rect.h * 0.5,
          11,
          [1, 1, 1, 0.96],
        );
      } else {
        const shrink = nav.compact ? lerp(5, 3, hover) : lerp(4.5, 2.5, hover);
        this.sdf.push({
          x: dot.rect.x + shrink,
          y: dot.rect.y + shrink,
          w: dot.rect.w - shrink * 2,
          h: dot.rect.h - shrink * 2,
          radius: (dot.rect.w - shrink * 2) * 0.5,
          fill: spec.swatch,
        });
      }
    }

    // M3 Expressive Squircle Theme Toggle
    const mt = nav.modeToggle;
    const mHover = this.getHoverSpring('mode-toggle').value;
    this.pushInteractivePill(
      'mode-toggle',
      mt.x,
      mt.y,
      mt.w,
      mt.h,
      lerp(13, mt.h * 0.5, mHover),
      mHover > 0.2 ? p.primaryContainer : p.surfaceContainerHigh,
    );
    this.sdf.pushIcon(
      SdfIconId.SunMoon,
      mt.x + mt.w * 0.5,
      mt.y + mt.h * 0.5,
      18,
      p.primary,
      this.modeIconSpring.value,
    );

    // Mobile M3 Expressive Floating Bottom Toolbar + Adjacent Squircle FAB (100% opaque + soft elevation shadow)
    const tb = this.layout.mobileToolbar;
    if (tb && this.modalCardIndex === null) {
      const shadowCol = withAlpha(p.scrim, p.mode === 'light' ? 0.14 : 0.36);
      this.sdf.push({
        x: tb.pill.x + 1,
        y: tb.pill.y + 4,
        w: tb.pill.w - 2,
        h: tb.pill.h,
        radius: tb.pill.h * 0.5,
        fill: shadowCol,
      });
      this.sdf.push({
        x: tb.pill.x,
        y: tb.pill.y,
        w: tb.pill.w,
        h: tb.pill.h,
        radius: tb.pill.h * 0.5,
        borderWidth: 1.0,
        fill: p.mode === 'light' ? p.surfaceContainerHigh : p.surfaceContainerHighest,
        stroke: withAlpha(p.outlineVariant, 0.65),
      });

      // Map activeNavIndex (0..4) to closest mobile toolbar tab
      const activeNav = choreo.activeNavIndex;
      const activeTabIdx = activeNav <= 0 ? 0 : activeNav === 1 ? 1 : activeNav <= 3 ? 2 : 3;

      for (let i = 0; i < tb.tabs.length; i++) {
        const tab = tb.tabs[i];
        const isAct = i === activeTabIdx;
        if (isAct) {
          this.pushInteractivePill(
            `mobile-tb-${i}`,
            tab.rect.x,
            tab.rect.y,
            tab.rect.w,
            tab.rect.h,
            tab.rect.h * 0.5,
            p.primaryContainer,
          );
        }
        this.text.drawText(
          tab.label,
          tab.rect.x + tab.rect.w * 0.5,
          tab.rect.y + (tab.rect.h - 13) * 0.5,
          { family: 'sans', weight: isAct ? 700 : 600, size: 12.5 },
          isAct ? p.onPrimaryContainer : p.onSurfaceVariant,
          'center',
          tab.rect.w - 6,
        );
      }

      // Expressive Squircle FAB (Launches Live Laras & Pentas Compose Studio from anywhere)
      const fabHover = this.getHoverSpring('mobile-fab').value;
      const fabR = lerp(18, 27, fabHover);
      this.sdf.push({
        x: tb.fab.x + 1,
        y: tb.fab.y + 4,
        w: tb.fab.w - 2,
        h: tb.fab.h,
        radius: fabR,
        fill: shadowCol,
      });
      this.pushInteractivePill(
        'mobile-fab',
        tb.fab.x,
        tb.fab.y,
        tb.fab.w,
        tb.fab.h,
        fabR,
        p.primary,
      );
      this.sdf.pushIcon(
        SdfIconId.Play,
        tb.fab.x + tb.fab.w * 0.5 + 1.5,
        tb.fab.y + tb.fab.h * 0.5,
        16,
        p.onPrimary,
      );
    }
  }

  private pushSplitStageUI(
    stage: { readonly leftPanel: Rect; readonly rightSchematic: Rect; readonly chapterTabs: readonly Rect[] },
    offsetY: number,
    chapters: readonly ChapterSpec[],
    activeIndex: number,
    tabPrefix: string,
  ): void {
    const p = this.palette;
    const ch = chapters[activeIndex] ?? chapters[0];
    const bp = this.layout.breakpoint;

    // M3 Expressive Connected Segmented Button Group (outer full pill, inner 6px seam)
    const tabCount = stage.chapterTabs.length;
    for (let i = 0; i < tabCount; i++) {
      const r = stage.chapterTabs[i];
      const ry = r.y + offsetY;
      const isAct = i === activeIndex;
      const h = this.getHoverSpring(`${tabPrefix}-${i}`).value;
      const fullR = r.h * 0.5;
      const innerR = isAct ? fullR : lerp(6, 13, h);
      const rTL = isAct || i === 0 ? fullR : innerR;
      const rBL = isAct || i === 0 ? fullR : innerR;
      const rTR = isAct || i === tabCount - 1 ? fullR : innerR;
      const rBR = isAct || i === tabCount - 1 ? fullR : innerR;
      this.pushInteractiveCorners(
        `${tabPrefix}-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        rTL,
        rTR,
        rBR,
        rBL,
        isAct ? p.primary : h > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerHigh,
      );
      this.text.drawText(
        chapters[i].tab,
        r.x + r.w * 0.5,
        ry + (r.h - 13) * 0.5,
        FONT_NAV,
        isAct ? p.onPrimary : p.onSurfaceVariant,
        'center',
        r.w - 10,
      );
    }

    const lp = stage.leftPanel;
    const lx = lp.x;
    const ly = lp.y + offsetY;
    const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
    this.text.drawText(ch.title, lx, ly, titleStyle, p.onSurface, 'left', lp.w);

    const afterSum = this.text.drawWrappedText(
      ch.summary,
      lx,
      ly + (bp === 'mobile' ? 36 : 48),
      lp.w,
      bp === 'mobile' ? FONT_BODY_SM : FONT_BODY,
      p.onSurfaceVariant,
      1.52,
      3,
    );

    // Clean Material 3 Data Table (replaces AI left-bar callout box!)
    const isLepasChapter = tabPrefix === 'arch-tab' && activeIndex === 3;
    const tableY = afterSum + (bp === 'mobile' ? 14 : 18);

    if (isLepasChapter) {
      // Compact 7-row Lepas 120 FPS Supported Games Table right inside Lepas chapter!
      const hdrH = 30;
      const rowH = bp === 'mobile' ? 28 : 31;
      const totalH = hdrH + LEPAS_SUPPORTED_GAMES.length * rowH;
      this.sdf.push({
        x: lx,
        y: tableY,
        w: lp.w,
        h: totalH,
        radius: 18,
        borderWidth: 1,
        fill: p.surfaceContainerLow,
        stroke: withAlpha(p.outlineVariant, 0.55),
      });
      this.sdf.push({
        x: lx,
        y: tableY,
        w: lp.w,
        h: hdrH,
        shapeType: SdfShapeType.PerCornerRect,
        extra0: 18,
        extra1: 18,
        extra2: 0,
        extra3: 0,
        fill: p.surfaceContainer,
      });
      const hdrF: TextStyle = { family: 'sans', weight: 700, size: 11 };
      this.text.drawText('SUPPORTED GAME', lx + 14, tableY + 9, hdrF, p.onSurfaceVariant);
      if (bp !== 'mobile') {
        this.text.drawText('ENGINE', lx + Math.round(lp.w * 0.56), tableY + 9, hdrF, p.onSurfaceVariant);
      }
      this.text.drawText('CAP', lx + lp.w - 14, tableY + 9, hdrF, p.onSurfaceVariant, 'right');

      for (let i = 0; i < LEPAS_SUPPORTED_GAMES.length; i++) {
        const g = LEPAS_SUPPORTED_GAMES[i];
        const ry = tableY + hdrH + i * rowH;
        if (g.universal) {
          this.sdf.push({
            x: lx + 1,
            y: ry,
            w: lp.w - 2,
            h: rowH,
            fill: withAlpha(p.primaryContainer, 0.42),
          });
        }
        this.sdf.push({
          x: lx + 1,
          y: ry,
          w: lp.w - 2,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.45),
        });
        const ty = ry + Math.round((rowH - 12) * 0.5);
        this.text.drawText(
          g.title,
          lx + 14,
          ty,
          { family: 'sans', weight: g.universal ? 700 : 500, size: bp === 'mobile' ? 12.5 : 13 },
          p.onSurface,
          'left',
          bp === 'mobile' ? lp.w - 92 : Math.round(lp.w * 0.50),
        );
        if (bp !== 'mobile') {
          this.text.drawText(
            g.engine,
            lx + Math.round(lp.w * 0.56),
            ty + 0.5,
            { family: 'mono', weight: 400, size: 11.5 },
            p.onSurfaceVariant,
            'left',
            Math.round(lp.w * 0.26),
          );
        }
        this.text.drawText(
          g.fps,
          lx + lp.w - 14,
          ty + 0.5,
          { family: 'mono', weight: 700, size: 11.5 },
          p.primary,
          'right',
        );
      }
    } else {
      // Clean 3-row Technical Specification Table
      const rowH = bp === 'mobile' ? 36 : 40;
      const totalH = ch.tableRows.length * rowH;
      this.sdf.push({
        x: lx,
        y: tableY,
        w: lp.w,
        h: totalH,
        radius: 18,
        borderWidth: 1,
        fill: p.surfaceContainerLow,
        stroke: withAlpha(p.outlineVariant, 0.55),
      });
      for (let i = 0; i < ch.tableRows.length; i++) {
        const row = ch.tableRows[i];
        const ry = tableY + i * rowH;
        if (i > 0) {
          this.sdf.push({
            x: lx + 1,
            y: ry,
            w: lp.w - 2,
            h: 1,
            fill: withAlpha(p.outlineVariant, 0.48),
          });
        }
        const ty = ry + Math.round((rowH - 12) * 0.5);
        const keyW = Math.round(lp.w * 0.30);
        this.text.drawText(
          row.key,
          lx + 16,
          ty,
          { family: 'sans', weight: 600, size: 12.5 },
          p.onSurfaceVariant,
          'left',
          keyW,
        );
        this.text.drawText(
          row.value,
          lx + 16 + keyW + 8,
          ty,
          FONT_MONO_SM,
          p.onSurface,
          'left',
          lp.w - keyW - 36,
        );
      }
    }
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

  private pushInteractiveCorners(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rTL: number,
    rTR: number,
    rBR: number,
    rBL: number,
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
      shapeType: SdfShapeType.PerCornerRect,
      borderWidth,
      fill,
      stroke,
      extra0: rTL,
      extra1: rTR,
      extra2: rBR,
      extra3: rBL,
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
    this.framefxMedia.destroy();
    this.privacyShader.dispose();
    this.bentoShader.dispose();
  }
}
