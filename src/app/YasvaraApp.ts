import {
  ARCH_CHAPTERS,
  BENTO_SUBSYSTEMS,
  ChapterSpec,
  DeviceRelease,
  FALLBACK_DEVICES,
  FALLBACK_REPOS,
  FOUNDER_PROFILE,
  getTabIndex,
  HERO_SPEC,
  LEPAS_SUPPORTED_GAMES,
  NAV_ITEMS,
  PageTab,
  PRIVACY_CHAPTERS,
  RepoEntry,
  SECURITY_ROWS,
  TEAM_CREDITS,
  TeamMemberSpec,
} from '../data/content';
import {
  FEATURE_CATALOG,
  FEATURE_FILTER_CHIPS,
  FeatureCategoryFilter,
  filterFeatures,
  isFeatureSearchActive,
  SearchableFeature,
} from '../data/featureSearch';
import {
  BrandEasterEggState,
  createBrandEasterEggState,
  resetBrandEasterEggTaps,
  stepBrandEasterEgg,
} from '../engine/brandEasterEgg';
import { FramefxMediaId, FramefxMediaRenderer } from '../engine/framefxMedia';
import { detectSoftwareWebGL } from '../engine/glUtils';
import { InputController } from '../engine/input';
import { KacaBackdropPipeline } from '../engine/kacaBlur';
import {
  computeLayerParallaxPx,
  createParallaxState,
  evaluateStaggerReveal,
  getKacaArchetypeSpec,
  KACA_ARCHETYPE_SPECS,
  KacaArchetype,
  KacaUniformParams,
  parseKacaArchetype,
  solveKacaUniforms,
  stepParallaxState,
} from '../engine/kacaEngine';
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
import { ExpressiveBackdropRenderer } from '../scenes/expressiveBackdrop';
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
  readonly initialTab?: PageTab;
  readonly thread: 'worker' | 'main';
  readonly onCursor: (cursor: string) => void;
  readonly onOpenUrl: (url: string) => void;
  readonly onCopyText: (text: string) => void;
  readonly onThemeColor: (rgb: string) => void;
  readonly onRouteChange?: (tab: PageTab) => void;
  readonly onStateSync: (dataset: Record<string, string>, state: Record<string, unknown>) => void;
}

const FONT_MONO_SM: TextStyle = { family: 'mono', weight: 400, size: 12 };
const FONT_MONO_MD: TextStyle = { family: 'mono', weight: 600, size: 13 };
const FONT_NAV: TextStyle = { family: 'sans', weight: 600, size: 13.5 };
const FONT_BRAND: TextStyle = { family: 'sans', weight: 700, size: 18, letterSpacing: -0.4 };
const FONT_BRAND_SM: TextStyle = { family: 'sans', weight: 700, size: 15.5, letterSpacing: -0.3 };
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
  private readonly backdrop: ExpressiveBackdropRenderer;
  private readonly kacaPipeline: KacaBackdropPipeline;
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

  private activeTab: PageTab = 'home';
  private featureSearchQuery = '';
  private featureCategory: FeatureCategoryFilter = 'all';
  private featureSearchFocused = false;
  private filteredFeatures: readonly SearchableFeature[] = FEATURE_CATALOG;
  private pointerNormX = 0.5;
  private pointerNormY = 0.5;
  private readonly parallax = createParallaxState();
  private kacaArchetype: KacaArchetype = KacaArchetype.LiquidRegular;
  private glassMenuOpen = false;
  private readonly glassMenuSpring = new Spring(0, SPRING_PRESETS.snappy);
  private tabRevealProgress = 1;
  private readonly backdropTabSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private palette: M3Palette = generateM3Palette('rimba', 'light');
  private devices: readonly DeviceRelease[] = FALLBACK_DEVICES;
  private repos: readonly RepoEntry[] = FALLBACK_REPOS;
  private maintainer: TeamMemberSpec = FOUNDER_PROFILE;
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
  private readonly brandBounceSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private brandEasterEgg: BrandEasterEggState = createBrandEasterEggState();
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
  private stateSyncAccum = 0;

  private lastPinnedHeroY = 0;
  private lastArchVisible = false;
  private lastArchPinY = 0;
  private lastPrivacyVisible = false;
  private lastPrivacyPinY = 0;
  private lastChoreo: ScrollChoreography;
  private currentKacaBlurTex: WebGLTexture | null = null;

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
      desynchronized: true,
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
    this.backdrop = new ExpressiveBackdropRenderer(gl);
    this.kacaPipeline = new KacaBackdropPipeline(gl);
    this.boot = new BootRevealRenderer(gl);
    this.wave = new RadialWaveTransition(gl);
    this.phone = new PhoneHardwareRenderer(gl, this.isSoftwareGl, host.baseUrl, () => this.wake(0.8));
    this.archShader = new ArchSchematicRenderer(gl);
    this.framefxMedia = new FramefxMediaRenderer(gl, host.baseUrl, () => this.wake(0.8));
    this.privacyShader = new PrivacySchematicRenderer(gl);
    this.bentoShader = new BentoMicroShaderRenderer(gl);
    this.composeSurface = new ComposeWebGLSurface(gl);
    this.framefxMedia.preloadAll();

    this.activeTab = host.initialTab ?? 'home';
    this.backdropTabSpring.snap(getTabIndex(this.activeTab));
    this.layout = computePageLayout(host.viewportW, host.viewportH, this.repos.length, this.activeTab);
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
        this.phoneYawOffset.setTarget(this.phoneYawOffset.target + dx * 0.012);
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

    this.recomputeLayout();
    this.wake(0.8);
  }

  private isSearchingFeatures(): boolean {
    return this.activeTab === 'features' && isFeatureSearchActive(this.featureSearchQuery, this.featureCategory);
  }

  private recomputeLayout(): void {
    const filtering = this.isSearchingFeatures();
    this.layout = computePageLayout(
      this.viewportW,
      this.viewportH,
      this.repos.length,
      this.activeTab,
      filtering,
      filtering ? this.filteredFeatures.length : 0,
    );
    this.scroll.setBounds(this.layout.bounds.totalHeight, this.viewportH);
    this.rebuildHitTargets();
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
    if (this.glassMenuOpen) {
      const m = this.layout.nav.glassMenu;
      const t = this.layout.nav.glassToggle;
      const inMenu = x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h;
      const inToggle = x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
      if (!inMenu && !inToggle) {
        this.setGlassMenu(false);
      }
    }
    this.input.handlePointerDown(pointerId, x, y, pointerType);
  }

  public onPointerMove(pointerId: number, x: number, y: number): void {
    this.pointerNormX = clamp(x / Math.max(1, this.viewportW), 0, 1);
    this.pointerNormY = clamp(y / Math.max(1, this.viewportH), 0, 1);
    this.parallax.targetX = clamp((this.pointerNormX - 0.5) * 2, -1, 1);
    this.parallax.targetY = clamp((this.pointerNormY - 0.5) * 2, -1, 1);
    if (this.parallax.pointerAlpha < 0.01) {
      this.parallax.pointerPxX = x;
      this.parallax.pointerPxY = y;
    }
    this.parallax.targetPointerPxX = x;
    this.parallax.targetPointerPxY = y;
    this.parallax.targetPointerAlpha = 1;
    if (this.sandbox.open) {
      const res = this.sandboxOverlay.handlePointerMove(x, y, this.sandbox);
      this.host.onCursor(res.cursor);
      if (res.changed) this.wake(0.8);
      return;
    }
    this.input.handlePointerMove(pointerId, x, y);
    if (!this.reducedMotion) {
      this.wake(0.6);
    }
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
    this.parallax.targetX = 0;
    this.parallax.targetY = 0;
    this.parallax.targetPointerAlpha = 0;
    if (this.sandbox.open) {
      this.sandboxOverlay.handlePointerUp();
      this.host.onCursor('default');
      return;
    }
    this.input.handlePointerLeave();
    this.wake(0.8);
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
    if (key === 'Escape' && this.glassMenuOpen) {
      this.setGlassMenu(false);
      return true;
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
    const targetTab = NAV_ITEMS[clamp(actIndex, 0, NAV_ITEMS.length - 1)]?.id ?? 'home';
    if (targetTab !== this.activeTab) {
      this.setTab(targetTab, true);
    } else {
      this.scroll.scrollTo(0, immediate);
      this.wake(0.5);
    }
  }

  public setTab(tab: PageTab, notifyHost = true): void {
    this.skipBootIfRunning();
    this.modalCardIndex = null;
    this.modalSourceRect = null;
    this.modalSpring.snap(0);
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
    }
    if (this.sandbox.open) {
      this.sandbox.open = false;
    }
    this.activeTab = tab;
    this.featureSearchFocused = false;
    this.tabRevealProgress = this.reducedMotion ? 1 : 0;
    this.backdropTabSpring.setTarget(getTabIndex(tab));
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    if (notifyHost) {
      this.host.onRouteChange?.(tab);
    }
    this.syncDataAttributes();
    this.wake(1.2);
  }

  public setGlass(archetype: KacaArchetype | string): void {
    this.skipBootIfRunning();
    const next = parseKacaArchetype(archetype, this.kacaArchetype);
    this.kacaArchetype = next;
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
      this.rebuildHitTargets();
    }
    const spec = getKacaArchetypeSpec(next);
    this.showToast(`Kaca · ${spec.label}`);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setGlassMenu(open: boolean): void {
    this.skipBootIfRunning();
    if (this.glassMenuOpen === open) return;
    this.glassMenuOpen = open;
    this.glassMenuSpring.setTarget(open ? 1 : 0);
    this.rebuildHitTargets();
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setFeatureSearch(query: string, category?: FeatureCategoryFilter): void {
    this.skipBootIfRunning();
    this.featureSearchQuery = query.slice(0, 48);
    if (category !== undefined) {
      this.featureCategory = category;
    }
    this.filteredFeatures = filterFeatures(this.featureSearchQuery, this.featureCategory);
    if (this.activeTab !== 'features') {
      this.activeTab = 'features';
      this.backdropTabSpring.setTarget(getTabIndex('features'));
      this.host.onRouteChange?.('features');
    }
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setPhoneYaw(yaw: number, immediate = false): void {
    this.skipBootIfRunning();
    if (immediate) {
      this.phoneYawOffset.snap(yaw);
    } else {
      this.phoneYawOffset.setTarget(yaw);
    }
    this.wake(1.2);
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
    this.hitTargets = buildHitTargets(
      this.layout,
      this.repos,
      this.modalCardIndex !== null,
      this.glassMenuOpen,
    );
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
          this.recomputeLayout();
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

    // Hydrate dynamic solo-maintainer GitHub profile (live avatar & display name)
    try {
      const ghRes = await fetch(`https://api.github.com/users/${FOUNDER_PROFILE.login}`, {
        mode: 'cors',
        referrerPolicy: 'no-referrer',
      });
      if (ghRes.ok && !this.destroyed) {
        const user = (await ghRes.json()) as {
          login?: string;
          name?: string | null;
          html_url?: string;
          avatar_url?: string;
        };
        const liveAvatar = user.avatar_url
          ? `${user.avatar_url}${user.avatar_url.includes('?') ? '&' : '?'}s=256`
          : FOUNDER_PROFILE.avatarUrl;
        this.maintainer = {
          ...this.maintainer,
          login: user.login || FOUNDER_PROFILE.login,
          name: (user.name && user.name.trim()) || FOUNDER_PROFILE.name,
          profileUrl: user.html_url || FOUNDER_PROFILE.profileUrl,
          avatarUrl: liveAvatar,
        };
        this.framefxMedia.updateUrl('maintainer', liveAvatar);
        this.wake(0.6);
      }
    } catch {
      // Dynamic avatars.githubusercontent.com fallback URL already preloaded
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
      case 'nav-brand': {
        this.brandBounceSpring.velocity = 8.0 + this.brandEasterEgg.taps * 1.1;
        if (this.activeTab !== 'home') {
          this.brandEasterEgg = resetBrandEasterEggTaps(this.brandEasterEgg);
          this.setTab('home', true);
        } else if (this.scroll.y > 24) {
          this.brandEasterEgg = resetBrandEasterEggTaps(this.brandEasterEgg);
          this.scroll.scrollTo(0);
        } else {
          const res = stepBrandEasterEgg(this.brandEasterEgg, performance.now(), true);
          this.brandEasterEgg = res.nextState;
          if (res.triggered) {
            const curIdx = YASVARA_SEEDS.findIndex((s) => s.id === this.palette.seed);
            const nextSeed = YASVARA_SEEDS[(curIdx + 1) % YASVARA_SEEDS.length].id;
            this.switchTheme(nextSeed, this.palette.mode, cx, cy);
            if (!this.reducedMotion) {
              this.bootProgress = 0;
            }
            this.phoneYawOffset.setTarget(this.phoneYawOffset.target + Math.PI * 2);
            this.brandBounceSpring.velocity = 14.0;
            this.showToast(res.toast ?? 'Yasvara 17.0 Easter Egg · CLO QSSI unlocked');
            this.wake(2.4);
          } else if (res.toast) {
            this.showToast(res.toast);
          }
          this.syncDataAttributes();
        }
        this.wake(1.2);
        break;
      }
      case 'nav-item':
        if (target.index !== undefined) {
          const nextTab = NAV_ITEMS[target.index]?.id ?? 'home';
          if (nextTab !== this.activeTab) {
            this.setTab(nextTab, true);
          } else {
            this.scroll.scrollTo(0);
          }
        }
        break;
      case 'seed-dot':
        if (target.seedId) {
          this.switchTheme(target.seedId, this.palette.mode, cx, cy);
        }
        break;
      case 'glass-toggle':
        this.setGlassMenu(!this.glassMenuOpen);
        break;
      case 'glass-option':
        if (target.glassArchetype !== undefined) {
          this.setGlass(target.glassArchetype);
        }
        break;
      case 'mode-toggle': {
        const nextMode: ThemeMode = this.palette.mode === 'dark' ? 'light' : 'dark';
        this.switchTheme(this.palette.seed, nextMode, cx, cy);
        break;
      }
      case 'hero-download':
        this.setTab('devices', true);
        break;
      case 'sandbox-launch':
        this.openSandbox('laras');
        break;
      case 'sandbox-pentas':
        this.openSandbox('pentas');
        break;
      case 'phone-flip-front': {
        const turns = Math.round(this.phoneYawOffset.target / (Math.PI * 2));
        this.phoneYawOffset.setTarget(turns * Math.PI * 2);
        this.phonePitchOffset.setTarget(0.05);
        this.wake(1.4);
        break;
      }
      case 'phone-flip-back': {
        const turns = Math.round((this.phoneYawOffset.target - Math.PI) / (Math.PI * 2));
        this.phoneYawOffset.setTarget(turns * Math.PI * 2 + Math.PI - 0.22);
        this.phonePitchOffset.setTarget(0.04);
        this.wake(1.4);
        break;
      }
      case 'phone-drag':
        if (this.layout.breakpoint === 'mobile') {
          this.openSandbox('laras');
        }
        break;
      case 'hero-github':
      case 'footer-github':
      case 'team-github':
      case 'credit-row':
      case 'device-tree':
      case 'device-submit':
      case 'repo-row': {
        const url =
          target.kind === 'team-github'
            ? this.maintainer.profileUrl
            : (target.url ?? 'https://github.com/Yasvara');
        this.showToast(`Opening ${url.replace('https://', '')}`);
        this.host.onOpenUrl(url);
        break;
      }
      case 'footer-credits': {
        if (this.activeTab !== 'team') {
          this.setTab('team');
        }
        const targetY = Math.max(0, this.layout.team.creditsHeaderY - 104);
        this.scroll.scrollTo(targetY, false);
        this.wake(1.2);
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
      case 'feature-search':
        this.featureSearchFocused = true;
        this.syncDataAttributes();
        this.wake(1.0);
        break;
      case 'feature-search-clear':
      case 'feature-reset':
        this.featureSearchQuery = '';
        this.featureCategory = 'all';
        this.featureSearchFocused = target.kind === 'feature-search-clear';
        this.filteredFeatures = FEATURE_CATALOG;
        this.recomputeLayout();
        this.scroll.scrollTo(0, true);
        this.syncDataAttributes();
        this.wake(1.0);
        break;
      case 'feature-chip':
        if (target.index !== undefined) {
          const chip = FEATURE_FILTER_CHIPS[target.index];
          if (chip) {
            this.featureCategory = chip.id;
            this.filteredFeatures = filterFeatures(this.featureSearchQuery, this.featureCategory);
            this.recomputeLayout();
            this.scroll.scrollTo(0, true);
            this.syncDataAttributes();
            this.wake(1.0);
          }
        }
        break;
      case 'feature-result':
        if (target.index !== undefined) {
          const item = this.filteredFeatures[target.index];
          if (item) {
            this.featureSearchFocused = false;
            if (item.targetKind === 'bento') {
              this.openBentoModal(item.targetIndex);
            } else {
              this.featureSearchQuery = '';
              this.featureCategory = 'all';
              this.filteredFeatures = FEATURE_CATALOG;
              this.recomputeLayout();
              if (item.targetKind === 'arch') {
                const travel = Math.max(1, this.layout.bounds.archEnd - this.layout.bounds.archStart - this.viewportH);
                const archFracs = [0.08, 0.34, 0.66, 0.96];
                const frac = archFracs[item.targetIndex] ?? item.targetIndex / 3;
                this.scroll.scrollTo(this.layout.bounds.archStart + travel * frac);
              } else if (item.targetKind === 'privacy') {
                const travel = Math.max(
                  1,
                  this.layout.bounds.privacyEnd - this.layout.bounds.privacyStart - this.viewportH,
                );
                const privFracs = [0.12, 0.5, 0.9];
                const frac = privFracs[item.targetIndex] ?? item.targetIndex / 2;
                this.scroll.scrollTo(this.layout.bounds.privacyStart + travel * frac);
              } else if (item.targetKind === 'security') {
                this.scroll.scrollTo(Math.max(0, this.layout.security.headerY - 96));
              }
              this.syncDataAttributes();
              this.wake(1.2);
            }
          }
        }
        break;
      default:
        break;
    }
    if (target.kind !== 'feature-search' && target.kind !== 'feature-search-clear') {
      if (this.featureSearchFocused) {
        this.featureSearchFocused = false;
        this.syncDataAttributes();
      }
    }
  }

  private handleKeyDown(key: string, shiftKey: boolean): boolean {
    this.skipBootIfRunning();
    if (key === 'Escape' && this.modalCardIndex !== null) {
      this.closeBentoModal();
      return true;
    }
    if (this.modalCardIndex !== null) return false;

    if (this.activeTab === 'features' && this.featureSearchFocused) {
      if (key === 'Escape') {
        if (this.featureSearchQuery.length > 0) {
          this.setFeatureSearch('', this.featureCategory);
        } else {
          this.featureSearchFocused = false;
          this.syncDataAttributes();
        }
        return true;
      }
      if (key === 'Backspace') {
        if (this.featureSearchQuery.length > 0) {
          this.setFeatureSearch(this.featureSearchQuery.slice(0, -1), this.featureCategory);
        }
        return true;
      }
      if (key === 'Enter') {
        this.featureSearchFocused = false;
        this.syncDataAttributes();
        return true;
      }
      if (key.length === 1) {
        this.setFeatureSearch(this.featureSearchQuery + key, this.featureCategory);
        return true;
      }
      return false;
    }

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

    // Throttle Worker<->Main telemetry sync to ~4Hz during smooth animation so structured-clone
    // postMessage never causes GC micro-stutter at 60-120Hz (discrete state changes sync immediately).
    this.stateSyncAccum += rawDt;
    if (this.stateSyncAccum >= 0.25 || !stillAnimating) {
      this.stateSyncAccum = 0;
      this.syncDataAttributes();
    }

    this.idleCooldown = Math.max(0, this.idleCooldown - rawDt);

    const hasAnimatedSceneInView =
      !this.reducedMotion &&
      !this.isSoftwareGl &&
      !this.sandbox.open;

    const sandboxHasAnims =
      this.sandbox.open && (this.sandboxOverlay.getLastVmResult().activeAnimCount ?? 0) > 0;

    if (stillAnimating || this.idleCooldown > 0 || hasAnimatedSceneInView || sandboxHasAnims) {
      this.rafId = globalThis.requestAnimationFrame(this.frame);
    }
  };

  private update(dt: number): boolean {
    let active = false;

    if (this.bootProgress < 1) {
      this.bootProgress = Math.min(1, this.bootProgress + dt / 1.35);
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
    if (this.brandBounceSpring.step(dt, this.reducedMotion)) active = true;
    if (this.glassMenuSpring.step(dt, this.reducedMotion)) active = true;
    if (stepParallaxState(this.parallax, dt, this.reducedMotion)) active = true;
    if (this.tabRevealProgress < 1) {
      this.tabRevealProgress = this.reducedMotion ? 1 : Math.min(1, this.tabRevealProgress + dt * 2.4);
      active = true;
    }
    if (this.phoneYawOffset.step(dt, this.reducedMotion)) active = true;
    if (this.phonePitchOffset.step(dt, this.reducedMotion)) active = true;
    if (this.backdropTabSpring.step(dt, this.reducedMotion)) active = true;

    const choreo = computeScrollChoreography(this.scroll.y, this.viewportH, this.layout.bounds);
    this.lastChoreo = choreo;

    const activeNavIdx = getTabIndex(this.activeTab);
    const activeNavRect = this.layout.nav.items[activeNavIdx];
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
      this.text.setAdaptiveBackdrop(null);
      this.sdf.setAdaptiveIcons(false);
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

    // Dynamic 3-Plane WallpaperParallax Material 3 Expressive Backdrop + Kaca Dual-Kawase R8 Blur Pyramid
    const kacaUniforms = solveKacaUniforms(this.kacaArchetype, p);
    const { sharpTex, blurTex } = this.kacaPipeline.captureAndBlur(
      this.pixelW,
      this.pixelH,
      kacaUniforms.blurRadiusPx,
      () => {
        drawCalls += this.backdrop.render(
          w,
          h,
          this.reducedMotion ? 0 : this.elapsedSec,
          this.scroll.y,
          this.parallax.x,
          this.parallax.y,
          this.backdropTabSpring.value,
          p,
        );
      },
      currentFbo,
      this.isSoftwareGl,
    );
    this.currentKacaBlurTex = blurTex;
    this.setStackedAdaptiveInk(false, kacaUniforms);
    this.sdf.setKacaBackdrop(
      sharpTex,
      blurTex,
      kacaUniforms,
      this.parallax.x,
      this.parallax.y,
      this.parallax.pointerPxX,
      this.parallax.pointerPxY,
      this.parallax.pointerAlpha,
    );
    activeShaders += kacaUniforms.blurRadiusPx > 0 ? 2 : 1;

    this.sdf.begin();
    this.text.begin();

    const tab = this.activeTab;

    // ---- EDITORIAL PAGE HEADER FOR FEATURES / DEVICES / TEAM TABS ----
    const hdrReveal = tab !== 'home' ? evaluateStaggerReveal(this.tabRevealProgress, 0) : { alpha: 1, translateY: 0 };
    if (tab !== 'home') {
      const ph = this.layout.pageHeader;
      const titleY = ph.titleY - sy + hdrReveal.translateY;
      if (ph.endY - sy > -40 && titleY < h + 40) {
        const pageMeta: Record<Exclude<PageTab, 'home'>, { title: string; subtitle: string }> = {
          features: {
            title: 'Features',
            subtitle: 'Search framefx graphics, Kaca glass, Rust core daemons, and Rule 0 security.',
          },
          devices: {
            title: 'Devices',
            subtitle: 'Official yasvara-17.0 manifest, supported devices, and Lepas 120 FPS support.',
          },
          team: {
            title: 'Team',
            subtitle: 'Independent maintainer, upstream credits, and open-source repositories.',
          },
        };
        const meta = pageMeta[tab];
        const headStyle: TextStyle = {
          family: 'sans',
          weight: 700,
          size: bp === 'desktop' ? 42 : bp === 'tablet' ? 36 : 30,
          letterSpacing: bp === 'mobile' ? -0.8 : -1.2,
        };
        this.text.drawText(meta.title, this.layout.contentX, titleY, headStyle, withAlpha(p.onSurface, hdrReveal.alpha));
        this.text.drawWrappedText(
          meta.subtitle,
          this.layout.contentX,
          ph.subtitleY - sy + hdrReveal.translateY,
          Math.min(680, this.layout.contentW),
          bp === 'mobile' ? FONT_BODY_SM : FONT_BODY,
          withAlpha(p.onSurfaceVariant, hdrReveal.alpha),
          1.45,
          2,
        );
      }
    }

    // ---- FEATURES TAB: MATERIAL 3 EXPRESSIVE LIVE SEARCH BAR + FILTER CHIPS + RESULTS ----
    const filteringFeatures = this.isSearchingFeatures();
    if (tab === 'features') {
      const fs = this.layout.featureSearch;
      const fsRev = evaluateStaggerReveal(this.tabRevealProgress, 1);
      const barY = fs.searchBar.y - sy + fsRev.translateY;
      if (fs.endY - sy > -40 && barY < h + 40) {
        const searchHover = this.getHoverSpring('feature-search').value;
        this.sdf.push({
          x: fs.searchBar.x,
          y: barY,
          w: fs.searchBar.w,
          h: fs.searchBar.h,
          radius: fs.searchBar.h * 0.5,
          borderWidth: this.featureSearchFocused ? 2.0 : 1.0,
          fill: p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh,
          stroke: this.featureSearchFocused
            ? p.primary
            : searchHover > 0.2
              ? p.outline
              : withAlpha(p.outlineVariant, 0.72),
          glass: 1.0,
        });
        this.sdf.pushIcon(
          SdfIconId.Search,
          fs.searchBar.x + 24,
          barY + fs.searchBar.h * 0.5,
          18,
          this.featureSearchFocused ? p.primary : p.onSurfaceVariant,
        );

        const textX = fs.searchBar.x + 48;
        const textMaxW = fs.searchBar.w - 92;
        const textY = barY + Math.round((fs.searchBar.h - 15) * 0.5);
        if (this.featureSearchQuery.length > 0) {
          const showCaret = this.featureSearchFocused && Math.floor(this.elapsedSec * 2) % 2 === 0;
          this.text.drawText(
            this.featureSearchQuery + (showCaret ? '|' : ''),
            textX,
            textY,
            { family: 'sans', weight: 500, size: 15 },
            p.onSurface,
            'left',
            textMaxW,
          );
          const clearY = fs.clearBtn.y - sy + fsRev.translateY;
          const clearHover = this.getHoverSpring('feature-search-clear').value;
          this.pushInteractivePill(
            'feature-search-clear',
            fs.clearBtn.x,
            clearY,
            fs.clearBtn.w,
            fs.clearBtn.h,
            fs.clearBtn.h * 0.5,
            clearHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainer,
          );
          this.sdf.pushIcon(
            SdfIconId.Close,
            fs.clearBtn.x + fs.clearBtn.w * 0.5,
            clearY + fs.clearBtn.h * 0.5,
            12,
            p.onSurfaceVariant,
          );
        } else {
          const showCaret = this.featureSearchFocused && Math.floor(this.elapsedSec * 2) % 2 === 0;
          const placeholder = this.featureSearchFocused
            ? showCaret
              ? '| Type to filter features...'
              : 'Type to filter features...'
            : bp === 'mobile'
              ? 'Search Lapis, Luwes, 120 FPS, Rust...'
              : 'Search features (Lapis, Luwes, Lepas 120 FPS, Rust, Nada, Saring...)';
          this.text.drawText(
            placeholder,
            textX,
            textY,
            { family: 'sans', weight: 400, size: 14.5 },
            withAlpha(p.onSurfaceVariant, 0.78),
            'left',
            textMaxW,
          );
        }

        // Category Filter Chips
        for (let i = 0; i < fs.chips.length; i++) {
          const chip = fs.chips[i];
          const cy = chip.rect.y - sy + fsRev.translateY;
          const selected = chip.id === this.featureCategory;
          const cHover = this.getHoverSpring(`feature-chip-${chip.id}`).value;
          this.pushInteractivePill(
            `feature-chip-${chip.id}`,
            chip.rect.x,
            cy,
            chip.rect.w,
            chip.rect.h,
            selected ? chip.rect.h * 0.5 : 10,
            selected
              ? p.primaryContainer
              : cHover > 0.2
                ? p.surfaceContainerHigh
                : p.mode === 'light'
                  ? withAlpha(p.surfaceContainerLowest, 0.9)
                  : p.surfaceContainer,
            selected ? undefined : withAlpha(p.outlineVariant, 0.65),
            selected ? 0 : 1,
          );
          this.text.drawText(
            chip.label,
            chip.rect.x + chip.rect.w * 0.5,
            cy + Math.round((chip.rect.h - 13) * 0.5),
            { family: 'sans', weight: selected ? 600 : 500, size: 13 },
            selected ? p.onPrimaryContainer : p.onSurfaceVariant,
            'center',
          );
        }
      }

      if (filteringFeatures) {
        const resHeaderY = fs.resultsHeaderY - sy;
        const countLabel =
          this.filteredFeatures.length === 1
            ? '1 matching feature'
            : `${this.filteredFeatures.length} matching features`;
        this.text.drawText(countLabel, this.layout.contentX, resHeaderY, FONT_MONO_MD, p.onSurfaceVariant);

        if (this.filteredFeatures.length > 0) {
          for (let i = 0; i < this.filteredFeatures.length; i++) {
            const item = this.filteredFeatures[i];
            const cr = fs.resultCards[i];
            if (!cr) continue;
            const cy = cr.y - sy;
            if (cy + cr.h < -30 || cy > h + 30) continue;
            const hover = this.getHoverSpring(`feature-result-${i}`).value;
            this.pushInteractivePill(
              `feature-result-${i}`,
              cr.x,
              cy - hover * 2,
              cr.w,
              cr.h,
              24,
              hover > 0.2
                ? p.surfaceContainerHigh
                : p.mode === 'light'
                  ? p.surfaceContainerLowest
                  : p.surfaceContainer,
              withAlpha(p.outlineVariant, 0.55),
              1,
            );
            const pad = 20;
            this.text.drawText(
              item.categoryLabel,
              cr.x + pad,
              cy + 16 - hover * 2,
              FONT_MONO_SM,
              p.primary,
              'left',
              cr.w - pad * 2 - 36,
            );
            this.text.drawText(
              item.title,
              cr.x + pad,
              cy + 36 - hover * 2,
              { family: 'sans', weight: 700, size: 17 },
              p.onSurface,
              'left',
              cr.w - pad * 2 - 36,
            );
            this.text.drawWrappedText(
              item.summary,
              cr.x + pad,
              cy + 62 - hover * 2,
              cr.w - pad * 2,
              FONT_BODY_SM,
              p.onSurfaceVariant,
              1.4,
              2,
            );
            this.text.drawText(
              item.spec,
              cr.x + pad,
              cy + cr.h - 28 - hover * 2,
              FONT_MONO_SM,
              withAlpha(p.onSurfaceVariant, 0.85),
              'left',
              cr.w - pad * 2,
            );
            // Clean disclosure chevron
            const dSize = 30;
            const dx = cr.x + cr.w - pad - dSize;
            const dy = cy + 16 - hover * 2;
            this.sdf.push({
              x: dx,
              y: dy,
              w: dSize,
              h: dSize,
              radius: lerp(10, 15, hover),
              fill: hover > 0.2 ? p.primary : p.surfaceContainerHigh,
            });
            this.sdf.pushIcon(
              SdfIconId.ChevronRight,
              dx + dSize * 0.5,
              dy + dSize * 0.5,
              11,
              hover > 0.2 ? p.onPrimary : p.onSurfaceVariant,
            );
          }
        } else {
          const ec = fs.emptyCard;
          const ey = ec.y - sy;
          this.sdf.push({
            x: ec.x,
            y: ey,
            w: ec.w,
            h: ec.h,
            radius: 26,
            borderWidth: 1,
            fill: p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainer,
            stroke: withAlpha(p.outlineVariant, 0.55),
            glass: 1.0,
          });
          this.text.drawText(
            `No features matched "${this.featureSearchQuery}"`,
            ec.x + 24,
            ey + 26,
            FONT_CARD_TITLE,
            p.onSurface,
            'left',
            ec.w - 48,
          );
          this.text.drawText(
            'Try searching for Lapis, Luwes, Kelir, Lepas, 120 FPS, Rust, Nada, or Saring.',
            ec.x + 24,
            ey + 56,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            'left',
            ec.w - 48,
          );
          const rb = fs.resetBtn;
          const ry = rb.y - sy;
          this.pushInteractivePill('feature-reset', rb.x, ry, rb.w, rb.h, rb.h * 0.5, p.primaryContainer);
          this.text.drawText(
            'Clear search',
            rb.x + rb.w * 0.5,
            ry + Math.round((rb.h - 14) * 0.5),
            FONT_BTN,
            p.onPrimaryContainer,
            'center',
          );
        }
      }
    }

    // ---- HOME TAB: HERO & POCO F7 ----
    const heroPinMax = Math.max(0, this.layout.bounds.heroEnd - this.layout.bounds.heroStart - h);
    const heroPinnedScroll = clamp(sy - this.layout.bounds.heroStart, 0, heroPinMax);
    const heroOffsetY = this.layout.bounds.heroStart + heroPinnedScroll - sy;
    this.lastPinnedHeroY = heroOffsetY;
    const heroVisible = tab === 'home' && heroOffsetY > -h && heroOffsetY < h;

    if (heroVisible) {
      const hl = this.layout.hero.leftCol;
      const hx = hl.x;
      const hy = hl.y + heroOffsetY;

      // Clean PixelOS-inspired Editorial Headline (zero unnecessary eyebrow kicker!)
      const headStyle: TextStyle = {
        family: 'sans',
        weight: 700,
        size: bp === 'desktop' ? 68 : bp === 'tablet' ? 52 : 40,
        letterSpacing: bp === 'desktop' ? -2.2 : -1.4,
      };
      const headY = bp === 'mobile' ? hy : hy + 18;
      this.drawYasvaraWordmark(hx, headY, headStyle, 'asvara AOSP', p.primary, p.onSurface);

      const subY = bp === 'desktop' ? hy + 106 : bp === 'tablet' ? hy + 88 : hy + 56;
      this.text.drawWrappedText(
        HERO_SPEC.subline,
        hx,
        subY,
        hl.w,
        { family: 'sans', weight: 400, size: bp === 'mobile' ? 14 : 16.5 },
        p.onSurfaceVariant,
        bp === 'mobile' ? 1.48 : 1.58,
        4,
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
        undefined,
        0,
        0.28,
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
        const sGroupW = 16 + 8 + sLabelW;
        const sStartX = sCta.x + (sCta.w - sGroupW) * 0.5;
        const sCol = h2 > 0.2 ? p.onPrimaryContainer : p.onSecondaryContainer;
        this.sdf.pushIcon(
          SdfIconId.GitHub,
          sStartX + 8,
          sCta.y + heroOffsetY + sCta.h * 0.5,
          16,
          sCol,
        );
        this.text.drawText(
          HERO_SPEC.secondaryCta,
          sStartX + 24,
          sCta.y + heroOffsetY + (sCta.h - 14) * 0.5,
          FONT_BTN,
          sCol,
        );
      }

      // Desktop/Tablet Animated WebGL2 Rust Build + Vulkan + QSSI Stack Strip (public & device-agnostic)
      const psLedger = this.layout.hero.proofStrip;
      if (psLedger) {
        const ly = psLedger.y + heroOffsetY;
        const rustAngle = this.reducedMotion ? 0.35 : this.elapsedSec * 0.85;
        const stackItems: readonly { icon: SdfIconId; param: number; title: string; sub: string; accent: boolean }[] = [
          { icon: SdfIconId.RustGear, param: rustAngle, title: 'Rust Native', sub: 'Full core build', accent: true },
          { icon: SdfIconId.Vulkan, param: 0, title: 'Vulkan framefx', sub: 'In-process hook', accent: false },
          { icon: SdfIconId.Android, param: 0, title: 'QSSI 17.0', sub: 'Android 17 base', accent: false },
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
            glass: item.accent ? 0.65 : 0.96,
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

      // Open PixelOS-style floating 3D POCO F7 Cyber Silver (no heavy card box trapping the phone!)
      // Compact floating M3 segmented [ Front | Back ] 3D flip toggle neatly aligned top-right
      const currentTotalYaw = lerp(-0.26, 0.34, choreo.heroProgress) + this.phoneYawOffset.value;
      const showingBack = Math.cos(currentTotalYaw) < 0;
      const fBtn = this.layout.hero.phoneFlipFrontBtn;
      const bBtn = this.layout.hero.phoneFlipBackBtn;
      const fY = fBtn.y + heroOffsetY;
      const fHover = this.getHoverSpring('phone-flip-front').value;
      const bHover = this.getHoverSpring('phone-flip-back').value;
      const segOuterR = fBtn.h * 0.5;
      const segInnerR = 5;

      this.pushInteractiveCorners(
        'phone-flip-front',
        fBtn.x,
        fY,
        fBtn.w,
        fBtn.h,
        segOuterR,
        showingBack ? segInnerR : lerp(segInnerR, 9, fHover),
        showingBack ? segInnerR : lerp(segInnerR, 9, fHover),
        segOuterR,
        !showingBack ? p.primary : fHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerHigh,
        undefined,
        0,
        !showingBack ? 0.28 : 0.95,
      );
      this.text.drawText(
        'Front',
        fBtn.x + fBtn.w * 0.5,
        fY + Math.round((fBtn.h - 13) * 0.5),
        { family: 'sans', weight: 600, size: 11.5 },
        !showingBack ? p.onPrimary : p.onSurfaceVariant,
        'center',
      );

      this.pushInteractiveCorners(
        'phone-flip-back',
        bBtn.x,
        fY,
        bBtn.w,
        bBtn.h,
        showingBack ? lerp(segInnerR, 9, bHover) : segInnerR,
        segOuterR,
        segOuterR,
        showingBack ? lerp(segInnerR, 9, bHover) : segInnerR,
        showingBack ? p.primary : bHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerHigh,
        undefined,
        0,
        showingBack ? 0.28 : 0.95,
      );
      this.text.drawText(
        'Back',
        bBtn.x + bBtn.w * 0.5,
        fY + Math.round((bBtn.h - 13) * 0.5),
        { family: 'sans', weight: 600, size: 11.5 },
        showingBack ? p.onPrimary : p.onSurfaceVariant,
        'center',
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

    // ---- FEATURES TAB: framefx VULKAN PIPELINE (Lapis · Luwes · Kelir · Lepas) ----
    const archPinMax = Math.max(0, this.layout.bounds.archEnd - this.layout.bounds.archStart - h);
    const archPinScroll = clamp(sy - this.layout.bounds.archStart, 0, archPinMax);
    const archOffsetY = this.layout.bounds.archStart + archPinScroll - sy;
    const archVisible = tab === 'features' && !filteringFeatures && archOffsetY > -h * 0.9 && archOffsetY < h * 0.98;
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

    // ---- FEATURES TAB: RUST NATIVE CORE & PRIVACY ----
    const privPinMax = Math.max(0, this.layout.bounds.privacyEnd - this.layout.bounds.privacyStart - h);
    const privPinScroll = clamp(sy - this.layout.bounds.privacyStart, 0, privPinMax);
    const privOffsetY = this.layout.bounds.privacyStart + privPinScroll - sy;
    const privVisible = tab === 'features' && !filteringFeatures && privOffsetY > -h * 0.9 && privOffsetY < h * 0.98;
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

    // ---- FEATURES TAB: PLATFORM SUBSYSTEMS BENTO ----
    const bentoTopScreen = this.layout.bento.headerY - sy;
    const bentoBottomScreen = this.layout.bounds.bentoEnd - sy;
    const bentoVisible = tab === 'features' && !filteringFeatures && bentoBottomScreen > -40 && bentoTopScreen < h + 40;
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

    // ---- DEVICES TAB: LEPAS 120 FPS COMPATIBILITY TABLE ----
    const lepasTopScreen = this.layout.lepasGames.headerY - sy;
    const lepasBotScreen = this.layout.lepasGames.endY - sy;
    if (tab === 'devices' && lepasBotScreen > -40 && lepasTopScreen < h + 40) {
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

      // Unified Material 3 Table Surface with Kaca Glass Optics
      this.sdf.push({
        x: tr.x,
        y: ty,
        w: tr.w,
        h: tr.h,
        radius: 24,
        borderWidth: 1,
        fill: p.surfaceContainerLow,
        stroke: withAlpha(p.outlineVariant, 0.55),
        glass: 1.0,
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
        glass: 0.55,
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
        // Crisp inset 1px table row divider (respects curved Liquid Glass bevel rim)
        this.sdf.push({
          x: row.x + 18,
          y: ry,
          w: row.w - 36,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.34),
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

    // ---- FEATURES TAB: RULE 0 & SECURITY (Android 17 M3 Expressive Grouped Cards) ----
    const secTopScreen = this.layout.security.headerY - sy;
    const secBotScreen = this.layout.bounds.securityEnd - sy;
    if (tab === 'features' && !filteringFeatures && secBotScreen > -40 && secTopScreen < h + 40) {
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
          glass: 0.96,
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

    // ---- DEVICES TAB: TOP SOURCE MANIFEST + SUPPORTED DEVICES ROSTER (WITH LIVE 3D MOCKUP) ----
    let deviceMockupScreenRect: Rect | null = null;
    const relTopScreen = this.layout.releases.headerY - sy;
    const devicesGridBotScreen =
      Math.max(
        this.layout.releases.deviceCard.y + this.layout.releases.deviceCard.h,
        this.layout.releases.communityCard.y + this.layout.releases.communityCard.h,
      ) - sy;

    if (tab === 'devices' && devicesGridBotScreen > -60 && relTopScreen < h + 60) {
      const dev = this.devices[0];
      // 1. TOP: Source Manifest Card
      this.text.drawText('Source Manifest', this.layout.contentX, relTopScreen, FONT_CARD_TITLE, p.onSurface);
      this.text.drawText(
        `${dev.branch} · ${dev.androidVersion}`,
        this.layout.contentX + this.layout.contentW,
        relTopScreen + 4,
        FONT_MONO_SM,
        p.primary,
        'right',
      );

      const manRev = evaluateStaggerReveal(this.tabRevealProgress, 1);
      const rc = this.layout.releases.releaseCard;
      const rcy = rc.y - sy + manRev.translateY;
      if (rcy + rc.h > -40 && rcy < h + 40) {
        this.sdf.push({
          x: rc.x,
          y: rcy,
          w: rc.w,
          h: rc.h,
          radius: 24,
          borderWidth: 1.0,
          fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.94) : p.surfaceContainer,
          stroke: withAlpha(p.outlineVariant, 0.55),
          glass: 1.0,
        });

        const pad = bp === 'mobile' ? 18 : 26;
        const codeWellY = rcy + 20;
        const codeWellH = bp === 'mobile' ? 68 : 44;
        this.sdf.push({
          x: rc.x + pad,
          y: codeWellY,
          w: rc.w - pad * 2,
          h: codeWellH,
          radius: 14,
          fill: p.mode === 'light' ? p.surfaceContainerLow : p.surfaceContainerHigh,
          glass: 0.7,
        });
        if (bp === 'mobile') {
          this.text.drawWrappedText(
            dev.sha256,
            rc.x + pad + 14,
            codeWellY + 12,
            rc.w - pad * 2 - 28,
            FONT_MONO_SM,
            p.onSurface,
            1.45,
            3,
          );
        } else {
          this.text.drawText(
            dev.sha256,
            rc.x + pad + 16,
            codeWellY + 15,
            FONT_MONO_SM,
            p.onSurface,
            'left',
            rc.w - pad * 2 - 32,
          );
        }

        const dl = this.layout.releases.downloadBtn;
        const dlHover = this.getHoverSpring('release-download').value;
        const dlOuter = lerp(22, 15, dlHover);
        const dlInner = lerp(7, 13, dlHover);
        this.pushInteractiveCorners(
          'release-download',
          dl.x,
          dl.y - sy + manRev.translateY,
          dl.w,
          dl.h,
          dlOuter,
          bp === 'mobile' ? dlOuter : dlInner,
          dlInner,
          bp === 'mobile' ? dlInner : dlOuter,
          p.primary,
          undefined,
          0,
          0.28,
        );
        {
          const dlLabelW = this.text.measureWidth('View Manifest', FONT_BTN);
          const dlStartX = dl.x + (dl.w - (16 + 8 + dlLabelW)) * 0.5;
          const dlY = dl.y - sy + manRev.translateY;
          this.sdf.pushIcon(SdfIconId.GitHub, dlStartX + 8, dlY + dl.h * 0.5, 16, p.onPrimary);
          this.text.drawText('View Manifest', dlStartX + 24, dlY + (dl.h - 14) * 0.5, FONT_BTN, p.onPrimary);
        }

        const cp = this.layout.releases.copyShaBtn;
        const cpHover = this.getHoverSpring('release-copy-sha').value;
        const cpOuter = lerp(22, 15, cpHover);
        const cpInner = lerp(7, 13, cpHover);
        const cpY = cp.y - sy + manRev.translateY;
        this.pushInteractiveCorners(
          'release-copy-sha',
          cp.x,
          cpY,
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
          this.sdf.pushIcon(SdfIconId.Copy, cpStartX + 7.5, cpY + cp.h * 0.5, 15, cpCol);
          this.text.drawText('Copy repo init', cpStartX + 23, cpY + (cp.h - 14) * 0.5, FONT_BTN, cpCol);
        }

        if (bp !== 'mobile') {
          this.text.drawText(
            dev.installPath,
            cp.x + cp.w + 20,
            dl.y - sy + manRev.translateY + 14,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            'left',
            Math.max(120, rc.x + rc.w - (cp.x + cp.w + 40)),
          );
        }
      }

      // 2. SUPPORTED DEVICES ROSTER (Hardware Mockup + Build Status + Open Maintainership)
      const devHdrY = this.layout.releases.devicesHeaderY - sy;
      this.text.drawText('Supported Devices', this.layout.contentX, devHdrY, FONT_CARD_TITLE, p.onSurface);
      this.text.drawText(
        'Official roster · Open for maintainers',
        this.layout.contentX + this.layout.contentW,
        devHdrY + 4,
        FONT_BODY_SM,
        p.onSurfaceVariant,
        'right',
      );

      // Card 1: POCO F7 (onyx) with Live 3D Hardware Mockup & Kaca Glass
      const devRev1 = evaluateStaggerReveal(this.tabRevealProgress, 2);
      const dc = this.layout.releases.deviceCard;
      const dcy = dc.y - sy + devRev1.translateY;
      if (dcy + dc.h > -40 && dcy < h + 40) {
        this.sdf.push({
          x: dc.x,
          y: dcy,
          w: dc.w,
          h: dc.h,
          radius: 26,
          borderWidth: 1.0,
          fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.94) : p.surfaceContainer,
          stroke: withAlpha(p.outlineVariant, 0.55),
          glass: 1.0,
        });

        const dm = this.layout.releases.deviceMockupRect;
        const dmy = dm.y - sy + devRev1.translateY;
        this.sdf.push({
          x: dm.x,
          y: dmy,
          w: dm.w,
          h: dm.h,
          radius: 18,
          fill: p.surfaceContainerLow,
          glass: 0.55,
        });
        deviceMockupScreenRect = {
          x: dm.x + 6,
          y: dmy + 6,
          w: dm.w - 12,
          h: dm.h - 12,
        };

        const infoX = bp === 'mobile' ? dc.x + 18 : dm.x + dm.w + 22;
        const infoY = bp === 'mobile' ? dmy + dm.h + 16 : dcy + 22;
        const infoW = bp === 'mobile' ? dc.w - 36 : dc.x + dc.w - infoX - 22;

        // Status indicator dot + Official Active label
        this.sdf.push({
          x: infoX,
          y: infoY + 4,
          w: 8,
          h: 8,
          radius: 4,
          fill: p.primary,
        });
        this.text.drawText('Official · Active', infoX + 14, infoY, FONT_MONO_SM, p.primary);
        this.text.drawText(
          dev.codename,
          infoX + infoW,
          infoY,
          FONT_MONO_SM,
          p.onSurfaceVariant,
          'right',
        );

        this.text.drawText(
          dev.name,
          infoX,
          infoY + 22,
          { family: 'sans', weight: 700, size: bp === 'mobile' ? 22 : 24, letterSpacing: -0.5 },
          p.onSurface,
        );

        const deviceSpecs: readonly [string, string][] = [
          ['Base', dev.androidVersion],
          ['Branch', dev.branch],
          ['Maintainer', `@${this.maintainer.login}`],
          ['Install', 'yv A/B CoW super'],
        ];
        let specY = infoY + 60;
        const specRowH = 30;
        for (let i = 0; i < deviceSpecs.length; i++) {
          const [k, v] = deviceSpecs[i];
          if (i > 0) {
            this.sdf.push({
              x: infoX,
              y: specY - 5,
              w: infoW,
              h: 1,
              fill: withAlpha(p.outlineVariant, 0.42),
            });
          }
          this.text.drawText(k, infoX, specY + 3, FONT_MONO_SM, p.onSurfaceVariant);
          this.text.drawText(
            v,
            infoX + infoW,
            specY + 3,
            FONT_MONO_SM,
            p.onSurface,
            'right',
            infoW - 92,
          );
          specY += specRowH;
        }

        const ddBtn = this.layout.releases.deviceDownloadBtn;
        const ddHover = this.getHoverSpring('device-download').value;
        this.pushInteractiveCorners(
          'device-download',
          ddBtn.x,
          ddBtn.y - sy + devRev1.translateY,
          ddBtn.w,
          ddBtn.h,
          lerp(22, 14, ddHover),
          7,
          7,
          lerp(22, 14, ddHover),
          p.primary,
          undefined,
          0,
          0.28,
        );
        {
          const lbl = 'Get Build';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = ddBtn.x + (ddBtn.w - (15 + 7 + lw)) * 0.5;
          const ddY = ddBtn.y - sy + devRev1.translateY;
          this.sdf.pushIcon(SdfIconId.Download, sx + 7.5, ddY + ddBtn.h * 0.5, 14, p.onPrimary);
          this.text.drawText(lbl, sx + 22, ddY + (ddBtn.h - 14) * 0.5, FONT_BTN, p.onPrimary);
        }

        const dtBtn = this.layout.releases.deviceTreeBtn;
        const dtHover = this.getHoverSpring('device-tree').value;
        const dtCol = dtHover > 0.2 ? p.onPrimaryContainer : p.onSecondaryContainer;
        const dtY = dtBtn.y - sy + devRev1.translateY;
        this.pushInteractiveCorners(
          'device-tree',
          dtBtn.x,
          dtY,
          dtBtn.w,
          dtBtn.h,
          7,
          lerp(22, 14, dtHover),
          lerp(22, 14, dtHover),
          7,
          dtHover > 0.2 ? p.primaryContainer : p.secondaryContainer,
        );
        {
          const lbl = 'Device Tree';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = dtBtn.x + (dtBtn.w - (15 + 7 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.GitHub, sx + 7.5, dtY + dtBtn.h * 0.5, 15, dtCol);
          this.text.drawText(lbl, sx + 22, dtY + (dtBtn.h - 14) * 0.5, FONT_BTN, dtCol);
        }
      }

      // Card 2: Open Maintainership (Public Multi-Device Expansion)
      const devRev2 = evaluateStaggerReveal(this.tabRevealProgress, 3);
      const cc = this.layout.releases.communityCard;
      const ccy = cc.y - sy + devRev2.translateY;
      if (ccy + cc.h > -40 && ccy < h + 40) {
        this.sdf.push({
          x: cc.x,
          y: ccy,
          w: cc.w,
          h: cc.h,
          radius: 26,
          borderWidth: 1.0,
          fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLow, 0.92) : p.surfaceContainerLow,
          stroke: withAlpha(p.outlineVariant, 0.52),
          glass: 1.0,
        });

        const cm = this.layout.releases.communityMockupRect;
        const cmy = cm.y - sy + devRev2.translateY;
        this.sdf.push({
          x: cm.x,
          y: cmy,
          w: cm.w,
          h: cm.h,
          radius: 18,
          fill: p.surfaceContainer,
          glass: 0.55,
        });
        this.sdf.pushIcon(
          SdfIconId.PhoneOutline,
          cm.x + cm.w * 0.5,
          cmy + cm.h * 0.5,
          bp === 'mobile' ? 40 : 62,
          p.onSurfaceVariant,
        );

        const cInfoX = bp === 'mobile' ? cm.x + cm.w + 14 : cm.x + cm.w + 18;
        const cInfoY = ccy + 22;
        const cInfoW = cc.x + cc.w - cInfoX - 20;

        this.text.drawText('Open · Community', cInfoX, cInfoY, FONT_MONO_SM, p.onSurfaceVariant);
        this.text.drawText(
          'Bring Yasvara AOSP',
          cInfoX,
          cInfoY + 22,
          { family: 'sans', weight: 700, size: bp === 'mobile' ? 19 : 21, letterSpacing: -0.4 },
          p.onSurface,
          'left',
          cInfoW,
        );

        const cRowsX = bp === 'mobile' ? cc.x + 18 : cInfoX;
        const cRowsW = bp === 'mobile' ? cc.w - 36 : cInfoW;
        const cRowsY = bp === 'mobile' ? cmy + cm.h + 18 : cInfoY + 60;
        const openSpecs: readonly [string, string][] = [
          ['Base', 'CodeLinaro QSSI 17.0'],
          ['Arch', 'arm64-v8a · A/B'],
          ['Graphics', 'Vulkan 1.3 · framefx'],
          ['Status', 'Accepting maintainers'],
        ];
        const rowStep = bp === 'mobile' ? 25 : 30;
        const maxRows = bp === 'tablet' ? 2 : 4;
        for (let i = 0; i < Math.min(openSpecs.length, maxRows); i++) {
          const [k, v] = openSpecs[i];
          const ry = cRowsY + i * rowStep;
          if (i > 0) {
            this.sdf.push({
              x: cRowsX,
              y: ry - 5,
              w: cRowsW,
              h: 1,
              fill: withAlpha(p.outlineVariant, 0.38),
            });
          }
          this.text.drawText(k, cRowsX, ry + 2, FONT_MONO_SM, p.onSurfaceVariant);
          this.text.drawText(v, cRowsX + cRowsW, ry + 2, FONT_MONO_SM, p.onSurface, 'right', cRowsW - 76);
        }

        const subBtn = this.layout.releases.communitySubmitBtn;
        const subHover = this.getHoverSpring('device-submit').value;
        const subCol = subHover > 0.2 ? p.onPrimary : p.onSecondaryContainer;
        const subY = subBtn.y - sy + devRev2.translateY;
        this.pushInteractivePill(
          'device-submit',
          subBtn.x,
          subY,
          subBtn.w,
          subBtn.h,
          lerp(22, 14, subHover),
          subHover > 0.2 ? p.primary : p.secondaryContainer,
        );
        {
          const lbl = 'Submit Device Tree';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = subBtn.x + (subBtn.w - (16 + 8 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.GitHub, sx + 8, subY + subBtn.h * 0.5, 16, subCol);
          this.text.drawText(lbl, sx + 24, subY + (subBtn.h - 14) * 0.5, FONT_BTN, subCol);
        }
      }
    }

    // ---- TEAM TAB: REPOSITORIES LIST ----
    const reposHdrY = this.layout.releases.reposHeaderY - sy;
    const reposBotScreen = this.layout.bounds.releasesEnd - sy;
    if (tab === 'team' && reposBotScreen > -40 && reposHdrY < h + 40) {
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

    // ---- TEAM TAB: SOLO MAINTAINER (DYNAMIC GITHUB PROFILE) ----
    let teamAvatarScreenRect: Rect | null = null;
    const teamHdrY = this.layout.team.headerY - sy;
    const teamCard = this.layout.team.card;
    const teamCardY = teamCard.y - sy;
    if (tab === 'team' && teamCardY + teamCard.h > -60 && teamHdrY < h + 60) {
      this.text.drawText('Maintainer', this.layout.contentX, teamHdrY, FONT_CARD_TITLE, p.onSurface);
      this.text.drawText(
        'Independent solo project',
        this.layout.contentX + this.layout.contentW,
        teamHdrY + 4,
        FONT_BODY_SM,
        p.onSurfaceVariant,
        'right',
      );

      const teamHover = this.getHoverSpring('team-github').value;
      const cardR = lerp(28, 22, teamHover);
      this.pushInteractivePill(
        'team-github',
        teamCard.x,
        teamCardY,
        teamCard.w,
        teamCard.h,
        cardR,
        teamHover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainerLow,
        withAlpha(p.outlineVariant, 0.5),
      );

      const av = this.layout.team.avatarRect;
      const avScreen: Rect = { x: av.x, y: av.y - sy, w: av.w, h: av.h };
      teamAvatarScreenRect = avScreen;

      // Subtle M3 tonal avatar backdrop + monogram fallback until live GitHub avatar finishes loading
      this.sdf.push({
        x: avScreen.x,
        y: avScreen.y,
        w: avScreen.w,
        h: avScreen.h,
        radius: avScreen.w * 0.5,
        fill: p.primaryContainer,
        stroke: withAlpha(teamHover > 0.2 ? p.primary : p.outlineVariant, 0.7),
        borderWidth: 1.5,
      });
      if (!this.framefxMedia.isReady('maintainer')) {
        const initials = this.maintainer.name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? '')
          .join('');
        const monoFont: TextStyle = { family: 'sans', weight: 700, size: bp === 'mobile' ? 20 : 22 };
        const iw = this.text.measureWidth(initials || 'IR', monoFont);
        this.text.drawText(
          initials || 'IR',
          avScreen.x + (avScreen.w - iw) * 0.5,
          avScreen.y + (avScreen.h - monoFont.size) * 0.5,
          monoFont,
          p.onPrimaryContainer,
        );
      }

      const tBtn = this.layout.team.githubBtn;
      const tBtnY = tBtn.y - sy;
      if (bp === 'mobile') {
        const textX = avScreen.x + avScreen.w + 14;
        const textW = teamCard.x + teamCard.w - 18 - textX;
        const nameEndY = this.text.drawWrappedText(
          this.maintainer.name,
          textX,
          avScreen.y + 2,
          textW,
          { family: 'sans', weight: 700, size: 16.5 },
          p.onSurface,
          1.2,
          2,
        );
        this.text.drawText(
          `@${this.maintainer.login}`,
          textX,
          nameEndY + 4,
          FONT_MONO_SM,
          p.primary,
          'left',
          textW,
        );
        this.text.drawText(
          this.maintainer.role,
          textX,
          nameEndY + 20,
          { family: 'sans', weight: 500, size: 12.5 },
          p.onSurfaceVariant,
          'left',
          textW,
        );
        this.text.drawWrappedText(
          this.maintainer.summary,
          teamCard.x + 20,
          Math.max(avScreen.y + avScreen.h + 16, nameEndY + 44),
          teamCard.w - 40,
          FONT_BODY_SM,
          p.onSurfaceVariant,
          1.4,
          2,
        );
      } else {
        const textX = avScreen.x + avScreen.w + 22;
        const textW = tBtn.x - 20 - textX;
        this.text.drawText(
          this.maintainer.name,
          textX,
          teamCardY + 24,
          FONT_CARD_TITLE,
          p.onSurface,
          'left',
          textW,
        );
        this.text.drawText(
          `@${this.maintainer.login}  ·  ${this.maintainer.role}`,
          textX,
          teamCardY + 51,
          FONT_MONO_SM,
          p.primary,
          'left',
          textW,
        );
        this.text.drawText(
          this.maintainer.summary,
          textX,
          teamCardY + 76,
          FONT_BODY_SM,
          p.onSurfaceVariant,
          'left',
          textW,
        );
      }

      // Clean Material 3 Tonal GitHub profile button
      this.sdf.push({
        x: tBtn.x,
        y: tBtnY,
        w: tBtn.w,
        h: tBtn.h,
        radius: lerp(21, 14, teamHover),
        fill: teamHover > 0.2 ? p.primary : p.secondaryContainer,
        glass: teamHover > 0.2 ? 0.3 : 0.92,
      });
      {
        const lbl = 'GitHub';
        const lw = this.text.measureWidth(lbl, FONT_BTN);
        const sxBtn = tBtn.x + (tBtn.w - (16 + 8 + lw)) * 0.5;
        const col = teamHover > 0.2 ? p.onPrimary : p.onSecondaryContainer;
        this.sdf.pushIcon(SdfIconId.GitHub, sxBtn + 8, tBtnY + tBtn.h * 0.5, 16, col);
        this.text.drawText(lbl, sxBtn + 24, tBtnY + (tBtn.h - 14) * 0.5, FONT_BTN, col);
      }
    }

    // ---- TEAM TAB: CREDITS & ACKNOWLEDGMENTS ----
    const creditsHdrY = this.layout.team.creditsHeaderY - sy;
    const creditsEndScreen = this.layout.team.creditsEndY - sy;
    if (tab === 'team' && creditsEndScreen > -40 && creditsHdrY < h + 40) {
      this.text.drawText('Credits & Acknowledgments', this.layout.contentX, creditsHdrY, FONT_CARD_TITLE, p.onSurface);
      if (bp !== 'mobile') {
        this.text.drawText(
          'Upstream, bringup, root, RKP & keybox references',
          this.layout.contentX + this.layout.contentW,
          creditsHdrY + 4,
          FONT_BODY_SM,
          p.onSurfaceVariant,
          'right',
        );
      }

      const creditLen = TEAM_CREDITS.length;
      for (let i = 0; i < creditLen; i++) {
        const credit = TEAM_CREDITS[i];
        const cr = this.layout.team.creditRows[i];
        if (!cr) continue;
        const cry = cr.y - sy;
        if (cry + cr.h < -20 || cry > h + 20) continue;

        const hover = this.getHoverSpring(`credit-${credit.id}`).value;
        const topR = i === 0 ? 24 : lerp(6, 16, hover);
        const botR = i === creditLen - 1 ? 24 : lerp(6, 16, hover);
        this.pushInteractiveCorners(
          `credit-${credit.id}`,
          cr.x,
          cry,
          cr.w,
          cr.h,
          topR,
          topR,
          botR,
          botR,
          hover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainerLow,
        );

        if (bp === 'mobile') {
          this.text.drawText(
            credit.name,
            cr.x + 18,
            cry + 14,
            { family: 'sans', weight: 600, size: 15 },
            hover > 0.2 ? p.primary : p.onSurface,
            'left',
            cr.w - 64,
          );
          this.text.drawText(
            `${credit.role}  ·  ${credit.handle}`,
            cr.x + 18,
            cry + 36,
            FONT_MONO_SM,
            p.primary,
            'left',
            cr.w - 40,
          );
          this.text.drawWrappedText(
            credit.summary,
            cr.x + 18,
            cry + 56,
            cr.w - 36,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            1.3,
            2,
          );
          this.sdf.pushIcon(SdfIconId.ExternalArrow, cr.x + cr.w - 24, cry + 24, 13, hover > 0.2 ? p.primary : p.onSurfaceVariant);
        } else {
          const leftW = Math.min(264, cr.w * 0.27);
          const rightReserve = 250;
          const midX = cr.x + 22 + leftW + 14;
          const midW = Math.max(180, cr.w - leftW - rightReserve - 36);

          this.text.drawText(
            credit.name,
            cr.x + 22,
            cry + 15,
            { family: 'sans', weight: 600, size: 15.5 },
            hover > 0.2 ? p.primary : p.onSurface,
            'left',
            leftW,
          );
          this.text.drawText(
            credit.role,
            cr.x + 22,
            cry + 38,
            FONT_MONO_SM,
            p.primary,
            'left',
            leftW,
          );
          this.text.drawWrappedText(
            credit.summary,
            midX,
            cry + (cr.h - 32) * 0.5,
            midW,
            FONT_BODY_SM,
            p.onSurfaceVariant,
            1.32,
            2,
          );
          this.text.drawText(
            credit.handle,
            cr.x + cr.w - 44,
            cry + (cr.h - 12) * 0.5,
            FONT_MONO_SM,
            hover > 0.2 ? p.primary : p.onSurfaceVariant,
            'right',
            210,
          );
          this.sdf.pushIcon(SdfIconId.ExternalArrow, cr.x + cr.w - 24, cry + cr.h * 0.5, 13, hover > 0.2 ? p.primary : p.onSurfaceVariant);
        }
      }
    }

    // ---- CLEAN FOOTER (PIXELOS-STYLE SINGLE ROW ON HOME; UNIVERSAL PUBLIC COPY ZERO DEVICE LOCK) ----
    const footY = this.layout.footer.y - sy;
    const renderFooter = !(tab === 'home' && bp === 'mobile');
    if (renderFooter && footY < h + 60) {
      if (tab === 'home') {
        this.sdf.push({
          x: this.layout.contentX,
          y: this.layout.footer.dividerY - sy,
          w: this.layout.contentW,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.38),
        });
        this.drawYasvaraWordmark(
          this.layout.contentX,
          footY,
          FONT_BODY_SM,
          'asvara AOSP  ·  Apache-2.0',
          p.primary,
          p.onSurfaceVariant,
        );
        const crBtn = this.layout.footer.creditsBtn;
        const crHover = this.getHoverSpring('footer-credits').value;
        this.text.drawText(
          'Credits',
          crBtn.x + crBtn.w,
          crBtn.y - sy + (crBtn.h - 12) * 0.5,
          FONT_MONO_SM,
          crHover > 0.2 ? p.primary : p.onSurfaceVariant,
          'right',
        );
        const ghBtn = this.layout.footer.githubBtn;
        const ghHover = this.getHoverSpring('footer-github').value;
        const ghCol = ghHover > 0.2 ? p.primary : p.onSurfaceVariant;
        const ghText = 'github.com/Yasvara';
        const ghTw = this.text.measureWidth(ghText, FONT_MONO_SM);
        const ghRight = ghBtn.x + ghBtn.w;
        this.sdf.pushIcon(SdfIconId.GitHub, ghRight - ghTw - 16, ghBtn.y - sy + ghBtn.h * 0.5, 15, ghCol);
        this.text.drawText(
          ghText,
          ghRight,
          ghBtn.y - sy + (ghBtn.h - 12) * 0.5,
          FONT_MONO_SM,
          ghCol,
          'right',
        );
      } else {
        this.sdf.push({
          x: this.layout.contentX,
          y: this.layout.footer.dividerY - sy,
          w: this.layout.contentW,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.65),
        });

        this.drawYasvaraWordmark(
          this.layout.contentX,
          footY,
          FONT_BODY_SM,
          bp === 'mobile'
            ? 'asvara AOSP · Apache-2.0'
            : 'asvara AOSP  ·  Apache-2.0 & IRedDragonICY-NC-1.0 (framefx)',
          p.primary,
          p.onSurface,
          this.layout.contentW,
        );

        const ghBtn = this.layout.footer.githubBtn;
        const ghHover = this.getHoverSpring('footer-github').value;
        const ghCol = ghHover > 0.2 ? p.primary : p.onSurfaceVariant;
        const ghY = ghBtn.y - sy + (bp === 'mobile' ? 10 : 4);
        this.sdf.pushIcon(SdfIconId.GitHub, ghBtn.x + 8, ghY + 6, 14, ghCol);
        this.text.drawText('github.com/Yasvara', ghBtn.x + 22, ghY, FONT_MONO_SM, ghCol);

        const crBtn = this.layout.footer.creditsBtn;
        const crHover = this.getHoverSpring('footer-credits').value;
        this.text.drawText(
          '·  Credits',
          crBtn.x,
          crBtn.y - sy + (bp === 'mobile' ? 10 : 4),
          FONT_MONO_SM,
          crHover > 0.2 ? p.primary : p.onSurfaceVariant,
          'left',
        );

        const tp = this.layout.footer.telemetryPill;
        this.text.drawText(
          'yasvara-17.0 · QSSI 17.0',
          bp === 'mobile' ? tp.x : tp.x + tp.w,
          tp.y - sy + (tp.h - 12) * 0.5,
          FONT_MONO_SM,
          withAlpha(p.onSurfaceVariant, 0.78),
          bp === 'mobile' ? 'left' : 'right',
          tp.w,
        );
      }
    }

    drawCalls += this.sdf.flush(w, h, this.elapsedSec);

    if (heroVisible) {
      const ps = this.layout.hero.phoneStage;
      const topInset = bp === 'mobile' ? 40 : 46;
      const bottomInset = this.layout.hero.sandboxBtn.h + (bp === 'mobile' ? 22 : 26);
      const phoneShift = computeLayerParallaxPx(this.parallax.x, this.parallax.y, 0.34, 12);
      const stageRect: Rect = {
        x: ps.x + 8 + phoneShift.dx,
        y: ps.y + heroOffsetY + topInset + phoneShift.dy,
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
        baseYaw + this.phoneYawOffset.value + this.parallax.x * 0.16,
        this.phonePitchOffset.value + this.parallax.y * 0.08,
        p,
        currentFbo,
      );
      activeShaders += 2;
    }

    if (deviceMockupScreenRect) {
      drawCalls += this.phone.render(
        deviceMockupScreenRect,
        w,
        h,
        this.pixelW,
        this.pixelH,
        this.elapsedSec,
        0.0,
        Math.PI - 0.34 + this.parallax.x * 0.18,
        0.05 + this.parallax.y * 0.08,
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
        drawCalls += this.framefxMedia.render(mediaId, rect, w, h, p, 24, 'contain');
        const captions: Partial<Record<FramefxMediaId, string>> = {
          gbuffer: 'On-device capture · G-Buffer, Depth, Velocity & Ray-Traced AO',
          luwes: 'On-device GIF · 30 FPS native vs 60 FPS HUD-clean frame gen',
          hud: 'On-device capture · Swapchain HUD warp vs framefx clean UI',
        };
        const caption = captions[mediaId];
        if (caption) {
          this.text.drawText(
            caption,
            rect.x + 16,
            rect.y + rect.h - 24,
            { family: 'mono', weight: 500, size: 11.5 },
            [0.92, 0.96, 0.93, 0.88],
            'left',
            rect.w - 32,
          );
        }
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

    if (teamAvatarScreenRect && this.framefxMedia.isReady('maintainer')) {
      drawCalls += this.framefxMedia.render(
        'maintainer',
        teamAvatarScreenRect,
        w,
        h,
        p,
        teamAvatarScreenRect.w * 0.5,
        'cover',
      );
    }

    drawCalls += this.text.flush(w, h);

    // =========================================================================
    // LAYER 2A: STACKED FLOATING PILL NAVBAR + MOBILE DOCK + GPU TOAST
    // Recapture live composited Layer 1 (cards, buttons, text, 3D phone, media)
    // so floating glass physically blurs & refracts everything scrolling beneath it!
    // =========================================================================
    const scrolledNav = this.scroll.y > 12;
    const hasStackedNavGlass =
      kacaUniforms.blurRadiusPx > 0.5 &&
      (scrolledNav || this.layout.mobileToolbar !== null || this.toastSpring.value > 0.02);
    if (hasStackedNavGlass) {
      this.recaptureStackedGlassLayer(currentFbo, kacaUniforms);
    }

    this.setStackedAdaptiveInk(hasStackedNavGlass, kacaUniforms);
    this.sdf.begin();
    this.text.begin();
    this.pushFloatingNavbarShell();
    drawCalls += this.sdf.flush(w, h, this.elapsedSec);
    drawCalls += this.text.flush(w, h);

    if (this.toastSpring.value > 0.02 && this.toastText) {
      this.setStackedAdaptiveInk(false, kacaUniforms);
      this.sdf.begin();
      this.text.begin();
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
        borderWidth: 1.0,
        fill: withAlpha(p.inverseSurface, tv),
        stroke: withAlpha(p.inverseOnSurface, 0.16 * tv),
        glass: 0.18,
      });
      this.sdf.pushIcon(SdfIconId.Check, tx + 22, ty + th * 0.5, 13, withAlpha(p.inversePrimary, tv), 0, undefined, false);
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

    // =========================================================================
    // LAYER 2B: NESTED GLASS CONTROLS STACKED ON TOP OF SCROLLED FLOATING NAVBAR
    // (`Liquid` preset pill + `Sun/Moon` theme circle optically stack over navbar glass!)
    // Uses zero-blur sharp hardware blit (0 extra Kawase passes) so bevels refract live navbar glass!
    // =========================================================================
    if (scrolledNav && kacaUniforms.blurRadiusPx > 0.5) {
      this.recaptureStackedGlassLayer(currentFbo, kacaUniforms, true);
    }
    this.setStackedAdaptiveInk(kacaUniforms.blurRadiusPx > 0.5, kacaUniforms);
    this.sdf.begin();
    this.text.begin();
    this.pushFloatingNavbarControls();
    drawCalls += this.sdf.flush(w, h, this.elapsedSec);
    drawCalls += this.text.flush(w, h);

    // =========================================================================
    // LAYER 3: STACKED KACA GLASS POPOVER MENU OR EXPANDED SUBSYSTEM MODAL
    // Refracts both the live page cards/text AND the floating navbar beneath it!
    // =========================================================================
    if (this.modalCardIndex === null && this.glassMenuSpring.value > 0.02) {
      // If Layer 2A already captured & blurred the entire page, skip redundant blur pyramid and just fast-blit sharp!
      this.recaptureStackedGlassLayer(currentFbo, kacaUniforms, hasStackedNavGlass);
      this.setStackedAdaptiveInk(kacaUniforms.blurRadiusPx > 0.5, kacaUniforms);
      this.sdf.begin();
      this.text.begin();
      this.pushGlassPopoverMenu();
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);
      drawCalls += this.text.flush(w, h);
    }

    let modalShaderDrawRect: Rect | null = null;
    if (this.modalCardIndex !== null && this.modalSourceRect) {
      const t = clamp(this.modalSpring.value, 0, 1);
      const sub = BENTO_SUBSYSTEMS[this.modalCardIndex];
      const src = this.modalSourceRect;
      const dst = this.layout.modal.sheet;

      // Render dimming scrim first, then recapture so the modal glass refracts the dimmed page + cards
      this.setStackedAdaptiveInk(false, kacaUniforms);
      this.sdf.begin();
      this.sdf.push({ x: 0, y: 0, w, h, fill: withAlpha(p.scrim, p.scrim[3] * t) });
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);

      this.recaptureStackedGlassLayer(currentFbo, kacaUniforms);
      this.setStackedAdaptiveInk(kacaUniforms.blurRadiusPx > 0.5, kacaUniforms);

      this.sdf.begin();
      this.text.begin();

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
        glass: 0.96,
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

      drawCalls += this.sdf.flush(w, h, this.elapsedSec);

      if (modalShaderDrawRect) {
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
    }

    this.setStackedAdaptiveInk(false, kacaUniforms);

    if (this.bootProgress < 1.0) {
      drawCalls += this.boot.render(w, h, this.bootProgress, p);
      activeShaders++;
    }

    this.activeShadersCount = activeShaders;
    return drawCalls;
  }

  private setStackedAdaptiveInk(enabled: boolean, kacaUniforms: KacaUniformParams): void {
    if (enabled && kacaUniforms.blurRadiusPx > 0.5 && this.currentKacaBlurTex) {
      const baseLuma = kacaUniforms.isDark ? 0.12 : 0.96;
      this.text.setAdaptiveBackdrop(this.currentKacaBlurTex, baseLuma, kacaUniforms.tintAlpha);
      this.sdf.setAdaptiveIcons(true, baseLuma, kacaUniforms.tintAlpha);
    } else {
      this.text.setAdaptiveBackdrop(null);
      this.sdf.setAdaptiveIcons(false);
    }
  }

  private recaptureStackedGlassLayer(
    currentFbo: WebGLFramebuffer | null,
    kacaUniforms: KacaUniformParams,
    skipBlur = false,
  ): void {
    if (kacaUniforms.blurRadiusPx <= 0.5) return;
    const { sharpTex, blurTex } = this.kacaPipeline.recaptureFromFramebuffer(
      currentFbo,
      this.pixelW,
      this.pixelH,
      kacaUniforms.blurRadiusPx,
      this.isSoftwareGl,
      skipBlur,
    );
    this.currentKacaBlurTex = blurTex;
    this.sdf.setKacaBackdrop(
      sharpTex,
      blurTex,
      kacaUniforms,
      this.parallax.x,
      this.parallax.y,
      this.parallax.pointerPxX,
      this.parallax.pointerPxY,
      this.parallax.pointerAlpha,
    );
  }

  private pushFloatingNavbarShell(): void {
    const p = this.palette;
    const nav = this.layout.nav;
    const scrolled = this.scroll.y > 12;

    if (nav.compact) {
      // Mobile: Clean open Top App Bar (transparent at top over Expressive backdrop, Kaca glass when scrolled)
      if (scrolled) {
        this.sdf.push({
          x: nav.pill.x,
          y: nav.pill.y,
          w: nav.pill.w,
          h: nav.pill.h,
          radius: 0,
          fill: withAlpha(p.surfaceContainerLow, 0.96),
          glass: 1.0,
        });
        this.sdf.push({
          x: 0,
          y: nav.pill.h - 1,
          w: nav.pill.w,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.45),
        });
      }
    } else if (scrolled) {
      // Desktop: Clean PixelOS-inspired open bar at top; Kaca glass pill while scrolling
      this.sdf.push({
        x: nav.pill.x,
        y: nav.pill.y,
        w: nav.pill.w,
        h: nav.pill.h,
        radius: nav.pill.h * 0.5,
        borderWidth: 1.0,
        fill: withAlpha(p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh, 0.95),
        stroke: withAlpha(p.outlineVariant, 0.42),
        glass: 1.0,
      });
    }

    if (!nav.compact && nav.items.length > 0) {
      const leadX = this.navLeadX.value;
      const dotY = nav.items[0].y + 2;
      // Clean PixelOS-inspired Material 3 Expressive sliding active indicator dot above active nav item
      this.sdf.push({
        x: leadX - 3.5,
        y: dotY,
        w: 7,
        h: 7,
        radius: 3.5,
        fill: p.primary,
      });

      const activeNavIdx = getTabIndex(this.activeTab);
      for (let i = 0; i < nav.items.length; i++) {
        const r = nav.items[i];
        const active = i === activeNavIdx;
        const hover = this.getHoverSpring(`nav-item-${i}`).value;
        const col = active ? p.onSurface : hover > 0.2 ? p.onSurface : p.onSurfaceVariant;
        this.text.drawText(
          NAV_ITEMS[i].label,
          r.x + r.w * 0.5,
          r.y + (r.h - 12) * 0.5 + 2,
          { family: 'sans', weight: active ? 700 : 500, size: 14 },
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
          0,
          undefined,
          false,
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

    // Mobile M3 Expressive Floating Bottom Toolbar + Adjacent Squircle FAB (Live Kaca Glass + Elevation)
    const tb = this.layout.mobileToolbar;
    if (tb && this.modalCardIndex === null) {
      const shadowCol = withAlpha(p.scrim, p.mode === 'light' ? 0.14 : 0.36);
      if (this.kacaArchetype <= KacaArchetype.StockAosp) {
        this.sdf.push({
          x: tb.pill.x + 1,
          y: tb.pill.y + 4,
          w: tb.pill.w - 2,
          h: tb.pill.h,
          radius: tb.pill.h * 0.5,
          fill: shadowCol,
        });
      }
      this.sdf.push({
        x: tb.pill.x,
        y: tb.pill.y,
        w: tb.pill.w,
        h: tb.pill.h,
        radius: tb.pill.h * 0.5,
        borderWidth: 1.0,
        fill: p.mode === 'light' ? p.surfaceContainerHigh : p.surfaceContainerHighest,
        stroke: withAlpha(p.outlineVariant, 0.65),
        glass: 1.0,
      });

      // Map directly 1:1 to active multi-page tab (Home, Features, Devices, Team)
      const activeTabIdx = getTabIndex(this.activeTab);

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
        undefined,
        0,
        0.3,
      );
      this.sdf.pushIcon(
        SdfIconId.Play,
        tb.fab.x + tb.fab.w * 0.5 + 1.5,
        tb.fab.y + tb.fab.h * 0.5,
        16,
        p.onPrimary,
        0,
        undefined,
        false,
      );
    }
  }

  private pushFloatingNavbarControls(): void {
    const p = this.palette;
    const nav = this.layout.nav;
    const scrolled = this.scroll.y > 12;

    // Interactive Yasvara AOSP brand pill (stacks optically over scrolled navbar glass + spring Y bounce + ripple)
    const bHover = this.getHoverSpring('nav-brand').value;
    const bBounce = clamp(this.brandBounceSpring.value, -0.3, 1.35);
    const bRippleActive = this.input.ripple.active && this.input.ripple.targetId === 'nav-brand';
    const pillVis = clamp(Math.max(bHover, Math.abs(bBounce) * 1.4, bRippleActive ? 0.65 : 0), 0, 1);
    if (pillVis > 0.015) {
      const pillX = nav.brand.x - 9;
      const pillY = nav.brand.y + 1;
      const pillW = nav.brand.w + 12;
      const pillH = nav.brand.h - 2;
      this.pushInteractivePill(
        'nav-brand',
        pillX,
        pillY,
        pillW,
        pillH,
        lerp(13, pillH * 0.5, bHover),
        withAlpha(
          this.brandEasterEgg.taps >= 3 ? p.primaryContainer : p.surfaceContainerHighest,
          pillVis * (scrolled ? 0.64 : 0.78),
        ),
        withAlpha(p.outlineVariant, 0.36 * pillVis),
        0.8,
        pillVis * 0.92,
      );
    }
    const brandCy = nav.brand.y + nav.brand.h * 0.5;
    const bStyle = nav.compact ? FONT_BRAND_SM : FONT_BRAND;
    const logoScale = 1 + bHover * 0.14 + bBounce * 0.24;
    const logoOffsetY = -bHover * 0.9 - bBounce * 2.8;
    const textShiftX = bHover * 1.4 + Math.max(0, bBounce) * 1.6;
    this.drawYasvaraWordmark(
      nav.brand.x + 2,
      brandCy - bStyle.size * 0.51,
      bStyle,
      'asvara AOSP',
      this.brandEasterEgg.taps >= 3 ? p.tertiary : p.primary,
      p.onSurface,
      undefined,
      logoScale,
      logoOffsetY,
      textShiftX,
    );

    // Live Kaca Glass Archetype Selector Pill (stacks optically on top of scrolled floating navbar glass!)
    const gt = nav.glassToggle;
    const gHover = this.getHoverSpring('glass-toggle').value;
    const gActive = this.glassMenuOpen;
    this.pushInteractivePill(
      'glass-toggle',
      gt.x,
      gt.y,
      gt.w,
      gt.h,
      lerp(14, gt.h * 0.5, Math.max(gHover, gActive ? 1 : 0)),
      gActive ? p.primaryContainer : gHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerHigh,
      gActive ? withAlpha(p.primary, 0.55) : withAlpha(p.outlineVariant, 0.45),
      gActive ? 1.2 : 0.8,
      0.96,
    );
    if (nav.compact) {
      this.sdf.pushIcon(
        SdfIconId.Glass,
        gt.x + gt.w * 0.5,
        gt.y + gt.h * 0.5,
        18,
        gActive ? p.onPrimaryContainer : p.primary,
      );
    } else {
      const glassSpec = getKacaArchetypeSpec(this.kacaArchetype);
      this.sdf.pushIcon(
        SdfIconId.Glass,
        gt.x + 17,
        gt.y + gt.h * 0.5,
        16,
        gActive ? p.onPrimaryContainer : p.primary,
      );
      this.text.drawText(
        glassSpec.shortLabel,
        gt.x + 31,
        gt.y + Math.round((gt.h - 13) * 0.5),
        { family: 'sans', weight: 600, size: 12.5 },
        gActive ? p.onPrimaryContainer : p.onSurface,
        'left',
        gt.w - 38,
      );
    }

    // M3 Expressive Squircle Theme Toggle (also stacks optically over scrolled floating navbar glass!)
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
  }

  private pushGlassPopoverMenu(): void {
    const p = this.palette;
    const nav = this.layout.nav;
    const gm = nav.glassMenu;
    const t = clamp(this.glassMenuSpring.value, 0, 1);
    const slideY = (1 - t) * -10;
    const my = gm.y + slideY;

    // Only draw fallback hard shadow in Stock AOSP; Kaca Glass renders its own 22px analytical elevation shadow!
    if (this.kacaArchetype <= KacaArchetype.StockAosp) {
      this.sdf.push({
        x: gm.x + 2,
        y: my + 6,
        w: gm.w - 4,
        h: gm.h,
        radius: 22,
        fill: withAlpha(p.scrim, (p.mode === 'light' ? 0.14 : 0.42) * t),
      });
    }

    // Main Kaca Glass Popover Surface
    this.sdf.push({
      x: gm.x,
      y: my,
      w: gm.w,
      h: gm.h,
      radius: 22,
      borderWidth: 1.0,
      fill: withAlpha(p.mode === 'light' ? p.surfaceContainerLowest : p.surfaceContainerHigh, t),
      stroke: withAlpha(p.outlineVariant, 0.58 * t),
      glass: 1.0,
    });

    // Popover Header
    this.sdf.pushIcon(SdfIconId.Glass, gm.x + 24, my + 24, 16, withAlpha(p.primary, t));
    this.text.drawText(
      'Kaca Glass',
      gm.x + 38,
      my + 17,
      { family: 'sans', weight: 700, size: 13.5 },
      withAlpha(p.onSurface, t),
    );
    this.text.drawText(
      'theme-core',
      gm.x + gm.w - 16,
      my + 19,
      FONT_MONO_SM,
      withAlpha(p.onSurfaceVariant, 0.8 * t),
      'right',
    );
    this.sdf.push({
      x: gm.x + 12,
      y: my + 42,
      w: gm.w - 24,
      h: 1,
      fill: withAlpha(p.outlineVariant, 0.42 * t),
    });

    // 7 Authentic Yasvara Kaca Archetype Options
    for (let i = 0; i < nav.glassOptions.length; i++) {
      const opt = nav.glassOptions[i];
      const spec = KACA_ARCHETYPE_SPECS[i];
      if (!spec) continue;
      const selected = this.kacaArchetype === opt.archetype;
      const hover = this.getHoverSpring(`glass-opt-${opt.archetype}`).value;
      const oy = opt.rect.y + slideY;

      if (selected || hover > 0.05) {
        this.pushInteractivePill(
          `glass-opt-${opt.archetype}`,
          opt.rect.x,
          oy,
          opt.rect.w,
          opt.rect.h,
          13,
          withAlpha(
            selected ? p.primaryContainer : p.surfaceContainerHighest,
            (selected ? 0.62 : hover * 0.56) * t,
          ),
          undefined,
          0,
          selected ? 0.84 : 0.68,
        );
      }

      this.text.drawText(
        spec.label,
        opt.rect.x + 12,
        oy + 7,
        { family: 'sans', weight: selected ? 700 : 600, size: 13 },
        withAlpha(selected ? p.onPrimaryContainer : p.onSurface, t),
        'left',
        opt.rect.w - 40,
      );
      this.text.drawText(
        spec.detail,
        opt.rect.x + 12,
        oy + 24,
        { family: 'mono', weight: 400, size: 10.5 },
        withAlpha(selected ? p.onPrimaryContainer : p.onSurfaceVariant, (selected ? 0.86 : 0.78) * t),
        'left',
        opt.rect.w - 40,
      );

      if (selected) {
        this.sdf.pushIcon(
          SdfIconId.Check,
          opt.rect.x + opt.rect.w - 18,
          oy + opt.rect.h * 0.5,
          13,
          withAlpha(p.primary, t),
        );
      }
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
        undefined,
        0,
        isAct ? 0.28 : 0.94,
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
        glass: 0.96,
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
        glass: 0.55,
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
        glass: 0.96,
      });
      for (let i = 0; i < ch.tableRows.length; i++) {
        const row = ch.tableRows[i];
        const ry = tableY + i * rowH;
        if (i > 0) {
          this.sdf.push({
            x: lx + 16,
            y: ry,
            w: lp.w - 32,
            h: 1,
            fill: withAlpha(p.outlineVariant, 0.30),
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

  /**
   * Renders the signature `<logo>asvara...` wordmark where the pure-math Yasvara Y SDF
   * replaces the capital letter Y with exact optical cap-height alignment and tight Ya kerning.
   */
  private drawYasvaraWordmark(
    x: number,
    topY: number,
    style: TextStyle,
    suffix: string,
    logoColor: RGBA,
    textColor: RGBA,
    maxWidth?: number,
    logoScale = 1,
    logoOffsetY = 0,
    textShiftX = 0,
  ): void {
    // Plus Jakarta Sans cap-height ≈ 0.735em, baseline = topY + 0.86em -> cap center = topY + 0.492em
    // Bold pure-math Y mark (r=0.160) spans [-0.94, +0.94] vertically and [-0.84, +0.84] horizontally
    const iconBox = style.size * 0.78;
    const visibleW = iconBox * 0.85;
    const cx = x + visibleW * 0.5;
    const cy = topY + style.size * 0.456 + logoOffsetY;
    this.sdf.pushIcon(SdfIconId.Emblem, cx, cy, iconBox * logoScale, logoColor);

    // Optical Ya kerning tucks lowercase 'a' neatly under the right diagonal arm of Y
    const kern = style.size * 0.088;
    const textX = x + visibleW - kern + (style.letterSpacing ?? 0) * 0.25 + textShiftX;
    const remainingW = maxWidth !== undefined ? Math.max(24, maxWidth - (textX - x)) : undefined;
    this.text.drawText(suffix, textX, topY, style, textColor, 'left', remainingW);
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
    glass = 0.94,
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
      glass,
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
    glass = 0.94,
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
      glass,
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
    const glassSpec = getKacaArchetypeSpec(this.kacaArchetype);
    return {
      thread: this.host.thread,
      tab: this.activeTab,
      glass: glassSpec.key,
      glassLabel: glassSpec.label,
      glassMenu: this.glassMenuOpen,
      searchQuery: this.featureSearchQuery,
      searchCategory: this.featureCategory,
      searchFocused: this.featureSearchFocused,
      searchResults: this.filteredFeatures.length,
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
      glassToggle: this.layout.nav.glassToggle,
      glassMenuRect: this.layout.nav.glassMenu,
      modeToggle: this.layout.nav.modeToggle,
      sandboxBtn: this.layout.hero.sandboxBtn,
      sandboxControls: this.sandbox.open ? this.sandboxOverlay.getControlRects() : {},
      bentoCards: this.layout.bento.cards,
      copyShaBtn: this.layout.releases.copyShaBtn,
    };
  }

  private syncDataAttributes(): void {
    const kernel = getYasvaraWasmKernel();
    const glassSpec = getKacaArchetypeSpec(this.kacaArchetype);
    const dataset: Record<string, string> = {
      ready: this.bootProgress >= 1 ? 'true' : 'booting',
      tab: this.activeTab,
      glass: glassSpec.key,
      glassMenu: this.glassMenuOpen ? 'open' : 'closed',
      searchFocused: this.featureSearchFocused ? '1' : '0',
      searchQuery: this.featureSearchQuery,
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
      brandTaps: String(this.brandEasterEgg.taps),
      easterEgg: String(this.brandEasterEgg.unlockedCount),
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
    this.kacaPipeline.dispose();
    this.sdf.dispose();
    this.text.dispose();
    this.backdrop.dispose();
    this.boot.dispose();
    this.wave.dispose();
    this.phone.dispose();
    this.archShader.dispose();
    this.framefxMedia.destroy();
    this.privacyShader.dispose();
    this.bentoShader.dispose();
  }
}
