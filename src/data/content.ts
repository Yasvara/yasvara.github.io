export interface NavItemSpec {
  readonly id: string;
  readonly label: string;
  readonly act: number;
}

export interface ChapterSpec {
  readonly tab: string;
  readonly title: string;
  readonly summary: string;
  readonly spec: string;
}

export interface BentoSubsystemSpec {
  readonly id: string;
  readonly shaderIndex: number;
  readonly title: string;
  readonly shortSpec: string;
  readonly detailSummary: string;
  readonly service: string;
  readonly permission: string;
}

export interface SecurityRowSpec {
  readonly domain: string;
  readonly enforcement: string;
  readonly detail: string;
}

export interface DeviceRelease {
  readonly id: string;
  readonly name: string;
  readonly codename: string;
  readonly branch: string;
  readonly androidVersion: string;
  readonly securityPatch: string;
  readonly buildType: string;
  readonly buildDate: string;
  readonly size: string;
  readonly installPath: string;
  readonly sha256: string;
  readonly downloadUrl: string;
  readonly changelog: readonly string[];
}

export interface RepoEntry {
  readonly name: string;
  readonly branch: string;
  readonly role: string;
  readonly detail: string;
  readonly url: string;
}

export const NAV_ITEMS: readonly NavItemSpec[] = [
  { id: 'overview', label: 'Overview', act: 1 },
  { id: 'framefx', label: 'framefx', act: 2 },
  { id: 'core', label: 'Core', act: 3 },
  { id: 'subsystems', label: 'Subsystems', act: 4 },
  { id: 'poco-f7', label: 'POCO F7', act: 6 },
] as const;

export const HERO_SPEC = {
  kicker: 'CodeLinaro QSSI 17.0  ·  yasvara-17.0  ·  POCO F7',
  headline: 'Yasvara OS',
  subline:
    'Performance-engineered AOSP built on Rule 0 Rust subsystems, in-process Vulkan frame generation, and zero off-path overhead.',
  primaryCta: 'POCO F7 Source',
  secondaryCta: 'GitHub',
} as const;

export const ARCH_CHAPTERS: readonly ChapterSpec[] = [
  {
    tab: 'Lapis',
    title: 'Lapis Render Graph',
    summary:
      'Learns a game\'s Vulkan render graph at runtime with zero per-game offsets, splitting opaque, transparent, and UI passes before the HUD.',
    spec: 'libframefx.so  ·  Scene (S) · Depth (D) · Velocity (V) · 0 ns unarmed',
  },
  {
    tab: 'Luwes',
    title: 'Luwes Frame Gen',
    summary:
      '2x–4x frame generation via Qualcomm AFME or compute optical flow plus SGSR 1/2 upscaling on the HUD-less scene, compositing native UI on top.',
    spec: '30->60 / 60->120 FPS  ·  HUD-clean warp  ·  ANativeWindow pacing',
  },
  {
    tab: 'Kelir',
    title: 'Kelir Depth Passes',
    summary:
      'Multi-node post-processing, 3D LUT bake, and depth-aware effects (CAS, GTAO, DoF, depth fog, ACES tonemap) applied strictly under the HUD.',
    spec: 'kelir/  ·  Stage A scene grading  ·  Stage B UI composite',
  },
  {
    tab: 'Lepas',
    title: 'Lepas Unlocker',
    summary:
      'Engine-agnostic FPS cap unlocker using 256-byte structural heap fingerprinting to hold the panel refresh rate without per-game offset tables.',
    spec: 'lepasd  ·  process_vm_readv/writev  ·  TracerPid = 0',
  },
] as const;

export const PRIVACY_CHAPTERS: readonly ChapterSpec[] = [
  {
    tab: 'Akar',
    title: 'Akar & Kait',
    summary:
      'no_std Rust root capability broker with Ed25519 signature verification and mount-namespace isolation, paired with native Zygote ART routing.',
    spec: 'yasvara-rootd  ·  libkait_art  ·  android_system_core',
  },
  {
    tab: 'Saring',
    title: 'Saring & Padat',
    summary:
      '34 ns lock-free DNS sinkhole inside netd (500k+ domains in 579 KB shared memory) with BBRv2/BPF gaming DSCP EF and adaptive F2FS ZSTD.',
    spec: 'mphf-mmap + XOR-8  ·  android_system_netd  ·  android_system_vold',
  },
  {
    tab: 'Laras',
    title: 'Laras & Tabir',
    summary:
      'On-demand Material 3 Expressive OKLab studio with location permissions stripped at build time, alongside Tabir identity spoof and zero-buffer sensor shield.',
    spec: 'org.yasvara.laras  ·  tools:node="remove"  ·  0 idle daemons',
  },
] as const;

export const BENTO_SUBSYSTEMS: readonly BentoSubsystemSpec[] = [
  {
    id: 'nada',
    shaderIndex: 0,
    title: 'Nada',
    shortSpec: 'Inline 0-frame FastMixer Rust DSP in ~8 µs.',
    detailSummary:
      '10-band biquad EQ, Haas crossfeed, and brick-wall limiter running inline inside FastMixer via libyasvara_dsp with zero added frame latency.',
    service: 'libyasvara_dsp  ·  android_frameworks_native',
    permission: 'Rule 0: 1 atomic load when disabled',
  },
  {
    id: 'hentak',
    shaderIndex: 1,
    title: 'Hentak',
    shortSpec: 'Hexagon CDSP v73 NPU directional haptics.',
    detailSummary:
      'Extracts real-time game audio transients and runs 0.25 ms inference on Qualcomm Hexagon CDSP v73 to synthesize directional QTI haptics.',
    service: 'android_vendor_qcom_opensource_vibrator',
    permission: 'Hexagon CDSP v73 · 0.25 ms inference',
  },
  {
    id: 'pentas',
    shaderIndex: 2,
    title: 'Pentas',
    shortSpec: 'In-game sidebar & 3.4 µs NEON Pantau HUD.',
    detailSummary:
      'Live per-game controls for Luwes, Kelir, and Lepas paired with lock-free NEON seqlock telemetry. Runs zero sidebar code when idle.',
    service: 'android_packages_apps_Pentas  ·  libyasvara_telemetry',
    permission: 'Zero background sidebar process',
  },
  {
    id: 'thermal',
    shaderIndex: 3,
    title: 'MiThermalEngine',
    shortSpec: 'Open-source Rust thermal & charging daemon.',
    detailSummary:
      'Replaces proprietary Xiaomi thermal blobs with a transparent, dependency-free Rust thermal and charging policy engine.',
    service: 'android_hardware_xiaomi_thermal',
    permission: 'Rust opt-level=3, lto=true',
  },
  {
    id: 'rekam',
    shaderIndex: 4,
    title: 'Rekam',
    shortSpec: 'Hardware recorder & internal scene streamer.',
    detailSummary:
      'Low-overhead hardware screen capture and internal game-scene audio/video streaming designed for zero gameplay frame drops.',
    service: 'android_packages_apps_Rekam',
    permission: 'Direct hardware encoder path',
  },
] as const;

export const SECURITY_ROWS: readonly SecurityRowSpec[] = [
  {
    domain: 'Rule 0 overhead',
    enforcement: '1 relaxed atomic load',
    detail:
      'AOSP C/C++ call sites take at most a 1–20 line extern "C" shim; disabled paths cost 0 ns, 0 heap allocations, and 0 background daemons.',
  },
  {
    domain: 'Capability & signing',
    enforcement: 'Ed25519 · signature',
    detail:
      'yasvara-rootd verifies Ed25519 signatures with mount-namespace isolation; platform permissions cannot be granted via pm grant.',
  },
  {
    domain: 'Compiler & PGO',
    enforcement: 'AutoFDO ETM · Full R8',
    detail:
      'CoreSight ETM hardware branch-trace profiles optimize libart, libhwui, and surfaceflinger alongside whole-program R8 Java optimization.',
  },
  {
    domain: 'Maintainer tooling',
    enforcement: 'yv · kawal (Rust CLI)',
    detail:
      'yv performs CoW in-OS super kernel flashing with ELF DT_NEEDED guards; kawal runs 16-gate kernel merge, DTB, KABI, and rawdump forensics.',
  },
] as const;

export const FALLBACK_DEVICES: readonly DeviceRelease[] = [
  {
    id: 'poco-f7',
    name: 'POCO F7',
    codename: 'onyx',
    branch: 'yasvara-17.0',
    androidVersion: 'QSSI 17.0 (cp2a)',
    securityPatch: 'LA.QSSI.17.0.r1',
    buildType: 'user',
    buildDate: '2026-12-06',
    size: 'A/B CoW · user',
    installPath: 'yv CoW super flash / Clean Flash',
    sha256: 'repo init -u https://github.com/Yasvara/android -b yasvara-17.0 --git-lfs',
    downloadUrl: 'https://github.com/Yasvara/android/tree/yasvara-17.0',
    changelog: [],
  },
];

export const FALLBACK_REPOS: readonly RepoEntry[] = [
  {
    name: 'Yasvara/android_frameworks_libs_framefx',
    branch: 'yasvara-17.0',
    role: 'Vulkan/GLES hook: Lapis, Luwes, Kelir, Lepas',
    detail: '',
    url: 'https://github.com/Yasvara/android_frameworks_libs_framefx',
  },
  {
    name: 'Yasvara/android_packages_apps_Pentas',
    branch: 'yasvara-17.0',
    role: 'In-game sidebar & Pantau NEON HUD',
    detail: '',
    url: 'https://github.com/Yasvara/android_packages_apps_Pentas',
  },
  {
    name: 'Yasvara/android_packages_apps_Laras',
    branch: 'yasvara-17.0',
    role: 'Material 3 Expressive OKLab studio',
    detail: '',
    url: 'https://github.com/Yasvara/android_packages_apps_Laras',
  },
  {
    name: 'Yasvara/android_vendor_yasvara',
    branch: 'yasvara-17.0',
    role: 'Rust core, AutoFDO ETM & R8 build infra',
    detail: '',
    url: 'https://github.com/Yasvara/android_vendor_yasvara',
  },
  {
    name: 'Yasvara/android_hardware_xiaomi_thermal',
    branch: 'yasvara-17.0',
    role: 'MiThermalEngine Rust thermal & charging',
    detail: '',
    url: 'https://github.com/Yasvara/android_hardware_xiaomi_thermal',
  },
  {
    name: 'Yasvara/yv',
    branch: 'main',
    role: 'Rust ROM build, overlayfs & CoW flash CLI',
    detail: '',
    url: 'https://github.com/Yasvara/yv',
  },
  {
    name: 'Yasvara/kawal',
    branch: 'main',
    role: 'Rust kernel merge, KABI & rawdump audit CLI',
    detail: '',
    url: 'https://github.com/Yasvara/kawal',
  },
];
