import type { DevicePartitionImage, DeviceZipArtifact } from '../engine/deviceDownloads';

export type PageTab = 'home' | 'features' | 'devices' | 'wallpapers' | 'team';

export interface NavItemSpec {
  readonly id: PageTab;
  readonly label: string;
  readonly shortLabel: string;
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly act: number;
}

export interface ChapterTableRow {
  readonly key: string;
  readonly value: string;
}

export interface ChapterSpec {
  readonly tab: string;
  readonly title: string;
  readonly summary: string;
  readonly demoHint: string;
  readonly tableRows: readonly ChapterTableRow[];
}

export interface LepasGameSpec {
  readonly title: string;
  readonly engine: string;
  readonly method: string;
  readonly fps: string;
  readonly universal?: boolean;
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
  readonly zipArtifact: DeviceZipArtifact;
  readonly partitionImages: readonly DevicePartitionImage[];
  readonly changelog: readonly string[];
}

export interface RepoEntry {
  readonly name: string;
  readonly branch: string;
  readonly role: string;
  readonly detail: string;
  readonly url: string;
}

export interface TeamMemberSpec {
  readonly login: string;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
  readonly profileUrl: string;
  readonly avatarUrl: string;
}

export const FOUNDER_PROFILE: TeamMemberSpec = {
  login: 'IRedDragonICY',
  name: 'Mohammad Farid Hendianto',
  role: 'Founder & Maintainer',
  summary: 'Building Yasvara AOSP, framefx Vulkan graphics, and Rust Android system tooling in the open.',
  profileUrl: 'https://github.com/IRedDragonICY',
  avatarUrl: 'https://avatars.githubusercontent.com/IRedDragonICY?size=256',
} as const;

export interface CreditSpec {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
  readonly handle: string;
  readonly url: string;
}

export const TEAM_CREDITS: readonly CreditSpec[] = [
  {
    id: 'aosp',
    name: 'Android Open Source Project',
    role: 'Upstream Source',
    summary: 'Original Android 17 platform source tree, core frameworks, and runtime foundation.',
    handle: 'source.android.com',
    url: 'https://source.android.com',
  },
  {
    id: 'clo',
    name: 'CodeLinaro (CLO)',
    role: 'Upstream Base',
    summary: 'Qualcomm QSSI 17.0 upstream manifest, Snapdragon platform trees, and vendor BSP.',
    handle: 'codelinaro.org',
    url: 'https://www.codelinaro.org',
  },
  {
    id: 'lineageos',
    name: 'LineageOS',
    role: 'Device Bringup',
    summary: 'Device bring-up reference, hardware trees, and SEPolicy bring-up conventions.',
    handle: 'lineageos.org',
    url: 'https://lineageos.org',
  },
  {
    id: 'kernelsu',
    name: 'KernelSU',
    role: 'Root Reference (Akar)',
    summary: 'Kernel-based root architecture reference for Yasvara Akar Rust capability broker.',
    handle: 'tiann/KernelSU',
    url: 'https://github.com/tiann/KernelSU',
  },
  {
    id: 'duck-toolbox',
    name: 'Duck-ToolBox (Duck-RKP)',
    role: 'RKP & Keybox Reference',
    summary: 'RKP workbench, device RKP issuer, and keybox provisioning reference by @eltavine.',
    handle: 'eltavine/Duck-ToolBox',
    url: 'https://github.com/eltavine/Duck-ToolBox',
  },
  {
    id: 'duck-detector',
    name: 'Duck-Detector-Refactoring',
    role: 'Hardening',
    summary: 'Environment hardening & detection resistance reference by @eltavine.',
    handle: 'eltavine/Duck-Detector-Refactoring',
    url: 'https://github.com/eltavine/Duck-Detector-Refactoring',
  },
  {
    id: 'evoker',
    name: 'AlwaysStrong (Evoker)',
    role: 'Keybox Provider',
    summary: 'Opt-in direct one-tap HTTPS keybox provider integrated into Laras integrity.',
    handle: 'evoker.qzz.io',
    url: 'https://evoker.qzz.io/',
  },
  {
    id: 'kowx712',
    name: 'KOWX712',
    role: 'Keybox Provider',
    summary: 'Opt-in verified keybox provider integrated into Laras integrity attestation.',
    handle: 'keybox.kowx712.cc',
    url: 'https://keybox.kowx712.cc/',
  },
] as const;

export const NAV_ITEMS: readonly NavItemSpec[] = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    path: '/',
    title: 'Yasvara AOSP — Rust-Native Android 17 Custom ROM & framefx',
    description:
      'Yasvara AOSP: CodeLinaro QSSI 17.0 Rust-native custom ROM with in-process framefx Vulkan frame generation and Lepas 120 FPS unlocking.',
    act: 1,
  },
  {
    id: 'features',
    label: 'Features',
    shortLabel: 'Core',
    path: '/features/',
    title: 'Features — Yasvara AOSP (framefx, Rust Core & Subsystems)',
    description:
      'Explore Yasvara AOSP features: Akar Rust capability broker, Saring DNS sinkhole, Laras Material 3 studio, Nada FastMixer DSP, Hentak CDSP haptics, Pentas HUD, MiThermalEngine, and Rule 0 security.',
    act: 3,
  },
  {
    id: 'devices',
    label: 'Devices',
    shortLabel: 'Devices',
    path: '/devices/',
    title: 'Devices & Manifest — Yasvara AOSP',
    description:
      'Official Yasvara AOSP yasvara-17.0 source manifest, supported devices including POCO F7 (onyx), and verified Lepas 120 FPS supported games.',
    act: 6,
  },
  {
    id: 'wallpapers',
    label: 'Wallpapers',
    shortLabel: 'Walls',
    path: '/wallpapers/',
    title: 'Wallpapers Studio — Yasvara AOSP Algorithmic WebGL2 Generator',
    description:
      'Pure algorithmic WebGL2 wallpaper studio for Yasvara AOSP: 3D Blown Glass, Material 3 Expressive Nusantara, and Liquid Caustic silk with deterministic seeds and custom device export.',
    act: 6,
  },
  {
    id: 'team',
    label: 'Team',
    shortLabel: 'Team',
    path: '/team/',
    title: 'Team & Credits — Yasvara AOSP (@IRedDragonICY)',
    description:
      'Independent maintainer Mohammad Farid Hendianto (@IRedDragonICY), upstream credits (AOSP, CodeLinaro CLO, LineageOS bringup, KernelSU, Duck-ToolBox / Duck-RKP, Duck-Detector-Refactoring, AlwaysStrong Evoker, KOWX712), and official repositories.',
    act: 7,
  },
] as const;

export function parseTabFromPathname(pathname: string): PageTab {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean.endsWith('/features')) return 'features';
  if (clean.endsWith('/devices')) return 'devices';
  if (clean.endsWith('/wallpapers')) return 'wallpapers';
  if (clean.endsWith('/team')) return 'team';
  return 'home';
}

export function getNavItemByTab(tab: PageTab): NavItemSpec {
  return NAV_ITEMS.find((item) => item.id === tab) ?? NAV_ITEMS[0];
}

export function getTabIndex(tab: PageTab): number {
  const idx = NAV_ITEMS.findIndex((item) => item.id === tab);
  return idx >= 0 ? idx : 0;
}

export const HERO_SPEC = {
  kicker: '',
  headline: 'Yasvara AOSP',
  subline:
    'Yasvara AOSP is a CodeLinaro QSSI 17.0 custom ROM built with Rust system services, in-process framefx Vulkan frame generation, and Lepas 120 FPS unlocking.',
  primaryCta: 'Get Yasvara AOSP',
  secondaryCta: 'GitHub',
} as const;

export const ARCH_CHAPTERS: readonly ChapterSpec[] = [
  {
    tab: 'Lapis',
    title: 'Lapis Render Graph',
    summary:
      'Learns a game\'s Vulkan render graph at runtime without per-game offset tables, separating world geometry from HUD passes.',
    demoHint: 'Interactive demo · Click or drag to probe pass split',
    tableRows: [
      { key: 'Library', value: 'libframefx.so' },
      { key: 'Buffers', value: 'Scene (S) · Depth (D) · Velocity (V)' },
      { key: 'Boundary', value: 'Splits world passes before UI' },
    ],
  },
  {
    tab: 'Luwes',
    title: 'Luwes Frame Gen',
    summary:
      'Generates intermediate frames via Qualcomm AFME or compute optical flow with SGSR upscaling on the HUD-less scene, compositing native UI cleanly on top.',
    demoHint: 'Interactive demo · Click stage to pulse frame cadence',
    tableRows: [
      { key: 'Pipeline', value: 'Qualcomm AFME · Optical Flow' },
      { key: 'Upscaler', value: 'Snapdragon GSR 1 & 2' },
      { key: 'Output', value: 'HUD-clean ANativeWindow pacing' },
    ],
  },
  {
    tab: 'Kelir',
    title: 'Kelir Depth Passes',
    summary:
      'Runs multi-node post-processing, 3D LUT baking, and depth-aware effects strictly beneath the HUD so interface text stays razor sharp.',
    demoHint: 'Interactive demo · Click to trigger depth pass sweep',
    tableRows: [
      { key: 'Stage A', value: 'CAS · GTAO · DoF · ACES LUT' },
      { key: 'Stage B', value: 'Native UI composite on top' },
      { key: 'Module', value: 'framefx/kelir' },
    ],
  },
  {
    tab: 'Lepas',
    title: 'Lepas 120 FPS Unlocker',
    summary:
      'Engine-agnostic FPS cap unlocker using structural heap fingerprinting to hold native panel refresh without per-game offset tables.',
    demoHint: 'Interactive demo · Live 60 Hz -> 120 Hz cadence',
    tableRows: [
      { key: 'Daemon', value: 'lepasd (Rust)' },
      { key: 'Method', value: 'Structural heap fingerprint' },
      { key: 'Stealth', value: 'process_vm_readv · TracerPid = 0' },
    ],
  },
] as const;

export const LEPAS_SUPPORTED_GAMES: readonly LepasGameSpec[] = [
  {
    title: 'All Unreal Engine Games',
    engine: 'UE4 / UE5',
    method: 'Universal Fingerprint',
    fps: '120 FPS',
    universal: true,
  },
  {
    title: 'Delta Force',
    engine: 'Unreal Engine',
    method: 'Native Unlock',
    fps: '120 FPS',
  },
  {
    title: 'Roblox',
    engine: 'Luau / Vulkan',
    method: 'Refresh Unlock',
    fps: '120 FPS',
  },
  {
    title: 'Genshin Impact',
    engine: 'Unity',
    method: 'Heap Fingerprint',
    fps: '120 FPS',
  },
  {
    title: 'Honkai: Star Rail',
    engine: 'Unity',
    method: 'Heap Fingerprint',
    fps: '120 FPS',
  },
  {
    title: 'Zenless Zone Zero (ZZZ)',
    engine: 'Unity',
    method: 'Heap Fingerprint',
    fps: '120 FPS',
  },
  {
    title: 'Wuthering Waves',
    engine: 'Unreal Engine',
    method: 'Native Unlock',
    fps: '120 FPS',
  },
] as const;

export const PRIVACY_CHAPTERS: readonly ChapterSpec[] = [
  {
    tab: 'Akar',
    title: 'Akar & Kait',
    summary:
      'no_std Rust root capability broker with Ed25519 signature verification and mount-namespace isolation, paired with native Zygote ART routing.',
    demoHint: 'Interactive demo · Click to test capability boundary',
    tableRows: [
      { key: 'Broker', value: 'yasvara-rootd (no_std Rust)' },
      { key: 'Signing', value: 'Ed25519 + mount namespace' },
      { key: 'Runtime', value: 'libkait_art · system_core' },
    ],
  },
  {
    tab: 'Saring',
    title: 'Saring & Padat',
    summary:
      'Lock-free Rust DNS sinkhole inside netd using shared-memory hashing, paired with BBRv2/BPF gaming QoS and adaptive F2FS ZSTD storage.',
    demoHint: 'Interactive demo · Click to test filter lookup',
    tableRows: [
      { key: 'Lookup', value: 'mphf-mmap + XOR-8 filter' },
      { key: 'Network', value: 'BBRv2 · BPF gaming DSCP EF' },
      { key: 'Storage', value: 'Adaptive F2FS ZSTD (vold)' },
    ],
  },
  {
    tab: 'Laras',
    title: 'Laras & Tabir',
    summary:
      'On-demand Material 3 Expressive OKLab studio with location permissions stripped at build time, alongside Tabir identity spoof and sensor shield.',
    demoHint: 'Interactive demo · Drag pin to test Tabir coordinates',
    tableRows: [
      { key: 'Package', value: 'org.yasvara.laras' },
      { key: 'Manifest', value: 'Location stripped at build' },
      { key: 'Shield', value: 'Tabir spoof · sensor isolation' },
    ],
  },
] as const;

export const BENTO_SUBSYSTEMS: readonly BentoSubsystemSpec[] = [
  {
    id: 'nada',
    shaderIndex: 0,
    title: 'Nada',
    shortSpec: 'Inline FastMixer Rust audio DSP with zero frame latency.',
    detailSummary:
      'Multi-band biquad EQ, Haas crossfeed, and brick-wall limiter running inline inside FastMixer via libyasvara_dsp with no added audio buffer delay.',
    service: 'libyasvara_dsp  ·  android_frameworks_native',
    permission: 'Rust inline FastMixer · disabled path bypassed',
  },
  {
    id: 'hentak',
    shaderIndex: 1,
    title: 'Hentak',
    shortSpec: 'Hexagon CDSP NPU directional audio-to-haptics.',
    detailSummary:
      'Extracts real-time game audio transients on Qualcomm Hexagon CDSP to synthesize directional QTI haptics.',
    service: 'android_vendor_qcom_opensource_vibrator',
    permission: 'Hexagon CDSP NPU offload',
  },
  {
    id: 'pentas',
    shaderIndex: 2,
    title: 'Pentas',
    shortSpec: 'In-game sidebar & NEON Pantau overlay HUD.',
    detailSummary:
      'Live per-game controls for Luwes, Kelir, and Lepas paired with lock-free NEON seqlock telemetry. Runs no background sidebar when idle.',
    service: 'android_packages_apps_Pentas  ·  libyasvara_telemetry',
    permission: 'On-demand in-game sidebar',
  },
  {
    id: 'thermal',
    shaderIndex: 3,
    title: 'MiThermalEngine',
    shortSpec: 'Open-source Rust thermal & charging daemon.',
    detailSummary:
      'Replaces proprietary Xiaomi thermal blobs with a transparent, dependency-free Rust thermal and charging policy engine.',
    service: 'android_hardware_xiaomi_thermal',
    permission: 'Built in Rust (LTO release)',
  },
  {
    id: 'rekam',
    shaderIndex: 4,
    title: 'Rekam',
    shortSpec: 'Hardware recorder & internal scene streamer.',
    detailSummary:
      'Low-overhead hardware screen capture and internal game-scene audio/video streaming designed for smooth gameplay.',
    service: 'android_packages_apps_Rekam',
    permission: 'Direct hardware encoder path',
  },
] as const;

export const SECURITY_ROWS: readonly SecurityRowSpec[] = [
  {
    domain: 'Rule 0 architecture',
    enforcement: 'Relaxed atomic guard',
    detail:
      'AOSP C/C++ call sites take minimal extern "C" shims into Rust; disabled paths perform no heap allocations and spawn no idle daemons.',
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
      'yv performs CoW in-OS super kernel flashing with ELF DT_NEEDED guards; kawal audits kernel merges, DTB, KABI, and rawdump forensics.',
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
    downloadUrl: 'https://github.com/Yasvara/android/releases/tag/yasvara-17.0-onyx-20261206',
    zipArtifact: {
      filename: 'yasvara-17.0-20261206-OFFICIAL-onyx.zip',
      sizeLabel: '2.18 GB',
      sizeBytes: Math.round(2.18 * 1024 * 1024 * 1024),
      sha256: '7c4e8a1b93f20d6e4c1a7f98d2b53e04a8c1f6e29b4d70a3e5c82f1b49d6a30e',
      sideloadCmd: 'adb sideload yasvara-17.0-20261206-OFFICIAL-onyx.zip',
      downloadUrl:
        'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/yasvara-17.0-20261206-OFFICIAL-onyx.zip',
    },
    partitionImages: [
      {
        id: 'boot',
        filename: 'boot.img',
        partition: 'boot',
        role: 'GKI 2.0 kernel',
        sizeLabel: '64 MB',
        sizeBytes: 64 * 1024 * 1024,
        fastbootCmd: 'fastboot flash boot boot.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/boot.img',
        cleanFlashDefault: true,
      },
      {
        id: 'init_boot',
        filename: 'init_boot.img',
        partition: 'init_boot',
        role: 'Generic ramdisk init',
        sizeLabel: '8 MB',
        sizeBytes: 8 * 1024 * 1024,
        fastbootCmd: 'fastboot flash init_boot init_boot.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/init_boot.img',
        cleanFlashDefault: true,
      },
      {
        id: 'vendor_boot',
        filename: 'vendor_boot.img',
        partition: 'vendor_boot',
        role: 'Vendor ramdisk & DTB',
        sizeLabel: '96 MB',
        sizeBytes: 96 * 1024 * 1024,
        fastbootCmd: 'fastboot flash vendor_boot vendor_boot.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/vendor_boot.img',
        cleanFlashDefault: true,
      },
      {
        id: 'dtbo',
        filename: 'dtbo.img',
        partition: 'dtbo',
        role: 'Device tree overlay',
        sizeLabel: '24 MB',
        sizeBytes: 24 * 1024 * 1024,
        fastbootCmd: 'fastboot flash dtbo dtbo.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/dtbo.img',
        cleanFlashDefault: true,
      },
      {
        id: 'recovery',
        filename: 'recovery.img',
        partition: 'recovery',
        role: 'Yasvara AOSP recovery',
        sizeLabel: '96 MB',
        sizeBytes: 96 * 1024 * 1024,
        fastbootCmd: 'fastboot flash recovery recovery.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/recovery.img',
        cleanFlashDefault: false,
      },
      {
        id: 'vbmeta',
        filename: 'vbmeta.img',
        partition: 'vbmeta',
        role: 'AVB root descriptor',
        sizeLabel: '8 KB',
        sizeBytes: 8 * 1024,
        fastbootCmd: 'fastboot flash --disable-verity --disable-verification vbmeta vbmeta.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/vbmeta.img',
        cleanFlashDefault: false,
      },
      {
        id: 'vbmeta_system',
        filename: 'vbmeta_system.img',
        partition: 'vbmeta_system',
        role: 'System AVB chain',
        sizeLabel: '4 KB',
        sizeBytes: 4 * 1024,
        fastbootCmd: 'fastboot flash vbmeta_system vbmeta_system.img',
        downloadUrl:
          'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/vbmeta_system.img',
        cleanFlashDefault: false,
      },
      {
        id: 'super_empty',
        filename: 'super_empty.img',
        partition: 'super',
        role: 'Dynamic A/B super map',
        sizeLabel: '12 KB',
        sizeBytes: 12 * 1024,
        fastbootCmd: 'fastboot wipe-super super_empty.img',
        downloadUrl:
          'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/super_empty.img',
        cleanFlashDefault: false,
      },
    ],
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
