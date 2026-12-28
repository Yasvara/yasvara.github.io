import type { CompiledComposeBundle } from '../compose/composeIR';
import { ComposeWebGLSurface } from '../compose/ComposeSurface';
import { registerNetworkWakeListener } from '../compose/kotlinStdlibNetwork';
import {
  ARCH_CHAPTERS,
  BENTO_SUBSYSTEMS,
  DeviceRelease,
  FALLBACK_DEVICES,
  FALLBACK_REPOS,
  FOUNDER_PROFILE,
  getTabIndex,
  NAV_ITEMS,
  PageTab,
  PRIVACY_CHAPTERS,
  RepoEntry,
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
  buildBaselineGitCommits,
  fetchLiveYasvaraGitFeed,
  LiveGitCommit,
  parseStaticGitSnapshot,
  selectRecentCommitsForShowcase,
} from '../data/liveGitFeed';
import {
  AospWidgetState,
  createAospWidgetState,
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
import { createSafeWebGL2Context, detectSoftwareWebGL } from '../engine/glUtils';
import {
  createHeroDoodleState,
  HeroDoodleBounds,
  HeroDoodleState,
  stepHeroDoodleState,
  triggerHeroDoodleMorph,
} from '../engine/heroDoodle';
import { InputController } from '../engine/input';
import { KacaBackdropPipeline } from '../engine/kacaBlur';
import {
  computeLayerParallaxPx,
  createParallaxState,
  getKacaArchetypeSpec,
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
  computeWallpaperExploreStickyState,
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
import { computeNavScrollMorph, computeNavScrollTarget } from '../engine/motionPrimitives';
import { OpticalCursorController } from '../engine/opticalCursor';
import { computeScrollChoreography, ScrollChoreography, ScrollController } from '../engine/scroll';
import { SdfBatchRenderer, SdfIconId, SdfShapeType } from '../engine/sdfBatch';
import { clamp, lerp, Spring, SPRING_PRESETS } from '../engine/spring';
import { TextEngine, TextStyle } from '../engine/textEngine';
import {
  DirectionalSwapController,
  evaluateIconMotion,
  LiquidBarController,
} from '../engine/uiMotion';
import {
  buildWallpaperFilename,
  clampExportDimensions,
  computeSeamlessLoopState,
  createConfigFromTheme,
  createDefaultExportSpec,
  createDefaultWallpaperConfig,
  decodeSeedCode,
  deserializeWallpaperConfig,
  encodeSeedCode,
  generateRandomSeed24,
  getThemesForEngine,
  getThemeSpec,
  getWallpaperEngineSpec,
  serializeWallpaperConfig,
  WALLPAPER_ENGINES,
  WALLPAPER_INSPECTOR_TABS,
  WALLPAPER_LOOP_DURATIONS,
  WALLPAPER_MOTION_MODES,
  WALLPAPER_OVERLAY_MODES,
  WALLPAPER_PALETTES,
  WALLPAPER_SIZE_PRESETS,
  WALLPAPER_SLIDERS,
  WALLPAPER_THEMES_PER_PAGE,
  WALLPAPER_TONE_MODES,
  WallpaperConfig,
  WallpaperEngineId,
  WallpaperExportSpec,
  WallpaperInspectorTab,
  WallpaperLoopDuration,
  WallpaperMotionMode,
  WallpaperOverlayMode,
  WallpaperPaletteId,
  WallpaperToneMode,
} from '../engine/wallpaperEngine';
import {
  appendWallpaperFeedBatch,
  createInitialWallpaperFeed,
  WALLPAPER_EXPLORE_PALETTES,
  WALLPAPER_FEED_AUTO_SCROLL_MAX,
  WALLPAPER_FEED_BATCH_COUNT,
  WALLPAPER_FEED_FILTERS,
  WALLPAPER_FEED_INITIAL_COUNT,
  WALLPAPER_VIEW_MODES,
  WallpaperExplorePaletteFilter,
  WallpaperFeedFilter,
  WallpaperFeedItem,
  WallpaperViewMode,
} from '../engine/wallpaperFeed';
import { fetchCompressedJson } from '../engine/gzipStream';
import { getYasvaraWasmKernel } from '../engine/wasmKernel';
import type { WebGpuComputeReport } from '../engine/webgpuCompute';
import { ArchSchematicRenderer } from '../scenes/archSchematicShader';
import { BentoMicroShaderRenderer } from '../scenes/bentoMicroShaders';
import { BootRevealRenderer } from '../scenes/bootShader';
import { ExpressiveBackdropRenderer } from '../scenes/expressiveBackdrop';
import { GenerativeWallpaperRenderer } from '../scenes/generativeWallpaperRenderer';
import { HeroTitleDoodleRenderer } from '../scenes/heroDoodleShader';
import { PhoneHardwareRenderer } from '../scenes/phoneRenderer';
import { PrivacySchematicRenderer } from '../scenes/privacySchematicShader';
import { RadialWaveTransition } from '../scenes/waveTransition';
import type { YasvaraRenderContext } from './appContext';
import {
  AnimatedIconOptions,
  FONT_MONO_SM,
  LiquidBarCapsuleOptions,
  YasvaraHost,
} from './appTypography';
import { SandboxOverlayRenderer } from './SandboxOverlay';
import {
  applyCompiledBundle,
  createDefaultSandboxState,
  getActiveApp,
  SandboxAppId,
  SandboxState,
  selectSandboxApp,
} from './sandboxState';
import {
  renderDevicesSection,
  renderFooterSection,
  renderPageHeader,
  renderTeamSection,
} from './sections/devicesTeamFooterRenderer';
import {
  renderFeaturesBentoSection,
  renderFeatureSearchSection,
  renderSecuritySection,
  VisibleBentoShader,
} from './sections/featuresSectionRenderer';
import { renderHomeHeroSection } from './sections/homeSectionRenderer';
import { renderBentoDetailModal, renderDeviceDownloadModal } from './sections/modalsRenderer';
import {
  NavbarRenderState,
  pushFloatingNavbarControls,
  pushFloatingNavbarShell,
  pushGlassPopoverMenu,
  renderToastNotification,
} from './sections/navbarRenderer';
import { pushSplitStageUI } from './sections/splitStageRenderer';
import {
  pushWallpaperExploreGrid,
  pushWallpaperExploreStickyToolbar,
  pushWallpaperModeBar,
  renderWallpaperExploreOverlays,
  WallpaperExploreCardSlot,
} from './sections/wallpaperExploreRenderer';
import {
  pushWallpaperStudioUI,
  renderWallpaperFrameOverlay,
} from './sections/wallpaperStudioRenderer';

export type { YasvaraHost, YasvaraStartupStage } from './appTypography';

const ARCH_CHAPTER_FRACS = [0.08, 0.34, 0.66, 0.96] as const;
const PRIVACY_CHAPTER_FRACS = [0.05, 0.5, 0.95] as const;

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
  private readonly glassMenuSpring = new Spring(0, SPRING_PRESETS.rubber);
  private tabRevealProgress = 1;
  private readonly backdropTabSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private readonly backdropGlassSpring = new Spring(1, SPRING_PRESETS.expressiveSpatial);
  private backdropCraftProgress = 1;
  private palette: M3Palette = generateM3Palette('rimba', 'light');
  private devices: readonly DeviceRelease[] = FALLBACK_DEVICES;
  private repos: readonly RepoEntry[] = FALLBACK_REPOS;
  private maintainer: TeamMemberSpec = FOUNDER_PROFILE;
  private readonly webgpuReport: WebGpuComputeReport = {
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

  // Real loading uses #yasvara-loader until first WebGL2 frame paints, then hands off
  // seamlessly to the GPU M3 Expressive BootRevealRenderer (skipped on autostart/reducedMotion).
  private bootProgress = 0;
  private firstFramePainted = false;
  private mediaPreloaded = false;

  private readonly modeIconSpring = new Spring(0, SPRING_PRESETS.rubber);
  private readonly brandBounceSpring = new Spring(0, SPRING_PRESETS.rubber);
  private readonly heroTitleBounceSpring = new Spring(0, SPRING_PRESETS.rubber);
  private readonly heroDoodleMorphSpring = new Spring(0, SPRING_PRESETS.rubber);
  private heroDoodleState: HeroDoodleState = createHeroDoodleState();
  private lastHeroDoodleBounds: HeroDoodleBounds | null = null;
  private brandEasterEgg: BrandEasterEggState = createBrandEasterEggState();
  private aospWidgetState: AospWidgetState = createAospWidgetState();
  private readonly rustWidgetSpring = new Spring(1, SPRING_PRESETS.rubber);
  private readonly framefxWidgetSpring = new Spring(1, SPRING_PRESETS.rubber);
  private readonly liquidBars = new Map<string, LiquidBarController>();
  private readonly swaps = new Map<string, DirectionalSwapController>();
  private archChapterOverride: number | null = null;
  private archChapterTargetY = 0;
  private readonly archChapterSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private privacyChapterOverride: number | null = null;
  private privacyChapterTargetY = 0;
  private readonly privacyChapterSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private readonly navScrollSpring = new Spring(0, SPRING_PRESETS.expressiveSpatial);
  private readonly tabRevealSpring = new Spring(1, SPRING_PRESETS.expressiveSpatial);
  private readonly seedMorphSprings: Spring[] = YASVARA_SEEDS.map(
    (_, idx) => new Spring(idx === 0 ? 1 : 0, SPRING_PRESETS.rubber),
  );

  private readonly hoverSprings = new Map<string, Spring>();
  private readonly pressSprings = new Map<string, Spring>();
  private prevPressedId = '';

  private readonly phoneYawOffset = new Spring(0, SPRING_PRESETS.rubber);
  private readonly phonePitchOffset = new Spring(0.06, SPRING_PRESETS.rubber);
  private readonly phoneHintSpring = new Spring(1, SPRING_PRESETS.expressiveEffects);

  private repoCopySuccessUntil = -1;
  private seedCopySuccessUntil = -1;
  private recentCommits: readonly LiveGitCommit[] = selectRecentCommitsForShowcase(
    buildBaselineGitCommits(),
    5,
  );
  private gitRepoTotal = 0;
  private gitCommitTotal = 0;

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
  private sandboxBundlePromise: Promise<void> | null = null;

  private deviceDownloadState: DeviceDownloadState = createDeviceDownloadState();
  private deviceDownloadSourceRect: Rect | null = null;
  private readonly deviceDownloadSpring = new Spring(0, SPRING_PRESETS.sharedElement);

  private wallpaperViewMode: WallpaperViewMode = 'explore';
  private wallpaperFeedFilter: WallpaperFeedFilter = 'all';
  private wallpaperExplorePalette: WallpaperExplorePaletteFilter = 'curated';
  private wallpaperExploreTone: WallpaperToneMode = 'auto';
  private wallpaperExploreSearchQuery = '';
  private wallpaperExploreSearchFocused = false;
  private wallpaperExploreSavedOnly = false;
  private readonly wallpaperSavedThemeIds = new Set<string>(YasvaraApp.loadSavedWallpaperThemes());
  private readonly wallpaperFeedRevealSpring = new Spring(1, SPRING_PRESETS.expressiveSpatial);
  private wallpaperFeedSessionSeed = 0;
  private wallpaperFeed: WallpaperFeedItem[] = createInitialWallpaperFeed(
    'all',
    0,
    WALLPAPER_FEED_INITIAL_COUNT,
    'curated',
    'auto',
  );
  private wallpaperExplorePendingBakes = false;
  private wallpaperExploreFiltersOpen = false;
  private wallpaperConfig: WallpaperConfig = createDefaultWallpaperConfig();
  private wallpaperExportSpec: WallpaperExportSpec = createDefaultExportSpec();
  private wallpaperInspectorTab: WallpaperInspectorTab = 'themes';
  private wallpaperThemePage = 0;
  private wallpaperHistory: WallpaperConfig[] = [createDefaultWallpaperConfig()];
  private appliedWallpaper: WallpaperConfig | null = null;
  private wallpaperFocusedField: null | 'seed' | 'width' | 'height' = null;
  private wallpaperEditBuffer = '';
  private wallpaperLastExport = '';
  private wallpaperLoopExportProgress: number | null = null;

  private static loadSavedWallpaperThemes(): string[] {
    try {
      const storage = (globalThis as { localStorage?: Storage }).localStorage;
      if (!storage) return [];
      const raw = storage.getItem('yasvara_wp_favorites');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
    } catch {
      return [];
    }
  }

  private persistSavedWallpaperThemes(): void {
    try {
      const storage = (globalThis as { localStorage?: Storage }).localStorage;
      storage?.setItem('yasvara_wp_favorites', JSON.stringify(Array.from(this.wallpaperSavedThemeIds)));
    } catch {
      // Ignore storage quota or worker context
    }
  }

  private triggerWallpaperFeedReveal(): void {
    const startVal = this.reducedMotion || this.isSoftwareGl ? 1 : 0;
    this.wallpaperFeedRevealSpring.snap(startVal);
    this.wallpaperFeedRevealSpring.setTarget(1);
  }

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

    // Milestone 1: Initialize math/WASM kernel (with automatic pure-JS fallback on Brave Strict Shields)
    getYasvaraWasmKernel();
    host.onStartupStage?.('kernel');

    // Milestone 2: Progressive WebGL2 context acquisition safe for Opera, Opera GX, Brave, Safari & Firefox
    const gl = createSafeWebGL2Context(this.canvas);
    if (!gl) {
      throw new Error('WebGL2 context unavailable in this browser.');
    }
    this.gl = gl;
    host.onStartupStage?.('webgl');

    const sw = detectSoftwareWebGL(gl);
    this.isSoftwareGl = sw.isSoftware;
    this.rendererName = sw.rendererName;
    this.reducedMotion = host.reducedMotion;
    this.bootProgress = host.autostart || host.reducedMotion || this.isSoftwareGl ? 1 : 0;

    // Hydrate user's persisted Nusantara seed, Light/Dark mode, and Kaca Glass material immediately
    const initialSeed = host.initialSeed ?? 'rimba';
    const initialMode = host.initialMode ?? 'light';
    const initialGlass = host.initialGlass ?? KacaArchetype.LiquidRegular;
    this.kacaArchetype = initialGlass;
    this.backdropGlassSpring.snap(initialGlass > KacaArchetype.StockAosp ? 1 : 0);
    this.sandbox.seed = initialSeed;
    this.sandbox.mode = initialMode;
    this.palette = generateM3Palette(initialSeed, initialMode);
    this.modeIconSpring.snap(initialMode === 'dark' ? 1 : 0);
    for (let i = 0; i < this.seedMorphSprings.length; i++) {
      this.seedMorphSprings[i].snap(YASVARA_SEEDS[i].id === initialSeed ? 1 : 0);
    }

    this.backdropCraftProgress = host.autostart || this.reducedMotion || this.isSoftwareGl ? 1 : 0.72;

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
    host.onStartupStage?.('shaders');

    if (host.initialWallpaper) {
      const restored = deserializeWallpaperConfig(host.initialWallpaper);
      if (restored) {
        this.appliedWallpaper = restored;
        this.wallpaperConfig = restored;
        this.wallpaperThemePage = Math.floor(restored.variant / WALLPAPER_THEMES_PER_PAGE);
        this.wallpaperHistory = [restored];
      }
    }

    this.activeTab = host.initialTab ?? 'home';
    this.backdropTabSpring.snap(getTabIndex(this.activeTab));
    this.maybePreloadTabMedia(this.activeTab);
    this.layout = computePageLayout(
      host.viewportW,
      host.viewportH,
      this.repos.length,
      this.activeTab,
      false,
      0,
      this.wallpaperConfig.engine,
      this.wallpaperViewMode,
      this.wallpaperFeed.length,
      this.wallpaperThemePage,
      this.wallpaperExploreFiltersOpen,
    );
    this.lastChoreo = computeScrollChoreography(0, this.layout.height, this.layout.bounds);

    this.input = new InputController({
      hitTest: (x, y) => this.hitTest(x, y),
      onWheel: (dy) => {
        if (this.isAnyModalOpen()) return;
        this.skipBootIfRunning();
        this.archChapterOverride = null;
        this.privacyChapterOverride = null;
        this.scroll.addWheelDelta(dy);
      },
      onTouchScrollStart: () => {
        if (this.isAnyModalOpen()) return;
        this.skipBootIfRunning();
        this.archChapterOverride = null;
        this.privacyChapterOverride = null;
        this.scroll.beginTouchDrag();
      },
      onTouchScrollMove: (dy, nowMs) => {
        if (this.isAnyModalOpen()) return;
        this.scroll.moveTouchDrag(dy, nowMs);
      },
      onTouchScrollEnd: (nowMs) => {
        this.scroll.endTouchDrag(nowMs);
      },
      onClick: (target, cx, cy) => this.handleClick(target, cx, cy),
      onPhoneDrag: (dx, dy) => {
        this.skipBootIfRunning();
        this.phoneHintSpring.setTarget(0);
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
      this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    }

    this.setViewport(host.viewportW, host.viewportH, this.rawDpr);
    void this.loadData();
    void this.text.loadWebFonts(() => {
      this.host.onStartupStage?.('fonts');
      this.wake(0.6);
    });
    registerNetworkWakeListener(() => this.wake(0.8));
    this.syncDataAttributes();
    this.wake(1.2);
  }

  private maybePreloadTabMedia(tab: PageTab): void {
    if (this.mediaPreloaded) return;
    if (tab === 'features' || tab === 'team') {
      this.mediaPreloaded = true;
      this.framefxMedia.preloadAll();
    }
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

  private readonly onContextRestored = (): void => {
    if (this.destroyed) return;
    this.gl.enable(this.gl.BLEND);
    this.gl.blendFuncSeparate(
      this.gl.SRC_ALPHA,
      this.gl.ONE_MINUS_SRC_ALPHA,
      this.gl.ONE,
      this.gl.ONE_MINUS_SRC_ALPHA,
    );
    this.wake(1.0);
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
    for (const bar of this.liquidBars.values()) {
      bar.reset();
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
      this.wallpaperViewMode,
      this.wallpaperFeed.length,
      this.wallpaperThemePage,
      this.wallpaperExploreFiltersOpen,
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
      if (this.sandboxOverlay.handleWheel(deltaY, this.sandbox)) this.wake(0.8);
      return;
    }
    this.input.handleWheel(deltaY);
  }

  private applySemanticCursor(cursor: string): void {
    this.opticalCursor.setCursorKind(cursor);
    this.host.onCursor(cursor);
  }

  public onPointerDown(pointerId: number, x: number, y: number, pointerType: string): void {
    if (this.layout.breakpoint !== 'mobile' && pointerType === 'mouse') {
      this.opticalCursor.onPointerDown(x, y, pointerType);
    } else {
      this.opticalCursor.onPointerLeave();
    }
    if (this.sandbox.open) {
      this.skipBootIfRunning();
      if (this.sandboxOverlay.handlePointerDown(x, y, this.sandbox)) this.wake(1.0);
      return;
    }
    if (this.glassMenuOpen) {
      const m = this.layout.nav.glassMenu;
      const t = this.layout.nav.glassToggle;
      const inMenu = x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h;
      const inToggle = x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h;
      if (!inMenu && !inToggle) this.setGlassMenu(false);
    }
    this.input.handlePointerDown(pointerId, x, y, pointerType);
  }

  public onPointerMove(pointerId: number, x: number, y: number, pointerType = 'mouse', ts?: number): void {
    if (this.layout.breakpoint !== 'mobile' && pointerType === 'mouse') {
      this.opticalCursor.onPointerMove(x, y, pointerType);
    } else {
      this.opticalCursor.onPointerLeave();
    }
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
    this.input.handlePointerMove(pointerId, x, y, ts);
    this.wake(0.6);
  }

  public onPointerUp(pointerId: number, x: number, y: number, ts?: number): void {
    this.opticalCursor.onPointerUp();
    if (this.sandbox.open) {
      if (this.sandboxOverlay.handlePointerUp()) this.wake(1.0);
      return;
    }
    this.input.handlePointerUp(pointerId, x, y, ts);
  }

  public onPointerCancel(pointerId: number, ts?: number): void {
    this.opticalCursor.onPointerUp();
    if (this.sandbox.open) {
      this.sandboxOverlay.handlePointerUp();
      return;
    }
    this.input.handlePointerCancel(pointerId, ts);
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
    this.maybePreloadTabMedia(tab);
    this.archChapterOverride = null;
    this.privacyChapterOverride = null;
    this.featureSearchFocused = false;
    this.wallpaperFocusedField = null;
    this.tabRevealProgress = this.reducedMotion || this.isSoftwareGl ? 1 : 0;
    this.tabRevealSpring.snap(this.tabRevealProgress);
    this.tabRevealSpring.setTarget(1);
    if (this.isSoftwareGl) {
      this.backdropTabSpring.snap(getTabIndex(tab));
    } else {
      this.backdropTabSpring.setTarget(getTabIndex(tab));
    }
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.navScrollSpring.setTarget(0);
    if (notifyHost) this.host.onRouteChange?.(tab);
    this.syncDataAttributes();
    this.wake(1.2);
  }

  private jumpToArchChapter(index: number): void {
    const travel = Math.max(1, this.layout.bounds.archEnd - this.layout.bounds.archStart - this.viewportH);
    const frac = ARCH_CHAPTER_FRACS[index] ?? index / 3;
    const targetY = this.layout.bounds.archStart + travel * frac;
    this.archChapterOverride = index;
    this.archChapterTargetY = targetY;
    this.archChapterSpring.setTarget(index);
    this.getSwap('arch-tab').setState(index, index, this.reducedMotion || this.isSoftwareGl);
    this.scroll.scrollTo(targetY);
    this.syncDataAttributes();
    this.wake(1.8);
  }

  private jumpToPrivacyChapter(index: number): void {
    const travel = Math.max(1, this.layout.bounds.privacyEnd - this.layout.bounds.privacyStart - this.viewportH);
    const frac = PRIVACY_CHAPTER_FRACS[index] ?? index / 2;
    const targetY = this.layout.bounds.privacyStart + travel * frac;
    this.privacyChapterOverride = index;
    this.privacyChapterTargetY = targetY;
    this.privacyChapterSpring.setTarget(index);
    this.getSwap('privacy-tab').setState(index, index, this.reducedMotion || this.isSoftwareGl);
    this.scroll.scrollTo(targetY);
    this.syncDataAttributes();
    this.wake(1.8);
  }

  // ---- WALLPAPER MUTATORS ----

  private pushWallpaperHistory(cfg: WallpaperConfig): void {
    const code = encodeSeedCode(cfg.engine, cfg.seed, cfg.variant);
    this.wallpaperHistory = [
      cfg,
      ...this.wallpaperHistory.filter((item) => encodeSeedCode(item.engine, item.seed, item.variant) !== code),
    ].slice(0, 6);
  }

  private updateWallpaperSlider(sliderIndex: number, norm01: number): void {
    const spec = WALLPAPER_SLIDERS[sliderIndex];
    if (!spec) return;
    const v = spec.min + clamp(norm01, 0, 1) * (spec.max - spec.min);
    this.wallpaperConfig = { ...this.wallpaperConfig, [spec.id]: v };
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
      this.wallpaperConfig = { ...this.wallpaperConfig, engine: parsed.engine, variant: parsed.variant, seed: parsed.seed };
      if (engineChanged) this.recomputeLayout();
      this.pushWallpaperHistory(this.wallpaperConfig);
      this.showToast(`Loaded seed ${encodeSeedCode(parsed.engine, parsed.seed, parsed.variant)}`);
    } else if (field === 'width' || field === 'height') {
      const n = Number.parseInt(raw, 10);
      if (Number.isFinite(n) && n > 0) {
        const clamped =
          field === 'width'
            ? clampExportDimensions(n, this.wallpaperExportSpec.height)
            : clampExportDimensions(this.wallpaperExportSpec.width, n);
        this.wallpaperExportSpec = { ...this.wallpaperExportSpec, presetId: 'custom', width: clamped.width, height: clamped.height };
      }
    }
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperEngine(engine: WallpaperEngineId): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperConfig.engine === engine) return;
    const base = createConfigFromTheme(getThemesForEngine(engine)[0]);
    const next: WallpaperConfig = {
      ...base,
      paletteId: this.wallpaperConfig.paletteId,
      toneOverride: this.wallpaperConfig.toneOverride,
      motionMode: this.wallpaperConfig.motionMode,
      loopDuration: this.wallpaperConfig.loopDuration,
    };
    this.wallpaperConfig = next;
    this.wallpaperThemePage = 0;
    this.recomputeLayout();
    this.pushWallpaperHistory(next);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperVariant(variant: number): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const theme = getThemeSpec(this.wallpaperConfig.engine, variant);
    const base = createConfigFromTheme(theme);
    const next: WallpaperConfig = {
      ...base,
      paletteId: this.wallpaperConfig.paletteId,
      toneOverride: this.wallpaperConfig.toneOverride,
      motionMode: this.wallpaperConfig.motionMode,
      loopDuration: this.wallpaperConfig.loopDuration,
    };
    const nextPage = Math.floor(theme.variant / WALLPAPER_THEMES_PER_PAGE);
    const pageChanged = nextPage !== this.wallpaperThemePage;
    this.wallpaperConfig = next;
    this.wallpaperThemePage = nextPage;
    if (pageChanged) this.recomputeLayout();
    this.pushWallpaperHistory(next);
    this.showToast(`Style: ${theme.label}`);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperThemePage(page: number): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const totalPages = Math.max(1, Math.ceil(getThemesForEngine(this.wallpaperConfig.engine).length / WALLPAPER_THEMES_PER_PAGE));
    const clamped = Math.max(0, Math.min(totalPages - 1, page));
    if (clamped === this.wallpaperThemePage) return;
    this.wallpaperThemePage = clamped;
    this.recomputeLayout();
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperPalette(paletteId: WallpaperPaletteId): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    this.wallpaperConfig = { ...this.wallpaperConfig, paletteId };
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperToneOverride(tone: WallpaperToneMode): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperConfig.toneOverride === tone) return;
    this.wallpaperConfig = { ...this.wallpaperConfig, toneOverride: tone };
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperMotionMode(mode: WallpaperMotionMode): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperConfig.motionMode === mode) return;
    this.wallpaperConfig = { ...this.wallpaperConfig, motionMode: mode };
    this.showToast(
      mode === 'loop'
        ? `Live Loop active (${this.wallpaperConfig.loopDuration}s seamless cycle)`
        : 'Static museum still',
    );
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperLoopDuration(duration: WallpaperLoopDuration): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    this.wallpaperConfig = { ...this.wallpaperConfig, loopDuration: duration, motionMode: 'loop' };
    this.showToast(`Seamless loop set to ${duration}s`);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperInspectorTab(tab: WallpaperInspectorTab): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperInspectorTab === tab) return;
    this.wallpaperInspectorTab = tab;
    const tabIdx = Math.max(0, WALLPAPER_INSPECTOR_TABS.findIndex((t) => t.id === tab));
    this.getSwap('wp-inspector').setState(tab, tabIdx, this.reducedMotion || this.isSoftwareGl);
    this.rebuildHitTargets();
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperOverlay(mode: WallpaperOverlayMode): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperExportSpec.overlayMode === mode) return;
    this.wallpaperExportSpec = { ...this.wallpaperExportSpec, overlayMode: mode };
    this.syncDataAttributes();
    this.wake(0.8);
  }

  public setWallpaperViewMode(mode: WallpaperViewMode): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperViewMode === mode) return;
    this.wallpaperViewMode = mode;
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperFeedFilter(filter: WallpaperFeedFilter): void {
    this.skipBootIfRunning();
    if (this.wallpaperFeedFilter === filter) return;
    this.wallpaperFeedFilter = filter;
    this.wallpaperFeed = createInitialWallpaperFeed(
      filter,
      this.wallpaperFeedSessionSeed,
      WALLPAPER_FEED_INITIAL_COUNT,
      this.wallpaperExplorePalette,
      this.wallpaperExploreTone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    if (this.layout.breakpoint === 'mobile') {
      this.wallpaperExploreFiltersOpen = false;
    }
    this.triggerWallpaperFeedReveal();
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperExploreSearch(query: string): void {
    this.skipBootIfRunning();
    const cleaned = query.slice(0, 36);
    if (this.wallpaperExploreSearchQuery === cleaned) return;
    this.wallpaperExploreSearchQuery = cleaned;
    this.wallpaperFeed = createInitialWallpaperFeed(
      this.wallpaperFeedFilter,
      this.wallpaperFeedSessionSeed,
      Math.max(WALLPAPER_FEED_INITIAL_COUNT, 16),
      this.wallpaperExplorePalette,
      this.wallpaperExploreTone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    this.triggerWallpaperFeedReveal();
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public toggleWallpaperExploreSavedOnly(): void {
    this.skipBootIfRunning();
    this.wallpaperExploreSavedOnly = !this.wallpaperExploreSavedOnly;
    this.wallpaperFeed = createInitialWallpaperFeed(
      this.wallpaperFeedFilter,
      this.wallpaperFeedSessionSeed,
      Math.max(WALLPAPER_FEED_INITIAL_COUNT, 16),
      this.wallpaperExplorePalette,
      this.wallpaperExploreTone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    this.triggerWallpaperFeedReveal();
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public toggleWallpaperFavorite(index: number): void {
    this.skipBootIfRunning();
    const item = this.wallpaperFeed[index];
    if (!item) return;
    const wasSaved = this.wallpaperSavedThemeIds.has(item.themeId);
    if (wasSaved) {
      this.wallpaperSavedThemeIds.delete(item.themeId);
      this.showToast(`Removed ${item.themeLabel} from Saved`);
    } else {
      this.wallpaperSavedThemeIds.add(item.themeId);
      this.showToast(`Saved ${item.themeLabel}`);
    }
    this.persistSavedWallpaperThemes();
    if (this.wallpaperExploreSavedOnly) {
      this.wallpaperFeed = createInitialWallpaperFeed(
        this.wallpaperFeedFilter,
        this.wallpaperFeedSessionSeed,
        Math.max(WALLPAPER_FEED_INITIAL_COUNT, 16),
        this.wallpaperExplorePalette,
        this.wallpaperExploreTone,
        this.wallpaperExploreSearchQuery,
        this.wallpaperExploreSavedOnly,
        this.wallpaperSavedThemeIds,
      );
      this.recomputeLayout();
    }
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public setWallpaperExplorePalette(palette: WallpaperExplorePaletteFilter): void {
    this.skipBootIfRunning();
    if (this.wallpaperExplorePalette === palette) return;
    this.wallpaperExplorePalette = palette;
    this.wallpaperFeed = createInitialWallpaperFeed(
      this.wallpaperFeedFilter,
      this.wallpaperFeedSessionSeed,
      Math.max(WALLPAPER_FEED_INITIAL_COUNT, Math.min(24, this.wallpaperFeed.length)),
      palette,
      this.wallpaperExploreTone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    this.triggerWallpaperFeedReveal();
    this.recomputeLayout();
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public setWallpaperExploreTone(tone: WallpaperToneMode): void {
    this.skipBootIfRunning();
    if (this.wallpaperExploreTone === tone) return;
    this.wallpaperExploreTone = tone;
    this.wallpaperFeed = createInitialWallpaperFeed(
      this.wallpaperFeedFilter,
      this.wallpaperFeedSessionSeed,
      Math.max(WALLPAPER_FEED_INITIAL_COUNT, Math.min(24, this.wallpaperFeed.length)),
      this.wallpaperExplorePalette,
      tone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    this.triggerWallpaperFeedReveal();
    this.recomputeLayout();
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public shuffleWallpaperFeed(): void {
    this.skipBootIfRunning();
    this.wallpaperFeedSessionSeed = generateRandomSeed24(this.wallpaperFeedSessionSeed || 0x2a8f54);
    this.wallpaperFeed = createInitialWallpaperFeed(
      this.wallpaperFeedFilter,
      this.wallpaperFeedSessionSeed,
      WALLPAPER_FEED_INITIAL_COUNT,
      this.wallpaperExplorePalette,
      this.wallpaperExploreTone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    this.triggerWallpaperFeedReveal();
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.showToast('Shuffled wallpaper gallery');
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public loadMoreWallpapers(batchSize = WALLPAPER_FEED_BATCH_COUNT): void {
    this.skipBootIfRunning();
    const next = appendWallpaperFeedBatch(
      this.wallpaperFeed,
      this.wallpaperFeedFilter,
      this.wallpaperFeedSessionSeed,
      batchSize,
      this.wallpaperExplorePalette,
      this.wallpaperExploreTone,
      this.wallpaperExploreSearchQuery,
      this.wallpaperExploreSavedOnly,
      this.wallpaperSavedThemeIds,
    );
    if (next.length === this.wallpaperFeed.length) return;
    this.wallpaperFeed = next;
    this.recomputeLayout();
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public openFeedWallpaperInStudio(index: number): void {
    this.skipBootIfRunning();
    const item = this.wallpaperFeed[index];
    if (!item) return;
    this.wallpaperConfig = { ...item.config };
    this.wallpaperThemePage = Math.floor(item.config.variant / WALLPAPER_THEMES_PER_PAGE);
    this.pushWallpaperHistory(this.wallpaperConfig);
    this.wallpaperViewMode = 'studio';
    this.recomputeLayout();
    this.scroll.scrollTo(0, true);
    this.showToast(`Editing ${item.themeLabel} in Studio`);
    this.syncDataAttributes();
    this.wake(1.1);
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
      scale: 0.25 + (((nextSeed >>> 16) & 0xff) / 255) * 0.5,
      colorShift: (((nextSeed * 7) & 0xff) / 255 - 0.5) * 0.6,
      angle: ((nextSeed * 13) & 0xff) / 255,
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
    const matched = WALLPAPER_SIZE_PRESETS.find((s) => s.width === clamped.width && s.height === clamped.height);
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
    this.host.onPersistWallpaper?.(serializeWallpaperConfig(this.appliedWallpaper));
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

  public setWallpaperLoopExportProgress(progress: number | null, toastMessage?: string): void {
    this.wallpaperLoopExportProgress = progress;
    if (toastMessage) {
      this.showToast(toastMessage);
    }
    this.syncDataAttributes();
    this.wake(0.9);
  }

  public downloadWallpaperLoop(): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    if (this.wallpaperLoopExportProgress !== null) return;
    const exp = this.wallpaperExportSpec;
    const loopConfig: WallpaperConfig = { ...this.wallpaperConfig, motionMode: 'loop' };
    const filename = buildWallpaperFilename(loopConfig, exp.width, exp.height, 'webm');
    this.wallpaperLastExport = filename;
    this.wallpaperLoopExportProgress = 0;
    this.showToast(`Recording seamless ${loopConfig.loopDuration}s WebM loop...`);
    this.host.onExportWallpaperLoop?.(filename, exp.width, exp.height, loopConfig, this.palette);
    this.syncDataAttributes();
    this.wake(1.0);
  }

  public verifyAllWallpaperShaders(): {
    readonly total: number;
    readonly compiled: number;
    readonly failed: readonly { id: string; error: string }[];
  } {
    return this.genWallpaper.verifyAllStyleShaders();
  }

  public downloadWallpaperPng(): void {
    this.skipBootIfRunning();
    this.commitWallpaperInput();
    const exp = this.wallpaperExportSpec;
    const result = this.genWallpaper.renderToPixels(
      exp.width,
      exp.height,
      this.reducedMotion ? 0 : this.elapsedSec,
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

  // ---- GLASS, SEARCH, THEME, MODAL & SANDBOX CONTROLS ----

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
      this.backdropCraftProgress = prevIsGlass !== nextIsGlass ? (nextIsGlass ? 0.05 : 0.0) : 0.22;
    }
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
      this.rebuildHitTargets();
    }
    this.showToast(`Kaca · ${getKacaArchetypeSpec(next).label}`);
    this.host.onPersistTheme?.(this.palette.seed, this.palette.mode, this.kacaArchetype);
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
    if (category !== undefined) this.featureCategory = category;
    this.filteredFeatures = filterFeatures(this.featureSearchQuery, this.featureCategory);
    if (this.activeTab !== 'features') {
      this.activeTab = 'features';
      this.maybePreloadTabMedia('features');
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
    if (immediate) this.phoneYawOffset.snap(yaw);
    else this.phoneYawOffset.setTarget(yaw);
    this.wake(1.2);
  }

  public setSeed(seed: SeedId): void {
    const dot = this.layout.nav.seedDots.find((d) => d.id === seed);
    this.switchTheme(
      seed,
      this.palette.mode,
      dot ? dot.rect.x + dot.rect.w * 0.5 : this.viewportW * 0.8,
      dot ? dot.rect.y + dot.rect.h * 0.5 : 40,
    );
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
    void this.ensureSandboxBundleLoaded();
    this.wake(1.2);
  }

  private ensureSandboxBundleLoaded(): Promise<void> {
    if (this.sandbox.bundle.apps.length > 0) return Promise.resolve();
    if (this.sandboxBundlePromise) return this.sandboxBundlePromise;
    const binUrl = new URL('data/compiled-apps.bin', this.host.baseUrl).href;
    const jsonUrl = new URL('data/compiled-apps.json', this.host.baseUrl).href;
    this.sandboxBundlePromise = fetchCompressedJson<CompiledComposeBundle>(binUrl, jsonUrl)
      .then((bundle) => {
        if (this.destroyed) return;
        if (bundle && Array.isArray(bundle.apps) && bundle.apps.length > 0) {
          applyCompiledBundle(this.sandbox, bundle);
          this.wake(1.0);
        }
      })
      .catch(() => {
        this.sandboxBundlePromise = null;
      });
    return this.sandboxBundlePromise;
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
      this.wallpaperViewMode,
    );
  }

  private async loadData(): Promise<void> {
    try {
      const [devRes, repoRes, commitsRes] = await Promise.all([
        fetch(new URL('data/devices.json', this.host.baseUrl).href),
        fetch(new URL('data/repos.json', this.host.baseUrl).href),
        fetch(new URL('data/git-commits.json', this.host.baseUrl).href).catch(() => null),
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
      let snapshotIsFresh = false;
      if (commitsRes && commitsRes.ok) {
        const rawSnap = (await commitsRes.json()) as unknown;
        const parsedSnap = parseStaticGitSnapshot(rawSnap);
        if (parsedSnap && !this.destroyed) {
          this.recentCommits = selectRecentCommitsForShowcase(parsedSnap.commits, 5);
          this.gitRepoTotal = parsedSnap.orgRepoCounts.Yasvara + parsedSnap.orgRepoCounts['Yasvara-Devices'];
          this.gitCommitTotal = parsedSnap.commits.length;
          snapshotIsFresh = Date.now() - parsedSnap.fetchedAt < 6 * 60 * 60 * 1000;
        }
      }
      this.wake(0.6);

      // Only query live GitHub API automatically if the static CI snapshot is missing or stale (>6h)
      if (!snapshotIsFresh) {
        void fetchLiveYasvaraGitFeed()
          .then((snap) => {
            if (this.destroyed || snap.commits.length === 0) return;
            const picked = selectRecentCommitsForShowcase(snap.commits, 5);
            if (picked.length > 0) {
              this.recentCommits = picked;
            }
            const totalRepos = snap.orgRepoCounts.Yasvara + snap.orgRepoCounts['Yasvara-Devices'];
            if (totalRepos > 0) {
              this.gitRepoTotal = totalRepos;
            }
            if (snap.commits.length > 0) {
              this.gitCommitTotal = snap.commits.length;
            }
            this.wake(0.6);
          })
          .catch(() => {
            // Static CI snapshot remains active
          });
      }
    } catch {
      // Fallback data already active
    }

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
      // Dynamic avatars.githubusercontent.com fallback URL remains active
    }
  }

  // ---- SPRING & RENDER PRIMITIVE HELPERS ----

  private getHoverSpring(id: string): Spring {
    let s = this.hoverSprings.get(id);
    if (!s) {
      s = new Spring(0, SPRING_PRESETS.snappy);
      this.hoverSprings.set(id, s);
    }
    return s;
  }

  private getPressSpring(id: string): Spring {
    let s = this.pressSprings.get(id);
    if (!s) {
      s = new Spring(0, SPRING_PRESETS.rubber);
      this.pressSprings.set(id, s);
    }
    return s;
  }

  private getLiquidBar(key: string): LiquidBarController {
    let bar = this.liquidBars.get(key);
    if (!bar) {
      bar = new LiquidBarController();
      this.liquidBars.set(key, bar);
    }
    return bar;
  }

  private getSwap(key: string): DirectionalSwapController {
    let swap = this.swaps.get(key);
    if (!swap) {
      swap = new DirectionalSwapController();
      this.swaps.set(key, swap);
    }
    return swap;
  }

  private getEffectiveArchChapterIndex(choreo: ScrollChoreography): number {
    return this.archChapterOverride ?? choreo.archChapterIndex;
  }

  private getEffectivePrivacyChapterIndex(choreo: ScrollChoreography): number {
    return this.privacyChapterOverride ?? choreo.privacyChapterIndex;
  }

  private pushLiquidBarCapsule(
    key: string,
    rects: readonly Rect[],
    offsetY: number,
    opts: LiquidBarCapsuleOptions,
  ): void {
    if (rects.length === 0) return;
    const first = rects[0];
    const last = rects[rects.length - 1];
    const cap = this.getLiquidBar(key).getClampedCapsule(
      first.x,
      last.x + last.w,
      first.h,
      opts.maxStretchPx ?? 110,
      opts.minWidth ?? 12,
    );
    const cy = first.y + offsetY + (first.h - cap.h) * 0.5;
    const r = opts.radius !== undefined ? Math.min(opts.radius, cap.h * 0.5) : cap.h * 0.5;
    if (opts.interactiveId) {
      this.pushInteractivePill(
        opts.interactiveId,
        cap.x,
        cy,
        cap.w,
        cap.h,
        r,
        opts.fill,
        opts.stroke,
        opts.borderWidth ?? 0,
        opts.glass ?? 0.94,
        opts.thickGlass,
      );
    } else {
      this.sdf.push({
        x: cap.x,
        y: cy,
        w: cap.w,
        h: cap.h,
        radius: r,
        borderWidth: opts.borderWidth ?? 0,
        fill: opts.fill,
        stroke: opts.stroke,
        glass: opts.glass ?? 0,
        thickGlass: opts.thickGlass,
      });
    }
  }

  private pushAnimatedIcon(
    iconId: SdfIconId,
    cx: number,
    cy: number,
    size: number,
    color: RGBA,
    hoverId?: string,
    opts?: AnimatedIconOptions,
  ): void {
    const h = Math.max(hoverId ? this.getHoverSpring(hoverId).value : 0, opts?.extraHover ?? 0);
    const pr = hoverId ? (this.pressSprings.get(hoverId)?.value ?? 0) : 0;
    const m = evaluateIconMotion(iconId, h, pr, this.elapsedSec, this.reducedMotion, opts?.customParam);
    this.sdf.pushIcon(iconId, cx + m.offsetX, cy + m.offsetY, size * m.scale, color, m.param, undefined, opts?.adaptive);
  }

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
    const iconBox = style.size * 0.78;
    const visibleW = iconBox * 0.85;
    const cx = x + visibleW * 0.5;
    const cy = topY + style.size * 0.456 + logoOffsetY;
    const emblemTilt = clamp((logoScale - 1) * 4.5, 0, 1.2);
    this.sdf.pushIcon(SdfIconId.Emblem, cx, cy, iconBox * logoScale, logoColor, emblemTilt);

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
    const pVal = clamp(this.pressSprings.get(id)?.value ?? 0, -0.35, 1.28);
    const hVal = clamp(this.hoverSprings.get(id)?.value ?? 0, -0.22, 1.28);
    const pPos = clamp(pVal, 0, 1);
    const hoverSwell = hVal * (1 - pPos);
    // Volume-conserving anisotropic rubber squash-and-stretch:
    // squashes subtly wider & shorter when pressed, springs plump & taller on release recoil
    const scaleX = 1 - pVal * 0.012 + hoverSwell * 0.012;
    const scaleY = 1 - pVal * 0.056 + hoverSwell * 0.014;
    const sw = w * scaleX;
    const sh = h * scaleY;
    const sx = x + (w - sw) * 0.5;
    const sy = y + (h - sh) * 0.5 + pVal * 1.15 - hoverSwell * 0.85;
    const sr = Math.min(Math.min(sw, sh) * 0.5, Math.max(3, radius * (1 - pVal * 0.16)));
    this.sdf.push({
      x: sx,
      y: sy,
      w: sw,
      h: sh,
      radius: sr,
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
    const pVal = clamp(this.pressSprings.get(id)?.value ?? 0, -0.35, 1.28);
    const hVal = clamp(this.hoverSprings.get(id)?.value ?? 0, -0.22, 1.28);
    const pPos = clamp(pVal, 0, 1);
    const hoverSwell = hVal * (1 - pPos);
    const scaleX = 1 - pVal * 0.01 + hoverSwell * 0.011;
    const scaleY = 1 - pVal * 0.052 + hoverSwell * 0.013;
    const sw = w * scaleX;
    const sh = h * scaleY;
    const sx = x + (w - sw) * 0.5;
    const sy = y + (h - sh) * 0.5 + pVal * 1.1 - hoverSwell * 0.8;
    const rMul = clamp(1 - pVal * 0.15, 0.72, 1.12);
    const maxR = Math.min(sw, sh) * 0.5;
    this.sdf.push({
      x: sx,
      y: sy,
      w: sw,
      h: sh,
      shapeType: SdfShapeType.PerCornerRect,
      borderWidth,
      fill,
      stroke,
      glass,
      thickGlass,
      extra0: Math.min(maxR, rTL * rMul),
      extra1: Math.min(maxR, rTR * rMul),
      extra2: Math.min(maxR, rBR * rMul),
      extra3: Math.min(maxR, rBL * rMul),
      rippleX: useRip ? rip.originX : 0,
      rippleY: useRip ? rip.originY : 0,
      rippleRadius: useRip ? rip.radius : 0,
      rippleAlpha: useRip ? rip.alpha : 0,
    });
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

  private createRenderContext(): YasvaraRenderContext {
    return {
      sdf: this.sdf,
      text: this.text,
      palette: this.palette,
      layout: this.layout,
      viewportW: this.viewportW,
      viewportH: this.viewportH,
      scrollY: this.scroll.renderY,
      elapsedSec: this.elapsedSec,
      reducedMotion: this.reducedMotion,
      activeTab: this.activeTab,
      tabRevealProgress: this.tabRevealProgress,
      kacaArchetype: this.kacaArchetype,
      isAnyModalOpen: this.isAnyModalOpen(),
      getHover: (id) => this.getHoverSpring(id).value,
      getLiquidBar: (key) => this.getLiquidBar(key),
      getSwap: (key) => this.getSwap(key),
      pushLiquidBarCapsule: (key, rects, offsetY, opts) => this.pushLiquidBarCapsule(key, rects, offsetY, opts),
      pushAnimatedIcon: (iconId, cx, cy, size, color, hoverId, opts) =>
        this.pushAnimatedIcon(iconId, cx, cy, size, color, hoverId, opts),
      pushInteractivePill: (id, x, y, w, h, radius, fill, stroke, borderWidth, glass, thickGlass) =>
        this.pushInteractivePill(id, x, y, w, h, radius, fill, stroke, borderWidth, glass, thickGlass),
      pushInteractiveCorners: (id, x, y, w, h, rTL, rTR, rBR, rBL, fill, stroke, borderWidth, glass, thickGlass) =>
        this.pushInteractiveCorners(id, x, y, w, h, rTL, rTR, rBR, rBL, fill, stroke, borderWidth, glass, thickGlass),
      drawYasvaraWordmark: (x, topY, style, suffix, logoColor, textColor, maxWidth, logoScale, logoOffsetY, textShiftX) =>
        this.drawYasvaraWordmark(x, topY, style, suffix, logoColor, textColor, maxWidth, logoScale, logoOffsetY, textShiftX),
      setStackedAdaptiveInk: (enabled, kacaUniforms) => this.setStackedAdaptiveInk(enabled, kacaUniforms),
      recaptureStackedGlassLayer: (currentFbo, kacaUniforms, skipBlur) =>
        this.recaptureStackedGlassLayer(currentFbo, kacaUniforms, skipBlur),
    };
  }

  private showToast(message: string): void {
    this.toastText = message;
    this.toastTimer = this.isSoftwareGl ? 0.2 : 2.6;
    this.toastSpring.setTarget(1);
    this.wake(this.isSoftwareGl ? 0.35 : 2.8);
  }

  private switchTheme(nextSeed: SeedId, nextMode: ThemeMode, originX: number, originY: number): void {
    if (nextSeed === this.palette.seed && nextMode === this.palette.mode) return;
    if (nextSeed !== this.palette.seed && !this.reducedMotion) {
      this.backdropCraftProgress = 0.14;
    }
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
        (prevFbo) => this.renderSceneContents(prevFbo),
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
    this.host.onPersistTheme?.(this.palette.seed, this.palette.mode, this.kacaArchetype);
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
    this.modalCardIndex = index;
    this.modalSourceRect = { x: card.rect.x, y: card.rect.y - this.scroll.renderY - hover * 3, w: card.rect.w, h: card.rect.h };
    this.modalSourceShaderRect = {
      x: card.shaderRect.x,
      y: card.shaderRect.y - this.scroll.renderY - hover * 3,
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

  private openDeviceDownloadModal(deviceIndex = 0): void {
    const dev = this.devices[deviceIndex] ?? this.devices[0];
    if (!dev) return;
    if (this.glassMenuOpen) {
      this.glassMenuOpen = false;
      this.glassMenuSpring.setTarget(0);
    }
    const card = this.layout.releases.deviceCard;
    this.deviceDownloadState = openDeviceDownload(this.deviceDownloadState, deviceIndex, dev.partitionImages);
    this.deviceDownloadSourceRect = { x: card.x, y: card.y - this.scroll.renderY, w: card.w, h: card.h };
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

  private isWallpaperExploreStickyCollapsed(): boolean {
    return !this.wallpaperExploreFiltersOpen;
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
      this.isWallpaperExploreStickyCollapsed(),
    );
  }

  // ---- INTERACTION DISPATCH ----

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
            if (!this.reducedMotion) this.bootProgress = 0;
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
          if (nextTab !== this.activeTab) this.setTab(nextTab, true);
          else this.scroll.scrollTo(0);
        }
        break;
      case 'seed-dot':
        if (target.seedId) this.switchTheme(target.seedId, this.palette.mode, cx, cy);
        break;
      case 'glass-toggle':
        this.setGlassMenu(!this.glassMenuOpen);
        break;
      case 'glass-option':
        if (target.glassArchetype !== undefined) this.setGlass(target.glassArchetype);
        break;
      case 'mode-toggle':
        this.switchTheme(this.palette.seed, this.palette.mode === 'dark' ? 'light' : 'dark', cx, cy);
        break;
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
      case 'aosp-widget-rust':
        this.aospWidgetState = toggleRustWidget(this.aospWidgetState);
        this.rustWidgetSpring.setTarget(this.aospWidgetState.rustActive ? 1 : 0);
        this.syncDataAttributes();
        this.wake(0.9);
        break;
      case 'aosp-widget-framefx':
        this.aospWidgetState = toggleFramefxWidget(this.aospWidgetState);
        this.framefxWidgetSpring.setTarget(this.aospWidgetState.framefxActive ? 1 : 0);
        this.syncDataAttributes();
        this.wake(0.9);
        break;
      case 'aosp-widget-qssi':
        this.setTab('features', true);
        break;
      case 'home-commits-all':
      case 'devices-commits-all':
        this.host.onOpenUrl('/docs/changelogs/');
        break;
      case 'home-commit-row':
      case 'devices-commit-row': {
        const commit = target.index !== undefined ? this.recentCommits[target.index] : undefined;
        const url = commit?.commitUrl ?? 'https://github.com/Yasvara';
        this.showToast(commit ? `Opening ${commit.repoName}@${commit.shortSha}` : 'Opening GitHub');
        this.host.onOpenUrl(url);
        break;
      }
      case 'phone-drag':
        if (this.layout.breakpoint === 'mobile') this.openSandbox('laras');
        break;
      case 'hero-github':
      case 'footer-github':
      case 'team-github':
      case 'donate-card':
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
      case 'footer-credits':
        if (this.activeTab !== 'team') this.setTab('team');
        this.scroll.scrollTo(Math.max(0, this.layout.team.creditsHeaderY - 104), false);
        this.wake(1.2);
        break;
      case 'arch-tab':
        if (target.index !== undefined) this.jumpToArchChapter(target.index);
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
        if (target.index !== undefined) this.jumpToPrivacyChapter(target.index);
        break;
      case 'privacy-stage': {
        const r = target.rect;
        this.samarPinX = clamp((cx - r.x) / Math.max(1, r.w), 0.08, 0.92);
        this.samarPinY = clamp((cy - r.y) / Math.max(1, r.h), 0.08, 0.92);
        this.wake(1.2);
        break;
      }
      case 'bento-card':
        if (target.index !== undefined) this.openBentoModal(target.index);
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
      case 'release-copy-sha':
        this.host.onCopyText(this.devices[0].sha256);
        this.repoCopySuccessUntil = this.elapsedSec + 1.8;
        this.showToast('Copied repo init command');
        this.wake(2.0);
        break;
      case 'device-modal-open':
        this.openDeviceDownloadModal(target.index ?? 0);
        break;
      case 'device-modal-close':
      case 'device-modal-backdrop':
        this.closeDeviceDownloadModal();
        break;
      case 'device-modal-tab': {
        const nextTab = target.index === 1 ? 'images' : 'zip';
        if (this.deviceDownloadState.activeTab !== nextTab) {
          this.deviceDownloadState = setDeviceDownloadTab(this.deviceDownloadState, nextTab);
          this.getSwap('dev-modal').setState(nextTab, nextTab === 'images' ? 1 : 0, this.reducedMotion || this.isSoftwareGl);
          this.rebuildHitTargets();
          this.syncDataAttributes();
          this.wake(1.0);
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
          this.deviceDownloadState = applyImagePreset(this.deviceDownloadState, preset.id, dev.partitionImages);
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
        const summary = computeSelectedImagesSummary(this.deviceDownloadState.selectedImageIds, dev.partitionImages);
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
        const summary = computeSelectedImagesSummary(this.deviceDownloadState.selectedImageIds, dev.partitionImages);
        if (summary.count === 0) {
          this.showToast('Select at least 1 partition image to download');
        } else {
          const selectedImgs = dev.partitionImages.filter((img) =>
            this.deviceDownloadState.selectedImageIds.includes(img.id),
          );
          const preview =
            summary.filenames.length <= 3
              ? summary.filenames.join(', ')
              : `${summary.filenames.slice(0, 2).join(', ')} +${summary.filenames.length - 2} more`;
          this.showToast(`Dumping ${summary.count} image${summary.count > 1 ? 's' : ''} from SourceForge: ${preview}`);
          void (async () => {
            try {
              const dumper = await import('../engine/remotePayloadDumper');
              const envProxy =
                typeof import.meta !== 'undefined' && import.meta.env
                  ? (import.meta.env.VITE_SF_PROXY_URL as string | undefined)
                  : undefined;
              const proxyBase = dumper.resolveDefaultSfProxyBaseUrl(envProxy);
              let sfPath = dumper.DEFAULT_CANARY_SF_PATH;
              try {
                sfPath = dumper.sanitizeSourceForgePath(dev.zipArtifact.downloadUrl);
              } catch {
                // fallback to default canary path
              }
              const reader = new dumper.SourceForgeProxyRangeReader(proxyBase, sfPath);
              const info = await dumper.inspectPayloadFromReader(reader);
              let dumpedCount = 0;
              const missingNames: string[] = [];

              for (const img of selectedImgs) {
                const match = info.partitions.find(
                  (p) => p.name === img.partition || p.name === img.id || p.filename === img.filename,
                );
                if (!match || !match.supportedInBrowser) {
                  missingNames.push(img.filename);
                  continue;
                }
                this.showToast(`Extracting ${match.filename} via HTTP Range…`);
                const res = await dumper.dumpPartitionFromReader(reader, info, match);
                const copy = new Uint8Array(res.bytes.byteLength);
                copy.set(res.bytes);
                const blob = new Blob([copy.buffer], { type: 'application/octet-stream' });
                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = res.filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
                dumpedCount += 1;
              }

              if (dumpedCount > 0 && missingNames.length === 0) {
                this.showToast(`Downloaded ${dumpedCount} SHA-256 verified .img from SourceForge`);
              } else if (dumpedCount > 0) {
                this.showToast(`Downloaded ${dumpedCount} .img (${missingNames.join(', ')} not in payload.bin)`);
              } else {
                this.showToast('Opening Remote SourceForge Dumper…');
                this.host.onOpenUrl('/docs/webusb-flasher/#remote-sf-dumper');
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : 'Remote dump failed';
              this.showToast(`Dump failed: ${msg.slice(0, 72)} — opening WebUSB Dumper`);
              this.host.onOpenUrl('/docs/webusb-flasher/#remote-sf-dumper');
            }
          })();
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
              if (item.targetKind === 'arch') this.jumpToArchChapter(item.targetIndex);
              else if (item.targetKind === 'privacy') this.jumpToPrivacyChapter(item.targetIndex);
              else if (item.targetKind === 'security') {
                this.scroll.scrollTo(Math.max(0, this.layout.security.headerY - 96));
                this.syncDataAttributes();
                this.wake(1.6);
              }
            }
          }
        }
        break;
      case 'wp-view-mode':
        if (target.index !== undefined) {
          const spec = WALLPAPER_VIEW_MODES[target.index];
          if (spec) this.setWallpaperViewMode(spec.id);
        }
        break;
      case 'wp-explore-tone':
        if (target.index !== undefined) {
          const tone = WALLPAPER_TONE_MODES[target.index];
          if (tone) this.setWallpaperExploreTone(tone.id);
        }
        break;
      case 'wp-explore-palette':
        if (target.index !== undefined) {
          const pal = WALLPAPER_EXPLORE_PALETTES[target.index];
          if (pal) this.setWallpaperExplorePalette(pal.id);
        }
        break;
      case 'wp-feed-filter':
        if (target.index !== undefined) {
          const spec = WALLPAPER_FEED_FILTERS[target.index];
          if (spec) this.setWallpaperFeedFilter(spec.id);
        }
        break;
      case 'wp-explore-sticky-toggle':
        this.wallpaperExploreFiltersOpen = !this.wallpaperExploreFiltersOpen;
        this.recomputeLayout();
        this.syncDataAttributes();
        this.wake(0.8);
        break;
      case 'wp-explore-compact-tone': {
        const nextTone: WallpaperToneMode =
          this.wallpaperExploreTone === 'auto'
            ? 'dark'
            : this.wallpaperExploreTone === 'dark'
              ? 'light'
              : 'auto';
        this.setWallpaperExploreTone(nextTone);
        break;
      }
      case 'wp-explore-sticky-backdrop':
        // Absorbs pointer clicks on frosted sticky dock padding so cards beneath do not open
        break;
      case 'wp-explore-search':
        this.wallpaperExploreSearchFocused = true;
        this.syncDataAttributes();
        this.wake(0.8);
        break;
      case 'wp-explore-search-clear':
        this.wallpaperExploreSearchFocused = true;
        this.setWallpaperExploreSearch('');
        break;
      case 'wp-explore-saved':
        this.toggleWallpaperExploreSavedOnly();
        break;
      case 'wp-feed-shuffle':
        this.shuffleWallpaperFeed();
        break;
      case 'wp-feed-fav':
        if (target.index !== undefined) {
          this.toggleWallpaperFavorite(target.index);
        }
        break;
      case 'wp-feed-card':
        if (target.index !== undefined) {
          this.openFeedWallpaperInStudio(target.index);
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
        this.seedCopySuccessUntil = this.elapsedSec + 1.8;
        this.showToast(`Copied seed ${code}`);
        this.syncDataAttributes();
        this.wake(2.0);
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
            this.wallpaperThemePage = Math.floor(saved.variant / WALLPAPER_THEMES_PER_PAGE);
            if (engineChanged) this.recomputeLayout();
            this.showToast(`Restored ${encodeSeedCode(saved.engine, saved.seed, saved.variant)}`);
            this.syncDataAttributes();
            this.wake(0.9);
          }
        }
        break;
      case 'wp-theme-prev':
        this.setWallpaperThemePage(this.wallpaperThemePage - 1);
        break;
      case 'wp-theme-next':
        this.setWallpaperThemePage(this.wallpaperThemePage + 1);
        break;
      case 'wp-theme':
        if (target.index !== undefined) {
          this.setWallpaperVariant(this.wallpaperThemePage * WALLPAPER_THEMES_PER_PAGE + target.index);
        }
        break;
      case 'wp-studio-tone':
        if (target.index !== undefined) {
          const tone = WALLPAPER_TONE_MODES[target.index];
          if (tone) this.setWallpaperToneOverride(tone.id);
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
      case 'wp-motion-mode':
        if (target.index !== undefined) {
          const mot = WALLPAPER_MOTION_MODES[target.index];
          if (mot) this.setWallpaperMotionMode(mot.id);
        }
        break;
      case 'wp-loop-duration':
        if (target.index !== undefined) {
          const dur = WALLPAPER_LOOP_DURATIONS[target.index];
          if (dur) this.setWallpaperLoopDuration(dur);
        }
        break;
      case 'wp-size-preset':
        if (target.index !== undefined) {
          const sz = WALLPAPER_SIZE_PRESETS[target.index];
          if (sz) {
            this.commitWallpaperInput();
            this.wallpaperExportSpec = { ...this.wallpaperExportSpec, presetId: sz.id, width: sz.width, height: sz.height };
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
      case 'wp-export-loop':
        if (this.wallpaperConfig.motionMode === 'loop') {
          this.downloadWallpaperPng();
        } else {
          this.downloadWallpaperLoop();
        }
        break;
      case 'wp-download-png':
        if (this.wallpaperConfig.motionMode === 'loop') {
          this.downloadWallpaperLoop();
        } else {
          this.downloadWallpaperPng();
        }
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

    if (target.kind !== 'feature-search' && target.kind !== 'feature-search-clear' && this.featureSearchFocused) {
      this.featureSearchFocused = false;
      this.syncDataAttributes();
    }
    if (
      target.kind !== 'wp-explore-search' &&
      target.kind !== 'wp-explore-search-clear' &&
      this.wallpaperExploreSearchFocused
    ) {
      this.wallpaperExploreSearchFocused = false;
      this.syncDataAttributes();
    }
    if (
      target.kind !== 'wp-seed-input' &&
      target.kind !== 'wp-width-input' &&
      target.kind !== 'wp-height-input' &&
      this.wallpaperFocusedField !== null
    ) {
      this.commitWallpaperInput();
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

    if (
      this.activeTab === 'wallpapers' &&
      this.wallpaperViewMode === 'explore' &&
      this.wallpaperExploreSearchFocused
    ) {
      if (key === 'Escape') {
        if (this.wallpaperExploreSearchQuery.length > 0) {
          this.setWallpaperExploreSearch('');
        } else {
          this.wallpaperExploreSearchFocused = false;
          this.syncDataAttributes();
        }
        return true;
      }
      if (key === 'Backspace') {
        if (this.wallpaperExploreSearchQuery.length > 0) {
          this.setWallpaperExploreSearch(this.wallpaperExploreSearchQuery.slice(0, -1));
        }
        return true;
      }
      if (key === 'Enter') {
        this.wallpaperExploreSearchFocused = false;
        this.syncDataAttributes();
        return true;
      }
      if (key.length === 1) {
        this.setWallpaperExploreSearch(this.wallpaperExploreSearchQuery + key);
        return true;
      }
      return false;
    }

    if (this.activeTab === 'wallpapers' && (key === 'r' || key === 'R')) {
      if (this.wallpaperViewMode === 'explore') {
        this.shuffleWallpaperFeed();
      } else {
        this.randomizeWallpaper();
      }
      return true;
    }

    if (this.activeTab === 'features' && this.featureSearchFocused) {
      if (key === 'Escape') {
        if (this.featureSearchQuery.length > 0) this.setFeatureSearch('', this.featureCategory);
        else {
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

  // ---- FRAME LOOP & PHYSICS UPDATE ----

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

    // Real milestone completion: signal 'ready' ONLY after actual pixels are painted on the WebGL2 surface!
    if (!this.firstFramePainted) {
      this.firstFramePainted = true;
      this.host.onStartupStage?.('ready');
      this.syncDataAttributes();
    }

    const frameMs = performance.now() - frameStart;
    this.lastFrameMs = this.lastFrameMs * 0.8 + frameMs * 0.2;
    this.smoothedFps = this.smoothedFps * 0.85 + Math.min(120, 1 / rawDt) * 0.15;

    this.stateSyncAccum += rawDt;
    if (this.stateSyncAccum >= 0.25 || !stillAnimating) {
      this.stateSyncAccum = 0;
      this.syncDataAttributes();
    }

    this.idleCooldown = Math.max(0, this.idleCooldown - rawDt);

    const hasAnimatedSceneInView = !this.reducedMotion && !this.isSoftwareGl && !this.sandbox.open;
    const hasLiveLoopWallpaper =
      !this.reducedMotion &&
      !this.isSoftwareGl &&
      ((this.activeTab === 'wallpapers' &&
        this.wallpaperViewMode === 'studio' &&
        this.wallpaperConfig.motionMode === 'loop') ||
        (this.appliedWallpaper !== null && this.appliedWallpaper.motionMode === 'loop'));
    const sandboxHasAnims = this.sandbox.open && (this.sandboxOverlay.getLastVmResult().activeAnimCount ?? 0) > 0;

    if (
      stillAnimating ||
      this.idleCooldown > 0 ||
      hasAnimatedSceneInView ||
      hasLiveLoopWallpaper ||
      sandboxHasAnims ||
      this.wallpaperExplorePendingBakes
    ) {
      this.rafId = globalThis.requestAnimationFrame(this.frame);
    }
  };

  private update(dt: number): boolean {
    let active = false;
    const snapFast = this.reducedMotion || this.isSoftwareGl;

    if (this.bootProgress < 1) {
      this.bootProgress = snapFast ? 1 : Math.min(1, this.bootProgress + dt / 0.95);
      active = true;
    }

    if (this.sandbox.open) {
      if (this.sandboxOverlay.step(dt, this.sandbox)) active = true;
    } else if (this.scroll.step(dt, snapFast)) {
      active = true;
      this.input.refreshHover();
    }

    if (
      this.activeTab === 'wallpapers' &&
      this.wallpaperViewMode === 'explore' &&
      this.wallpaperFeed.length < WALLPAPER_FEED_AUTO_SCROLL_MAX &&
      ((this.scroll.y > 40 && this.scroll.y >= this.scroll.maxScroll - Math.max(520, this.viewportH * 0.95)) ||
        (this.scroll.maxScroll <= 120 && this.wallpaperFeed.length < WALLPAPER_FEED_INITIAL_COUNT * 2))
    ) {
      this.loadMoreWallpapers();
      active = true;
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
      if (doodleActive && (!this.isSoftwareGl || hHover > 0.02 || this.heroDoodleState.pulseAge < 1.45)) {
        active = true;
      }
    }

    if (stepParallaxState(this.parallax, dt, snapFast)) active = true;
    if (this.opticalCursor.step(dt, snapFast)) active = true;
    if (this.tabRevealSpring.step(dt, snapFast)) active = true;
    this.tabRevealProgress = clamp(this.tabRevealSpring.value, 0, 1.24);
    this.navScrollSpring.setTarget(computeNavScrollTarget(this.scroll.y, 56));
    if (this.navScrollSpring.step(dt, snapFast)) active = true;

    for (let i = 0; i < this.seedMorphSprings.length; i++) {
      const sp = this.seedMorphSprings[i];
      sp.setTarget(YASVARA_SEEDS[i].id === this.palette.seed ? 1 : 0);
      if (sp.step(dt, snapFast)) active = true;
    }

    if (this.phoneYawOffset.step(dt, snapFast)) active = true;
    if (this.phonePitchOffset.step(dt, snapFast)) active = true;
    if (this.phoneHintSpring.step(dt, snapFast)) active = true;
    if (this.wallpaperFeedRevealSpring.step(dt, snapFast)) active = true;
    if (this.elapsedSec < this.repoCopySuccessUntil || this.elapsedSec < this.seedCopySuccessUntil) {
      active = true;
    }
    if (this.backdropTabSpring.step(dt, snapFast)) active = true;
    if (this.backdropGlassSpring.step(dt, snapFast)) active = true;
    if (this.bootProgress >= 0.92 && this.backdropCraftProgress < 1) {
      this.backdropCraftProgress = snapFast ? 1 : Math.min(1, this.backdropCraftProgress + dt * 0.85);
      active = true;
    }
    if (this.rustWidgetSpring.step(dt, snapFast)) active = true;
    if (this.framefxWidgetSpring.step(dt, snapFast)) active = true;

    const choreo = computeScrollChoreography(this.scroll.y, this.viewportH, this.layout.bounds);
    this.lastChoreo = choreo;

    if (this.activeTab !== 'features') {
      this.archChapterOverride = null;
      this.privacyChapterOverride = null;
    } else {
      if (
        this.archChapterOverride !== null &&
        Math.abs(this.scroll.y - this.archChapterTargetY) < 18 &&
        choreo.archChapterIndex === this.archChapterOverride
      ) {
        this.archChapterOverride = null;
      }
      if (
        this.privacyChapterOverride !== null &&
        Math.abs(this.scroll.y - this.privacyChapterTargetY) < 18 &&
        choreo.privacyChapterIndex === this.privacyChapterOverride
      ) {
        this.privacyChapterOverride = null;
      }
    }

    const activeNavIdx = getTabIndex(this.activeTab);
    const activeNavRect = this.layout.nav.items[activeNavIdx];
    if (activeNavRect && this.getLiquidBar('desktop-nav').stepToRect(activeNavRect, dt, snapFast)) active = true;

    const mobileTb = this.layout.mobileToolbar;
    if (mobileTb && mobileTb.tabs[activeNavIdx]) {
      if (this.getLiquidBar('mobile-nav').stepToRect(mobileTb.tabs[activeNavIdx].rect, dt, snapFast)) active = true;
    }

    if (this.activeTab === 'features') {
      const archIdx = this.getEffectiveArchChapterIndex(choreo);
      this.archChapterSpring.setTarget(this.archChapterOverride !== null ? archIdx : choreo.archChapterFloat);
      if (this.archChapterSpring.step(dt, snapFast)) active = true;
      const archRect = this.layout.archStage.chapterTabs[archIdx];
      if (archRect && this.getLiquidBar('arch-tab').stepToRect(archRect, dt, snapFast)) active = true;
      if (this.getSwap('arch-tab').setState(archIdx, archIdx, snapFast)) active = true;

      const privIdx = this.getEffectivePrivacyChapterIndex(choreo);
      this.privacyChapterSpring.setTarget(this.privacyChapterOverride !== null ? privIdx : choreo.privacyChapterFloat);
      if (this.privacyChapterSpring.step(dt, snapFast)) active = true;
      const privRect = this.layout.privacyStage.chapterTabs[privIdx];
      if (privRect && this.getLiquidBar('privacy-tab').stepToRect(privRect, dt, snapFast)) active = true;
      if (this.getSwap('privacy-tab').setState(privIdx, privIdx, snapFast)) active = true;

      const fsChips = this.layout.featureSearch.chips;
      if (fsChips.length > 0 && fsChips[0].rect.y === fsChips[fsChips.length - 1].rect.y) {
        const chipIdx = Math.max(0, fsChips.findIndex((c) => c.id === this.featureCategory));
        const chipRect = fsChips[chipIdx]?.rect;
        if (chipRect && this.getLiquidBar('feature-chips').stepToRect(chipRect, dt, snapFast)) active = true;
      }
    }

    if (this.activeTab === 'wallpapers') {
      const weL = this.layout.wallpaperExplore;
      const modeIdx = Math.max(0, WALLPAPER_VIEW_MODES.findIndex((m) => m.id === this.wallpaperViewMode));
      if (weL.modeTabs[modeIdx] && this.getLiquidBar('wp-view-mode').stepToRect(weL.modeTabs[modeIdx], dt, snapFast)) {
        active = true;
      }
      if (this.wallpaperViewMode === 'explore') {
        const toneIdx = Math.max(0, WALLPAPER_TONE_MODES.findIndex((t) => t.id === this.wallpaperExploreTone));
        if (weL.toneTabs[toneIdx] && this.getLiquidBar('wp-explore-tone').stepToRect(weL.toneTabs[toneIdx], dt, snapFast)) {
          active = true;
        }
      }
      if (this.wallpaperExplorePendingBakes) {
        active = true;
      }
      if (this.wallpaperViewMode === 'studio') {
        const wpL = this.layout.wallpaperStudio;
        const motIdx = Math.max(0, WALLPAPER_MOTION_MODES.findIndex((m) => m.id === this.wallpaperConfig.motionMode));
        if (wpL.motionTabs[motIdx] && this.getLiquidBar('wp-motion').stepToRect(wpL.motionTabs[motIdx], dt, snapFast)) {
          active = true;
        }
        const insIdx = Math.max(0, WALLPAPER_INSPECTOR_TABS.findIndex((t) => t.id === this.wallpaperInspectorTab));
        if (wpL.inspectorTabs[insIdx] && this.getLiquidBar('wp-inspector').stepToRect(wpL.inspectorTabs[insIdx], dt, snapFast)) {
          active = true;
        }
        const ovIdx = Math.max(0, WALLPAPER_OVERLAY_MODES.findIndex((o) => o.id === this.wallpaperExportSpec.overlayMode));
        if (wpL.overlayToggleTabs[ovIdx] && this.getLiquidBar('wp-overlay').stepToRect(wpL.overlayToggleTabs[ovIdx], dt, snapFast)) {
          active = true;
        }
        if (wpL.exportOverlayTabs[ovIdx] && this.getLiquidBar('wp-export-overlay').stepToRect(wpL.exportOverlayTabs[ovIdx], dt, snapFast)) {
          active = true;
        }
      }
    }

    if (this.deviceDownloadState.open) {
      const dm = this.layout.deviceDownloadModal;
      const targetTab = this.deviceDownloadState.activeTab === 'zip' ? dm.zipTab : dm.imagesTab;
      if (this.getLiquidBar('dev-modal-tabs').stepToRect(targetTab, dt, snapFast)) active = true;
    } else {
      this.liquidBars.get('dev-modal-tabs')?.reset();
    }

    for (const swap of this.swaps.values()) {
      if (swap.step(dt, snapFast)) active = true;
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
    if (hoveredId && !snapFast) active = true;

    const pressedId = this.input.pressedTarget?.id ?? '';
    for (const [id, spring] of this.pressSprings) {
      const isPressed = id === pressedId;
      if (!isPressed && id === this.prevPressedId && !snapFast) {
        // Impart tactile rubber pop-back recoil impulse on pointer release so even quick taps bounce crisply
        spring.velocity = Math.min(spring.velocity, -6.4);
      }
      spring.setTarget(isPressed ? 1 : 0);
      if (spring.step(dt, snapFast)) active = true;
    }
    if (pressedId && !this.pressSprings.has(pressedId)) {
      const s = this.getPressSpring(pressedId);
      s.setTarget(1);
      s.step(dt, snapFast);
      active = true;
    }
    this.prevPressedId = pressedId;

    const activeArchMedia: FramefxMediaId | null =
      this.lastArchVisible && this.getEffectiveArchChapterIndex(choreo) === 1 ? 'luwes' : null;
    if (!snapFast && this.framefxMedia.step(dt, activeArchMedia)) active = true;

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
      if (this.toastTimer <= 0) this.toastSpring.setTarget(0);
      active = true;
    }
    if (this.toastSpring.step(dt, snapFast)) active = true;

    return active;
  }

  // ---- COMPOSITE SCENE RENDER PIPELINE ----

  private render(): void {
    const gl = this.gl;
    let calls = 0;

    if (this.wave.active) {
      this.wave.bindCurrentTarget(this.pixelW, this.pixelH);
      calls += this.renderSceneContents(this.wave.currentFbo);
      calls += this.wave.compositeToScreen(this.viewportW, this.viewportH, this.pixelW, this.pixelH, this.palette.primary);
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
    const ctx = this.createRenderContext();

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
      drawCalls += renderToastNotification(ctx, this.toastText, this.toastSpring.value, 26, 0);
      const sbCursor = this.opticalCursor.getSnapshot();
      if (bp !== 'mobile' && sbCursor.active && sbCursor.alpha > 0.004) {
        this.sdf.begin();
        this.sdf.pushOpticalCursor(sbCursor, p.mode === 'dark', false, p.primary);
        drawCalls += this.sdf.flush(w, h, this.elapsedSec);
      }
      this.activeShadersCount = 1;
      return drawCalls;
    }

    // Dynamic 3-Plane Expressive Backdrop + Cached Kaca Dual-Kawase Blur Pyramid
    const kacaUniforms = solveKacaUniforms(this.kacaArchetype, p);
    const backdropTime = this.reducedMotion ? 0 : this.elapsedSec;
    const glassMixVal = clamp(this.backdropGlassSpring.value, 0, 1);
    const craftVal = this.reducedMotion ? 1.0 : this.backdropCraftProgress;
    const appliedWpKey = this.appliedWallpaper ? serializeWallpaperConfig(this.appliedWallpaper) : 'default';
    const backdropCacheKey = `${this.pixelW}x${this.pixelH}|${p.seed}|${p.mode}|${appliedWpKey}|${Math.round(kacaUniforms.blurRadiusPx)}|${Math.round(this.scroll.y * 0.25)}|${Math.round(this.parallax.x * 200)}|${Math.round(this.parallax.y * 200)}|${Math.round(this.backdropTabSpring.value * 360)}|${Math.round(glassMixVal * 250)}|${Math.round(craftVal * 250)}|${Math.floor(backdropTime * (this.isSoftwareGl ? 10 : 20))}`;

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
    this.sdf.setOpticalCursor(cursorSnap.radius, cursorSnap.press, cursorSnap.modeCode, cursorSnap.active);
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
    const filteringFeatures = this.isSearchingFeatures();
    const bentoModalT = this.modalCardIndex !== null ? clamp(this.modalSpring.value, 0, 1) : 0;
    const deviceModalT = this.deviceDownloadState.open ? clamp(this.deviceDownloadSpring.value, 0, 1) : 0;
    const modalFocusT = Math.max(bentoModalT, deviceModalT);

    renderPageHeader(ctx);

    if (tab === 'features') {
      renderFeatureSearchSection(ctx, {
        query: this.featureSearchQuery,
        category: this.featureCategory,
        focused: this.featureSearchFocused,
        filtering: filteringFeatures,
        filteredFeatures: this.filteredFeatures,
      });
    }

    const heroPinMax = Math.max(0, this.layout.bounds.heroEnd - this.layout.bounds.heroStart - h);
    const heroOffsetY = this.layout.bounds.heroStart + clamp(sy - this.layout.bounds.heroStart, 0, heroPinMax) - sy;
    this.lastPinnedHeroY = heroOffsetY;
    const heroVisible = tab === 'home' && heroOffsetY > -h && heroOffsetY < h;
    if (heroVisible) {
      const heroRes = renderHomeHeroSection(ctx, {
        heroOffsetY,
        heroDoodle: this.heroDoodle,
        heroDoodleState: this.heroDoodleState,
        heroDoodleMorphValue: this.heroDoodleMorphSpring.value,
        heroTitleBounceValue: this.heroTitleBounceSpring.value,
        aospWidgetState: this.aospWidgetState,
        rustWidgetValue: this.rustWidgetSpring.value,
        framefxWidgetValue: this.framefxWidgetSpring.value,
        phoneHintAlpha: this.phoneHintSpring.value,
        kacaSharpTex: this.currentKacaSharpTex,
        kacaBlurTex: this.currentKacaBlurTex,
        recentCommits: this.recentCommits,
        gitRepoTotal: this.gitRepoTotal,
      });
      drawCalls += heroRes.drawCalls;
      this.lastHeroDoodleBounds = heroRes.doodleBounds;
      activeShaders++;
    }

    const archPinMax = Math.max(0, this.layout.bounds.archEnd - this.layout.bounds.archStart - h);
    const archOffsetY = this.layout.bounds.archStart + clamp(sy - this.layout.bounds.archStart, 0, archPinMax) - sy - bentoModalT * 140;
    const archVisible =
      tab === 'features' && !filteringFeatures && bentoModalT < 0.65 && archOffsetY > -h * 0.9 && archOffsetY < h * 0.98;
    this.lastArchVisible = archVisible;
    this.lastArchPinY = archOffsetY;
    if (archVisible) {
      pushSplitStageUI(ctx, this.layout.archStage, archOffsetY, ARCH_CHAPTERS, this.getEffectiveArchChapterIndex(choreo), 'arch-tab');
    }

    const privPinMax = Math.max(0, this.layout.bounds.privacyEnd - this.layout.bounds.privacyStart - h);
    const privOffsetY = this.layout.bounds.privacyStart + clamp(sy - this.layout.bounds.privacyStart, 0, privPinMax) - sy - bentoModalT * 140;
    const privVisible =
      tab === 'features' && !filteringFeatures && bentoModalT < 0.65 && privOffsetY > -h * 0.9 && privOffsetY < h * 0.98;
    this.lastPrivacyVisible = privVisible;
    this.lastPrivacyPinY = privOffsetY;
    if (privVisible) {
      pushSplitStageUI(ctx, this.layout.privacyStage, privOffsetY, PRIVACY_CHAPTERS, this.getEffectivePrivacyChapterIndex(choreo), 'privacy-tab');
    }

    let visibleBentoShaders: VisibleBentoShader[] = [];
    if (tab === 'features' && !filteringFeatures) {
      visibleBentoShaders = renderFeaturesBentoSection(ctx, this.modalCardIndex, bentoModalT);
      renderSecuritySection(ctx, bentoModalT);
    }

    const deviceMockupScreenRect =
      tab === 'devices'
        ? renderDevicesSection(ctx, {
            devices: this.devices,
            maintainer: this.maintainer,
            deviceDownloadOpen: this.deviceDownloadState.open,
            deviceModalT,
            repoCopied: this.elapsedSec < this.repoCopySuccessUntil,
            recentCommits: this.recentCommits,
            gitRepoTotal: this.gitRepoTotal,
            gitCommitTotal: this.gitCommitTotal,
          })
        : null;

    const teamAvatarScreenRect =
      tab === 'team'
        ? renderTeamSection(ctx, {
            maintainer: this.maintainer,
            maintainerAvatarReady: this.framefxMedia.isReady('maintainer'),
          })
        : null;

    let wallpaperExploreSlots: readonly WallpaperExploreCardSlot[] = [];
    let wallpaperStudioRender = null;
    if (tab === 'wallpapers') {
      if (this.wallpaperViewMode === 'explore') {
        wallpaperExploreSlots = pushWallpaperExploreGrid(ctx, {
          viewMode: this.wallpaperViewMode,
          filter: this.wallpaperFeedFilter,
          explorePalette: this.wallpaperExplorePalette,
          exploreTone: this.wallpaperExploreTone,
          items: this.wallpaperFeed,
          stickyCollapsed: this.isWallpaperExploreStickyCollapsed(),
          searchQuery: this.wallpaperExploreSearchQuery,
          searchFocused: this.wallpaperExploreSearchFocused,
          savedOnly: this.wallpaperExploreSavedOnly,
          savedThemeIds: this.wallpaperSavedThemeIds,
          feedRevealProgress: clamp(this.wallpaperFeedRevealSpring.value, 0, 1),
        });
      } else {
        const activeEngineLabel = getWallpaperEngineSpec(this.wallpaperConfig.engine).shortLabel;
        const activeThemeLabel = getThemeSpec(this.wallpaperConfig.engine, this.wallpaperConfig.variant).label;
        pushWallpaperModeBar(ctx, this.wallpaperViewMode, activeEngineLabel, activeThemeLabel);
        wallpaperStudioRender = pushWallpaperStudioUI(ctx, {
          config: this.wallpaperConfig,
          exportSpec: this.wallpaperExportSpec,
          inspectorTab: this.wallpaperInspectorTab,
          themePage: this.wallpaperThemePage,
          history: this.wallpaperHistory,
          appliedWallpaper: this.appliedWallpaper,
          focusedField: this.wallpaperFocusedField,
          editBuffer: this.wallpaperEditBuffer,
          loopExportProgress: this.wallpaperLoopExportProgress,
          seedCopied: this.elapsedSec < this.seedCopySuccessUntil,
        });
      }
    }

    renderFooterSection(ctx, modalFocusT);

    drawCalls += this.sdf.flush(w, h, this.elapsedSec);

    // ---- LAYER 1B: EMBEDDED 3D & PROCEDURAL SHADER VIEWPORTS ----
    if (heroVisible) {
      const ps = this.layout.hero.phoneStage;
      const topInset = bp === 'mobile' ? -6 : 16;
      const bottomInset = this.layout.hero.sandboxBtn.h + (bp === 'mobile' ? 8 : 26);
      const sideExpand = bp === 'mobile' ? 18 : -8;
      const phoneShift = computeLayerParallaxPx(this.parallax.x, this.parallax.y, 0.34, 12);
      const stageRect: Rect = {
        x: ps.x - sideExpand + phoneShift.dx,
        y: ps.y + heroOffsetY + topInset + phoneShift.dy,
        w: ps.w + sideExpand * 2,
        h: Math.max(180, ps.h - topInset - bottomInset),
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
      const archIdx = this.getEffectiveArchChapterIndex(choreo);
      const swapT = this.getSwap('arch-tab').getTransform(26, 6);
      const sw = sr.w * swapT.scale;
      const sh = sr.h * swapT.scale;
      const rect: Rect = {
        x: sr.x + (sr.w - sw) * 0.5 + swapT.offsetX * 0.5,
        y: sr.y + archOffsetY + (sr.h - sh) * 0.5 + swapT.offsetY * 0.5,
        w: sw,
        h: sh,
      };
      const mediaMap: readonly (FramefxMediaId | null)[] = ['gbuffer', 'luwes', 'hud', null];
      const mediaId = mediaMap[archIdx] ?? null;

      if (mediaId && this.framefxMedia.isReady(mediaId)) {
        drawCalls += this.framefxMedia.render(mediaId, rect, w, h, p, 20, 'contain');
        const isMob = this.layout.breakpoint === 'mobile';
        const captions: Partial<Record<FramefxMediaId, string>> = isMob
          ? {
              gbuffer: 'Capture · G-Buffer, Depth, Velocity & AO',
              luwes: 'Capture · 30 FPS native vs 60 FPS frame gen',
              hud: 'Capture · Swapchain warp vs clean UI',
            }
          : {
              gbuffer: 'On-device capture · G-Buffer, Depth, Velocity & Ray-Traced AO',
              luwes: 'On-device capture · 30 FPS native vs 60 FPS HUD-clean frame gen',
              hud: 'On-device capture · Swapchain HUD warp vs framefx clean UI',
            };
        const caption = captions[mediaId];
        if (caption) {
          const padX = isMob ? 10 : 12;
          const barH = isMob ? 24 : 28;
          const barY = rect.y + rect.h - barH - (isMob ? 8 : 10);
          this.sdf.begin();
          this.sdf.push({
            x: rect.x + padX,
            y: barY,
            w: Math.max(40, rect.w - padX * 2),
            h: barH,
            radius: barH * 0.5,
            borderWidth: 1,
            fill: [0.04, 0.07, 0.06, 0.8 * swapT.alpha],
            stroke: [1, 1, 1, 0.14 * swapT.alpha],
            glass: 0,
          });
          drawCalls += this.sdf.flush(w, h, this.elapsedSec);
          this.text.drawText(
            caption,
            rect.x + padX + (isMob ? 10 : 12),
            barY + Math.round((barH - (isMob ? 10.5 : 11.5)) * 0.5),
            { family: 'mono', weight: 500, size: isMob ? 10.5 : 11.5 },
            [0.95, 0.98, 0.96, 0.96 * swapT.alpha],
            'left',
            Math.max(40, rect.w - padX * 2 - (isMob ? 20 : 24)),
          );
        }
      } else {
        drawCalls += this.archShader.render(
          rect,
          w,
          h,
          this.elapsedSec,
          this.archChapterSpring.value,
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
      const privIdx = this.getEffectivePrivacyChapterIndex(choreo);
      const swapT = this.getSwap('privacy-tab').getTransform(26, 6);
      const sw = sr.w * swapT.scale;
      const sh = sr.h * swapT.scale;
      const rect: Rect = {
        x: sr.x + (sr.w - sw) * 0.5 + swapT.offsetX * 0.5,
        y: sr.y + privOffsetY + (sr.h - sh) * 0.5 + swapT.offsetY * 0.5,
        w: sw,
        h: sh,
      };
      drawCalls += this.privacyShader.render(
        rect,
        w,
        h,
        this.elapsedSec,
        this.privacyChapterSpring.value,
        this.samarPinX,
        this.samarPinY,
        p,
      );
      activeShaders++;
      if (privIdx === 2) {
        const lat = (-6.12 - (this.samarPinY - 0.5) * 0.35).toFixed(4);
        const lng = (106.84 + (this.samarPinX - 0.5) * 0.45).toFixed(4);
        this.text.drawText(`${lat}, ${lng}`, rect.x + 18, rect.y + rect.h - 28, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, swapT.alpha));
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
      drawCalls += this.framefxMedia.render('maintainer', teamAvatarScreenRect, w, h, p, teamAvatarScreenRect.w * 0.5, 'cover');
    }

    if (wallpaperStudioRender) {
      const wallpaperPreviewFrame = wallpaperStudioRender.previewFrame;
      const exp = this.wallpaperExportSpec;
      const isPortrait = exp.height >= exp.width;
      const frameRadius = isPortrait ? Math.min(26, Math.max(14, Math.round(wallpaperPreviewFrame.w * 0.1))) : 16;
      const studioLoopState = computeSeamlessLoopState(
        backdropTime,
        this.wallpaperConfig.loopDuration ?? 6,
        this.wallpaperConfig.motionMode ?? 'static',
      );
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
      drawCalls += renderWallpaperFrameOverlay(
        ctx,
        wallpaperPreviewFrame,
        frameRadius,
        exp.overlayMode,
        this.wallpaperConfig.motionMode,
        studioLoopState.phase01,
      );

      for (const thumb of wallpaperStudioRender.themeThumbnails) {
        drawCalls += this.genWallpaper.renderThumbnailInRect(
          w,
          h,
          thumb.rect,
          thumb.radius,
          thumb.config,
          p,
        );
      }
    }

    this.wallpaperExplorePendingBakes = false;
    if (wallpaperExploreSlots.length > 0) {
      const maxBakesPerFrame = this.isSoftwareGl ? 6 : 4;
      let bakesThisFrame = 0;
      let remainingUnbaked = 0;
      for (const slot of wallpaperExploreSlots) {
        const res = this.genWallpaper.renderFeedCardInRect(
          w,
          h,
          slot.rect,
          slot.radius,
          slot.item.id,
          slot.item.config,
          p,
          bakesThisFrame < maxBakesPerFrame,
        );
        drawCalls += res.drawCalls;
        if (res.baked) bakesThisFrame++;
        if (!res.ready) remainingUnbaked++;
      }
      if (remainingUnbaked > 0) {
        this.wallpaperExplorePendingBakes = true;
      }
      activeShaders++;
      drawCalls += renderWallpaperExploreOverlays(ctx, wallpaperExploreSlots, this.wallpaperSavedThemeIds);
    }

    drawCalls += this.text.flush(w, h);

    // ---- LAYER 2: CONTINUOUSLY MORPHING FLOATING NAVBAR + STACKED CONTROLS ----
    const navMorph = computeNavScrollMorph(this.navScrollSpring.value, this.layout.nav.compact);
    const navMorphMix = this.layout.mobileToolbar !== null ? Math.max(navMorph.progress, 0.88) : navMorph.progress;
    const baseNavGlass = navMorphMix > 0.015 ? solveNavbarGlassUniforms(kacaUniforms, navMorphMix) : kacaUniforms;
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
    const exploreStickyActive = tab === 'wallpapers' && this.wallpaperViewMode === 'explore';
    const exploreStickyState = exploreStickyActive
      ? computeWallpaperExploreStickyState(this.layout, this.scroll.renderY, this.isWallpaperExploreStickyCollapsed())
      : null;
    const hasStackedNavGlass =
      navGlassUniforms.blurRadiusPx > 0.5 &&
      (navMorph.blurActive ||
        this.layout.mobileToolbar !== null ||
        this.toastSpring.value > 0.02 ||
        (exploreStickyState !== null && exploreStickyState.dockProgress > 0.01));
    if (hasStackedNavGlass) this.recaptureStackedGlassLayer(currentFbo, navGlassUniforms);

    // Sticky Explore Settings Command Dock (floats above scrolled wallpaper cards with live Kaca glass)
    if (exploreStickyActive) {
      // Sticky dock renders its own high-contrast frosted surface veil, so keep palette ink exact (no backdrop inversion).
      this.setStackedAdaptiveInk(false, navGlassUniforms);
      this.sdf.begin();
      this.text.begin();
      pushWallpaperExploreStickyToolbar(ctx, {
        viewMode: this.wallpaperViewMode,
        filter: this.wallpaperFeedFilter,
        explorePalette: this.wallpaperExplorePalette,
        exploreTone: this.wallpaperExploreTone,
        items: this.wallpaperFeed,
        stickyCollapsed: this.isWallpaperExploreStickyCollapsed(),
        searchQuery: this.wallpaperExploreSearchQuery,
        searchFocused: this.wallpaperExploreSearchFocused,
        savedOnly: this.wallpaperExploreSavedOnly,
        savedThemeIds: this.wallpaperSavedThemeIds,
        feedRevealProgress: clamp(this.wallpaperFeedRevealSpring.value, 0, 1),
      });
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);
      drawCalls += this.text.flush(w, h);
    }

    const navbarState: NavbarRenderState = {
      navScrollValue: this.navScrollSpring.value,
      scrollProgress: this.scroll.maxScroll > 0 ? clamp(this.scroll.renderY / this.scroll.maxScroll, 0, 1) : 0,
      seedMorphValues: this.seedMorphSprings.map((s) => s.value),
      brandBounceValue: this.brandBounceSpring.value,
      brandRippleActive: this.input.ripple.active && this.input.ripple.targetId === 'nav-brand',
      brandEasterEggTaps: this.brandEasterEgg.taps,
      glassMenuValue: this.glassMenuSpring.value,
      modeIconValue: this.modeIconSpring.value,
    };

    this.setStackedAdaptiveInk(hasStackedNavGlass, navGlassUniforms);
    this.sdf.begin();
    this.text.begin();
    pushFloatingNavbarShell(ctx, navbarState);
    drawCalls += this.sdf.flush(w, h, this.elapsedSec);
    drawCalls += this.text.flush(w, h);

    if (navMorph.blurActive && kacaUniforms.blurRadiusPx > 0.5) {
      this.recaptureStackedGlassLayer(currentFbo, kacaUniforms, true);
    }
    this.setStackedAdaptiveInk(kacaUniforms.blurRadiusPx > 0.5, kacaUniforms);
    this.sdf.begin();
    this.text.begin();
    pushFloatingNavbarControls(ctx, navbarState);
    drawCalls += this.sdf.flush(w, h, this.elapsedSec);
    drawCalls += this.text.flush(w, h);

    // ---- LAYER 3: STACKED KACA GLASS POPOVER MENU OR EXPANDED MODALS ----
    if (!this.isAnyModalOpen() && this.glassMenuSpring.value > 0.02) {
      const popoverUniforms: KacaUniformParams =
        kacaUniforms.shaderPath === 2
          ? {
              ...kacaUniforms,
              blurRadiusPx: Math.max(kacaUniforms.blurRadiusPx, 18),
              rimSharpMix: Math.min(kacaUniforms.rimSharpMix, 0.52),
              tintAlpha: kacaUniforms.isDark
                ? Math.max(kacaUniforms.tintAlpha, 0.24)
                : Math.max(kacaUniforms.tintAlpha, 0.18),
            }
          : kacaUniforms;
      this.recaptureStackedGlassLayer(currentFbo, popoverUniforms, false);
      this.setStackedAdaptiveInk(popoverUniforms.blurRadiusPx > 0.5, popoverUniforms);
      this.sdf.begin();
      this.text.begin();
      pushGlassPopoverMenu(ctx, this.glassMenuSpring.value);
      drawCalls += this.sdf.flush(w, h, this.elapsedSec);
      drawCalls += this.text.flush(w, h);
    }

    if (this.modalCardIndex !== null && this.modalSourceRect) {
      const modalRes = renderBentoDetailModal(ctx, {
        cardIndex: this.modalCardIndex,
        sourceRect: this.modalSourceRect,
        sourceShaderRect: this.modalSourceShaderRect,
        springValue: this.modalSpring.value,
        shaderPulse: this.modalShaderPulse,
        currentFbo,
        kacaUniforms,
        skipBlur: hasStackedNavGlass,
        bentoShader: this.bentoShader,
        glassCtx: bentoGlassCtx,
      });
      drawCalls += modalRes.drawCalls;
      if (modalRes.renderedShader) activeShaders++;
    }

    if (this.deviceDownloadState.open && this.deviceDownloadSourceRect) {
      drawCalls += renderDeviceDownloadModal(ctx, {
        downloadState: this.deviceDownloadState,
        devices: this.devices,
        sourceRect: this.deviceDownloadSourceRect,
        springValue: this.deviceDownloadSpring.value,
        currentFbo,
        kacaUniforms,
        skipBlur: hasStackedNavGlass,
      });
    }

    // ---- LAYER 4: TOAST, EASTER-EGG REVEAL & OPTICAL CURSOR ----
    this.setStackedAdaptiveInk(false, kacaUniforms);
    const toastBottom = this.layout.mobileToolbar && !this.isAnyModalOpen() ? 84 : 24;
    drawCalls += renderToastNotification(ctx, this.toastText, this.toastSpring.value, toastBottom, 0.18);

    if (this.bootProgress < 1.0) {
      drawCalls += this.boot.render(w, h, this.bootProgress, p);
      activeShaders++;
    }

    if (bp !== 'mobile' && cursorSnap.active && cursorSnap.alpha > 0.004) {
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

  // ---- TELEMETRY & STATE SYNC ----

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
      archChapter: (ARCH_CHAPTERS[this.getEffectiveArchChapterIndex(this.lastChoreo)]?.tab ?? 'Lapis').toLowerCase(),
      privacyChapter: (PRIVACY_CHAPTERS[this.getEffectivePrivacyChapterIndex(this.lastChoreo)]?.tab ?? 'Rust Core').toLowerCase(),
      heroPrimaryCta: this.layout.hero.primaryCta,
      heroSecondaryCta: this.layout.hero.secondaryCta,
      archStageTabs: this.layout.archStage.chapterTabs,
      archStagePinY: this.lastArchPinY,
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
      wallpaperTone: this.wallpaperConfig.toneOverride,
      wallpaperMotionMode: this.wallpaperConfig.motionMode,
      wallpaperLoopDuration: this.wallpaperConfig.loopDuration,
      wallpaperThemePage: this.wallpaperThemePage,
      wallpaperInspectorTab: this.wallpaperInspectorTab,
      wallpaperSeedCode: encodeSeedCode(
        this.wallpaperConfig.engine,
        this.wallpaperConfig.seed,
        this.wallpaperConfig.variant,
      ),
      wallpaperConfig: this.wallpaperConfig,
      wallpaperExportSpec: this.wallpaperExportSpec,
      wallpaperApplied: this.appliedWallpaper
        ? encodeSeedCode(this.appliedWallpaper.engine, this.appliedWallpaper.seed, this.appliedWallpaper.variant)
        : null,
      wallpaperLastExport: this.wallpaperLastExport,
      wallpaperViewMode: this.wallpaperViewMode,
      wallpaperFeedFilter: this.wallpaperFeedFilter,
      wallpaperExplorePalette: this.wallpaperExplorePalette,
      wallpaperExploreTone: this.wallpaperExploreTone,
      wallpaperFeedCount: this.wallpaperFeed.length,
      wallpaperExplore: this.layout.wallpaperExplore,
      wallpaperStudio: this.layout.wallpaperStudio,
    };
  }

  private syncDataAttributes(): void {
    const kernel = getYasvaraWasmKernel();
    const glassSpec = getKacaArchetypeSpec(this.kacaArchetype);
    const dataset: Record<string, string> = {
      ready: this.firstFramePainted && this.bootProgress >= 1 ? 'true' : 'booting',
      tab: this.activeTab,
      archChapter: (ARCH_CHAPTERS[this.getEffectiveArchChapterIndex(this.lastChoreo)]?.tab ?? 'Lapis').toLowerCase(),
      privacyChapter: (PRIVACY_CHAPTERS[this.getEffectivePrivacyChapterIndex(this.lastChoreo)]?.tab ?? 'Rust Core').toLowerCase(),
      glass: glassSpec.key,
      glassMenu: this.glassMenuOpen ? 'open' : 'closed',
      searchFocused: this.featureSearchFocused ? '1' : '0',
      searchQuery: this.featureSearchQuery,
      wallpaperView: this.wallpaperViewMode,
      wallpaperFeedFilter: this.wallpaperFeedFilter,
      wallpaperExplorePalette: this.wallpaperExplorePalette,
      wallpaperExploreTone: this.wallpaperExploreTone,
      wallpaperFeedCount: String(this.wallpaperFeed.length),
      wallpaperInput: this.wallpaperFocusedField !== null ? '1' : '0',
      wallpaperEngine: this.wallpaperConfig.engine,
      wallpaperVariant: String(this.wallpaperConfig.variant),
      wallpaperPalette: this.wallpaperConfig.paletteId,
      wallpaperTone: this.wallpaperConfig.toneOverride ?? 'auto',
      wallpaperMotion: this.wallpaperConfig.motionMode ?? 'static',
      wallpaperLoopSec: String(this.wallpaperConfig.loopDuration ?? 6),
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

  public dispose(): void {
    this.destroyed = true;
    if (this.rafId !== null) globalThis.cancelAnimationFrame(this.rafId);
    if ('removeEventListener' in this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
      this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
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
