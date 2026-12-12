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
  AospWidgetState,
  computeQsTileCornerRadius,
  createAospWidgetState,
  getAospWidgetCopy,
  toggleFramefxWidget,
  toggleRustWidget,
} from '../engine/aospWidgets';
import {
  BrandEasterEggState,
  createBrandEasterEggState,
  resetBrandEasterEggTaps,
  stepBrandEasterEgg,
} from '../engine/brandEasterEgg';
import {
  applyImagePreset,
  closeDeviceDownload,
  computeSelectedImagesSummary,
  createDeviceDownloadState,
  DeviceDownloadState,
  IMAGE_PRESET_SPECS,
  openDeviceDownload,
  setDeviceDownloadTab,
  togglePartitionImage,
} from '../engine/deviceDownloads';
import { FramefxMediaId, FramefxMediaRenderer } from '../engine/framefxMedia';
import { detectSoftwareWebGL } from '../engine/glUtils';
import {
  computeHeroDoodleBounds,
  createHeroDoodleState,
  HeroDoodleBounds,
  HeroDoodleState,
  stepHeroDoodleState,
  triggerHeroDoodleMorph,
} from '../engine/heroDoodle';
import { InputController } from '../engine/input';
import { KacaBackdropPipeline } from '../engine/kacaBlur';
import {
  computeBackgroundFlyAway,
  computeMorphedSubRect,
  computeSharedElementFrame,
  transformChildWithFlyAway,
} from '../engine/modalMotion';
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
  solveNavbarGlassUniforms,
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
import { OpticalCursorController } from '../engine/opticalCursor';
import { computeScrollChoreography, ScrollChoreography, ScrollController } from '../engine/scroll';
import { SdfBatchRenderer, SdfIconId, SdfShapeType } from '../engine/sdfBatch';
import { clamp, lerp, Spring, SPRING_PRESETS } from '../engine/spring';
import { TextEngine, TextStyle } from '../engine/textEngine';
import {
  buildWallpaperFilename,
  clampExportDimensions,
  computePreviewFrameRect,
  createConfigFromTheme,
  createDefaultExportSpec,
  createDefaultWallpaperConfig,
  decodeSeedCode,
  deserializeWallpaperConfig,
  encodeSeedCode,
  formatAspectRatio,
  generateRandomSeed24,
  getThemesForEngine,
  getThemeSpec,
  getWallpaperEngineSpec,
  hexToRgba,
  serializeWallpaperConfig,
  WALLPAPER_ENGINES,
  WALLPAPER_INSPECTOR_TABS,
  WALLPAPER_OVERLAY_MODES,
  WALLPAPER_PALETTES,
  WALLPAPER_SIZE_PRESETS,
  WALLPAPER_SLIDERS,
  WallpaperConfig,
  WallpaperEngineId,
  WallpaperExportSpec,
  WallpaperInspectorTab,
  WallpaperOverlayMode,
  WallpaperPaletteId,
} from '../engine/wallpaperEngine';
import { getYasvaraWasmKernel } from '../engine/wasmKernel';
import { probeWebGpuCompute, WebGpuComputeReport } from '../engine/webgpuCompute';
import type { CompiledComposeBundle } from '../compose/composeIR';
import { ComposeWebGLSurface } from '../compose/ComposeSurface';
import { registerNetworkWakeListener } from '../compose/kotlinStdlibNetwork';
import { ArchSchematicRenderer } from '../scenes/archSchematicShader';
import { BentoMicroShaderRenderer } from '../scenes/bentoMicroShaders';
import { BootRevealRenderer } from '../scenes/bootShader';
import { ExpressiveBackdropRenderer } from '../scenes/expressiveBackdrop';
import { GenerativeWallpaperRenderer } from '../scenes/generativeWallpaperRenderer';
import { HeroTitleDoodleRenderer } from '../scenes/heroDoodleShader';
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
  readonly initialWallpaper?: string;
  readonly thread: 'worker' | 'main';
  readonly onCursor: (cursor: string) => void;
  readonly onOpenUrl: (url: string) => void;
  readonly onCopyText: (text: string) => void;
  readonly onThemeColor: (rgb: string) => void;
  readonly onRouteChange?: (tab: PageTab) => void;
  readonly onPersistWallpaper?: (serialized: string) => void;
  readonly onDownloadPng?: (filename: string, width: number, height: number, pixels: Uint8Array) => void;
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
  private readonly genWallpaper: GenerativeWallpaperRenderer;
  private readonly heroDoodle: HeroTitleDoodleRenderer;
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
  private readonly opticalCursor = new OpticalCursorController();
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
  private readonly backdropGlassSpring = new Spring(1, SPRING_PRESETS.expressiveSpatial);
  private backdropCraftProgress = 0;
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
  private readonly heroTitleBounceSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private readonly heroDoodleMorphSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private heroDoodleState: HeroDoodleState = createHeroDoodleState();
  private lastHeroDoodleBounds: HeroDoodleBounds | null = null;
  private brandEasterEgg: BrandEasterEggState = createBrandEasterEggState();
  private aospWidgetState: AospWidgetState = createAospWidgetState();
  private readonly rustWidgetSpring = new Spring(1, SPRING_PRESETS.expressiveSpatial);
  private readonly framefxWidgetSpring = new Spring(1, SPRING_PRESETS.expressiveSpatial);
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
  private modalSourceShaderRect: Rect | null = null;
  private readonly modalSpring = new Spring(0, SPRING_PRESETS.sharedElement);
  private modalShaderPulse = 0;

  private deviceDownloadState: DeviceDownloadState = createDeviceDownloadState();
  private deviceDownloadSourceRect: Rect | null = null;
  private readonly deviceDownloadSpring = new Spring(0, SPRING_PRESETS.sharedElement);

  private wallpaperConfig: WallpaperConfig = createDefaultWallpaperConfig();
  private wallpaperExportSpec: WallpaperExportSpec = createDefaultExportSpec();
  private wallpaperInspectorTab: WallpaperInspectorTab = 'themes';
  private wallpaperHistory: WallpaperConfig[] = [createDefaultWallpaperConfig()];
  private appliedWallpaper: WallpaperConfig | null = null;
  private wallpaperFocusedField: null | 'seed' | 'width' | 'height' = null;
  private wallpaperEditBuffer = '';
  private wallpaperLastExport = '';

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
  private currentKacaSharpTex: WebGLTexture | null = null;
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
      if (this.reducedMotion || this.isSoftwareGl) {
        this.backdropCraftProgress = 1;
      }
    }

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    this.rawDpr = Math.max(1, host.dpr || 1);
    this.dpr = this.isSoftwareGl ? 1 : Math.min(this.rawDpr, 2.0);
    const atlasDpr = this.isSoftwareGl ? 1.5 : Math.min(this.rawDpr, 2.5);

    this.sdf = new SdfBatchRenderer(gl);
    this.text = new TextEngine(gl, atlasDpr);
    this.backdrop = new ExpressiveBackdropRenderer(gl);
    this.genWallpaper = new GenerativeWallpaperRenderer(gl);
    this.heroDoodle = new HeroTitleDoodleRenderer(gl);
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

    if (host.initialWallpaper) {
      const restored = deserializeWallpaperConfig(host.initialWallpaper);
      if (restored) {
        this.appliedWallpaper = restored;
        this.wallpaperConfig = restored;
        this.wallpaperHistory = [restored];
      }
    }

    this.activeTab = host.initialTab ?? 'home';
    this.backdropTabSpring.snap(getTabIndex(this.activeTab));
    this.layout = computePageLayout(
      host.viewportW,
      host.viewportH,
      this.repos.length,
      this.activeTab,
      false,
      0,
      this.wallpaperConfig.engine,
    );
    this.lastChoreo = computeScrollChoreography(0, this.layout.height, this.layout.bounds);

    this.input = new InputController({
      hitTest: (x, y) => this.hitTest(x, y),
      onWheel: (dy) => {
        if (this.isAnyModalOpen()) return;
        this.skipBootIfRunning();
        this.scroll.addWheelDelta(dy);
      },
      onTouchScrollStart: () => {
        if (this.isAnyModalOpen()) return;
        this.skipBootIfRunning();
        this.scroll.beginTouchDrag();
      },
      onTouchScrollMove: (dy) => {
        if (this.isAnyModalOpen()) return;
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
      onWallpaperSliderDrag: (sliderIndex, norm01) => {
        this.commitWallpaperInput();
        this.updateWallpaperSlider(sliderIndex, norm01);
      },
      onKeyDown: (key, shiftKey) => this.handleKeyDown(key, shiftKey),
      onCursorChange: (cursor) => this.applySemanticCursor(cursor),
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
    if (this.isSoftwareGl) {
      this.navSpringInit = false;
    }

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
      this.wallpaperConfig.engine,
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

  private applySemanticCursor(cursor: string): void {
    this.opticalCursor.setCursorKind(cursor);
    this.host.onCursor(cursor);
  }

  public onPointerDown(pointerId: number, x: number, y: number, pointerType: string): void {
    this.opticalCursor.onPointerDown(x, y, pointerType);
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

  public onPointerMove(pointerId: number, x: number, y: number, pointerType = 'mouse'): void {
    this.opticalCursor.onPointerMove(x, y, pointerType);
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
      this.applySemanticCursor(res.cursor);
      this.wake(0.8);
      return;
    }
    this.input.handlePointerMove(pointerId, x, y);
    this.wake(0.6);
  }

  public onPointerUp(pointerId: number, x: number, y: number): void {
    this.opticalCursor.onPointerUp();
    if (this.sandbox.open) {
      if (this.sandboxOverlay.handlePointerUp()) {
        this.wake(1.0);
      }
      return;
    }
    this.input.handlePointerUp(pointerId, x, y);
  }

  public onPointerLeave(): void {
    this.opticalCursor.onPointerLeave();
    this.parallax.targetX = 0;
    this.parallax.targetY = 0;
    this.parallax.targetPointerAlpha = 0;
    if (this.sandbox.open) {
      this.sandboxOverlay.handlePointerUp();
      this.applySemanticCursor('default');
      this.wake(0.6);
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
    this.modalSourceShaderRect = null;
    this.modalSpring.snap(0);
    this.deviceDownloadState = closeDeviceDownload(this.deviceDownloadState);
    this.deviceDownloadSourceRect = null;
    this.deviceDownloadSpring.snap(0);
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
    }
    if (this.sandbox.open) {
      this.sandbox.open = false;
    }
    this.activeTab = tab;
    this.featureSearchFocused = false;
    this.wallpaperFocusedField = null;
    this.tabRevealProgress = this.reducedMotion || this.isSoftwareGl ? 1 : 0;
    if (this.isSoftwareGl) {
      this.backdropTabSpring.snap(getTabIndex(tab));
    } else {
      this.backdropTabSpring.setTarget(getTabIndex(tab));
    }
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    if (notifyHost) {
      this.host.onRouteChange?.(tab);
    }
    this.syncDataAttributes();
    this.wake(1.2);
  }

  private pushWallpaperHistory(cfg: WallpaperConfig): void {
    const code = encodeSeedCode(cfg.engine, cfg.seed, cfg.variant);
    const next = [
      cfg,
      ...this.wallpaperHistory.filter((item) => encodeSeedCode(item.engine, item.seed, item.variant) !== code),
    ].slice(0, 6);
    this.wallpaperHistory = next;
  }

  private updateWallpaperSlider(sliderIndex: number, norm01: number): void {
    const spec = WALLPAPER_SLIDERS[sliderIndex];
    if (!spec) return;
    const t = clamp(norm01, 0, 1);
    const v = spec.min + t * (spec.max - spec.min);
    this.wallpaperConfig = {
      ...this.wallpaperConfig,
      [spec.id]: v,
    };
    this.syncDataAttributes();
    this.wake(0.8);
  }

  private commitWallpaperInput(): void {
    if (!this.wallpaperFocusedField) return;
    const field = this.wallpaperFocusedField;
    const raw = this.wallpaperEditBuffer.trim();
    this.wallpaperFocusedField = null;
    this.wallpaperEditBuffer = '';
    if (!raw) {
      this.syncDataAttributes();
      return;
    }
    if (field === 'seed') {
      const parsed = decodeSeedCode(raw, this.wallpaperConfig.engine, this.wallpaperConfig.variant);
      if (!parsed) {
        this.showToast(`Invalid seed code "${raw}"`);
        this.syncDataAttributes();
        return;
      }
      const engineChanged = parsed.engine !== this.wallpaperConfig.engine;
      this.wallpaperConfig = {
        ...this.wallpaperConfig,
        engine: parsed.engine,
        variant: parsed.variant,
        seed: parsed.seed,
      };
      if (engineChanged) {
        this.recomputeLayout();
      }
      this.pushWallpaperHistory(this.wallpaperConfig);
      this.showToast(`Loaded seed ${encodeSeedCode(parsed.engine, parsed.seed, parsed.variant)}`);
    } else if (field === 'width') {
      const n = Number.parseInt(raw, 10);
      if (Number.isFinite(n) && n > 0) {
        const clamped = clampExportDimensions(n, this.wallpaperExportSpec.height);
        this.wallpaperExportSpec = {
          ...this.wallpaperExportSpec,
          presetId: 'custom',
          width: clamped.width,
          height: clamped.height,
        };
      }
    } else if (field === 'height') {
      const n = Number.parseInt(raw, 10);
      if (Number.isFinite(n) && n > 0) {
        const clamped = clampExportDimensions(this.wallpaperExportSpec.width, n);
        this.wallpaperExportSpec = {
          ...this.wallpaperExportSpec,
          presetId: 'custom',
          width: clamped.width,
          height: clamped.height,
        };
      }
    }
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperEngine(engine: WallpaperEngineId): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperConfig.engine === engine) return;
    const themes = getThemesForEngine(engine);
    const next = createConfigFromTheme(themes[0]);
    this.wallpaperConfig = next;
    this.recomputeLayout();
    this.pushWallpaperHistory(next);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperVariant(variant: number): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const theme = getThemeSpec(this.wallpaperConfig.engine, variant);
    const next = createConfigFromTheme(theme);
    this.wallpaperConfig = next;
    this.pushWallpaperHistory(next);
    this.showToast(`Theme: ${theme.label}`);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperPalette(paletteId: WallpaperPaletteId): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    this.wallpaperConfig = { ...this.wallpaperConfig, paletteId };
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperInspectorTab(tab: WallpaperInspectorTab): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperInspectorTab === tab) return;
    this.wallpaperInspectorTab = tab;
    this.rebuildHitTargets();
    this.syncDataAttributes();
    this.wake(0.8);
  }

  public setWallpaperOverlay(mode: WallpaperOverlayMode): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperExportSpec.overlayMode === mode) return;
    this.wallpaperExportSpec = { ...this.wallpaperExportSpec, overlayMode: mode };
    this.syncDataAttributes();
    this.wake(0.8);
  }

  private resetWallpaperTune(): void {
    const theme = getThemeSpec(this.wallpaperConfig.engine, this.wallpaperConfig.variant);
    this.wallpaperConfig = {
      ...this.wallpaperConfig,
      complexity: theme.defaultComplexity,
      refraction: theme.defaultRefraction,
      scale: theme.defaultScale,
      colorShift: 0,
      angle: theme.defaultAngle,
      grain: theme.defaultGrain,
    };
    this.showToast(`Reset ${theme.label} parameters`);
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public randomizeWallpaper(): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const nextSeed = generateRandomSeed24(this.wallpaperConfig.seed);
    const next: WallpaperConfig = {
      ...this.wallpaperConfig,
      seed: nextSeed,
      complexity: 0.28 + ((nextSeed & 0xff) / 255) * 0.62,
      refraction: 0.35 + (((nextSeed >>> 8) & 0xff) / 255) * 0.58,
      scale: 0.25 + (((nextSeed >>> 16) & 0xff) / 255) * 0.50,
      colorShift: ((((nextSeed * 7) & 0xff) / 255) - 0.5) * 0.6,
      angle: (((nextSeed * 13) & 0xff) / 255),
    };
    this.wallpaperConfig = next;
    this.pushWallpaperHistory(next);
    this.showToast(`Generated ${encodeSeedCode(next.engine, next.seed, next.variant)}`);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperSize(width: number, height: number): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const clamped = clampExportDimensions(width, height);
    const matched = WALLPAPER_SIZE_PRESETS.find(
      (s) => s.width === clamped.width && s.height === clamped.height,
    );
    this.wallpaperExportSpec = {
      ...this.wallpaperExportSpec,
      presetId: matched ? matched.id : 'custom',
      width: clamped.width,
      height: clamped.height,
    };
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public applyWallpaperToSite(): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    this.appliedWallpaper = { ...this.wallpaperConfig };
    const serialized = serializeWallpaperConfig(this.appliedWallpaper);
    this.host.onPersistWallpaper?.(serialized);
    this.showToast(
      `Applied ${encodeSeedCode(this.appliedWallpaper.engine, this.appliedWallpaper.seed, this.appliedWallpaper.variant)} to site`,
    );
    this.syncDataAttributes();
    this.wake(1.2);
  }

  public resetSiteWallpaper(): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    this.appliedWallpaper = null;
    this.host.onPersistWallpaper?.('');
    this.showToast('Restored default Yasvara backdrop');
    this.syncDataAttributes();
    this.wake(1.2);
  }

  public downloadWallpaperPng(): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const exp = this.wallpaperExportSpec;
    const renderTime = this.reducedMotion ? 0 : this.elapsedSec;
    const result = this.genWallpaper.renderToPixels(
      exp.width,
      exp.height,
      renderTime,
      this.wallpaperConfig,
      this.palette,
    );
    if (!result) {
      this.showToast('Unable to export PNG');
      this.syncDataAttributes();
      return;
    }
    const filename = buildWallpaperFilename(this.wallpaperConfig, result.width, result.height);
    this.wallpaperLastExport = filename;
    this.host.onDownloadPng?.(filename, result.width, result.height, result.pixels);
    this.showToast(`Exported ${result.width}×${result.height} PNG`);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setGlass(archetype: KacaArchetype | string): void {
    this.skipBootIfRunning();
    const prevIsGlass = this.kacaArchetype > KacaArchetype.StockAosp;
    const next = parseKacaArchetype(archetype, this.kacaArchetype);
    const nextIsGlass = next > KacaArchetype.StockAosp;
    this.kacaArchetype = next;
    if (this.reducedMotion || this.isSoftwareGl) {
      this.backdropGlassSpring.snap(nextIsGlass ? 1 : 0);
      this.backdropCraftProgress = 1;
    } else {
      this.backdropGlassSpring.setTarget(nextIsGlass ? 1 : 0);
      if (prevIsGlass !== nextIsGlass) {
        this.backdropCraftProgress = nextIsGlass ? 0.05 : 0.0;
      } else {
        this.backdropCraftProgress = 0.22;
      }
    }
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
      this.rebuildHitTargets();
    }
    const spec = getKacaArchetypeSpec(next);
    this.showToast(`Kaca · ${spec.label}`);
    this.syncDataAttributes();
    this.wake(this.isSoftwareGl ? 0.25 : 1.6);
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
    this.closeDeviceDownloadModal();
  }

  public openSandbox(app?: SandboxAppId): void {
    this.skipBootIfRunning();
    this.modalCardIndex = null;
    this.modalSourceRect = null;
    this.modalSourceShaderRect = null;
    this.modalSpring.snap(0);
    this.deviceDownloadState = closeDeviceDownload(this.deviceDownloadState);
    this.deviceDownloadSourceRect = null;
    this.deviceDownloadSpring.snap(0);
    this.sandbox.open = true;
    if (app) {
      selectSandboxApp(this.sandbox, app);
    } else if (!this.sandbox.activeAppId && this.sandbox.bundle.apps.length > 0) {
      selectSandboxApp(this.sandbox, this.sandbox.bundle.apps[0].appId);
    }
    this.sandbox.seed = this.palette.seed;
    this.sandbox.mode = this.palette.mode;
    this.applySemanticCursor('default');
    this.wake(1.2);
  }

  public closeSandbox(): void {
    if (!this.sandbox.open) return;
    this.sandbox.open = false;
    this.sandboxOverlay.handlePointerUp();
    this.applySemanticCursor('default');
    this.wake(0.8);
  }

  private isAnyModalOpen(): boolean {
    return this.modalCardIndex !== null || this.deviceDownloadState.open;
  }

  private rebuildHitTargets(): void {
    this.hitTargets = buildHitTargets(
      this.layout,
      this.repos,
      this.modalCardIndex !== null,
      this.glassMenuOpen,
      this.deviceDownloadState.open,
      this.deviceDownloadState.activeTab,
      this.wallpaperInspectorTab,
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
          const fallback = FALLBACK_DEVICES[0];
          this.devices = json.devices.map((d) => ({
            ...fallback,
            ...d,
            zipArtifact: d.zipArtifact ?? fallback.zipArtifact,
            partitionImages:
              Array.isArray(d.partitionImages) && d.partitionImages.length > 0
                ? d.partitionImages
                : fallback.partitionImages,
          }));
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
    this.toastTimer = this.isSoftwareGl ? 0.2 : 2.6;
    this.toastSpring.setTarget(1);
    this.wake(this.isSoftwareGl ? 0.35 : 2.8);
  }

  private switchTheme(nextSeed: SeedId, nextMode: ThemeMode, originX: number, originY: number): void {
    if (nextSeed === this.palette.seed && nextMode === this.palette.mode) return;
    const seedChanged = nextSeed !== this.palette.seed;
    this.sandbox.seed = nextSeed;
    this.sandbox.mode = nextMode;
    if (seedChanged && !this.reducedMotion) {
      // Trigger live sculptural re-formation when switching between the 4 Nusantara architectures
      this.backdropCraftProgress = 0.14;
    }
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
        this.reducedMotion || this.isSoftwareGl,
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
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
    }
    const hover = this.getHoverSpring(`bento-${BENTO_SUBSYSTEMS[index]?.id ?? ''}`).value;
    const screenY = card.rect.y - this.scroll.renderY - hover * 3;
    const shaderScreenY = card.shaderRect.y - this.scroll.renderY - hover * 3;
    this.modalCardIndex = index;
    this.modalSourceRect = { x: card.rect.x, y: screenY, w: card.rect.w, h: card.rect.h };
    this.modalSourceShaderRect = {
      x: card.shaderRect.x,
      y: shaderScreenY,
      w: card.shaderRect.w,
      h: card.shaderRect.h,
    };
    this.modalSpring.snap(0);
    this.modalSpring.setTarget(1);
    this.modalShaderPulse = 1;
    this.rebuildHitTargets();
    this.syncDataAttributes();
    this.wake(1.5);
  }

  private closeBentoModal(): void {
    if (this.modalCardIndex === null) return;
    this.modalSpring.setTarget(0);
    this.wake(1.3);
  }

  private openDeviceDownloadModal(deviceIndex = 0, _sourceRect?: Rect): void {
    const dev = this.devices[deviceIndex] ?? this.devices[0];
    if (!dev) return;
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
    }
    // Always morph from the full POCO F7 device card so the entire card flies smoothly to center
    const card = this.layout.releases.deviceCard;
    const screenY = card.y - this.scroll.renderY;
    this.deviceDownloadState = openDeviceDownload(this.deviceDownloadState, deviceIndex, dev.partitionImages);
    this.deviceDownloadSourceRect = { x: card.x, y: screenY, w: card.w, h: card.h };
    this.deviceDownloadSpring.snap(0);
    this.deviceDownloadSpring.setTarget(1);
    this.rebuildHitTargets();
    this.syncDataAttributes();
    this.wake(1.5);
  }

  private closeDeviceDownloadModal(): void {
    if (!this.deviceDownloadState.open) return;
    this.deviceDownloadSpring.setTarget(0);
    this.wake(1.2);
  }

  private hitTest(x: number, y: number): HitTarget | null {
    return hitTestLayout(
      x,
      y,
      this.scroll.renderY,
      this.layout,
      this.hitTargets,
      this.isAnyModalOpen(),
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
      case 'hero-title': {
        const b = this.lastHeroDoodleBounds;
        const normX = b ? (cx - b.x) / Math.max(1, b.w) : 0.5;
        const normY = b ? (cy - b.y) / Math.max(1, b.h) : 0.5;
        this.heroDoodleState = triggerHeroDoodleMorph(this.heroDoodleState, normX, normY);
        this.heroDoodleMorphSpring.setTarget(this.heroDoodleMorphSpring.target + 1);
        this.heroTitleBounceSpring.velocity = 9.2;
        this.syncDataAttributes();
        this.wake(1.8);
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
      case 'aosp-widget-rust': {
        this.aospWidgetState = toggleRustWidget(this.aospWidgetState);
        this.rustWidgetSpring.setTarget(this.aospWidgetState.rustActive ? 1 : 0);
        this.syncDataAttributes();
        this.wake(0.9);
        break;
      }
      case 'aosp-widget-framefx': {
        this.aospWidgetState = toggleFramefxWidget(this.aospWidgetState);
        this.framefxWidgetSpring.setTarget(this.aospWidgetState.framefxActive ? 1 : 0);
        this.syncDataAttributes();
        this.wake(0.9);
        break;
      }
      case 'aosp-widget-qssi':
        this.setTab('features', true);
        break;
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
        this.host.onOpenUrl('https://github.com/Yasvara/android/tree/yasvara-17.0');
        break;
      }
      case 'release-copy-sha': {
        const dev = this.devices[0];
        this.host.onCopyText(dev.sha256);
        this.showToast('Copied repo init command');
        break;
      }
      case 'device-modal-open': {
        this.openDeviceDownloadModal(target.index ?? 0, target.rect);
        break;
      }
      case 'device-modal-close':
      case 'device-modal-backdrop':
        this.closeDeviceDownloadModal();
        break;
      case 'device-modal-tab': {
        const nextTab = target.index === 1 ? 'images' : 'zip';
        if (this.deviceDownloadState.activeTab !== nextTab) {
          this.deviceDownloadState = setDeviceDownloadTab(this.deviceDownloadState, nextTab);
          this.rebuildHitTargets();
          this.syncDataAttributes();
          this.wake(0.8);
        }
        break;
      }
      case 'device-zip-download': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        this.showToast(`Downloading ${dev.zipArtifact.filename} (${dev.zipArtifact.sizeLabel})`);
        this.host.onOpenUrl(dev.zipArtifact.downloadUrl);
        break;
      }
      case 'device-zip-copy-sha': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        this.host.onCopyText(dev.zipArtifact.sha256);
        this.showToast('Copied ZIP SHA-256 checksum');
        break;
      }
      case 'device-zip-copy-sideload': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        this.host.onCopyText(dev.zipArtifact.sideloadCmd);
        this.showToast('Copied adb sideload command');
        break;
      }
      case 'device-img-preset': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        const preset = IMAGE_PRESET_SPECS[target.index ?? 0];
        if (preset) {
          this.deviceDownloadState = applyImagePreset(
            this.deviceDownloadState,
            preset.id,
            dev.partitionImages,
          );
          this.syncDataAttributes();
          this.wake(0.6);
        }
        break;
      }
      case 'device-img-toggle': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        const img = dev.partitionImages[target.index ?? -1];
        if (img) {
          this.deviceDownloadState = togglePartitionImage(this.deviceDownloadState, img.id);
          this.syncDataAttributes();
          this.wake(0.6);
        }
        break;
      }
      case 'device-img-copy-cmd': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        const summary = computeSelectedImagesSummary(
          this.deviceDownloadState.selectedImageIds,
          dev.partitionImages,
        );
        if (summary.count === 0) {
          this.showToast('Select at least 1 partition image first');
        } else {
          this.host.onCopyText(summary.fastbootScript);
          this.showToast(`Copied fastboot command for ${summary.count} image${summary.count > 1 ? 's' : ''}`);
        }
        break;
      }
      case 'device-img-download': {
        const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
        const summary = computeSelectedImagesSummary(
          this.deviceDownloadState.selectedImageIds,
          dev.partitionImages,
        );
        if (summary.count === 0) {
          this.showToast('Select at least 1 partition image to download');
        } else {
          const preview =
            summary.filenames.length <= 3
              ? summary.filenames.join(', ')
              : `${summary.filenames.slice(0, 2).join(', ')} +${summary.filenames.length - 2} more`;
          this.showToast(`Downloading ${summary.count} image${summary.count > 1 ? 's' : ''}: ${preview}`);
          this.host.onOpenUrl(summary.count === 1 && summary.primaryUrl ? summary.primaryUrl : dev.downloadUrl);
        }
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
      case 'wp-engine':
        if (target.index !== undefined) {
          const spec = WALLPAPER_ENGINES[target.index];
          if (spec) this.setWallpaperEngine(spec.id);
        }
        break;
      case 'wp-inspector-tab':
        if (target.index !== undefined) {
          const tabSpec = WALLPAPER_INSPECTOR_TABS[target.index];
          if (tabSpec) this.setWallpaperInspectorTab(tabSpec.id);
        }
        break;
      case 'wp-seed-input':
        this.commitWallpaperInput();
        this.wallpaperFocusedField = 'seed';
        this.wallpaperEditBuffer = encodeSeedCode(
          this.wallpaperConfig.engine,
          this.wallpaperConfig.seed,
          this.wallpaperConfig.variant,
        );
        this.syncDataAttributes();
        this.wake(0.8);
        break;
      case 'wp-seed-copy': {
        this.commitWallpaperInput();
        const code = encodeSeedCode(
          this.wallpaperConfig.engine,
          this.wallpaperConfig.seed,
          this.wallpaperConfig.variant,
        );
        this.host.onCopyText(code);
        this.showToast(`Copied seed ${code}`);
        this.syncDataAttributes();
        this.wake(0.8);
        break;
      }
      case 'wp-randomize':
        this.randomizeWallpaper();
        break;
      case 'wp-history':
        if (target.index !== undefined) {
          this.commitWallpaperInput();
          const saved = this.wallpaperHistory[target.index];
          if (saved) {
            const engineChanged = saved.engine !== this.wallpaperConfig.engine;
            this.wallpaperConfig = { ...saved };
            if (engineChanged) this.recomputeLayout();
            this.showToast(`Restored ${encodeSeedCode(saved.engine, saved.seed, saved.variant)}`);
            this.syncDataAttributes();
            this.wake(0.9);
          }
        }
        break;
      case 'wp-theme':
        if (target.index !== undefined) {
          this.setWallpaperVariant(target.index);
        }
        break;
      case 'wp-palette':
        if (target.index !== undefined) {
          const palSpec = WALLPAPER_PALETTES[target.index];
          if (palSpec) this.setWallpaperPalette(palSpec.id);
        }
        break;
      case 'wp-tune-reset':
        this.resetWallpaperTune();
        break;
      case 'wp-size-preset':
        if (target.index !== undefined) {
          const sz = WALLPAPER_SIZE_PRESETS[target.index];
          if (sz) {
            this.commitWallpaperInput();
            this.wallpaperExportSpec = {
              ...this.wallpaperExportSpec,
              presetId: sz.id,
              width: sz.width,
              height: sz.height,
            };
            this.syncDataAttributes();
            this.wake(0.9);
          }
        }
        break;
      case 'wp-width-input':
        this.commitWallpaperInput();
        this.wallpaperFocusedField = 'width';
        this.wallpaperEditBuffer = String(this.wallpaperExportSpec.width);
        this.syncDataAttributes();
        this.wake(0.8);
        break;
      case 'wp-height-input':
        this.commitWallpaperInput();
        this.wallpaperFocusedField = 'height';
        this.wallpaperEditBuffer = String(this.wallpaperExportSpec.height);
        this.syncDataAttributes();
        this.wake(0.8);
        break;
      case 'wp-swap-orient':
        this.commitWallpaperInput();
        this.setWallpaperSize(this.wallpaperExportSpec.height, this.wallpaperExportSpec.width);
        break;
      case 'wp-overlay-mode':
        if (target.index !== undefined) {
          const ov = WALLPAPER_OVERLAY_MODES[target.index];
          if (ov) this.setWallpaperOverlay(ov.id);
        }
        break;
      case 'wp-download-png':
        this.downloadWallpaperPng();
        break;
      case 'wp-apply-site':
        this.applyWallpaperToSite();
        break;
      case 'wp-reset-site':
        this.resetSiteWallpaper();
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
    if (
      target.kind !== 'wp-seed-input' &&
      target.kind !== 'wp-width-input' &&
      target.kind !== 'wp-height-input'
    ) {
      if (this.wallpaperFocusedField !== null) {
        this.commitWallpaperInput();
      }
    }
  }

  private handleKeyDown(key: string, shiftKey: boolean): boolean {
    this.skipBootIfRunning();
    if (key === 'Escape' && this.deviceDownloadState.open) {
      this.closeDeviceDownloadModal();
      return true;
    }
    if (key === 'Escape' && this.modalCardIndex !== null) {
      this.closeBentoModal();
      return true;
    }
    if (this.isAnyModalOpen()) return false;

    if (this.activeTab === 'wallpapers' && this.wallpaperFocusedField !== null) {
      if (key === 'Escape') {
        this.wallpaperFocusedField = null;
        this.wallpaperEditBuffer = '';
        this.syncDataAttributes();
        return true;
      }
      if (key === 'Enter') {
        this.commitWallpaperInput();
        return true;
      }
      if (key === 'Backspace') {
        this.wallpaperEditBuffer = this.wallpaperEditBuffer.slice(0, -1);
        this.wake(0.6);
        return true;
      }
      if (key.length === 1) {
        if (this.wallpaperFocusedField === 'seed') {
          if (this.wallpaperEditBuffer.length < 24 && /^[a-zA-Z0-9_-]$/.test(key)) {
            this.wallpaperEditBuffer += key.toUpperCase();
            this.wake(0.6);
          }
        } else if (this.wallpaperEditBuffer.length < 4 && /^[0-9]$/.test(key)) {
          this.wallpaperEditBuffer += key;
          this.wake(0.6);
        }
        return true;
      }
      return false;
    }

    if (this.activeTab === 'wallpapers' && (key === 'r' || key === 'R')) {
      this.randomizeWallpaper();
      return true;
    }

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
    const effectiveCooldown = this.isSoftwareGl ? Math.min(cooldownSec, 0.08) : cooldownSec;
    this.idleCooldown = Math.max(this.idleCooldown, effectiveCooldown);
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
    const snapFast = this.reducedMotion || this.isSoftwareGl;

    if (this.bootProgress < 1) {
      this.bootProgress = snapFast ? 1 : Math.min(1, this.bootProgress + dt / 1.35);
      active = true;
    }

    if (this.sandbox.open) {
      if (this.sandboxOverlay.step(dt, this.sandbox)) {
        active = true;
      }
    } else if (this.scroll.step(dt, snapFast)) {
      active = true;
      this.input.refreshHover();
    }

    if (this.input.stepRipple(dt)) active = true;
    if (this.wave.step(dt)) active = true;
    if (this.modeIconSpring.step(dt, snapFast)) active = true;
    if (this.brandBounceSpring.step(dt, snapFast)) active = true;
    if (this.heroTitleBounceSpring.step(dt, snapFast)) active = true;
    if (this.heroDoodleMorphSpring.step(dt, snapFast)) active = true;
    if (this.glassMenuSpring.step(dt, snapFast)) active = true;
    if (this.activeTab === 'home' && !this.sandbox.open) {
      const hHover = this.getHoverSpring('hero-title').value;
      const b = this.lastHeroDoodleBounds;
      const cursorPxX = this.pointerNormX * this.viewportW;
      const cursorPxY = this.pointerNormY * this.viewportH;
      const targetCx = b ? clamp((cursorPxX - (b.x + b.w * 0.5)) / Math.max(120, b.w * 0.7), -1, 1) : 0;
      const targetCy = b ? clamp((cursorPxY - (b.y + b.h * 0.5)) / Math.max(90, b.h * 1.1), -1, 1) : 0;
      const doodleActive = stepHeroDoodleState(
        this.heroDoodleState,
        dt,
        hHover,
        this.parallax.pointerAlpha > 0.05 ? targetCx : 0,
        this.parallax.pointerAlpha > 0.05 ? targetCy : 0,
        snapFast,
      );
      if (
        doodleActive &&
        (!this.isSoftwareGl || hHover > 0.02 || this.heroDoodleState.pulseAge < 1.45)
      ) {
        active = true;
      }
    }
    if (stepParallaxState(this.parallax, dt, snapFast)) active = true;
    if (this.opticalCursor.step(dt, snapFast)) active = true;
    if (this.tabRevealProgress < 1) {
      this.tabRevealProgress = snapFast ? 1 : Math.min(1, this.tabRevealProgress + dt * 2.4);
      active = true;
    }
    if (this.phoneYawOffset.step(dt, snapFast)) active = true;
    if (this.phonePitchOffset.step(dt, snapFast)) active = true;
    if (this.backdropTabSpring.step(dt, snapFast)) active = true;
    if (this.backdropGlassSpring.step(dt, snapFast)) active = true;
    if (this.bootProgress >= 0.92 && this.backdropCraftProgress < 1) {
      this.backdropCraftProgress = snapFast
        ? 1
        : Math.min(1, this.backdropCraftProgress + dt * 0.85);
      active = true;
    }
    if (this.rustWidgetSpring.step(dt, snapFast)) active = true;
    if (this.framefxWidgetSpring.step(dt, snapFast)) active = true;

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
      if (this.navLeadX.step(dt, snapFast)) active = true;
      if (this.navTrailX.step(dt, snapFast)) active = true;
      if (this.navPillW.step(dt, snapFast)) active = true;
    }

    const hoveredId = this.input.hoveredTarget?.id ?? '';
    for (const [id, spring] of this.hoverSprings) {
      spring.setTarget(id === hoveredId ? 1 : 0);
      if (spring.step(dt, snapFast)) active = true;
    }
    if (hoveredId && !this.hoverSprings.has(hoveredId)) {
      const s = this.getHoverSpring(hoveredId);
      s.setTarget(1);
      s.step(dt, snapFast);
      active = true;
    }

    const activeArchMedia: FramefxMediaId | null =
      this.lastArchVisible && choreo.archChapterIndex === 1 ? 'luwes' : null;
    if (!snapFast && this.framefxMedia.step(dt, activeArchMedia)) {
      active = true;
    }

    if (this.archImpulseAge < 2.2) {
      this.archImpulseAge = snapFast ? 2.2 : this.archImpulseAge + dt;
      active = true;
    }

    if (this.deviceDownloadState.open) {
      if (this.deviceDownloadSpring.step(dt, snapFast)) {
        active = true;
      } else if (this.deviceDownloadSpring.target === 0 && this.deviceDownloadSpring.value < 0.01) {
        this.deviceDownloadState = closeDeviceDownload(this.deviceDownloadState);
        this.deviceDownloadSourceRect = null;
        this.rebuildHitTargets();
        this.syncDataAttributes();
      }
    }

    if (this.modalCardIndex !== null) {
      if (this.modalSpring.step(dt, snapFast)) {
        active = true;
      } else if (this.modalSpring.target === 0 && this.modalSpring.value < 0.01) {
        this.modalCardIndex = null;
        this.modalSourceRect = null;
        this.modalSourceShaderRect = null;
        this.rebuildHitTargets();
        this.syncDataAttributes();
      }
      if (this.modalShaderPulse > 0.01) {
        this.modalShaderPulse = snapFast ? 0 : Math.max(0, this.modalShaderPulse - dt * 1.4);
        active = true;
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= snapFast ? Math.max(dt, 0.25) : dt;
      if (this.toastTimer <= 0) {
        this.toastSpring.setTarget(0);
      }
      active = true;
    }
    if (this.toastSpring.step(dt, snapFast)) active = true;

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

      const sbCursor = this.opticalCursor.getSnapshot();
      if (sbCursor.active && sbCursor.alpha > 0.004) {
        this.sdf.begin();
        this.sdf.pushOpticalCursor(sbCursor, p.mode === 'dark', false, p.primary);
        drawCalls += this.sdf.flush(w, h, this.elapsedSec);
      }

      this.activeShadersCount = 1;
      return drawCalls;
    }

    // Dynamic 3-Plane WallpaperParallax Material 3 Expressive Backdrop + Cached Kaca Dual-Kawase R8 Blur Pyramid
    const kacaUniforms = solveKacaUniforms(this.kacaArchetype, p);
    const backdropTime = this.reducedMotion ? 0 : this.elapsedSec;
    const glassMixVal = clamp(this.backdropGlassSpring.value, 0, 1);
    const craftVal = this.reducedMotion ? 1.0 : this.backdropCraftProgress;
    const appliedWpKey = this.appliedWallpaper ? serializeWallpaperConfig(this.appliedWallpaper) : 'default';
    // Quantize slow background drift to ~24Hz while reacting instantly to scroll, parallax, tab, and theme changes
    // (cuts full-screen raymarch + Dual-Kawase blur passes by 5x on 120Hz displays during cursor hovering!)
    const backdropCacheKey = `${this.pixelW}x${this.pixelH}|${p.seed}|${p.mode}|${appliedWpKey}|${Math.round(kacaUniforms.blurRadiusPx)}|${Math.round(this.scroll.y * 2)}|${Math.round(this.parallax.x * 250)}|${Math.round(this.parallax.y * 250)}|${Math.round(this.backdropTabSpring.value * 400)}|${Math.round(glassMixVal * 250)}|${Math.round(craftVal * 250)}|${Math.floor(backdropTime * 24)}`;

    const { sharpTex, blurTex } = this.kacaPipeline.captureAndBlur(
      this.pixelW,
      this.pixelH,
      kacaUniforms.blurRadiusPx,
      () => {
        if (this.appliedWallpaper) {
          drawCalls += this.genWallpaper.renderFullscreen(
            this.pixelW,
            this.pixelH,
            backdropTime,
            this.parallax.x,
            this.parallax.y,
            this.appliedWallpaper,
            p,
            this.isSoftwareGl,
          );
        } else {
          drawCalls += this.backdrop.render(
            w,
            h,
            backdropTime,
            this.scroll.y,
            this.parallax.x,
            this.parallax.y,
            this.backdropTabSpring.value,
            p,
            glassMixVal,
            craftVal,
            this.isSoftwareGl,
          );
        }
      },
      currentFbo,
      this.isSoftwareGl,
      backdropCacheKey,
    );
    this.currentKacaSharpTex = sharpTex;
    this.currentKacaBlurTex = blurTex;
    this.setStackedAdaptiveInk(false, kacaUniforms);
    const cursorSnap = this.opticalCursor.getSnapshot();
    this.sdf.setOpticalCursor(
      cursorSnap.radius,
      cursorSnap.press,
      cursorSnap.modeCode,
      cursorSnap.active,
    );
    this.sdf.setKacaBackdrop(
      sharpTex,
      blurTex,
      kacaUniforms,
      this.parallax.x,
      this.parallax.y,
      cursorSnap.active ? cursorSnap.lensX : this.parallax.pointerPxX,
      cursorSnap.active ? cursorSnap.lensY : this.parallax.pointerPxY,
      cursorSnap.active ? cursorSnap.alpha : this.parallax.pointerAlpha,
    );
    activeShaders += kacaUniforms.blurRadiusPx > 0 ? 2 : 1;

    this.sdf.begin();
    this.text.begin();

    const tab = this.activeTab;

    // ---- EDITORIAL PAGE HEADER FOR FEATURES / DEVICES / WALLPAPERS / TEAM TABS ----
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
          wallpapers: {
            title: 'Wallpapers',
            subtitle: 'Procedural WebGL2 studio — deterministic seeds, custom device ratios, lossless PNG export.',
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
          Math.min(760, this.layout.contentW),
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
              ? p.primary
              : cHover > 0.2
                ? p.surfaceContainerHigh
                : p.mode === 'light'
                  ? withAlpha(p.surfaceContainerLowest, 0.9)
                  : p.surfaceContainer,
            selected ? undefined : withAlpha(p.outlineVariant, 0.65),
            selected ? 0 : 1,
            selected ? 0 : 0.94,
            selected ? 0.96 : undefined,
          );
          this.text.drawText(
            chip.label,
            chip.rect.x + chip.rect.w * 0.5,
            cy + Math.round((chip.rect.h - 13) * 0.5),
            { family: 'sans', weight: selected ? 600 : 500, size: 13 },
            selected ? p.onPrimary : p.onSurfaceVariant,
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
              glass: hover > 0.2 ? 0 : 0.72,
              thickGlass: hover > 0.2 ? 0.92 : undefined,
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

      // Material 3 Expressive Kinetic Title Doodle (6 pure-SDF sculpted layers framed cleanly behind Yasvara AOSP!)
      const headStyle: TextStyle = {
        family: 'sans',
        weight: 700,
        size: bp === 'desktop' ? 68 : bp === 'tablet' ? 52 : 40,
        letterSpacing: bp === 'desktop' ? -2.2 : -1.4,
      };
      const headY = bp === 'mobile' ? hy : hy + 18;
      const subY = bp === 'desktop' ? hy + 106 : bp === 'tablet' ? hy + 88 : hy + 56;
      const wordmarkWidth =
        headStyle.size * 0.78 * 0.85 - headStyle.size * 0.088 + this.text.measureWidth('asvara AOSP', headStyle);
      const doodleBounds = computeHeroDoodleBounds(hx, headY, headStyle.size, wordmarkWidth, subY);
      this.lastHeroDoodleBounds = doodleBounds;

      const heroTitleHover = this.getHoverSpring('hero-title').value;
      const heroTitleBounce = clamp(this.heroTitleBounceSpring.value, -0.3, 1.35);
      drawCalls += this.heroDoodle.render(
        doodleBounds,
        headStyle.size,
        w,
        h,
        this.heroDoodleState.spinAngle,
        this.heroDoodleState.wavePhase,
        this.heroDoodleMorphSpring.value,
        heroTitleHover,
        this.heroDoodleState.pulseAge,
        this.heroDoodleState.pulseOriginX,
        this.heroDoodleState.pulseOriginY,
        this.heroDoodleState.cursorNormX,
        this.heroDoodleState.cursorNormY,
        p,
      );
      activeShaders++;

      this.drawYasvaraWordmark(
        hx,
        headY,
        headStyle,
        'asvara AOSP',
        p.primary,
        p.onSurface,
        undefined,
        1 + heroTitleHover * 0.08 + heroTitleBounce * 0.18,
        -heroTitleHover * 1.4 - heroTitleBounce * 4.2,
        heroTitleHover * 2.0 + Math.max(0, heroTitleBounce) * 2.4,
      );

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
        0,
        1.0,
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

      // Cohesive AOSP Android 17 Quick Settings + System Status Widget Cluster (matches Kaca Glass M3 system)
      const aw = this.layout.hero.aospWidgets;
      if (aw) {
        const copy = getAospWidgetCopy(this.aospWidgetState);
        const isTablet = bp === 'tablet';
        const wellSize = isTablet ? 32 : 36;
        const rustActiveVal = clamp(this.rustWidgetSpring.value, 0, 1);
        const framefxActiveVal = clamp(this.framefxWidgetSpring.value, 0, 1);
        const rustHover = this.getHoverSpring('aosp-widget-rust').value;
        const framefxHover = this.getHoverSpring('aosp-widget-framefx').value;
        const qssiHover = this.getHoverSpring('aosp-widget-qssi').value;
        const rustAngle =
          this.reducedMotion || !this.aospWidgetState.rustActive ? 0.35 : this.elapsedSec * 0.72;

        // Row 1: Two Interactive Android 17 Morphing Quick Settings Tiles (Pill ON <-> Squircle OFF)
        const qsTiles = [
          {
            id: 'aosp-widget-rust',
            rect: aw.rustTile,
            activeVal: rustActiveVal,
            hover: rustHover,
            icon: SdfIconId.RustGear,
            iconSize: isTablet ? 18 : 20,
            iconParam: rustAngle,
            title: copy.rustTitle,
            sub: copy.rustSub,
          },
          {
            id: 'aosp-widget-framefx',
            rect: aw.framefxTile,
            activeVal: framefxActiveVal,
            hover: framefxHover,
            icon: SdfIconId.Vulkan,
            iconSize: isTablet ? 16 : 18,
            iconParam: 0,
            title: copy.framefxTitle,
            sub: copy.framefxSub,
          },
        ] as const;

        for (let i = 0; i < qsTiles.length; i++) {
          const tile = qsTiles[i];
          const tr = tile.rect;
          const ty = tr.y + heroOffsetY;
          const isOn = tile.activeVal > 0.5;
          const tileRadius = computeQsTileCornerRadius(tr.h, tile.activeVal, tile.hover);
          const tileFill = isOn
            ? tile.hover > 0.2
              ? p.secondaryContainer
              : p.primaryContainer
            : tile.hover > 0.2
              ? p.surfaceContainerHighest
              : p.surfaceContainerHigh;
          const tileStroke = isOn
            ? withAlpha(p.primary, 0.26)
            : withAlpha(p.outlineVariant, 0.45);

          this.pushInteractivePill(
            tile.id,
            tr.x,
            ty,
            tr.w,
            tr.h,
            tileRadius,
            tileFill,
            tileStroke,
            1,
            isOn ? 0.76 : 0.94,
          );

          const wx = tr.x + (isTablet ? 11 : 13);
          const wy = ty + Math.round((tr.h - wellSize) * 0.5);
          this.sdf.push({
            x: wx,
            y: wy,
            w: wellSize,
            h: wellSize,
            radius: lerp(11, wellSize * 0.5, tile.activeVal),
            fill: isOn ? p.primary : p.surfaceContainerHighest,
            glass: isOn ? 0 : 0.64,
            thickGlass: isOn ? 0.94 : undefined,
          });
          this.sdf.pushIcon(
            tile.icon,
            wx + wellSize * 0.5,
            wy + wellSize * 0.5,
            tile.iconSize,
            isOn ? p.onPrimary : p.onSurfaceVariant,
            tile.iconParam,
          );

          const tx = wx + wellSize + 10;
          const tw = Math.max(60, tr.x + tr.w - tx - 14);
          this.text.drawText(
            tile.title,
            tx,
            ty + (isTablet ? 13 : 15),
            { family: 'sans', weight: 700, size: isTablet ? 12.5 : 13.5 },
            isOn ? p.onPrimaryContainer : p.onSurface,
            'left',
            tw,
          );
          this.text.drawText(
            tile.sub,
            tx,
            ty + (isTablet ? 33 : 36),
            { family: 'sans', weight: 500, size: isTablet ? 10.5 : 11.5 },
            isOn ? withAlpha(p.onPrimaryContainer, 0.80) : p.onSurfaceVariant,
            'left',
            tw,
          );
        }

        // Row 2: Full-width Android 17 AOSP "At a Glance" System Info Widget (QSSI 17.0)
        const qw = aw.qssiWidget;
        const qy = qw.y + heroOffsetY;
        const qRadius = lerp(24, 28, qssiHover);
        this.pushInteractivePill(
          'aosp-widget-qssi',
          qw.x,
          qy,
          qw.w,
          qw.h,
          qRadius,
          qssiHover > 0.2 ? p.primaryContainer : p.surfaceContainerHigh,
          qssiHover > 0.2 ? withAlpha(p.primary, 0.30) : withAlpha(p.outlineVariant, 0.45),
          1,
          qssiHover > 0.2 ? 0.78 : 0.94,
        );

        const badgeSize = isTablet ? 34 : 38;
        const bx = qw.x + 14;
        const by = qy + Math.round((qw.h - badgeSize) * 0.5);
        this.sdf.push({
          x: bx,
          y: by,
          w: badgeSize,
          h: badgeSize,
          shapeType: SdfShapeType.ExpressiveMorph,
          morphFactor: 0.42,
          extra0: this.reducedMotion ? 0 : this.elapsedSec * 0.14,
          fill: qssiHover > 0.2 ? p.primary : p.secondaryContainer,
        });
        this.sdf.pushIcon(
          SdfIconId.Android,
          bx + badgeSize * 0.5,
          by + badgeSize * 0.5,
          isTablet ? 16 : 18,
          qssiHover > 0.2 ? p.onPrimary : p.onSecondaryContainer,
        );

        const chipW = isTablet ? 78 : 88;
        const chipH = 30;
        const chipX = qw.x + qw.w - chipW - 14;
        const chipY = qy + Math.round((qw.h - chipH) * 0.5);
        this.sdf.push({
          x: chipX,
          y: chipY,
          w: chipW,
          h: chipH,
          radius: chipH * 0.5,
          fill: qssiHover > 0.2 ? p.primary : p.surfaceContainerHighest,
          glass: qssiHover > 0.2 ? 0 : 0.72,
          thickGlass: qssiHover > 0.2 ? 0.92 : undefined,
        });
        this.text.drawText(
          copy.qssiChip,
          chipX + 12,
          chipY + 8,
          { family: 'mono', weight: 700, size: isTablet ? 10.5 : 11 },
          qssiHover > 0.2 ? p.onPrimary : p.onSurfaceVariant,
          'left',
        );
        this.sdf.pushIcon(
          SdfIconId.ChevronRight,
          chipX + chipW - 13,
          chipY + chipH * 0.5,
          10,
          qssiHover > 0.2 ? p.onPrimary : p.onSurfaceVariant,
        );

        const qtx = bx + badgeSize + 12;
        const qtw = Math.max(80, chipX - qtx - 10);
        this.text.drawText(
          copy.qssiTitle,
          qtx,
          qy + (isTablet ? 14 : 16),
          { family: 'sans', weight: 700, size: isTablet ? 13 : 14 },
          qssiHover > 0.2 ? p.onPrimaryContainer : p.onSurface,
          'left',
          qtw,
        );
        this.text.drawText(
          copy.qssiSub,
          qtx,
          qy + (isTablet ? 35 : 38),
          { family: 'sans', weight: 400, size: isTablet ? 11 : 12 },
          qssiHover > 0.2 ? withAlpha(p.onPrimaryContainer, 0.82) : p.onSurfaceVariant,
          'left',
          qtw,
        );
      }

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
          thickGlass: 0.94,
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
          glass: pentasHover > 0.2 ? 0 : 0.72,
          thickGlass: pentasHover > 0.2 ? 0.94 : undefined,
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

    // Active modal transition progress (0 = idle, 1 = modal centered):
    // Non-selected background cards & sections radially fly away and fade cleanly out!
    const bentoModalT = this.modalCardIndex !== null ? clamp(this.modalSpring.value, 0, 1) : 0;
    const deviceModalT = this.deviceDownloadState.open ? clamp(this.deviceDownloadSpring.value, 0, 1) : 0;
    const modalFocusT = Math.max(bentoModalT, deviceModalT);

    // ---- FEATURES TAB: framefx VULKAN PIPELINE (Lapis · Luwes · Kelir · Lepas) ----
    const archPinMax = Math.max(0, this.layout.bounds.archEnd - this.layout.bounds.archStart - h);
    const archPinScroll = clamp(sy - this.layout.bounds.archStart, 0, archPinMax);
    const archOffsetY = this.layout.bounds.archStart + archPinScroll - sy - bentoModalT * 140;
    const archVisible =
      tab === 'features' && !filteringFeatures && bentoModalT < 0.65 && archOffsetY > -h * 0.9 && archOffsetY < h * 0.98;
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
    const privOffsetY = this.layout.bounds.privacyStart + privPinScroll - sy - bentoModalT * 140;
    const privVisible =
      tab === 'features' && !filteringFeatures && bentoModalT < 0.65 && privOffsetY > -h * 0.9 && privOffsetY < h * 0.98;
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
    const visibleBentoShaders: { index: number; rect: Rect; alpha: number }[] = [];

    if (bentoVisible) {
      const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
      const hdrFly = computeBackgroundFlyAway(
        { x: this.layout.contentX, y: bentoTopScreen, w: 320, h: 42 },
        w,
        h,
        bentoModalT,
        0.95,
      );
      if (hdrFly.visible) {
        this.text.drawText(
          'Subsystems',
          this.layout.contentX + hdrFly.dx,
          bentoTopScreen + hdrFly.dy,
          titleStyle,
          withAlpha(p.onSurface, hdrFly.alpha),
        );
      }

      for (let i = 0; i < BENTO_SUBSYSTEMS.length; i++) {
        // Hide the clicked source card in its grid slot while it flies to center!
        if (this.modalCardIndex === i && bentoModalT > 0.005) continue;

        const sub = BENTO_SUBSYSTEMS[i];
        const card = this.layout.bento.cards[i];
        const cy = card.rect.y - sy;
        if (cy + card.rect.h < -20 || cy > h + 20) continue;

        const hover = this.getHoverSpring(`bento-${sub.id}`).value;
        const origRect: Rect = {
          x: card.rect.x,
          y: cy - hover * 3,
          w: card.rect.w,
          h: card.rect.h,
        };
        const fly = computeBackgroundFlyAway(origRect, w, h, bentoModalT, 1.08);
        if (!fly.visible) continue;

        const fr = fly.rect;
        const fa = fly.alpha;
        const baseFill = hover > 0.2 ? p.surfaceContainerHigh : p.surfaceContainer;
        this.pushInteractivePill(
          `bento-${sub.id}`,
          fr.x,
          fr.y,
          fr.w,
          fr.h,
          30 * fly.scale,
          withAlpha(baseFill, baseFill[3] * fa),
          withAlpha(p.outlineVariant, 0.5 * fa),
          0,
          0.94 * fa,
        );

        const origShaderRect: Rect = {
          x: card.shaderRect.x,
          y: card.shaderRect.y - sy - hover * 3,
          w: card.shaderRect.w,
          h: card.shaderRect.h,
        };
        const movedShaderRect = transformChildWithFlyAway(origShaderRect, origRect, fly);
        visibleBentoShaders.push({
          index: sub.shaderIndex,
          rect: movedShaderRect,
          alpha: fa,
        });

        const padX = 20 * fly.scale;
        const textTop = movedShaderRect.y + movedShaderRect.h + 14 * fly.scale;
        this.text.drawText(sub.title, fr.x + padX, textTop, FONT_CARD_TITLE, withAlpha(p.onSurface, fa));
        // M3 Expressive Squircle Disclosure Action Button (harmonized crystal glass button)
        const discSize = 32 * fly.scale;
        const discX = fr.x + fr.w - 18 * fly.scale - discSize;
        const discY = textTop - 4 * fly.scale;
        const discFill = hover > 0.2 ? p.primary : p.surfaceContainerHighest;
        this.sdf.push({
          x: discX,
          y: discY,
          w: discSize,
          h: discSize,
          radius: lerp(11, 16, hover) * fly.scale,
          borderWidth: hover > 0.2 ? 0 : 0.8,
          fill: withAlpha(discFill, (hover > 0.2 ? 0.98 : 0.65) * fa),
          stroke: withAlpha(p.outlineVariant, 0.35 * fa),
          glass: hover > 0.2 ? 0 : 0.72 * fa,
          thickGlass: hover > 0.2 ? 0.92 * fa : undefined,
        });
        this.sdf.pushIcon(
          SdfIconId.ChevronRight,
          discX + discSize * 0.5,
          discY + discSize * 0.5,
          12 * fly.scale,
          withAlpha(hover > 0.2 ? p.onPrimary : p.onSurfaceVariant, fa),
        );
        this.text.drawWrappedText(
          sub.shortSpec,
          fr.x + padX,
          textTop + 28 * fly.scale,
          Math.max(80, fr.w - padX * 2),
          FONT_BODY_SM,
          withAlpha(p.onSurfaceVariant, fa),
          1.42,
          2,
        );
      }
    }

    // ---- DEVICES TAB: LEPAS 120 FPS COMPATIBILITY TABLE ----
    const lepasTopScreen = this.layout.lepasGames.headerY - sy;
    const lepasBotScreen = this.layout.lepasGames.endY - sy;
    if (tab === 'devices' && lepasBotScreen > -40 && lepasTopScreen < h + 40) {
      const tr = this.layout.lepasGames.tableRect;
      const hr = this.layout.lepasGames.headerRow;
      const ty = tr.y - sy;
      const hyRow = hr.y - sy;
      const lepasOrigRect: Rect = { x: tr.x, y: ty, w: tr.w, h: tr.h };
      const lepasFly = computeBackgroundFlyAway(lepasOrigRect, w, h, deviceModalT, 1.02);

      if (lepasFly.visible) {
        const la = lepasFly.alpha;
        const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
        this.text.drawText(
          'Lepas 120 FPS Support',
          this.layout.contentX + lepasFly.dx,
          lepasTopScreen + lepasFly.dy,
          titleStyle,
          withAlpha(p.onSurface, la),
        );
        if (bp === 'mobile') {
          this.text.drawText(
            'Structural heap fingerprinting · No per-game offsets',
            this.layout.contentX + lepasFly.dx,
            lepasTopScreen + 32 + lepasFly.dy,
            FONT_MONO_SM,
            withAlpha(p.onSurfaceVariant, la),
            'left',
            this.layout.contentW,
          );
        } else {
          this.text.drawText(
            'Structural heap fingerprinting  ·  No per-game offsets',
            this.layout.contentX + this.layout.contentW + lepasFly.dx,
            lepasTopScreen + 12 + lepasFly.dy,
            FONT_MONO_SM,
            withAlpha(p.onSurfaceVariant, la),
            'right',
          );
        }

        const fTr = lepasFly.rect;
        const fHr = transformChildWithFlyAway({ x: hr.x, y: hyRow, w: hr.w, h: hr.h }, lepasOrigRect, lepasFly);

        // Unified Material 3 Table Surface with Kaca Glass Optics
        this.sdf.push({
          x: fTr.x,
          y: fTr.y,
          w: fTr.w,
          h: fTr.h,
          radius: 24 * lepasFly.scale,
          borderWidth: 1,
          fill: withAlpha(p.surfaceContainerLow, p.surfaceContainerLow[3] * la),
          stroke: withAlpha(p.outlineVariant, 0.55 * la),
          glass: 1.0 * la,
        });

        // Tonal Table Header Row
        this.sdf.push({
          x: fHr.x,
          y: fHr.y,
          w: fHr.w,
          h: fHr.h,
          shapeType: SdfShapeType.PerCornerRect,
          extra0: 24 * lepasFly.scale,
          extra1: 24 * lepasFly.scale,
          extra2: 0,
          extra3: 0,
          fill: withAlpha(p.surfaceContainer, p.surfaceContainer[3] * la),
          glass: 0.55 * la,
        });

        const padX = (bp === 'mobile' ? 16 : 24) * lepasFly.scale;
        const hdrFont: TextStyle = { family: 'sans', weight: 700, size: 12 };
        const hdrTextY = fHr.y + Math.round((fHr.h - 12) * 0.5);
        this.text.drawText('GAME', fHr.x + padX, hdrTextY, hdrFont, withAlpha(p.onSurfaceVariant, la));
        if (bp !== 'mobile') {
          this.text.drawText('ENGINE', fHr.x + Math.round(fHr.w * 0.42), hdrTextY, hdrFont, withAlpha(p.onSurfaceVariant, la));
          this.text.drawText('METHOD', fHr.x + Math.round(fHr.w * 0.64), hdrTextY, hdrFont, withAlpha(p.onSurfaceVariant, la));
        }
        this.text.drawText('CAP', fHr.x + fHr.w - padX, hdrTextY, hdrFont, withAlpha(p.onSurfaceVariant, la), 'right');

        for (let i = 0; i < LEPAS_SUPPORTED_GAMES.length; i++) {
          const game = LEPAS_SUPPORTED_GAMES[i];
          const row = this.layout.lepasGames.rows[i];
          if (!row) continue;
          const ry = row.y - sy;
          if (ry + row.h < -30 || ry > h + 30) continue;

          const fRow = transformChildWithFlyAway({ x: row.x, y: ry, w: row.w, h: row.h }, lepasOrigRect, lepasFly);
          const isUniversal = Boolean(game.universal);
          if (isUniversal) {
            this.sdf.push({
              x: fRow.x + 1,
              y: fRow.y,
              w: fRow.w - 2,
              h: fRow.h,
              fill: withAlpha(p.primaryContainer, 0.48 * la),
            });
          }
          // Crisp inset 1px table row divider (respects curved Liquid Glass bevel rim)
          this.sdf.push({
            x: fRow.x + 18,
            y: fRow.y,
            w: Math.max(0, fRow.w - 36),
            h: 1,
            fill: withAlpha(p.outlineVariant, 0.34 * la),
          });

          if (bp === 'mobile') {
            this.text.drawText(
              game.title,
              fRow.x + padX,
              fRow.y + 11 * lepasFly.scale,
              { family: 'sans', weight: 600, size: 14.5 },
              withAlpha(p.onSurface, la),
              'left',
              Math.max(60, fRow.w - padX * 2 - 68),
            );
            this.text.drawText(
              `${game.engine} · ${game.method}`,
              fRow.x + padX,
              fRow.y + 31 * lepasFly.scale,
              FONT_MONO_SM,
              withAlpha(p.onSurfaceVariant, la),
              'left',
              Math.max(60, fRow.w - padX * 2 - 68),
            );
            this.text.drawText(
              game.fps,
              fRow.x + fRow.w - padX,
              fRow.y + Math.round((fRow.h - 13) * 0.5),
              { family: 'mono', weight: 700, size: 13 },
              withAlpha(p.primary, la),
              'right',
            );
          } else {
            const midY = fRow.y + Math.round((fRow.h - 14) * 0.5);
            this.text.drawText(
              game.title,
              fRow.x + padX,
              midY,
              { family: 'sans', weight: isUniversal ? 700 : 600, size: 15 },
              withAlpha(p.onSurface, la),
              'left',
              Math.round(fRow.w * 0.38),
            );
            this.text.drawText(
              game.engine,
              fRow.x + Math.round(fRow.w * 0.42),
              midY + 1,
              FONT_MONO_SM,
              withAlpha(p.onSurfaceVariant, la),
              'left',
              Math.round(fRow.w * 0.2),
            );
            this.text.drawText(
              game.method,
              fRow.x + Math.round(fRow.w * 0.64),
              midY + 1,
              FONT_BODY_SM,
              withAlpha(p.onSurfaceVariant, la),
              'left',
              Math.round(fRow.w * 0.22),
            );
            this.text.drawText(
              game.fps,
              fRow.x + fRow.w - padX,
              midY + 1,
              { family: 'mono', weight: 700, size: 13.5 },
              withAlpha(p.primary, la),
              'right',
            );
          }
        }
      }
    }

    // ---- FEATURES TAB: RULE 0 & SECURITY (Android 17 M3 Expressive Grouped Cards) ----
    const secTopScreen = this.layout.security.headerY - sy;
    const secBotScreen = this.layout.bounds.securityEnd - sy;
    if (tab === 'features' && !filteringFeatures && secBotScreen > -40 && secTopScreen < h + 40) {
      const secHdrFly = computeBackgroundFlyAway(
        { x: this.layout.contentX, y: secTopScreen, w: 360, h: 42 },
        w,
        h,
        bentoModalT,
        1.0,
      );
      if (secHdrFly.visible) {
        const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
        this.text.drawText(
          'Rule 0 & Security',
          this.layout.contentX + secHdrFly.dx,
          secTopScreen + secHdrFly.dy,
          titleStyle,
          withAlpha(p.onSurface, secHdrFly.alpha),
        );
      }

      const totalRows = SECURITY_ROWS.length;
      if (totalRows > 0) {
        const firstRowRect = this.layout.security.rows[0].rect;
        const lastRowRect = this.layout.security.rows[totalRows - 1].rect;
        const slabScreenRect = {
          x: firstRowRect.x,
          y: firstRowRect.y - sy,
          w: firstRowRect.w,
          h: lastRowRect.y + lastRowRect.h - firstRowRect.y,
        };
        const slabFly = computeBackgroundFlyAway(slabScreenRect, w, h, bentoModalT, 1.05);
        if (slabFly.visible) {
          const sr = slabFly.rect;
          const fa = slabFly.alpha;
          const sc = slabFly.scale;

          // Single cohesive optical borosilicate glass slab (eliminates double-bevel & caustic stacking across row gaps)
          this.sdf.push({
            x: sr.x,
            y: sr.y,
            w: sr.w,
            h: sr.h,
            radius: 26 * sc,
            fill: withAlpha(p.surfaceContainerLow, p.surfaceContainerLow[3] * fa),
            glass: 0.96 * fa,
          });

          const pad = (bp === 'mobile' ? 18 : 24) * sc;
          const grooveInset = (bp === 'mobile' ? 16 : 22) * sc;
          const grooveDark: RGBA =
            p.mode === 'dark' ? [0.02, 0.04, 0.05, 0.44 * fa] : [0.06, 0.14, 0.12, 0.13 * fa];
          const grooveSpec: RGBA =
            p.mode === 'dark' ? [0.86, 0.95, 1.0, 0.15 * fa] : [1.0, 1.0, 1.0, 0.66 * fa];

          for (let i = 0; i < totalRows; i++) {
            const row = SECURITY_ROWS[i];
            const rr = this.layout.security.rows[i];
            const frX = sr.x;
            const frY = sr.y + (rr.rect.y - firstRowRect.y) * sc;
            const frW = sr.w;
            const frH = rr.rect.h * sc;

            // Etched-glass recessed horizontal hairline divider between consecutive rows
            if (i > 0) {
              const prevRect = this.layout.security.rows[i - 1].rect;
              const divY = sr.y + ((prevRect.y + prevRect.h + rr.rect.y) * 0.5 - firstRowRect.y) * sc;
              const divW = Math.max(20, frW - grooveInset * 2);
              this.sdf.push({
                x: frX + grooveInset,
                y: divY - 0.5,
                w: divW,
                h: 1,
                fill: grooveDark,
              });
              this.sdf.push({
                x: frX + grooveInset,
                y: divY + 0.5,
                w: divW,
                h: 1,
                fill: grooveSpec,
              });
            }

            if (frY + frH < -40 || frY > h + 40) continue;

            this.text.drawText(
              row.domain,
              frX + pad,
              frY + 18 * sc,
              { family: 'sans', weight: 600, size: 15.5 },
              withAlpha(p.onSurface, fa),
            );
            this.text.drawText(
              row.enforcement,
              frX + pad,
              frY + 40 * sc,
              FONT_MONO_SM,
              withAlpha(p.primary, fa),
              'left',
              bp === 'mobile' ? Math.max(80, frW - pad * 2) : Math.max(80, rr.leftW * sc - pad * 1.4),
            );

            const detailX = bp === 'mobile' ? frX + pad : frX + rr.leftW * sc + 10;
            const detailY = bp === 'mobile' ? frY + 64 * sc : frY + 20 * sc;
            const detailW = bp === 'mobile' ? Math.max(80, frW - pad * 2) : Math.max(80, frW - rr.leftW * sc - pad - 10);
            this.text.drawWrappedText(row.detail, detailX, detailY, detailW, FONT_BODY_SM, withAlpha(p.onSurfaceVariant, fa), 1.45, 3);
          }
        }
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
      // 1. TOP: Source Manifest Card (flies upward-outward when Device Downloads modal opens)
      const manRev = evaluateStaggerReveal(this.tabRevealProgress, 1);
      const rc = this.layout.releases.releaseCard;
      const rcy = rc.y - sy + manRev.translateY;
      const manOrigRect: Rect = { x: rc.x, y: rcy, w: rc.w, h: rc.h };
      const manFly = computeBackgroundFlyAway(manOrigRect, w, h, deviceModalT, 1.0);

      if (manFly.visible) {
        const ma = manFly.alpha;
        this.text.drawText(
          'Source Manifest',
          this.layout.contentX + manFly.dx,
          relTopScreen + manFly.dy,
          FONT_CARD_TITLE,
          withAlpha(p.onSurface, ma),
        );
        this.text.drawText(
          `${dev.branch} · ${dev.androidVersion}`,
          this.layout.contentX + this.layout.contentW + manFly.dx,
          relTopScreen + 4 + manFly.dy,
          FONT_MONO_SM,
          withAlpha(p.primary, ma),
          'right',
        );

        if (rcy + rc.h > -40 && rcy < h + 40) {
          const fRc = manFly.rect;
          const rcFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.94) : p.surfaceContainer;
          this.sdf.push({
            x: fRc.x,
            y: fRc.y,
            w: fRc.w,
            h: fRc.h,
            radius: 24 * manFly.scale,
            borderWidth: 1.0,
            fill: withAlpha(rcFill, rcFill[3] * ma),
            stroke: withAlpha(p.outlineVariant, 0.55 * ma),
            glass: 1.0 * ma,
          });

          const pad = bp === 'mobile' ? 18 : 26;
          const codeWellY = rcy + 20;
          const codeWellH = bp === 'mobile' ? 68 : 44;
          const fWell = transformChildWithFlyAway(
            { x: rc.x + pad, y: codeWellY, w: rc.w - pad * 2, h: codeWellH },
            manOrigRect,
            manFly,
          );
          const wellFill = p.mode === 'light' ? p.surfaceContainerLow : p.surfaceContainerHigh;
          this.sdf.push({
            x: fWell.x,
            y: fWell.y,
            w: fWell.w,
            h: fWell.h,
            radius: 14 * manFly.scale,
            fill: withAlpha(wellFill, wellFill[3] * ma),
            glass: 0.7 * ma,
          });
          if (bp === 'mobile') {
            this.text.drawWrappedText(
              dev.sha256,
              fWell.x + 14 * manFly.scale,
              fWell.y + 12 * manFly.scale,
              Math.max(80, fWell.w - 28 * manFly.scale),
              FONT_MONO_SM,
              withAlpha(p.onSurface, ma),
              1.45,
              3,
            );
          } else {
            this.text.drawText(
              dev.sha256,
              fWell.x + 16 * manFly.scale,
              fWell.y + 15 * manFly.scale,
              FONT_MONO_SM,
              withAlpha(p.onSurface, ma),
              'left',
              Math.max(80, fWell.w - 32 * manFly.scale),
            );
          }

          const dl = this.layout.releases.downloadBtn;
          const dlHover = this.getHoverSpring('release-download').value;
          const dlOuter = lerp(22, 15, dlHover) * manFly.scale;
          const dlInner = lerp(7, 13, dlHover) * manFly.scale;
          const fDl = transformChildWithFlyAway(
            { x: dl.x, y: dl.y - sy + manRev.translateY, w: dl.w, h: dl.h },
            manOrigRect,
            manFly,
          );
          this.pushInteractiveCorners(
            'release-download',
            fDl.x,
            fDl.y,
            fDl.w,
            fDl.h,
            dlOuter,
            bp === 'mobile' ? dlOuter : dlInner,
            dlInner,
            bp === 'mobile' ? dlInner : dlOuter,
            withAlpha(p.primary, p.primary[3] * ma),
            undefined,
            0,
            0,
            1.0 * ma,
          );
          {
            const dlLabelW = this.text.measureWidth('View Manifest', FONT_BTN);
            const dlStartX = fDl.x + (fDl.w - (16 + 8 + dlLabelW)) * 0.5;
            this.sdf.pushIcon(SdfIconId.GitHub, dlStartX + 8, fDl.y + fDl.h * 0.5, 16 * manFly.scale, withAlpha(p.onPrimary, ma));
            this.text.drawText('View Manifest', dlStartX + 24, fDl.y + (fDl.h - 14) * 0.5, FONT_BTN, withAlpha(p.onPrimary, ma));
          }

          const cp = this.layout.releases.copyShaBtn;
          const cpHover = this.getHoverSpring('release-copy-sha').value;
          const cpOuter = lerp(22, 15, cpHover) * manFly.scale;
          const cpInner = lerp(7, 13, cpHover) * manFly.scale;
          const fCp = transformChildWithFlyAway(
            { x: cp.x, y: cp.y - sy + manRev.translateY, w: cp.w, h: cp.h },
            manOrigRect,
            manFly,
          );
          const cpBg = cpHover > 0.2 ? p.primaryContainer : p.secondaryContainer;
          this.pushInteractiveCorners(
            'release-copy-sha',
            fCp.x,
            fCp.y,
            fCp.w,
            fCp.h,
            cpInner,
            bp === 'mobile' ? cpInner : cpOuter,
            cpOuter,
            bp === 'mobile' ? cpOuter : cpInner,
            withAlpha(cpBg, cpBg[3] * ma),
            undefined,
            0,
            0.94 * ma,
          );
          {
            const cpLabelW = this.text.measureWidth('Copy repo init', FONT_BTN);
            const cpStartX = fCp.x + (fCp.w - (15 + 8 + cpLabelW)) * 0.5;
            const cpCol = withAlpha(cpHover > 0.2 ? p.onPrimaryContainer : p.onSecondaryContainer, ma);
            this.sdf.pushIcon(SdfIconId.Copy, cpStartX + 7.5, fCp.y + fCp.h * 0.5, 15 * manFly.scale, cpCol);
            this.text.drawText('Copy repo init', cpStartX + 23, fCp.y + (fCp.h - 14) * 0.5, FONT_BTN, cpCol);
          }

          if (bp !== 'mobile') {
            this.text.drawText(
              dev.installPath,
              fCp.x + fCp.w + 20 * manFly.scale,
              fDl.y + 14 * manFly.scale,
              FONT_BODY_SM,
              withAlpha(p.onSurfaceVariant, ma),
              'left',
              Math.max(100, fRc.x + fRc.w - (fCp.x + fCp.w + 36)),
            );
          }
        }
      }

      // 2. SUPPORTED DEVICES ROSTER (Hardware Mockup + Build Status + Open Maintainership)
      const devHdrY = this.layout.releases.devicesHeaderY - sy;
      const devHdrFly = computeBackgroundFlyAway(
        { x: this.layout.contentX, y: devHdrY, w: this.layout.contentW, h: 36 },
        w,
        h,
        deviceModalT,
        0.95,
      );
      if (devHdrFly.visible) {
        this.text.drawText(
          'Supported Devices',
          this.layout.contentX + devHdrFly.dx,
          devHdrY + devHdrFly.dy,
          FONT_CARD_TITLE,
          withAlpha(p.onSurface, devHdrFly.alpha),
        );
        this.text.drawText(
          'Official roster · Open for maintainers',
          this.layout.contentX + this.layout.contentW + devHdrFly.dx,
          devHdrY + 4 + devHdrFly.dy,
          FONT_BODY_SM,
          withAlpha(p.onSurfaceVariant, devHdrFly.alpha),
          'right',
        );
      }

      // Card 1: POCO F7 (onyx) — hides from grid slot while flying to center as the Downloads modal!
      const devRev1 = evaluateStaggerReveal(this.tabRevealProgress, 2);
      const dc = this.layout.releases.deviceCard;
      const dcy = dc.y - sy + devRev1.translateY;
      const hideDeviceSourceCard = this.deviceDownloadState.open && deviceModalT > 0.005;
      if (!hideDeviceSourceCard && dcy + dc.h > -40 && dcy < h + 40) {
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
          0,
          1.0,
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

      // Card 2: Open Maintainership (flies radially outward when POCO F7 Downloads modal opens)
      const devRev2 = evaluateStaggerReveal(this.tabRevealProgress, 3);
      const cc = this.layout.releases.communityCard;
      const ccy = cc.y - sy + devRev2.translateY;
      const ccOrigRect: Rect = { x: cc.x, y: ccy, w: cc.w, h: cc.h };
      const ccFly = computeBackgroundFlyAway(ccOrigRect, w, h, deviceModalT, 1.08);
      if (ccFly.visible && ccy + cc.h > -40 && ccy < h + 40) {
        const fCc = ccFly.rect;
        const ca = ccFly.alpha;
        const ccFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLow, 0.92) : p.surfaceContainerLow;
        this.sdf.push({
          x: fCc.x,
          y: fCc.y,
          w: fCc.w,
          h: fCc.h,
          radius: 26 * ccFly.scale,
          borderWidth: 1.0,
          fill: withAlpha(ccFill, ccFill[3] * ca),
          stroke: withAlpha(p.outlineVariant, 0.52 * ca),
          glass: 1.0 * ca,
        });

        const cm = this.layout.releases.communityMockupRect;
        const cmy = cm.y - sy + devRev2.translateY;
        const fCm = transformChildWithFlyAway({ x: cm.x, y: cmy, w: cm.w, h: cm.h }, ccOrigRect, ccFly);
        this.sdf.push({
          x: fCm.x,
          y: fCm.y,
          w: fCm.w,
          h: fCm.h,
          radius: 18 * ccFly.scale,
          fill: withAlpha(p.surfaceContainer, p.surfaceContainer[3] * ca),
          glass: 0.55 * ca,
        });
        this.sdf.pushIcon(
          SdfIconId.PhoneOutline,
          fCm.x + fCm.w * 0.5,
          fCm.y + fCm.h * 0.5,
          (bp === 'mobile' ? 40 : 62) * ccFly.scale,
          withAlpha(p.onSurfaceVariant, ca),
        );

        const cInfoX = fCm.x + fCm.w + (bp === 'mobile' ? 14 : 18) * ccFly.scale;
        const cInfoY = fCc.y + 22 * ccFly.scale;
        const cInfoW = Math.max(80, fCc.x + fCc.w - cInfoX - 20 * ccFly.scale);

        this.text.drawText('Open · Community', cInfoX, cInfoY, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, ca));
        this.text.drawText(
          'Bring Yasvara AOSP',
          cInfoX,
          cInfoY + 22 * ccFly.scale,
          { family: 'sans', weight: 700, size: bp === 'mobile' ? 19 : 21, letterSpacing: -0.4 },
          withAlpha(p.onSurface, ca),
          'left',
          cInfoW,
        );

        const cRowsX = bp === 'mobile' ? fCc.x + 18 * ccFly.scale : cInfoX;
        const cRowsW = bp === 'mobile' ? Math.max(80, fCc.w - 36 * ccFly.scale) : cInfoW;
        const cRowsY = bp === 'mobile' ? fCm.y + fCm.h + 18 * ccFly.scale : cInfoY + 60 * ccFly.scale;
        const openSpecs: readonly [string, string][] = [
          ['Base', 'CodeLinaro QSSI 17.0'],
          ['Arch', 'arm64-v8a · A/B'],
          ['Graphics', 'Vulkan 1.3 · framefx'],
          ['Status', 'Accepting maintainers'],
        ];
        const rowStep = (bp === 'mobile' ? 25 : 30) * ccFly.scale;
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
              fill: withAlpha(p.outlineVariant, 0.38 * ca),
            });
          }
          this.text.drawText(k, cRowsX, ry + 2, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, ca));
          this.text.drawText(v, cRowsX + cRowsW, ry + 2, FONT_MONO_SM, withAlpha(p.onSurface, ca), 'right', Math.max(60, cRowsW - 76));
        }

        const subBtn = this.layout.releases.communitySubmitBtn;
        const subHover = this.getHoverSpring('device-submit').value;
        const subCol = withAlpha(subHover > 0.2 ? p.onPrimary : p.onSecondaryContainer, ca);
        const subY = subBtn.y - sy + devRev2.translateY;
        const fSub = transformChildWithFlyAway({ x: subBtn.x, y: subY, w: subBtn.w, h: subBtn.h }, ccOrigRect, ccFly);
        const subBg = subHover > 0.2 ? p.primary : p.secondaryContainer;
        this.pushInteractivePill(
          'device-submit',
          fSub.x,
          fSub.y,
          fSub.w,
          fSub.h,
          lerp(22, 14, subHover) * ccFly.scale,
          withAlpha(subBg, subBg[3] * ca),
          undefined,
          0,
          0.94 * ca,
        );
        {
          const lbl = 'Submit Device Tree';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = fSub.x + (fSub.w - (16 + 8 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.GitHub, sx + 8, fSub.y + fSub.h * 0.5, 16 * ccFly.scale, subCol);
          this.text.drawText(lbl, sx + 24, fSub.y + (fSub.h - 14) * 0.5, FONT_BTN, subCol);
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
        glass: teamHover > 0.2 ? 0 : 0.92,
        thickGlass: teamHover > 0.2 ? 0.96 : undefined,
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

    // ---- WALLPAPERS TAB: PURE ALGORITHMIC WEBGL2 WALLPAPER STUDIO ----
    let wallpaperPreviewFrame: Rect | null = null;
    if (tab === 'wallpapers') {
      wallpaperPreviewFrame = this.pushWallpaperStudioUI(sy, h, bp, p);
    }

    // ---- CLEAN FOOTER (PIXELOS-STYLE SINGLE ROW ON HOME; UNIVERSAL PUBLIC COPY ZERO DEVICE LOCK) ----
    const footY = this.layout.footer.y - sy;
    const renderFooter = !(tab === 'home' && bp === 'mobile') && modalFocusT < 0.55;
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
      const topInset = bp === 'mobile' ? 12 : 16;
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

    const bentoGlassCtx = {
      sharpTex: this.currentKacaSharpTex,
      blurTex: this.currentKacaBlurTex,
      kacaParams: kacaUniforms,
      parallaxX: this.parallax.x,
      parallaxY: this.parallax.y,
      pointerPxX: this.parallax.pointerPxX,
      pointerPxY: this.parallax.pointerPxY,
      pointerAlpha: this.parallax.pointerAlpha,
    };
    for (const bs of visibleBentoShaders) {
      drawCalls += this.bentoShader.render(bs.rect, w, h, this.elapsedSec, bs.index, 0, p, bs.alpha, bentoGlassCtx);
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

    if (wallpaperPreviewFrame) {
      const exp = this.wallpaperExportSpec;
      const isPortrait = exp.height >= exp.width;
      const frameRadius = isPortrait
        ? Math.min(26, Math.max(14, Math.round(wallpaperPreviewFrame.w * 0.1)))
        : 16;
      drawCalls += this.genWallpaper.renderInRect(
        w,
        h,
        wallpaperPreviewFrame,
        frameRadius,
        exp.width,
        exp.height,
        backdropTime,
        this.parallax.x,
        this.parallax.y,
        this.wallpaperConfig,
        p,
        this.isSoftwareGl,
      );
      activeShaders++;
      drawCalls += this.renderWallpaperFrameOverlay(wallpaperPreviewFrame, frameRadius, w, h, p);
    }

    drawCalls += this.text.flush(w, h);

    // =========================================================================
    // LAYER 2A: STACKED FLOATING PILL NAVBAR + MOBILE DOCK + GPU TOAST
    // Recapture live composited Layer 1 (cards, buttons, text, 3D phone, media)
    // so floating glass physically blurs & refracts everything scrolling beneath it!
    // =========================================================================
    const scrolledNav = this.scroll.y > 12;
    const baseNavGlass = scrolledNav || this.layout.mobileToolbar !== null
      ? solveNavbarGlassUniforms(kacaUniforms)
      : kacaUniforms;
    const navGlassUniforms: KacaUniformParams =
      this.layout.mobileToolbar !== null && baseNavGlass.blurRadiusPx > 0.5
        ? {
            ...baseNavGlass,
            blurRadiusPx: Math.max(baseNavGlass.blurRadiusPx, 18),
            rimSharpMix: Math.min(baseNavGlass.rimSharpMix, 0.45),
            tintAlpha: baseNavGlass.isDark
              ? Math.max(baseNavGlass.tintAlpha, 0.56)
              : Math.max(baseNavGlass.tintAlpha, 0.64),
          }
        : baseNavGlass;
    const hasStackedNavGlass =
      navGlassUniforms.blurRadiusPx > 0.5 &&
      (scrolledNav || this.layout.mobileToolbar !== null || this.toastSpring.value > 0.02);
    if (hasStackedNavGlass) {
      this.recaptureStackedGlassLayer(currentFbo, navGlassUniforms);
    }

    this.setStackedAdaptiveInk(hasStackedNavGlass, navGlassUniforms);
    this.sdf.begin();
    this.text.begin();
    this.pushFloatingNavbarShell();
    drawCalls += this.sdf.flush(w, h, this.elapsedSec);
    drawCalls += this.text.flush(w, h);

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
    // LAYER 3: STACKED KACA GLASS POPOVER MENU OR EXPANDED MODALS
    // Refracts both the live page cards/text AND the floating navbar beneath it!
    // =========================================================================
    if (!this.isAnyModalOpen() && this.glassMenuSpring.value > 0.02) {
      // Soften interior blur for floating glass popover so menu text stays effortlessly legible over busy card typography
      const popoverUniforms: KacaUniformParams =
        kacaUniforms.shaderPath === 2
          ? {
              ...kacaUniforms,
              blurRadiusPx: Math.max(kacaUniforms.blurRadiusPx, 18),
              rimSharpMix: Math.min(kacaUniforms.rimSharpMix, 0.52),
              tintAlpha: kacaUniforms.isDark ? Math.max(kacaUniforms.tintAlpha, 0.24) : Math.max(kacaUniforms.tintAlpha, 0.18),
            }
          : kacaUniforms;
      this.recaptureStackedGlassLayer(currentFbo, popoverUniforms, false);
      this.setStackedAdaptiveInk(popoverUniforms.blurRadiusPx > 0.5, popoverUniforms);
      this.sdf.begin();
      this.text.begin();
      this.pushGlassPopoverMenu();
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);
      drawCalls += this.text.flush(w, h);
    }

    let modalShaderDrawRect: Rect | null = null;
    if (this.modalCardIndex !== null && this.modalSourceRect) {
      const sub = BENTO_SUBSYSTEMS[this.modalCardIndex];
      const src = this.modalSourceRect;
      const dst = this.layout.modal.sheet;
      const frame = computeSharedElementFrame(src, dst, this.modalSpring.value, 30, 34, 18);
      const { x: mx, y: my, w: mw, h: mh } = frame.rect;

      // Subtle atmospheric scrim over the serene Material You ambient blobs (background cards have flown away!)
      const scrimOpacity = (p.mode === 'light' ? 0.18 : 0.44) * frame.scrimAlpha;
      this.setStackedAdaptiveInk(false, kacaUniforms);
      this.sdf.begin();
      this.sdf.push({ x: 0, y: 0, w, h, fill: withAlpha(p.scrim, scrimOpacity) });
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);

      this.recaptureStackedGlassLayer(currentFbo, kacaUniforms, hasStackedNavGlass);
      // Disable backdrop adaptive-ink inversion inside modal so typography stays crisp and glitch-free
      this.setStackedAdaptiveInk(false, kacaUniforms);

      this.sdf.begin();
      this.text.begin();

      // Outer Layer 3 Kaca Glass container morphing directly from clicked card into screen center
      this.sdf.push({
        x: mx,
        y: my,
        w: mw,
        h: mh,
        radius: frame.radius,
        borderWidth: 1,
        fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.88) : withAlpha(p.surfaceContainerHigh, 0.92),
        stroke: withAlpha(p.outlineVariant, 0.56),
        glass: 0.94,
      });

      // Continuously morph the live WebGL subsystem preview from its source card bounds into the modal stage
      modalShaderDrawRect = computeMorphedSubRect(
        this.modalSourceShaderRect ?? { x: src.x + 16, y: src.y + 16, w: src.w - 32, h: Math.max(80, src.h * 0.5) },
        this.layout.modal.shaderRect,
        this.modalSpring.value,
        frame.arcLiftPx,
      );

      // Header title & Close button glide in lockstep with the morphing modal sheet
      const titleAlpha = clamp(frame.contentAlpha * 1.15, 0.25, 1);
      this.text.drawText(
        sub.title,
        mx + 24,
        my + 22,
        { family: 'sans', weight: 700, size: bp === 'mobile' ? 19 : 21, letterSpacing: -0.3 },
        withAlpha(p.onSurface, titleAlpha),
        'left',
        Math.max(80, mw - 96),
      );

      const alpha = frame.contentAlpha;
      if (alpha > 0.02) {
        const closeW = this.layout.modal.closeBtn.w;
        const closeH = this.layout.modal.closeBtn.h;
        const closeX = mx + mw - closeW - 18;
        const closeY = my + 16;
        const cHover = this.getHoverSpring('modal-close').value;
        const closeBg = cHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerLow;
        this.pushInteractivePill(
          'modal-close',
          closeX,
          closeY,
          closeW,
          closeH,
          closeH * 0.5,
          withAlpha(closeBg, closeBg[3] * 0.72 * alpha),
          withAlpha(p.outlineVariant, 0.45 * alpha),
          0.9,
          0.74 * alpha,
        );
        this.sdf.pushIcon(
          SdfIconId.Close,
          closeX + closeW * 0.5,
          closeY + closeH * 0.5,
          14,
          withAlpha(p.onSurface, alpha),
        );

        // Clean high-contrast recessed borosilicate info container below the morphed live crystal well
        const infoTop = modalShaderDrawRect.y + modalShaderDrawRect.h + 16;
        const infoH = Math.max(108, my + mh - infoTop - 20);
        const infoFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.88 * alpha) : withAlpha(p.surfaceContainerLow, 0.90 * alpha);
        this.sdf.push({
          x: mx + 24,
          y: infoTop,
          w: mw - 48,
          h: infoH,
          radius: 20,
          borderWidth: 1,
          fill: infoFill,
          stroke: withAlpha(p.outlineVariant, 0.42 * alpha),
          glass: 0.36 * alpha,
        });

        const padIn = bp === 'mobile' ? 16 : 18;
        const afterSum = this.text.drawWrappedText(
          sub.detailSummary,
          mx + 24 + padIn,
          infoTop + 16,
          Math.max(120, mw - 48 - padIn * 2),
          FONT_BODY_SM,
          withAlpha(p.onSurface, alpha),
          1.52,
          3,
        );

        const divY = Math.min(infoTop + infoH - 54, afterSum + 14);
        this.sdf.push({
          x: mx + 24 + padIn,
          y: divY,
          w: Math.max(80, mw - 48 - padIn * 2),
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.55 * alpha),
        });
        this.text.drawText(
          sub.service,
          mx + 24 + padIn,
          divY + 12,
          FONT_MONO_MD,
          withAlpha(p.primary, alpha),
          'left',
          Math.max(80, mw - 48 - padIn * 2),
        );
        this.text.drawText(
          sub.permission,
          mx + 24 + padIn,
          divY + 32,
          FONT_MONO_SM,
          withAlpha(p.onSurfaceVariant, alpha),
          'left',
          Math.max(80, mw - 48 - padIn * 2),
        );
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
          1,
          {
            sharpTex: this.currentKacaSharpTex,
            blurTex: this.currentKacaBlurTex,
            kacaParams: kacaUniforms,
            parallaxX: this.parallax.x,
            parallaxY: this.parallax.y,
            pointerPxX: this.parallax.pointerPxX,
            pointerPxY: this.parallax.pointerPxY,
            pointerAlpha: this.parallax.pointerAlpha,
          },
        );
        activeShaders++;
      }

      drawCalls += this.text.flush(w, h);
    }

    if (this.deviceDownloadState.open && this.deviceDownloadSourceRect) {
      drawCalls += this.renderDeviceDownloadModal(w, h, currentFbo, kacaUniforms, hasStackedNavGlass);
    }

    // Layer 4: Toast notification always floats crisply above modals and page UI
    if (this.toastSpring.value > 0.02 && this.toastText) {
      this.setStackedAdaptiveInk(false, kacaUniforms);
      this.sdf.begin();
      this.text.begin();
      const tv = clamp(this.toastSpring.value, 0, 1);
      const tw = Math.min(w - 32, Math.max(240, this.text.measureWidth(this.toastText, FONT_MONO_SM) + 60));
      const th = 42;
      const tx = Math.round((w - tw) * 0.5);
      const bottomBase = this.layout.mobileToolbar && !this.isAnyModalOpen() ? 84 : 24;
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

    this.setStackedAdaptiveInk(false, kacaUniforms);

    if (this.bootProgress < 1.0) {
      drawCalls += this.boot.render(w, h, this.bootProgress, p);
      activeShaders++;
    }

    // Top-Most Option 2 Pass: Optical Crystal Cursor (partial hardware DMA tile blit <2% screen bandwidth!)
    if (cursorSnap.active && cursorSnap.alpha > 0.004) {
      const isLiquidCursor = kacaUniforms.shaderPath > 0.5;
      if (isLiquidCursor) {
        const tile = this.kacaPipeline.recaptureRegionFromFramebuffer(
          currentFbo,
          this.pixelW,
          this.pixelH,
          w,
          h,
          cursorSnap.lensX,
          cursorSnap.lensY,
          Math.ceil(cursorSnap.radius + 48),
          this.isSoftwareGl,
        );
        this.sdf.setKacaBackdrop(
          tile.sharpTex,
          tile.blurTex,
          kacaUniforms,
          this.parallax.x,
          this.parallax.y,
          cursorSnap.lensX,
          cursorSnap.lensY,
          cursorSnap.alpha,
        );
      }
      this.sdf.begin();
      this.sdf.pushOpticalCursor(cursorSnap, p.mode === 'dark', isLiquidCursor, p.primary);
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);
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
    this.currentKacaSharpTex = sharpTex;
    this.currentKacaBlurTex = blurTex;
    const cursorSnap = this.opticalCursor.getSnapshot();
    this.sdf.setKacaBackdrop(
      sharpTex,
      blurTex,
      kacaUniforms,
      this.parallax.x,
      this.parallax.y,
      cursorSnap.active ? cursorSnap.lensX : this.parallax.pointerPxX,
      cursorSnap.active ? cursorSnap.lensY : this.parallax.pointerPxY,
      cursorSnap.active ? cursorSnap.alpha : this.parallax.pointerAlpha,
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
    if (tb && !this.isAnyModalOpen()) {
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
        fill: p.mode === 'light'
          ? withAlpha(p.surfaceContainerLowest, 0.92)
          : withAlpha(p.surfaceContainerHigh, 0.92),
        stroke: withAlpha(p.outlineVariant, 0.72),
        glass: 0.78,
      });

      // Map directly 1:1 to active multi-page tab (Home, Core, Devices, Walls, Team)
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
            withAlpha(p.primary, 0.35),
            1,
            0.35,
          );
        }
        this.text.drawText(
          tab.label,
          tab.rect.x + tab.rect.w * 0.5,
          tab.rect.y + (tab.rect.h - 12) * 0.5,
          { family: 'sans', weight: isAct ? 700 : 600, size: 12 },
          isAct ? p.onPrimaryContainer : p.onSurface,
          'center',
          tab.rect.w - 4,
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
        isAct ? 0 : 0.94,
        isAct ? 1.0 : undefined,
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
    thickGlass?: number,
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
      thickGlass,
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
    thickGlass?: number,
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
      thickGlass,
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
      aospWidgets: this.layout.hero.aospWidgets,
      aospWidgetState: this.aospWidgetState,
      deviceDownloadOpen: this.deviceDownloadState.open,
      deviceDownloadTab: this.deviceDownloadState.activeTab,
      deviceSelectedImages: this.deviceDownloadState.selectedImageIds,
      deviceDownloadModal: this.layout.deviceDownloadModal,
      deviceDownloadBtn: this.layout.releases.deviceDownloadBtn,
      sandboxControls: this.sandbox.open ? this.sandboxOverlay.getControlRects() : {},
      bentoCards: this.layout.bento.cards,
      copyShaBtn: this.layout.releases.copyShaBtn,
      wallpaperEngine: this.wallpaperConfig.engine,
      wallpaperVariant: this.wallpaperConfig.variant,
      wallpaperTheme: getThemeSpec(this.wallpaperConfig.engine, this.wallpaperConfig.variant).label,
      wallpaperPalette: this.wallpaperConfig.paletteId,
      wallpaperInspectorTab: this.wallpaperInspectorTab,
      wallpaperSeedCode: encodeSeedCode(
        this.wallpaperConfig.engine,
        this.wallpaperConfig.seed,
        this.wallpaperConfig.variant,
      ),
      wallpaperConfig: this.wallpaperConfig,
      wallpaperExportSpec: this.wallpaperExportSpec,
      wallpaperApplied: this.appliedWallpaper
        ? encodeSeedCode(
            this.appliedWallpaper.engine,
            this.appliedWallpaper.seed,
            this.appliedWallpaper.variant,
          )
        : null,
      wallpaperLastExport: this.wallpaperLastExport,
      wallpaperStudio: this.layout.wallpaperStudio,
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
      wallpaperInput: this.wallpaperFocusedField !== null ? '1' : '0',
      wallpaperEngine: this.wallpaperConfig.engine,
      wallpaperVariant: String(this.wallpaperConfig.variant),
      wallpaperPalette: this.wallpaperConfig.paletteId,
      wallpaperInspectorTab: this.wallpaperInspectorTab,
      wallpaperOverlay: this.wallpaperExportSpec.overlayMode,
      wallpaperSeed: encodeSeedCode(
        this.wallpaperConfig.engine,
        this.wallpaperConfig.seed,
        this.wallpaperConfig.variant,
      ),
      wallpaperApplied: this.appliedWallpaper ? '1' : '0',
      thread: this.host.thread,
      wasmSimd: kernel.simdEnabled ? 'true' : 'false',
      wasmBytes: String(kernel.byteLength),
      webgpu: this.webgpuReport.available ? 'true' : 'false',
      seed: this.palette.seed,
      mode: this.palette.mode,
      act: String(this.lastChoreo.activeAct),
      scroll: String(Math.round(this.scroll.y)),
      drawCalls: String(this.lastDrawCalls),
      modal: this.deviceDownloadState.open
        ? `device-download:${this.deviceDownloadState.activeTab}`
        : this.modalCardIndex !== null
          ? BENTO_SUBSYSTEMS[this.modalCardIndex].id
          : 'none',
      selectedImages: this.deviceDownloadState.selectedImageIds.join(','),
      sandbox: this.sandbox.open ? this.sandbox.activeAppId : 'closed',
      sandboxRoute: this.sandbox.open ? this.sandbox.activeScreenId : 'none',
      toast: this.toastTimer > 0 ? this.toastText : '',
      brandTaps: String(this.brandEasterEgg.taps),
      easterEgg: String(this.brandEasterEgg.unlockedCount),
      doodleMorph: String(this.heroDoodleState.morphIndex),
      rustWidget: this.aospWidgetState.rustActive ? 'on' : 'off',
      framefxWidget: this.aospWidgetState.framefxActive ? 'on' : 'off',
      renderer: this.rendererName,
    };
    this.host.onStateSync(dataset, this.getState());
  }

  private pushWallpaperStudioUI(sy: number, viewportH: number, bp: string, p: M3Palette): Rect | null {
    const wp = this.layout.wallpaperStudio;
    const rev = evaluateStaggerReveal(this.tabRevealProgress, 1);
    const offY = -sy + rev.translateY;
    if (wp.sectionEnd + offY < -60 || wp.sectionTop + offY > viewportH + 60) {
      return null;
    }

    const cfg = this.wallpaperConfig;
    const exp = this.wallpaperExportSpec;
    const seedCode = encodeSeedCode(cfg.engine, cfg.seed, cfg.variant);
    const ratioStr = formatAspectRatio(exp.width, exp.height);
    const orientLabel = exp.width === exp.height ? 'Square' : exp.height > exp.width ? 'Portrait' : 'Landscape';
    const isLight = p.mode === 'light';
    const cardFill = isLight
      ? withAlpha(p.surfaceContainerLowest, 0.74)
      : withAlpha(p.surfaceContainerLow, 0.80);
    const controlFill = isLight
      ? withAlpha(p.surfaceContainerLowest, 0.84)
      : withAlpha(p.surfaceContainerHigh, 0.86);
    const controlHoverFill = isLight
      ? withAlpha(p.surfaceContainerLow, 0.94)
      : withAlpha(p.surfaceContainerHighest, 0.94);
    const strokeIdle = withAlpha(p.outlineVariant, isLight ? 0.56 : 0.48);
    const secLabelStyle: TextStyle = { family: 'mono', weight: 600, size: 11, letterSpacing: 0.7 };
    const blinkOn = Math.floor(this.elapsedSec * 2.2) % 2 === 0;

    // ---- LEFT COLUMN: WYSIWYG STUDIO PLINTH + METADATA + 3-WAY OVERLAY SWITCHER ----
    const stageRect: Rect = {
      x: wp.previewStage.x,
      y: wp.previewStage.y + offY,
      w: wp.previewStage.w,
      h: wp.previewStage.h,
    };
    this.sdf.push({
      x: stageRect.x,
      y: stageRect.y,
      w: stageRect.w,
      h: stageRect.h,
      radius: 26,
      borderWidth: 1,
      fill: cardFill,
      stroke: strokeIdle,
      glass: 0.92,
    });

    const previewPad = bp === 'mobile' ? 16 : 24;
    const previewFrame = computePreviewFrameRect(stageRect, exp.width, exp.height, previewPad);

    // Unboxed inline metadata line beneath the studio plinth
    const metaY = wp.metaRowY + offY;
    const firstOvX = wp.overlayToggleTabs[0]?.x ?? (stageRect.x + stageRect.w);
    const ovH = wp.overlayToggleTabs[0]?.h ?? 34;
    const metaText =
      bp === 'mobile'
        ? `${exp.width}×${exp.height} · ${ratioStr}`
        : `${exp.width} × ${exp.height}  ·  ${ratioStr}  ·  ${seedCode}`;
    const metaMaxW = Math.max(80, firstOvX - stageRect.x - 14);
    this.text.drawText(
      metaText,
      stageRect.x + 4,
      metaY + Math.round((ovH - 12) * 0.5),
      FONT_MONO_SM,
      p.onSurfaceVariant,
      'left',
      metaMaxW,
    );

    // 3-way Preview Overlay Switcher (Clean | Lock | Home)
    for (let i = 0; i < wp.overlayToggleTabs.length; i++) {
      const r = wp.overlayToggleTabs[i];
      const ry = r.y + offY;
      const ov = WALLPAPER_OVERLAY_MODES[i];
      const active = exp.overlayMode === ov.id;
      const hov = this.getHoverSpring(`wp-overlay-${i}`).value;
      const isFirst = i === 0;
      const isLast = i === wp.overlayToggleTabs.length - 1;
      this.pushInteractiveCorners(
        `wp-overlay-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        isFirst ? 17 : 5,
        isLast ? 17 : 5,
        isLast ? 17 : 5,
        isFirst ? 17 : 5,
        active ? p.secondaryContainer : hov > 0.2 ? controlHoverFill : controlFill,
        active ? withAlpha(p.primary, 0.45) : strokeIdle,
        1,
        0.84,
      );
      this.text.drawText(
        ov.shortLabel,
        r.x + r.w * 0.5,
        ry + (r.h - 11.5) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 11.5 },
        active ? p.onSecondaryContainer : p.onSurface,
        'center',
      );
    }

    // ---- RIGHT COLUMN: KACA STUDIO CONTROL DOCK (3-TAB INSPECTOR) ----
    const dockY = wp.dock.y + offY;
    this.sdf.push({
      x: wp.dock.x,
      y: dockY,
      w: wp.dock.w,
      h: wp.dock.h,
      radius: 26,
      borderWidth: 1,
      fill: cardFill,
      stroke: strokeIdle,
      glass: 0.94,
    });

    // 1. 4-Way Generative Engine Segmented Control
    const engStyle: TextStyle = { family: 'sans', weight: 600, size: bp === 'mobile' ? 12 : 12.5 };
    for (let i = 0; i < wp.engineTabs.length; i++) {
      const r = wp.engineTabs[i];
      const ry = r.y + offY;
      const spec = WALLPAPER_ENGINES[i];
      const active = cfg.engine === spec.id;
      const hov = this.getHoverSpring(`wp-engine-${i}`).value;
      const isFirst = i === 0;
      const isLast = i === wp.engineTabs.length - 1;
      const rOuter = 15;
      const rInner = 5;
      this.pushInteractiveCorners(
        `wp-engine-${i}`,
        r.x,
        ry,
        r.w,
        r.h,
        isFirst ? rOuter : rInner,
        isLast ? rOuter : rInner,
        isLast ? rOuter : rInner,
        isFirst ? rOuter : rInner,
        active ? p.primary : hov > 0.2 ? controlHoverFill : controlFill,
        active ? withAlpha(p.primary, 0.2) : strokeIdle,
        active ? 0 : 1,
        active ? 0.94 : 0.72,
        active ? 0.90 : undefined,
      );
      this.text.drawText(
        spec.shortLabel,
        r.x + r.w * 0.5,
        ry + (r.h - engStyle.size) * 0.5,
        engStyle,
        active ? p.onPrimary : p.onSurface,
        'center',
        r.w - 8,
      );
    }

    // 2. Seed Header + Recent Roll History Dots
    const seedHdrY = wp.seedHeaderY + offY;
    this.text.drawText('SEED', wp.seedBox.x + 2, seedHdrY + 3, secLabelStyle, p.onSurfaceVariant);

    const histStartX = wp.historyDots[0]?.x ?? wp.seedBox.x;
    if (bp !== 'mobile') {
      this.text.drawText(
        'HISTORY',
        histStartX - 8,
        seedHdrY + 3,
        { family: 'mono', weight: 500, size: 10.5, letterSpacing: 0.6 },
        withAlpha(p.onSurfaceVariant, 0.75),
        'right',
      );
    }
    for (let i = 0; i < wp.historyDots.length; i++) {
      const dr = wp.historyDots[i];
      const dry = dr.y + offY;
      const saved = this.wallpaperHistory[i];
      const isCurrent = saved ? encodeSeedCode(saved.engine, saved.seed, saved.variant) === seedCode : false;
      const hov = this.getHoverSpring(`wp-history-${i}`).value;
      const dotR = isCurrent ? 6.5 : saved ? 5.2 + hov * 1.2 : 4.0;
      this.sdf.push({
        x: dr.x + (dr.w - dotR * 2) * 0.5,
        y: dry + (dr.h - dotR * 2) * 0.5,
        w: dotR * 2,
        h: dotR * 2,
        radius: dotR,
        borderWidth: saved ? 0 : 1.1,
        fill: isCurrent
          ? p.primary
          : saved
            ? withAlpha(p.primary, 0.36 + hov * 0.32)
            : [0, 0, 0, 0],
        stroke: saved ? undefined : withAlpha(p.outlineVariant, 0.65),
        glass: 0,
      });
    }

    // Seed Input Box + Copy + Randomize
    const sb = wp.seedBox;
    const sbY = sb.y + offY;
    const seedFocused = this.wallpaperFocusedField === 'seed';
    const sbHover = this.getHoverSpring('wp-seed-input').value;
    this.pushInteractivePill(
      'wp-seed-input',
      sb.x,
      sbY,
      sb.w,
      sb.h,
      12,
      controlFill,
      seedFocused ? p.primary : sbHover > 0.2 ? p.outline : strokeIdle,
      seedFocused ? 2 : 1,
      0.72,
    );
    const shownSeed = seedFocused
      ? `${this.wallpaperEditBuffer}${blinkOn ? '|' : ''}`
      : seedCode;
    this.text.drawText(
      shownSeed,
      sb.x + 14,
      sbY + (sb.h - 13) * 0.5,
      FONT_MONO_MD,
      p.onSurface,
      'left',
      sb.w - 24,
    );

    const cp = wp.seedCopyBtn;
    const cpY = cp.y + offY;
    const cpHover = this.getHoverSpring('wp-seed-copy').value;
    this.pushInteractivePill(
      'wp-seed-copy',
      cp.x,
      cpY,
      cp.w,
      cp.h,
      12,
      cpHover > 0.2 ? controlHoverFill : controlFill,
      strokeIdle,
      1,
      0.78,
    );
    this.sdf.pushIcon(SdfIconId.Copy, cp.x + cp.w * 0.5, cpY + cp.h * 0.5, 14, p.onSurface);

    const rb = wp.randomizeBtn;
    const rbY = rb.y + offY;
    const rbHover = this.getHoverSpring('wp-randomize').value;
    this.pushInteractivePill(
      'wp-randomize',
      rb.x,
      rbY,
      rb.w,
      rb.h,
      12,
      rbHover > 0.2 ? p.primaryContainer : p.secondaryContainer,
      withAlpha(p.primary, 0.28),
      1,
      0.88,
    );
    const rbLbl = bp === 'mobile' ? 'Random' : 'Randomize';
    const rbStyle: TextStyle = { family: 'sans', weight: 600, size: 12.5 };
    const rbTw = this.text.measureWidth(rbLbl, rbStyle);
    const rbStart = rb.x + (rb.w - (14 + 6 + rbTw)) * 0.5;
    this.sdf.pushIcon(SdfIconId.Glass, rbStart + 7, rbY + rb.h * 0.5, 13, p.onSecondaryContainer);
    this.text.drawText(rbLbl, rbStart + 20, rbY + (rb.h - 12.5) * 0.5, rbStyle, p.onSecondaryContainer);

    // 3. 3-Way Inspector Sub-Tab Bar (Themes | Tune | Export)
    const ib = wp.inspectorTabBar;
    const ibY = ib.y + offY;
    this.sdf.push({
      x: ib.x,
      y: ibY,
      w: ib.w,
      h: ib.h,
      radius: 13,
      borderWidth: 1,
      fill: isLight ? withAlpha(p.surfaceContainer, 0.72) : withAlpha(p.surfaceContainer, 0.82),
      stroke: withAlpha(p.outlineVariant, 0.42),
      glass: 0,
    });
    for (let i = 0; i < wp.inspectorTabs.length; i++) {
      const tr = wp.inspectorTabs[i];
      const tryY = tr.y + offY;
      const tabSpec = WALLPAPER_INSPECTOR_TABS[i];
      const active = this.wallpaperInspectorTab === tabSpec.id;
      const hov = this.getHoverSpring(`wp-inspector-tab-${i}`).value;
      if (active || hov > 0.15) {
        this.pushInteractivePill(
          `wp-inspector-tab-${i}`,
          tr.x,
          tryY,
          tr.w,
          tr.h,
          10,
          active
            ? isLight
              ? [1, 1, 1, 0.96]
              : p.surfaceContainerHighest
            : withAlpha(p.surfaceContainerLowest, isLight ? 0.55 : 0.25),
          active ? withAlpha(p.primary, isLight ? 0.34 : 0.45) : undefined,
          active ? 1 : 0,
          active ? 0.55 : 0,
        );
      }
      this.text.drawText(
        tabSpec.label,
        tr.x + tr.w * 0.5,
        tryY + (tr.h - 12.5) * 0.5,
        { family: 'sans', weight: active ? 700 : 500, size: 12.5 },
        active ? p.primary : p.onSurfaceVariant,
        'center',
      );
    }

    // 4. DYNAMIC INSPECTOR BODY (Cleanly scoped per active sub-tab!)
    if (this.wallpaperInspectorTab === 'themes') {
      const engSpec = getWallpaperEngineSpec(cfg.engine);
      const engineThemes = getThemesForEngine(cfg.engine);
      const thHdrY = wp.themeHeaderY + offY;
      this.text.drawText(
        `${engSpec.label.toUpperCase()} THEMES`,
        wp.dock.x + (bp === 'mobile' ? 16 : 20),
        thHdrY + 2,
        secLabelStyle,
        p.onSurfaceVariant,
      );
      this.text.drawText(
        `${engineThemes.length} styles`,
        wp.inspectorTabBar.x + wp.inspectorTabBar.w,
        thHdrY + 2,
        { family: 'mono', weight: 500, size: 11 },
        withAlpha(p.onSurfaceVariant, 0.8),
        'right',
      );

      // Engine-filtered Theme Cards Grid (2 columns — ONLY active engine's themes!)
      for (let i = 0; i < Math.min(engineThemes.length, wp.themeCards.length); i++) {
        const theme = engineThemes[i];
        const r = wp.themeCards[i];
        const ry = r.y + offY;
        const active = cfg.variant === theme.variant;
        const hov = this.getHoverSpring(`wp-theme-${i}`).value;
        this.pushInteractivePill(
          `wp-theme-${i}`,
          r.x,
          ry,
          r.w,
          r.h,
          14,
          active ? p.primaryContainer : hov > 0.2 ? controlHoverFill : controlFill,
          active ? withAlpha(p.primary, isLight ? 0.78 : 0.72) : strokeIdle,
          active ? 1.6 : 1,
          active ? 0.36 : 0.72,
        );

        // 3 miniature overlapping swatch dots previewing the theme's signature palette
        const swY = ry + (r.h > 68 ? 18 : 13);
        const swStartX = r.x + 12;
        for (let s = 0; s < 3; s++) {
          this.sdf.push({
            x: swStartX + s * 9,
            y: swY,
            w: 11,
            h: 11,
            radius: 5.5,
            borderWidth: 1,
            fill: hexToRgba(theme.swatches[s], 1),
            stroke: isLight ? [1, 1, 1, 0.88] : [0.06, 0.08, 0.08, 0.82],
            glass: 0,
          });
        }

        const titleY = ry + (r.h > 68 ? 14 : 10);
        const titleX = swStartX + 36;
        this.text.drawText(
          theme.label,
          titleX,
          titleY,
          { family: 'sans', weight: active ? 700 : 600, size: bp === 'mobile' ? 12.5 : 13 },
          active ? p.onPrimaryContainer : p.onSurface,
          'left',
          Math.max(50, r.x + r.w - titleX - 10),
        );
        this.text.drawText(
          theme.subtitle,
          r.x + 12,
          ry + (r.h > 68 ? 44 : 36),
          { family: 'sans', weight: 400, size: bp === 'mobile' ? 10.5 : 11 },
          active ? withAlpha(p.onPrimaryContainer, 0.85) : p.onSurfaceVariant,
          'left',
          r.w - 24,
        );
      }

      // 6 Colorway Swatches at bottom of Themes body
      const palHdrY = wp.paletteHeaderY + offY;
      this.text.drawText('COLORWAY', wp.inspectorTabBar.x + 2, palHdrY + 2, secLabelStyle, p.onSurfaceVariant);
      const activePal = WALLPAPER_PALETTES.find((pl) => pl.id === cfg.paletteId);
      if (activePal) {
        this.text.drawText(
          activePal.id === 'site' ? 'Follows Yasvara M3' : `${activePal.label} Studio`,
          wp.inspectorTabBar.x + wp.inspectorTabBar.w,
          palHdrY + 2,
          { family: 'mono', weight: 500, size: 10.5 },
          withAlpha(p.onSurfaceVariant, 0.8),
          'right',
        );
      }

      for (let i = 0; i < wp.paletteChips.length; i++) {
        const pal = WALLPAPER_PALETTES[i];
        const r = wp.paletteChips[i];
        const ry = r.y + offY;
        const active = cfg.paletteId === pal.id;
        const hov = this.getHoverSpring(`wp-palette-${i}`).value;
        this.pushInteractivePill(
          `wp-palette-${i}`,
          r.x,
          ry,
          r.w,
          r.h,
          10,
          active ? p.primaryContainer : hov > 0.2 ? controlHoverFill : controlFill,
          active ? withAlpha(p.primary, isLight ? 0.78 : 0.72) : strokeIdle,
          active ? 1.5 : 1,
          active ? 0.36 : 0.72,
        );
        const dotColor = pal.id === 'site' ? p.primary : hexToRgba(pal.swatchHex, 1);
        this.sdf.push({
          x: r.x + 9,
          y: ry + (r.h - 11) * 0.5,
          w: 11,
          h: 11,
          radius: 5.5,
          borderWidth: 1,
          fill: dotColor,
          stroke: isLight ? [1, 1, 1, 0.82] : [0.05, 0.07, 0.06, 0.8],
          glass: 0,
        });
        this.text.drawText(
          pal.label,
          r.x + 25,
          ry + (r.h - 11.5) * 0.5,
          { family: 'sans', weight: active ? 700 : 500, size: 11.5 },
          active ? p.onPrimaryContainer : p.onSurface,
          'left',
          r.w - 30,
        );
      }
    } else if (this.wallpaperInspectorTab === 'tune') {
      const tuneHdrY = wp.tuneHeaderY + offY;
      this.text.drawText('PARAMETERS', wp.inspectorTabBar.x + 2, tuneHdrY + 2, secLabelStyle, p.onSurfaceVariant);

      const trb = wp.tuneResetBtn;
      const trbY = trb.y + offY;
      const trbHov = this.getHoverSpring('wp-tune-reset').value;
      this.pushInteractivePill(
        'wp-tune-reset',
        trb.x,
        trbY,
        trb.w,
        trb.h,
        12,
        trbHov > 0.2 ? p.primaryContainer : controlFill,
        strokeIdle,
        1,
        0.55,
      );
      this.text.drawText(
        'Reset Tune',
        trb.x + trb.w * 0.5,
        trbY + (trb.h - 11) * 0.5,
        { family: 'sans', weight: 600, size: 11 },
        trbHov > 0.2 ? p.onPrimaryContainer : p.onSurfaceVariant,
        'center',
      );

      // 6 Spacious Precision Sliders
      const sliderLblStyle: TextStyle = { family: 'sans', weight: 600, size: 12.5 };
      for (let i = 0; i < wp.sliders.length; i++) {
        const sl = wp.sliders[i];
        const spec = WALLPAPER_SLIDERS[i];
        const val = cfg[spec.id];
        const norm = clamp((val - spec.min) / Math.max(0.0001, spec.max - spec.min), 0, 1);
        const lblY = sl.labelY + offY;
        const trackY = sl.track.y + offY;
        const hov = this.getHoverSpring(`wp-slider-${spec.id}`).value;

        this.text.drawText(spec.label, sl.track.x, lblY, sliderLblStyle, p.onSurface);
        this.text.drawText(
          spec.format(val),
          sl.track.x + sl.track.w,
          lblY + 1,
          FONT_MONO_SM,
          p.onSurfaceVariant,
          'right',
        );

        this.sdf.push({
          x: sl.track.x,
          y: trackY,
          w: sl.track.w,
          h: sl.track.h,
          radius: sl.track.h * 0.5,
          fill: withAlpha(p.outlineVariant, isLight ? 0.62 : 0.52),
          glass: 0,
        });

        const fillW = Math.max(sl.track.h, sl.track.w * norm);
        this.sdf.push({
          x: sl.track.x,
          y: trackY,
          w: fillW,
          h: sl.track.h,
          radius: sl.track.h * 0.5,
          fill: p.primary,
          glass: 0,
        });

        const thumbSize = 17 + hov * 2.5;
        const thumbX = sl.track.x + sl.track.w * norm - thumbSize * 0.5;
        const thumbY = trackY + sl.track.h * 0.5 - thumbSize * 0.5;
        this.sdf.push({
          x: thumbX,
          y: thumbY,
          w: thumbSize,
          h: thumbSize,
          radius: thumbSize * 0.5,
          borderWidth: 2,
          fill: isLight ? [1, 1, 1, 0.98] : p.surfaceContainerHighest,
          stroke: p.primary,
          glass: 0.72,
        });
      }
    } else {
      // EXPORT TAB: 6 Device Size Cards + Custom W×H + Swap + Overlay Mode
      const szHdrY = wp.sizeHeaderY + offY;
      this.text.drawText('OUTPUT SIZE', wp.widthInput.x + 2, szHdrY + 2, secLabelStyle, p.onSurfaceVariant);
      this.text.drawText(
        `${ratioStr} · ${orientLabel}`,
        wp.swapBtn.x + wp.swapBtn.w,
        szHdrY + 2,
        { family: 'mono', weight: 500, size: 11 },
        p.onSurfaceVariant,
        'right',
      );

      for (let i = 0; i < wp.sizePresets.length; i++) {
        const r = wp.sizePresets[i];
        const ry = r.y + offY;
        const sz = WALLPAPER_SIZE_PRESETS[i];
        const active = exp.width === sz.width && exp.height === sz.height;
        const hov = this.getHoverSpring(`wp-size-${i}`).value;
        this.pushInteractivePill(
          `wp-size-${i}`,
          r.x,
          ry,
          r.w,
          r.h,
          12,
          active ? p.primaryContainer : hov > 0.2 ? controlHoverFill : controlFill,
          active ? withAlpha(p.primary, isLight ? 0.75 : 0.68) : strokeIdle,
          active ? 1.5 : 1,
          active ? 0.38 : 0.72,
        );
        this.text.drawText(
          sz.label,
          r.x + 12,
          ry + 9,
          { family: 'sans', weight: active ? 700 : 600, size: 12.5 },
          active ? p.onPrimaryContainer : p.onSurface,
          'left',
          r.w - 24,
        );
        this.text.drawText(
          `${sz.width} × ${sz.height}`,
          r.x + 12,
          ry + 28,
          { family: 'mono', weight: 500, size: 11 },
          active ? withAlpha(p.onPrimaryContainer, 0.82) : p.onSurfaceVariant,
          'left',
          r.w - 24,
        );
      }

      // Custom Width × Height + Swap
      const wi = wp.widthInput;
      const hi = wp.heightInput;
      const sw = wp.swapBtn;
      const dimY = wi.y + offY;
      const wFocused = this.wallpaperFocusedField === 'width';
      const hFocused = this.wallpaperFocusedField === 'height';
      const wHov = this.getHoverSpring('wp-width-input').value;
      const hHov = this.getHoverSpring('wp-height-input').value;
      const swHov = this.getHoverSpring('wp-swap-orient').value;

      this.pushInteractivePill(
        'wp-width-input',
        wi.x,
        dimY,
        wi.w,
        wi.h,
        11,
        controlFill,
        wFocused ? p.primary : wHov > 0.2 ? p.outline : strokeIdle,
        wFocused ? 2 : 1,
        0.72,
      );
      this.text.drawText('W', wi.x + 12, dimY + (wi.h - 11.5) * 0.5, secLabelStyle, p.onSurfaceVariant);
      this.text.drawText(
        wFocused ? `${this.wallpaperEditBuffer}${blinkOn ? '|' : ''}` : `${exp.width}`,
        wi.x + wi.w - 12,
        dimY + (wi.h - 13) * 0.5,
        FONT_MONO_MD,
        p.onSurface,
        'right',
      );

      this.text.drawText(
        '×',
        wi.x + wi.w + (hi.x - (wi.x + wi.w)) * 0.5,
        dimY + (wi.h - 14) * 0.5,
        { family: 'sans', weight: 600, size: 14 },
        p.onSurfaceVariant,
        'center',
      );

      this.pushInteractivePill(
        'wp-height-input',
        hi.x,
        dimY,
        hi.w,
        hi.h,
        11,
        controlFill,
        hFocused ? p.primary : hHov > 0.2 ? p.outline : strokeIdle,
        hFocused ? 2 : 1,
        0.72,
      );
      this.text.drawText('H', hi.x + 12, dimY + (hi.h - 11.5) * 0.5, secLabelStyle, p.onSurfaceVariant);
      this.text.drawText(
        hFocused ? `${this.wallpaperEditBuffer}${blinkOn ? '|' : ''}` : `${exp.height}`,
        hi.x + hi.w - 12,
        dimY + (hi.h - 13) * 0.5,
        FONT_MONO_MD,
        p.onSurface,
        'right',
      );

      this.pushInteractivePill(
        'wp-swap-orient',
        sw.x,
        dimY,
        sw.w,
        sw.h,
        11,
        swHov > 0.2 ? controlHoverFill : controlFill,
        strokeIdle,
        1,
        0.78,
      );
      this.text.drawText(
        '⇄',
        sw.x + sw.w * 0.5,
        dimY + (sw.h - 16) * 0.5,
        { family: 'sans', weight: 600, size: 16 },
        p.onSurface,
        'center',
      );

      // Preview Overlay Mode switcher inside Export tab
      const eoHdrY = wp.exportOverlayHeaderY + offY;
      this.text.drawText('PREVIEW OVERLAY', wi.x + 2, eoHdrY + 2, secLabelStyle, p.onSurfaceVariant);
      this.text.drawText(
        'PNG exports clean',
        sw.x + sw.w,
        eoHdrY + 2,
        { family: 'mono', weight: 500, size: 10.5 },
        withAlpha(p.onSurfaceVariant, 0.78),
        'right',
      );
      for (let i = 0; i < wp.exportOverlayTabs.length; i++) {
        const r = wp.exportOverlayTabs[i];
        const ry = r.y + offY;
        const ov = WALLPAPER_OVERLAY_MODES[i];
        const active = exp.overlayMode === ov.id;
        const hov = this.getHoverSpring(`wp-export-overlay-${i}`).value;
        const isFirst = i === 0;
        const isLast = i === wp.exportOverlayTabs.length - 1;
        this.pushInteractiveCorners(
          `wp-export-overlay-${i}`,
          r.x,
          ry,
          r.w,
          r.h,
          isFirst ? 12 : 4,
          isLast ? 12 : 4,
          isLast ? 12 : 4,
          isFirst ? 12 : 4,
          active ? p.secondaryContainer : hov > 0.2 ? controlHoverFill : controlFill,
          active ? withAlpha(p.primary, 0.45) : strokeIdle,
          1,
          0.78,
        );
        this.text.drawText(
          ov.label,
          r.x + r.w * 0.5,
          ry + (r.h - 12) * 0.5,
          { family: 'sans', weight: active ? 700 : 500, size: 12 },
          active ? p.onSecondaryContainer : p.onSurface,
          'center',
        );
      }
    }

    // 5. Persistent Bottom Action Row: Download PNG (Thick Crystal) + Apply to Site + Reset
    const dl = wp.downloadBtn;
    const ap = wp.applyBtn;
    const rs = wp.resetBtn;
    const dlY = dl.y + offY;
    const apY = ap.y + offY;
    const rsY = rs.y + offY;
    const isAppliedCurrent =
      this.appliedWallpaper !== null &&
      serializeWallpaperConfig(this.appliedWallpaper) === serializeWallpaperConfig(cfg);
    const hasAppliedAny = this.appliedWallpaper !== null;
    const apHov = this.getHoverSpring('wp-apply-site').value;
    const rsHov = this.getHoverSpring('wp-reset-site').value;

    if (bp === 'mobile') {
      this.pushInteractivePill(
        'wp-download-png',
        dl.x,
        dlY,
        dl.w,
        dl.h,
        dl.h * 0.5,
        p.primary,
        undefined,
        0,
        0.96,
        0.95,
      );
      this.pushInteractiveCorners(
        'wp-apply-site',
        ap.x,
        apY,
        ap.w,
        ap.h,
        22,
        6,
        6,
        22,
        isAppliedCurrent ? p.primaryContainer : apHov > 0.2 ? controlHoverFill : controlFill,
        isAppliedCurrent ? withAlpha(p.primary, 0.52) : strokeIdle,
        1,
        0.86,
      );
      this.pushInteractiveCorners(
        'wp-reset-site',
        rs.x,
        rsY,
        rs.w,
        rs.h,
        6,
        22,
        22,
        6,
        rsHov > 0.2 ? controlHoverFill : controlFill,
        strokeIdle,
        1,
        0.82,
      );
    } else {
      this.pushInteractiveCorners(
        'wp-download-png',
        dl.x,
        dlY,
        dl.w,
        dl.h,
        24,
        6,
        6,
        24,
        p.primary,
        undefined,
        0,
        0.96,
        0.95,
      );
      this.pushInteractiveCorners(
        'wp-apply-site',
        ap.x,
        apY,
        ap.w,
        ap.h,
        6,
        6,
        6,
        6,
        isAppliedCurrent ? p.primaryContainer : apHov > 0.2 ? controlHoverFill : controlFill,
        isAppliedCurrent ? withAlpha(p.primary, 0.52) : strokeIdle,
        1,
        0.86,
      );
      this.pushInteractiveCorners(
        'wp-reset-site',
        rs.x,
        rsY,
        rs.w,
        rs.h,
        6,
        24,
        24,
        6,
        rsHov > 0.2 ? controlHoverFill : controlFill,
        strokeIdle,
        1,
        0.82,
      );
    }

    const dlLbl = 'Download PNG';
    const dlTw = this.text.measureWidth(dlLbl, FONT_BTN);
    const dlStart = dl.x + (dl.w - (15 + 7 + dlTw)) * 0.5;
    this.sdf.pushIcon(SdfIconId.Download, dlStart + 7.5, dlY + dl.h * 0.5, 14, p.onPrimary);
    this.text.drawText(dlLbl, dlStart + 22, dlY + (dl.h - 14) * 0.5, FONT_BTN, p.onPrimary);

    const apLbl = isAppliedCurrent ? 'Applied' : 'Apply to Site';
    const apStyle: TextStyle = { family: 'sans', weight: 600, size: 13.5 };
    const apInk = isAppliedCurrent ? p.onPrimaryContainer : p.onSurface;
    if (isAppliedCurrent) {
      const apTw = this.text.measureWidth(apLbl, apStyle);
      const apStart = ap.x + (ap.w - (14 + 6 + apTw)) * 0.5;
      this.sdf.pushIcon(SdfIconId.Check, apStart + 7, apY + ap.h * 0.5, 13, apInk);
      this.text.drawText(apLbl, apStart + 20, apY + (ap.h - 13.5) * 0.5, apStyle, apInk);
    } else {
      this.text.drawText(apLbl, ap.x + ap.w * 0.5, apY + (ap.h - 13.5) * 0.5, apStyle, apInk, 'center', ap.w - 10);
    }

    this.text.drawText(
      'Reset',
      rs.x + rs.w * 0.5,
      rsY + (rs.h - 13) * 0.5,
      { family: 'sans', weight: 600, size: 13 },
      hasAppliedAny ? p.onSurface : withAlpha(p.onSurfaceVariant, 0.65),
      'center',
    );

    return previewFrame;
  }

  private renderWallpaperFrameOverlay(
    frame: Rect,
    frameRadius: number,
    viewportW: number,
    viewportH: number,
    p: M3Palette,
  ): number {
    let calls = 0;
    const isDark = p.mode === 'dark';
    const mode = this.wallpaperExportSpec.overlayMode;

    // Crisp architectural hairline bezel around the rendered artwork
    this.sdf.begin();
    this.sdf.push({
      x: frame.x,
      y: frame.y,
      w: frame.w,
      h: frame.h,
      radius: frameRadius,
      borderWidth: 1.25,
      fill: [0, 0, 0, 0],
      stroke: isDark ? [1, 1, 1, 0.22] : [0.06, 0.08, 0.07, 0.16],
      glass: 0,
    });

    if (mode !== 'clean') {
      const isPortrait = frame.h >= frame.w;
      const fg: RGBA = [0.98, 0.99, 0.98, 0.96];
      const shadow: RGBA = [0.03, 0.05, 0.04, 0.55];
      const fgMuted: RGBA = [0.95, 0.97, 0.96, 0.84];

      // Subtle camera cutout for portrait phone preview
      if (isPortrait && frame.w >= 140) {
        const camR = Math.max(4, Math.min(6, frame.w * 0.022));
        this.sdf.push({
          x: frame.x + frame.w * 0.5 - camR,
          y: frame.y + 10,
          w: camR * 2,
          h: camR * 2,
          radius: camR,
          fill: [0.03, 0.04, 0.04, 0.86],
          glass: 0,
        });
      }

      // Status bar across Lockscreen & Homescreen
      const statusSize = Math.max(9.5, Math.min(11.5, frame.w * 0.038));
      const statusStyle: TextStyle = { family: 'mono', weight: 600, size: statusSize };
      const padX = Math.max(14, Math.min(22, frame.w * 0.07));
      this.text.drawText('13:42', frame.x + padX, frame.y + 11, statusStyle, shadow);
      this.text.drawText('13:42', frame.x + padX, frame.y + 10, statusStyle, fgMuted);
      this.text.drawText('5G · 94%', frame.x + frame.w - padX, frame.y + 11, statusStyle, shadow, 'right');
      this.text.drawText('5G · 94%', frame.x + frame.w - padX, frame.y + 10, statusStyle, fgMuted, 'right');

      if (mode === 'lockscreen') {
        if (frame.h >= 220) {
          const fpSize = isPortrait ? Math.min(34, frame.w * 0.14) : 26;
          const fpY = frame.y + frame.h - (isPortrait ? 52 : 34);
          if (isPortrait) {
            this.sdf.push({
              x: frame.x + (frame.w - fpSize) * 0.5,
              y: fpY - fpSize * 0.5,
              w: fpSize,
              h: fpSize,
              radius: fpSize * 0.5,
              borderWidth: 1.5,
              fill: [0.05, 0.07, 0.06, 0.34],
              stroke: fgMuted,
              glass: 0,
            });
          }
        }

        const clockSize = isPortrait
          ? Math.max(36, Math.min(62, Math.round(frame.w * 0.23)))
          : Math.max(34, Math.min(54, Math.round(frame.h * 0.16)));
        const clockStyle: TextStyle = {
          family: 'sans',
          weight: 700,
          size: clockSize,
          letterSpacing: -2.0,
        };
        const clockY = frame.y + (isPortrait ? Math.round(frame.h * 0.16) : Math.round(frame.h * 0.20));
        const cx = frame.x + frame.w * 0.5;
        this.text.drawText('13:42', cx, clockY + 1.5, clockStyle, shadow, 'center');
        this.text.drawText('13:42', cx, clockY, clockStyle, fg, 'center');

        const dateStyle: TextStyle = {
          family: 'sans',
          weight: 500,
          size: Math.max(11, Math.min(14, Math.round(clockSize * 0.25))),
        };
        const dateY = clockY + clockSize + 6;
        this.text.drawText('Thu, Dec 12 · Yasvara 17', cx, dateY + 1, dateStyle, shadow, 'center');
        this.text.drawText('Thu, Dec 12 · Yasvara 17', cx, dateY, dateStyle, fgMuted, 'center');
      } else {
        // ---- ANDROID 17 MATERIAL 3 EXPRESSIVE HOMESCREEN PREVIEW ----
        const innerX = frame.x + padX;
        const innerW = frame.w - padX * 2;
        const glanceY = frame.y + Math.max(34, Math.round(frame.h * 0.085));
        const glanceStyle: TextStyle = {
          family: 'sans',
          weight: 600,
          size: Math.max(10.5, Math.min(13.5, Math.round(frame.w * 0.044))),
        };
        this.text.drawText('Thu, Dec 12 · 26°C', innerX, glanceY + 1, glanceStyle, shadow);
        this.text.drawText('Thu, Dec 12 · 26°C', innerX, glanceY, glanceStyle, fg);

        // Two Expressive M3 Home Widgets (Clock Widget + Battery Status Widget)
        const wGap = Math.max(8, Math.round(innerW * 0.045));
        const wW = Math.min(126, Math.floor((innerW - wGap) * 0.5));
        const wH = Math.min(92, Math.max(60, Math.round(wW * 0.78)));
        const wY = glanceY + Math.max(20, Math.round(frame.h * 0.045));
        const darkWidgetFill: RGBA = [0.11, 0.14, 0.12, 0.86];
        const lightWidgetFill: RGBA = [0.86, 0.93, 0.88, 0.86];

        // Left Widget: Bold M3 Expressive Clock Tile
        this.sdf.push({
          x: innerX,
          y: wY,
          w: wW,
          h: wH,
          radius: Math.min(20, wH * 0.24),
          fill: darkWidgetFill,
          glass: 0,
        });
        const wClkSize = Math.max(20, Math.min(34, Math.round(wH * 0.42)));
        this.text.drawText(
          '13:42',
          innerX + wW * 0.5,
          wY + Math.round((wH - wClkSize) * 0.5),
          { family: 'sans', weight: 700, size: wClkSize, letterSpacing: -1.2 },
          [0.95, 0.98, 0.95, 0.96],
          'center',
        );

        // Right Widget: M3 Expressive Battery Gauge Tile
        const rx = innerX + wW + wGap;
        this.sdf.push({
          x: rx,
          y: wY,
          w: wW,
          h: wH,
          radius: Math.min(20, wH * 0.24),
          fill: darkWidgetFill,
          glass: 0,
        });
        const barPad = Math.max(8, Math.round(wW * 0.11));
        const barH = Math.max(10, Math.round(wH * 0.20));
        this.sdf.push({
          x: rx + barPad,
          y: wY + barPad,
          w: wW - barPad * 2,
          h: barH,
          radius: barH * 0.35,
          fill: [0.34, 0.38, 0.36, 0.75],
          glass: 0,
        });
        this.sdf.push({
          x: rx + barPad,
          y: wY + barPad,
          w: (wW - barPad * 2) * 0.82,
          h: barH,
          radius: barH * 0.35,
          fill: withAlpha(p.primaryContainer, 0.95),
          glass: 0,
        });
        const batSize = Math.max(14, Math.min(22, Math.round(wH * 0.28)));
        this.text.drawText(
          '94%',
          rx + wW * 0.5,
          wY + wH - batSize - Math.max(9, Math.round(wH * 0.14)),
          { family: 'sans', weight: 700, size: batSize },
          [0.94, 0.98, 0.95, 0.95],
          'center',
        );

        // Bottom Search Pill + 5-Icon Themed App Dock
        const searchH = Math.max(20, Math.min(28, Math.round(frame.h * 0.058)));
        const searchY = frame.y + frame.h - 20 - searchH;
        const dockW = Math.min(innerW, isPortrait ? innerW : Math.min(300, frame.w * 0.62));
        const dockX = frame.x + (frame.w - dockW) * 0.5;
        this.sdf.push({
          x: dockX,
          y: searchY,
          w: dockW,
          h: searchH,
          radius: searchH * 0.5,
          fill: lightWidgetFill,
          glass: 0,
        });
        // Tiny G dot inside search pill
        const gDot = Math.max(7, Math.round(searchH * 0.38));
        this.sdf.push({
          x: dockX + 10,
          y: searchY + (searchH - gDot) * 0.5,
          w: gDot,
          h: gDot,
          radius: gDot * 0.5,
          fill: p.primary,
          glass: 0,
        });

        // 5 Tonal M3 App Icons Row right above Search Pill
        const iconCount = 5;
        const iconSize = Math.max(18, Math.min(30, Math.floor((dockW - 32) / iconCount)));
        const iconGap = iconCount > 1 ? (dockW - iconCount * iconSize) / (iconCount - 1) : 0;
        const iconY = searchY - iconSize - Math.max(10, Math.round(frame.h * 0.022));
        const icons: readonly SdfIconId[] = [
          SdfIconId.PhoneOutline,
          SdfIconId.Search,
          SdfIconId.Play,
          SdfIconId.Glass,
          SdfIconId.Android,
        ];
        for (let k = 0; k < iconCount; k++) {
          const ix = dockX + k * (iconSize + iconGap);
          this.sdf.push({
            x: ix,
            y: iconY,
            w: iconSize,
            h: iconSize,
            radius: iconSize * 0.5,
            fill: lightWidgetFill,
            glass: 0,
          });
          this.sdf.pushIcon(
            icons[k],
            ix + iconSize * 0.5,
            iconY + iconSize * 0.5,
            iconSize * 0.46,
            [0.12, 0.18, 0.14, 0.92],
          );
        }
      }

      // Bottom Android gesture nav bar
      if (frame.h >= 200) {
        const barW = Math.min(92, frame.w * 0.34);
        this.sdf.push({
          x: frame.x + (frame.w - barW) * 0.5,
          y: frame.y + frame.h - 10,
          w: barW,
          h: 3.5,
          radius: 1.75,
          fill: fgMuted,
          glass: 0,
        });
      }
    }

    calls += this.sdf.flush(viewportW, viewportH, this.elapsedSec);
    return calls;
  }

  private renderDeviceDownloadModal(
    w: number,
    h: number,
    currentFbo: WebGLFramebuffer | null,
    kacaUniforms: KacaUniformParams,
    skipBlur = false,
  ): number {
    let calls = 0;
    const p = this.palette;
    const bp = this.layout.breakpoint;
    const src = this.deviceDownloadSourceRect!;
    const dm = this.layout.deviceDownloadModal;
    const dst = dm.sheet;
    const dev = this.devices[this.deviceDownloadState.deviceIndex] ?? this.devices[0];
    const isZip = this.deviceDownloadState.activeTab === 'zip';
    const frame = computeSharedElementFrame(src, dst, this.deviceDownloadSpring.value, 26, 32, 16);
    const { x: mx, y: my, w: mw, h: mh } = frame.rect;

    // Subtle atmospheric scrim over serene Material You ambient blobs (background cards have flown away!)
    const scrimOpacity = (p.mode === 'light' ? 0.18 : 0.44) * frame.scrimAlpha;
    this.setStackedAdaptiveInk(false, kacaUniforms);
    this.sdf.begin();
    this.sdf.push({ x: 0, y: 0, w, h, fill: withAlpha(p.scrim, scrimOpacity) });
    calls += this.sdf.flush(w, h, this.elapsedSec);

    this.recaptureStackedGlassLayer(currentFbo, kacaUniforms, skipBlur);
    this.setStackedAdaptiveInk(false, kacaUniforms);

    this.sdf.begin();
    this.text.begin();

    this.sdf.push({
      x: mx,
      y: my,
      w: mw,
      h: mh,
      radius: frame.radius,
      borderWidth: 1,
      fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.88) : withAlpha(p.surfaceContainerHigh, 0.92),
      stroke: withAlpha(p.outlineVariant, 0.56),
      glass: 0.92,
    });

    if (frame.contentAlpha > 0.02) {
      const alpha = frame.contentAlpha;
      const pad = bp === 'mobile' ? 16 : 24;

      // Header: Device Name + Build Meta + Close button
      this.text.drawText(
        `${dev.name} · Downloads`,
        dst.x + pad,
        dst.y + 20,
        { family: 'sans', weight: 700, size: bp === 'mobile' ? 17 : 19, letterSpacing: -0.3 },
        withAlpha(p.onSurface, alpha),
        'left',
        dst.w - pad * 2 - 48,
      );
      this.text.drawText(
        `${dev.codename} · ${dev.branch} · ${dev.androidVersion} · ${dev.buildDate}`,
        dst.x + pad,
        dst.y + 44,
        FONT_MONO_SM,
        withAlpha(p.onSurfaceVariant, alpha),
        'left',
        dst.w - pad * 2 - 48,
      );

      const closeBtn = dm.closeBtn;
      const cHover = this.getHoverSpring('device-modal-close').value;
      this.pushInteractivePill(
        'device-modal-close',
        closeBtn.x,
        closeBtn.y,
        closeBtn.w,
        closeBtn.h,
        closeBtn.h * 0.5,
        cHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerLow,
        withAlpha(p.outlineVariant, alpha * 0.7),
        1,
        0,
      );
      this.sdf.pushIcon(
        SdfIconId.Close,
        closeBtn.x + closeBtn.w * 0.5,
        closeBtn.y + closeBtn.h * 0.5,
        14,
        withAlpha(p.onSurface, alpha),
      );

      // Connected M3 Expressive Segmented Tabs: [ Flashable ZIP | Partition Images (8) ]
      const zTab = dm.zipTab;
      const iTab = dm.imagesTab;
      const zHover = this.getHoverSpring('device-modal-tab-zip').value;
      const iHover = this.getHoverSpring('device-modal-tab-images').value;
      const segOuterR = zTab.h * 0.5;
      const segInnerR = 7;

      this.pushInteractiveCorners(
        'device-modal-tab-zip',
        zTab.x,
        zTab.y,
        zTab.w,
        zTab.h,
        segOuterR,
        isZip ? lerp(segInnerR, 12, zHover) : segInnerR,
        isZip ? lerp(segInnerR, 12, zHover) : segInnerR,
        segOuterR,
        isZip ? p.primary : zHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerLow,
        isZip ? undefined : withAlpha(p.outlineVariant, 0.55),
        isZip ? 0 : 1,
        0,
        isZip ? 0.92 : undefined,
      );
      this.text.drawText(
        'Flashable ZIP',
        zTab.x + zTab.w * 0.5,
        zTab.y + Math.round((zTab.h - 14) * 0.5),
        { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 13.5 },
        withAlpha(isZip ? p.onPrimary : p.onSurface, alpha),
        'center',
      );

      this.pushInteractiveCorners(
        'device-modal-tab-images',
        iTab.x,
        iTab.y,
        iTab.w,
        iTab.h,
        !isZip ? lerp(segInnerR, 12, iHover) : segInnerR,
        segOuterR,
        segOuterR,
        !isZip ? lerp(segInnerR, 12, iHover) : segInnerR,
        !isZip ? p.primary : iHover > 0.2 ? p.surfaceContainerHighest : p.surfaceContainerLow,
        !isZip ? undefined : withAlpha(p.outlineVariant, 0.55),
        !isZip ? 0 : 1,
        0,
        !isZip ? 0.92 : undefined,
      );
      this.text.drawText(
        `Partition Images (${dev.partitionImages.length})`,
        iTab.x + iTab.w * 0.5,
        iTab.y + Math.round((iTab.h - 14) * 0.5),
        { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 13.5 },
        withAlpha(!isZip ? p.onPrimary : p.onSurface, alpha),
        'center',
      );

      if (isZip) {
        // ---- TAB 1: FLASHABLE ROM ZIP ----
        const zc = dm.zipCard;
        const zip = dev.zipArtifact;
        const cPad = bp === 'mobile' ? 16 : 20;
        this.sdf.push({
          x: zc.x,
          y: zc.y,
          w: zc.w,
          h: zc.h,
          radius: 22,
          borderWidth: 1,
          fill: p.surfaceContainerLow,
          stroke: withAlpha(p.outlineVariant, 0.55),
          glass: 0,
        });

        this.sdf.push({
          x: zc.x + cPad,
          y: zc.y + 22,
          w: 8,
          h: 8,
          radius: 4,
          fill: p.primary,
        });
        this.text.drawText(
          'OFFICIAL FULL OTA · A/B CoW',
          zc.x + cPad + 14,
          zc.y + 18,
          FONT_MONO_SM,
          withAlpha(p.primary, alpha),
        );
        this.text.drawText(
          zip.sizeLabel,
          zc.x + zc.w - cPad,
          zc.y + 18,
          { family: 'mono', weight: 700, size: 12 },
          withAlpha(p.onSurface, alpha),
          'right',
        );

        this.text.drawText(
          zip.filename,
          zc.x + cPad,
          zc.y + 44,
          { family: 'mono', weight: 700, size: bp === 'mobile' ? 12.5 : 14.5 },
          withAlpha(p.onSurface, alpha),
          'left',
          zc.w - cPad * 2,
        );

        this.text.drawText(
          `SHA-256 · ${zip.sha256.slice(0, 20)}...${zip.sha256.slice(-12)}`,
          zc.x + cPad,
          zc.y + 72,
          FONT_MONO_SM,
          withAlpha(p.onSurfaceVariant, alpha),
          'left',
          zc.w - cPad * 2,
        );
        this.text.drawText(
          'Includes full system, vendor, product, boot, init_boot, and dtbo payload.',
          zc.x + cPad,
          zc.y + 96,
          { family: 'sans', weight: 400, size: bp === 'mobile' ? 11.5 : 12.5 },
          withAlpha(p.onSurfaceVariant, alpha),
          'left',
          zc.w - cPad * 2,
        );

        // Connected Download ROM ZIP | Copy SHA-256 buttons
        const zdBtn = dm.zipDownloadBtn;
        const zdHover = this.getHoverSpring('device-zip-download').value;
        this.pushInteractiveCorners(
          'device-zip-download',
          zdBtn.x,
          zdBtn.y,
          zdBtn.w,
          zdBtn.h,
          lerp(22, 14, zdHover),
          7,
          7,
          lerp(22, 14, zdHover),
          p.primary,
          undefined,
          0,
          0,
          0.96,
        );
        {
          const lbl = bp === 'mobile' ? 'Download ZIP' : 'Download ROM ZIP';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = zdBtn.x + (zdBtn.w - (15 + 7 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.Download, sx + 7.5, zdBtn.y + zdBtn.h * 0.5, 14, p.onPrimary);
          this.text.drawText(lbl, sx + 22, zdBtn.y + (zdBtn.h - 14) * 0.5, FONT_BTN, p.onPrimary);
        }

        const zsBtn = dm.zipCopyShaBtn;
        const zsHover = this.getHoverSpring('device-zip-copy-sha').value;
        const zsCol = zsHover > 0.2 ? p.onPrimaryContainer : p.onSecondaryContainer;
        this.pushInteractiveCorners(
          'device-zip-copy-sha',
          zsBtn.x,
          zsBtn.y,
          zsBtn.w,
          zsBtn.h,
          7,
          lerp(22, 14, zsHover),
          lerp(22, 14, zsHover),
          7,
          zsHover > 0.2 ? p.primaryContainer : p.secondaryContainer,
          undefined,
          0,
          0,
        );
        {
          const lbl = bp === 'mobile' ? 'SHA-256' : 'Copy SHA-256';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = zsBtn.x + (zsBtn.w - (14 + 7 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.Copy, sx + 7, zsBtn.y + zsBtn.h * 0.5, 14, zsCol);
          this.text.drawText(lbl, sx + 21, zsBtn.y + (zsBtn.h - 14) * 0.5, FONT_BTN, zsCol);
        }

        // ADB Sideload command strip
        const sl = dm.sideloadCard;
        this.sdf.push({
          x: sl.x,
          y: sl.y,
          w: sl.w,
          h: sl.h,
          radius: 18,
          borderWidth: 1,
          fill: p.surfaceContainerLow,
          stroke: withAlpha(p.outlineVariant, 0.52),
          glass: 0,
        });
        const slCopy = dm.zipCopySideloadBtn;
        const slHover = this.getHoverSpring('device-zip-copy-sideload').value;
        const slTextW = slCopy.x - sl.x - 28;
        this.text.drawText(
          'RECOVERY SIDELOAD',
          sl.x + 16,
          sl.y + 13,
          { family: 'mono', weight: 600, size: 10.5 },
          withAlpha(p.onSurfaceVariant, alpha),
        );
        this.text.drawText(
          zip.sideloadCmd,
          sl.x + 16,
          sl.y + 34,
          FONT_MONO_SM,
          withAlpha(p.onSurface, alpha),
          'left',
          slTextW,
        );
        this.pushInteractivePill(
          'device-zip-copy-sideload',
          slCopy.x,
          slCopy.y,
          slCopy.w,
          slCopy.h,
          slCopy.h * 0.5,
          slHover > 0.2 ? p.primaryContainer : p.surfaceContainerHighest,
          withAlpha(p.outlineVariant, 0.55),
          1,
          0,
        );
        {
          const col = slHover > 0.2 ? p.onPrimaryContainer : p.onSurface;
          this.sdf.pushIcon(SdfIconId.Copy, slCopy.x + 22, slCopy.y + slCopy.h * 0.5, 13, col);
          this.text.drawText('Copy', slCopy.x + 34, slCopy.y + 10, { family: 'sans', weight: 600, size: 12 }, col);
        }

        // Bottom shortcut to Partition Images picker
        const sw = dm.switchToImagesBtn;
        const swHover = this.getHoverSpring('device-switch-images').value;
        const swCol = swHover > 0.2 ? p.onPrimaryContainer : p.onSurface;
        this.pushInteractivePill(
          'device-switch-images',
          sw.x,
          sw.y,
          sw.w,
          sw.h,
          22,
          swHover > 0.2 ? p.primaryContainer : p.surfaceContainerLow,
          withAlpha(swHover > 0.2 ? p.primary : p.outlineVariant, 0.55),
          1,
          0,
        );
        this.text.drawText(
          bp === 'mobile'
            ? 'Pick individual .img files (boot, init_boot...)'
            : 'Need individual fastboot .img files? Pick boot, init_boot, vendor_boot, dtbo...',
          sw.x + 18,
          sw.y + 14,
          { family: 'sans', weight: 600, size: bp === 'mobile' ? 11.5 : 12.5 },
          withAlpha(swCol, alpha),
          'left',
          sw.w - 48,
        );
        this.sdf.pushIcon(SdfIconId.ChevronRight, sw.x + sw.w - 22, sw.y + sw.h * 0.5, 12, withAlpha(swCol, alpha));
      } else {
        // ---- TAB 2: SELECTABLE PARTITION IMAGES (boot, init_boot, vendor_boot, dtbo, recovery, vbmeta...) ----
        const images = dev.partitionImages;
        const selectedSet = new Set(this.deviceDownloadState.selectedImageIds);
        const summary = computeSelectedImagesSummary(this.deviceDownloadState.selectedImageIds, images);

        // Quick preset chips row
        for (let i = 0; i < dm.presetChips.length; i++) {
          const chip = dm.presetChips[i];
          const cId = `device-img-preset-${chip.id}`;
          const hover = this.getHoverSpring(cId).value;
          const isMatch =
            (chip.id === 'all' && selectedSet.size === images.length) ||
            (chip.id === 'clear' && selectedSet.size === 0) ||
            (chip.id === 'boot-init' &&
              selectedSet.size === 2 &&
              selectedSet.has('boot') &&
              selectedSet.has('init_boot')) ||
            (chip.id === 'clean' &&
              selectedSet.size === 4 &&
              selectedSet.has('boot') &&
              selectedSet.has('init_boot') &&
              selectedSet.has('vendor_boot') &&
              selectedSet.has('dtbo'));

          this.pushInteractivePill(
            cId,
            chip.rect.x,
            chip.rect.y,
            chip.rect.w,
            chip.rect.h,
            chip.rect.h * 0.5,
            isMatch
              ? p.primaryContainer
              : hover > 0.2
                ? p.surfaceContainerHighest
                : p.surfaceContainerLow,
            isMatch ? withAlpha(p.primary, 0.45) : withAlpha(p.outlineVariant, 0.55),
            1,
            0,
          );
          const chipLabel = chip.id === 'all' ? `All (${images.length})` : chip.label;
          this.text.drawText(
            chipLabel,
            chip.rect.x + chip.rect.w * 0.5,
            chip.rect.y + Math.round((chip.rect.h - 12) * 0.5),
            { family: 'sans', weight: isMatch ? 700 : 600, size: bp === 'mobile' ? 11 : 11.5 },
            withAlpha(isMatch ? p.onPrimaryContainer : p.onSurfaceVariant, alpha),
            'center',
          );
        }

        // 2x4 Selectable Partition Image Cards Grid
        for (let i = 0; i < Math.min(images.length, dm.imageCards.length); i++) {
          const img = images[i];
          const rect = dm.imageCards[i];
          const cardId = `device-img-card-${i}`;
          const hover = this.getHoverSpring(cardId).value;
          const isSelected = selectedSet.has(img.id);

          this.pushInteractivePill(
            cardId,
            rect.x,
            rect.y,
            rect.w,
            rect.h,
            16,
            isSelected
              ? p.primaryContainer
              : hover > 0.2
                ? p.surfaceContainerHighest
                : p.surfaceContainerLow,
            isSelected ? withAlpha(p.primary, 0.55) : withAlpha(p.outlineVariant, 0.52),
            isSelected ? 1.5 : 1,
            0,
          );

          const cbSize = bp === 'mobile' ? 18 : 20;
          const cbX = rect.x + (bp === 'mobile' ? 10 : 13);
          const cbY = rect.y + Math.round((rect.h - cbSize) * 0.5);
          this.sdf.push({
            x: cbX,
            y: cbY,
            w: cbSize,
            h: cbSize,
            radius: 6,
            borderWidth: isSelected ? 0 : 1.5,
            fill: isSelected ? p.primary : [0, 0, 0, 0],
            stroke: isSelected ? undefined : withAlpha(p.outline, 0.75),
          });
          if (isSelected) {
            this.sdf.pushIcon(SdfIconId.Check, cbX + cbSize * 0.5, cbY + cbSize * 0.5, 11, p.onPrimary);
          }

          const tx = cbX + cbSize + (bp === 'mobile' ? 8 : 11);
          const sizeW = bp === 'mobile' ? 0 : 56;
          const nameW = Math.max(60, rect.x + rect.w - tx - sizeW - 10);
          this.text.drawText(
            img.filename,
            tx,
            rect.y + (bp === 'mobile' ? 12 : 13),
            { family: 'mono', weight: 700, size: bp === 'mobile' ? 11.5 : 12.5 },
            withAlpha(isSelected ? p.onPrimaryContainer : p.onSurface, alpha),
            'left',
            nameW,
          );
          this.text.drawText(
            bp === 'mobile' ? `${img.sizeLabel} · ${img.role}` : img.role,
            tx,
            rect.y + (bp === 'mobile' ? 34 : 35),
            { family: 'sans', weight: 400, size: bp === 'mobile' ? 10.5 : 11.5 },
            withAlpha(isSelected ? withAlpha(p.onPrimaryContainer, 0.82) : p.onSurfaceVariant, alpha),
            'left',
            rect.x + rect.w - tx - 10,
          );
          if (bp !== 'mobile') {
            this.text.drawText(
              img.sizeLabel,
              rect.x + rect.w - 13,
              rect.y + 14,
              { family: 'mono', weight: 600, size: 11 },
              withAlpha(isSelected ? p.primary : p.onSurfaceVariant, alpha),
              'right',
            );
          }
        }

        // Bottom divider + live selection summary + connected [ Copy Fastboot | Download (N) ] dock
        this.sdf.push({
          x: dst.x + pad,
          y: dm.imagesDividerY,
          w: dst.w - pad * 2,
          h: 1,
          fill: withAlpha(p.outlineVariant, 0.5),
        });

        const summaryX = dst.x + pad;
        const summaryY = bp === 'mobile' ? dm.imagesDividerY + 10 : dm.imagesDownloadBtn.y + 4;
        const summaryW = bp === 'mobile' ? dst.w - pad * 2 : dm.imagesCopyCmdBtn.x - summaryX - 14;
        this.text.drawText(
          summary.count > 0
            ? `${summary.count} image${summary.count > 1 ? 's' : ''} selected · ${summary.totalLabel}`
            : 'No images selected',
          summaryX,
          summaryY,
          { family: 'sans', weight: 700, size: bp === 'mobile' ? 12.5 : 13.5 },
          withAlpha(p.onSurface, alpha),
          'left',
          summaryW,
        );
        this.text.drawText(
          summary.count > 0 ? 'Fastboot flash ready · A/B QSSI 17.0' : 'Tap any .img card above to include',
          summaryX,
          summaryY + 20,
          FONT_MONO_SM,
          withAlpha(p.onSurfaceVariant, alpha),
          'left',
          summaryW,
        );

        const cpBtn = dm.imagesCopyCmdBtn;
        const cpHover = this.getHoverSpring('device-img-copy-cmd').value;
        const cpCol = summary.count === 0
          ? withAlpha(p.onSurfaceVariant, 0.6)
          : cpHover > 0.2
            ? p.onPrimaryContainer
            : p.onSecondaryContainer;
        this.pushInteractiveCorners(
          'device-img-copy-cmd',
          cpBtn.x,
          cpBtn.y,
          cpBtn.w,
          cpBtn.h,
          lerp(22, 14, cpHover),
          7,
          7,
          lerp(22, 14, cpHover),
          summary.count === 0
            ? p.surfaceContainerLow
            : cpHover > 0.2
              ? p.primaryContainer
              : p.secondaryContainer,
          undefined,
          0,
          0,
        );
        {
          const lbl = bp === 'mobile' ? 'Fastboot' : 'Copy Fastboot';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = cpBtn.x + (cpBtn.w - (14 + 7 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.Copy, sx + 7, cpBtn.y + cpBtn.h * 0.5, 13, cpCol);
          this.text.drawText(lbl, sx + 21, cpBtn.y + (cpBtn.h - 14) * 0.5, FONT_BTN, cpCol);
        }

        const dlBtn = dm.imagesDownloadBtn;
        const dlHover = this.getHoverSpring('device-img-download').value;
        const hasSel = summary.count > 0;
        const dlCol = hasSel ? p.onPrimary : withAlpha(p.onSurfaceVariant, 0.65);
        this.pushInteractiveCorners(
          'device-img-download',
          dlBtn.x,
          dlBtn.y,
          dlBtn.w,
          dlBtn.h,
          7,
          lerp(22, 14, dlHover),
          lerp(22, 14, dlHover),
          7,
          hasSel ? p.primary : p.surfaceContainerLow,
          undefined,
          0,
          0,
          hasSel ? 0.96 : undefined,
        );
        {
          const lbl = hasSel ? `Download (${summary.count})` : 'Select Images';
          const lw = this.text.measureWidth(lbl, FONT_BTN);
          const sx = dlBtn.x + (dlBtn.w - (15 + 7 + lw)) * 0.5;
          this.sdf.pushIcon(SdfIconId.Download, sx + 7.5, dlBtn.y + dlBtn.h * 0.5, 14, dlCol);
          this.text.drawText(lbl, sx + 22, dlBtn.y + (dlBtn.h - 14) * 0.5, FONT_BTN, dlCol);
        }
      }
    }

    calls += this.sdf.flush(w, h, this.elapsedSec);
    calls += this.text.flush(w, h);
    return calls;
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
    this.genWallpaper.dispose();
    this.heroDoodle.dispose();
    this.boot.dispose();
    this.wave.dispose();
    this.phone.dispose();
    this.archShader.dispose();
    this.framefxMedia.destroy();
    this.privacyShader.dispose();
    this.bentoShader.dispose();
  }
}
