import type { DevicePartitionImage, DeviceZipArtifact } from '../engine/deviceDownloads';

export type PageTab = 'home' | 'features' | 'devices' | 'wallpapers' | 'docs' | 'team';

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
  summary: 'Creator and maintainer of Yasvara AOSP, framefx Vulkan, and the Rust system core.',
  profileUrl: 'https://github.com/IRedDragonICY',
  avatarUrl: 'https://avatars.githubusercontent.com/IRedDragonICY?size=256',
} as const;

export type BrandIconKey =
  | 'saweria'
  | 'github-sponsors'
  | 'kofi'
  | 'paypal'
  | 'android'
  | 'clo'
  | 'lineage'
  | 'kernelsu'
  | 'magisk'
  | 'lsposed'
  | 'vector'
  | 'trickystore'
  | 'teesimulator'
  | 'duck'
  | 'keybox';

export interface DonateLinkSpec {
  readonly id: string;
  readonly name: string;
  readonly iconKey: BrandIconKey;
  readonly region: string;
  readonly methods: string;
  readonly shortTag: string;
  readonly handle: string;
  readonly url: string;
}

export const TEAM_DONATE_LINKS: readonly DonateLinkSpec[] = [
  {
    id: 'saweria',
    name: 'Saweria',
    iconKey: 'saweria',
    region: 'Indonesia',
    methods: 'QRIS · E-Wallet',
    shortTag: 'QRIS · ID',
    handle: 'saweria.co/IRedDragonICY',
    url: 'https://saweria.co/IRedDragonICY',
  },
  {
    id: 'github-sponsors',
    name: 'GitHub Sponsors',
    iconKey: 'github-sponsors',
    region: 'Global',
    methods: 'Monthly · One-time',
    shortTag: 'Monthly',
    handle: 'github.com/sponsors/IRedDragonICY',
    url: 'https://github.com/sponsors/IRedDragonICY',
  },
  {
    id: 'kofi',
    name: 'Ko-fi',
    iconKey: 'kofi',
    region: 'Global',
    methods: 'Tip · Monthly',
    shortTag: 'Coffee',
    handle: 'ko-fi.com/ireddragonicy',
    url: 'https://ko-fi.com/ireddragonicy',
  },
  {
    id: 'paypal',
    name: 'PayPal',
    iconKey: 'paypal',
    region: 'Global',
    methods: 'Direct transfer',
    shortTag: 'Direct',
    handle: 'paypal.me/IRedDragonICY',
    url: 'https://paypal.me/IRedDragonICY',
  },
] as const;

export type CreditGroupId = 'upstream' | 'root-hooking' | 'integrity' | 'keybox';

export interface CreditSpec {
  readonly id: string;
  readonly group: CreditGroupId;
  readonly iconKey: BrandIconKey;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
  readonly handle: string;
  readonly url: string;
}

export interface CreditGroupSpec {
  readonly id: CreditGroupId;
  readonly title: string;
  readonly subtitle: string;
  readonly items: readonly CreditSpec[];
}

export const TEAM_CREDIT_GROUPS: readonly CreditGroupSpec[] = [
  {
    id: 'upstream',
    title: 'Upstream',
    subtitle: 'Android 17 · CLO QSSI',
    items: [
      {
        id: 'aosp',
        group: 'upstream',
        iconKey: 'android',
        name: 'AOSP',
        role: 'Android 17 Base',
        summary: 'Android 17 platform foundation.',
        handle: 'source.android.com',
        url: 'https://source.android.com',
      },
      {
        id: 'clo',
        group: 'upstream',
        iconKey: 'clo',
        name: 'CodeLinaro',
        role: 'QSSI 17.0 BSP',
        summary: 'Qualcomm QSSI 17.0 platform base.',
        handle: 'codelinaro.org',
        url: 'https://www.codelinaro.org',
      },
      {
        id: 'lineageos',
        group: 'upstream',
        iconKey: 'lineage',
        name: 'LineageOS',
        role: 'Device Bringup',
        summary: 'Hardware tree conventions.',
        handle: 'lineageos.org',
        url: 'https://lineageos.org',
      },
    ],
  },
  {
    id: 'root-hooking',
    title: 'Root & Hooking',
    subtitle: 'Akar · Zygisk · Kait',
    items: [
      {
        id: 'kernelsu',
        group: 'root-hooking',
        iconKey: 'kernelsu',
        name: 'KernelSU',
        role: 'Root · Akar',
        summary: 'Kernel root architecture.',
        handle: 'tiann/KernelSU',
        url: 'https://github.com/tiann/KernelSU',
      },
      {
        id: 'magisk',
        group: 'root-hooking',
        iconKey: 'magisk',
        name: 'Magisk',
        role: 'Zygisk ABI',
        summary: 'Zygisk C-ABI reference.',
        handle: 'topjohnwu/Magisk',
        url: 'https://github.com/topjohnwu/Magisk',
      },
      {
        id: 'lsposed',
        group: 'root-hooking',
        iconKey: 'lsposed',
        name: 'LSPosed',
        role: 'ART Hooking',
        summary: 'Modern Xposed API reference.',
        handle: 'LSPosed/LSPosed',
        url: 'https://github.com/LSPosed/LSPosed',
      },
      {
        id: 'vector',
        group: 'root-hooking',
        iconKey: 'vector',
        name: 'Vector',
        role: 'Android 17 Kait',
        summary: 'Android 15–17 ART hooking.',
        handle: 'JingMatrix/Vector',
        url: 'https://github.com/JingMatrix/Vector',
      },
    ],
  },
  {
    id: 'integrity',
    title: 'Integrity & Hardening',
    subtitle: 'Attestation · sw_tee · RKP',
    items: [
      {
        id: 'trickystore',
        group: 'integrity',
        iconKey: 'trickystore',
        name: 'TrickyStore',
        role: 'Attestation',
        summary: 'Keystore2 attestation reference.',
        handle: '5ec1cff/TrickyStore',
        url: 'https://github.com/5ec1cff/TrickyStore',
      },
      {
        id: 'teesimulator',
        group: 'integrity',
        iconKey: 'teesimulator',
        name: 'TEESimulator',
        role: 'Software TEE',
        summary: 'Software TEE attestation reference.',
        handle: 'JingMatrix/TEESimulator',
        url: 'https://github.com/JingMatrix/TEESimulator',
      },
      {
        id: 'duck-toolbox',
        group: 'integrity',
        iconKey: 'duck',
        name: 'Duck-ToolBox',
        role: 'RKP · Keybox',
        summary: 'RKP provisioning reference.',
        handle: 'eltavine/Duck-ToolBox',
        url: 'https://github.com/eltavine/Duck-ToolBox',
      },
      {
        id: 'duck-detector',
        group: 'integrity',
        iconKey: 'duck',
        name: 'Duck-Detector',
        role: 'Hardening',
        summary: 'Detection hardening reference.',
        handle: 'eltavine/Duck-Detector-Refactoring',
        url: 'https://github.com/eltavine/Duck-Detector-Refactoring',
      },
    ],
  },
  {
    id: 'keybox',
    title: 'Keybox Providers',
    subtitle: 'Opt-in HTTPS endpoints',
    items: [
      {
        id: 'evoker',
        group: 'keybox',
        iconKey: 'keybox',
        name: 'AlwaysStrong',
        role: 'Evoker HTTPS',
        summary: 'Opt-in keybox endpoint.',
        handle: 'evoker.qzz.io',
        url: 'https://evoker.qzz.io/',
      },
      {
        id: 'kowx712',
        group: 'keybox',
        iconKey: 'keybox',
        name: 'KOWX712',
        role: 'Verified Keybox',
        summary: 'Opt-in keybox endpoint.',
        handle: 'keybox.kowx712.cc',
        url: 'https://keybox.kowx712.cc/',
      },
    ],
  },
] as const;

export const TEAM_CREDITS: readonly CreditSpec[] = TEAM_CREDIT_GROUPS.flatMap((group) => group.items);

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
      'Official Yasvara AOSP yasvara-17.0 source manifest and supported devices including POCO F7 (onyx).',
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
    id: 'docs',
    label: 'Docs',
    shortLabel: 'Docs',
    path: '/docs/',
    title: 'Yasvara AOSP Docs — Architecture, POCO F7, Pentas, Laras & Vendor Core',
    description:
      'Complete technical documentation for Yasvara AOSP: QSSI 17.0 flashing & build guide, yv & kawal Rust CLIs, Pentas GameSpace, framefx, Lepas 120 FPS, Laras Studio, and vendor/yasvara Rust subsystems.',
    act: 6,
  },
  {
    id: 'team',
    label: 'Team',
    shortLabel: 'Team',
    path: '/team/',
    title: 'Team & Credits — Yasvara AOSP (@IRedDragonICY)',
    description:
      'Independent maintainer Mohammad Farid Hendianto (@IRedDragonICY), sponsorship links, and upstream open-source credits.',
    act: 7,
  },
] as const;

export function parseTabFromPathname(pathname: string): PageTab {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean.endsWith('/features')) return 'features';
  if (clean.endsWith('/devices')) return 'devices';
  if (clean.endsWith('/wallpapers')) return 'wallpapers';
  if (clean === '/docs' || clean.startsWith('/docs/') || clean.includes('/docs/')) return 'docs';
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
    'Android 17 custom ROM built on CodeLinaro QSSI 17.0 with native Rust system services, in-process Vulkan frame generation, and 120 FPS unlocking.',
  primaryCta: 'Get Yasvara AOSP',
  secondaryCta: 'GitHub',
} as const;

export const ARCH_CHAPTERS: readonly ChapterSpec[] = [
  {
    tab: 'Lapis',
    title: 'Lapis Render Graph',
    summary: 'Learns each game’s Vulkan pass graph at runtime, isolating 3D world geometry cleanly before HUD composition.',
    demoHint: 'Interactive · Drag to probe pass split',
    tableRows: [
      { key: 'Library', value: 'libframefx.so' },
      { key: 'Buffers', value: 'Scene · Depth · Velocity' },
      { key: 'Split', value: 'World passes before UI' },
    ],
  },
  {
    tab: 'Luwes',
    title: 'Luwes Frame Gen',
    summary: 'Synthesizes HUD-less intermediate frames via Qualcomm AFME or optical flow, compositing crisp native UI on top.',
    demoHint: 'Interactive · Click to pulse cadence',
    tableRows: [
      { key: 'Pipeline', value: 'Qualcomm AFME · Optical Flow' },
      { key: 'Upscaler', value: 'Snapdragon GSR 1 & 2' },
      { key: 'Output', value: 'HUD-clean ANativeWindow' },
    ],
  },
  {
    tab: 'Kelir',
    title: 'Kelir Depth Passes',
    summary: 'Applies 3D LUTs and depth-aware post-processing strictly beneath the interface so text stays razor sharp.',
    demoHint: 'Interactive · Click to sweep depth pass',
    tableRows: [
      { key: 'Stage A', value: 'CAS · GTAO · DoF · ACES LUT' },
      { key: 'Stage B', value: 'Native UI composite' },
      { key: 'Module', value: 'framefx/kelir' },
    ],
  },
  {
    tab: 'Lepas',
    title: 'Lepas 120 FPS',
    summary: 'Engine-agnostic refresh unlocking via structural heap fingerprinting — full game matrix in Docs.',
    demoHint: 'Interactive · 60 Hz -> 120 Hz cadence',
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
    summary: 'no_std Rust capability broker with Ed25519 verification, mount isolation, and native Zygote ART routing.',
    demoHint: 'Interactive · Click to test boundary',
    tableRows: [
      { key: 'Broker', value: 'yasvara-rootd (no_std)' },
      { key: 'Signing', value: 'Ed25519 · Mount NS' },
      { key: 'Runtime', value: 'libkait_art' },
    ],
  },
  {
    tab: 'Saring',
    title: 'Saring & Padat',
    summary: 'Lock-free Rust DNS sinkhole inside netd paired with BBRv2 gaming QoS and adaptive F2FS ZSTD storage.',
    demoHint: 'Interactive · Click to probe filter',
    tableRows: [
      { key: 'Lookup', value: 'mphf-mmap · XOR-8' },
      { key: 'Network', value: 'BBRv2 · BPF DSCP EF' },
      { key: 'Storage', value: 'Adaptive F2FS ZSTD' },
    ],
  },
  {
    tab: 'Laras',
    title: 'Laras & Tabir',
    summary: 'Material 3 Expressive OKLab studio with build-stripped location permissions, Tabir identity spoof, and sensor shield.',
    demoHint: 'Interactive · Drag pin to test shield',
    tableRows: [
      { key: 'Package', value: 'org.yasvara.laras' },
      { key: 'Manifest', value: 'Location stripped' },
      { key: 'Shield', value: 'Tabir spoof · Sensors' },
    ],
  },
] as const;

export const BENTO_SUBSYSTEMS: readonly BentoSubsystemSpec[] = [
  {
    id: 'nada',
    shaderIndex: 0,
    title: 'Nada',
    shortSpec: 'Inline FastMixer Rust audio DSP.',
    detailSummary: 'Multi-band biquad EQ, Haas crossfeed, and brick-wall limiter inline inside FastMixer with zero added buffer delay.',
    service: 'libyasvara_dsp',
    permission: 'Inline FastMixer · Zero idle cost',
  },
  {
    id: 'hentak',
    shaderIndex: 1,
    title: 'Hentak',
    shortSpec: 'Hexagon CDSP audio-to-haptics.',
    detailSummary: 'Synthesizes directional QTI haptics from real-time game audio transients on Qualcomm Hexagon CDSP.',
    service: 'qcom_opensource_vibrator',
    permission: 'Hexagon CDSP NPU',
  },
  {
    id: 'pentas',
    shaderIndex: 2,
    title: 'Pentas',
    shortSpec: 'In-game sidebar & Pantau HUD.',
    detailSummary: 'On-demand controls for Luwes, Kelir, and Lepas with lock-free NEON seqlock telemetry.',
    service: 'packages_apps_Pentas',
    permission: 'On-demand overlay',
  },
  {
    id: 'thermal',
    shaderIndex: 3,
    title: 'MiThermalEngine',
    shortSpec: 'Open-source Rust thermal daemon.',
    detailSummary: 'Replaces proprietary Xiaomi thermal blobs with a clean, dependency-free Rust thermal and charging engine.',
    service: 'hardware_xiaomi_thermal',
    permission: 'Rust LTO release',
  },
  {
    id: 'rekam',
    shaderIndex: 4,
    title: 'Rekam',
    shortSpec: 'Hardware recorder & scene streamer.',
    detailSummary: 'Direct hardware-encoded screen capture and internal game-scene audio/video streaming.',
    service: 'packages_apps_Rekam',
    permission: 'Direct HW encoder',
  },
] as const;

export const SECURITY_ROWS: readonly SecurityRowSpec[] = [
  {
    domain: 'Rule 0',
    enforcement: 'Atomic zero-cost guard',
    detail: 'Disabled Rust paths perform zero heap allocations and spawn no background daemons.',
  },
  {
    domain: 'Capabilities',
    enforcement: 'Ed25519 · Mount NS',
    detail: 'Signature-verified root brokering; privileged permissions cannot be granted via pm grant.',
  },
  {
    domain: 'Optimization',
    enforcement: 'AutoFDO ETM · Full R8',
    detail: 'CoreSight ETM profiles accelerate libart, libhwui, and surfaceflinger alongside full R8.',
  },
  {
    domain: 'Tooling',
    enforcement: 'yv · kawal (Rust CLI)',
    detail: 'CoW super flashing with ELF guards plus automated kernel KABI and rawdump audits.',
  },
] as const;

export const FALLBACK_DEVICES: readonly DeviceRelease[] = [
  {
    id: 'poco-f7',
    name: 'POCO F7',
    codename: 'onyx',
    branch: 'yasvara-17.0',
    androidVersion: 'QSSI 17.0 (cp2a)',
    securityPatch: '2026-12-05 · LA.QSSI.17.0.r1',
    buildType: 'user · signed',
    buildDate: '2026-12-13',
    size: 'A/B CoW · user',
    installPath: 'Pulih Recovery · Pasang Live CoW OTA',
    sha256: 'repo init -u https://github.com/Yasvara/android -b yasvara-17.0 --git-lfs',
    downloadUrl: 'https://github.com/Yasvara/android/releases/tag/yasvara-17.0-onyx-20261213',
    zipArtifact: {
      filename: 'yasvara-17.0-20261213-OFFICIAL-onyx-VANILLA.zip',
      sizeLabel: '2.14 GB',
      sizeBytes: Math.round(2.14 * 1024 * 1024 * 1024),
      sha256: '4d8f2c91a7e35b06d914e2a8c57f31b60e49d8a2c7f135e90b24a6d8e3c1f704',
      sideloadCmd: 'adb sideload yasvara-17.0-20261213-OFFICIAL-onyx-VANILLA.zip',
      downloadUrl:
        'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/yasvara-17.0-20261213-OFFICIAL-onyx-VANILLA.zip',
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
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/boot.img',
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
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/init_boot.img',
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
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/vendor_boot.img',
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
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/dtbo.img',
        cleanFlashDefault: true,
      },
      {
        id: 'recovery',
        filename: 'recovery.img',
        partition: 'recovery',
        role: 'Pulih AOSP recovery',
        sizeLabel: '96 MB',
        sizeBytes: 96 * 1024 * 1024,
        fastbootCmd: 'fastboot flash recovery recovery.img',
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/recovery.img',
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
        downloadUrl: 'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/vbmeta.img',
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
          'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/vbmeta_system.img',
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
          'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/super_empty.img',
        cleanFlashDefault: false,
      },
    ],
    changelog: [
      'Merged December 2026 Android Security Bulletin (2026-12-05) and CodeLinaro LA.QSSI.17.0.r1-12300-qssi.0.',
      'Upgraded Lapis Vulkan render graph HUD split classifier with zero false splits on UE5 titles.',
      'Updated MiThermalEngine charging curves for POCO F7 (onyx) 90W PPS stability under 120 FPS load.',
      'Hardened Akar Ed25519 capability broker mount namespace isolation and Pulih recovery AVB verification.',
    ],
  },
];

export const FALLBACK_REPOS: readonly RepoEntry[] = [
  {
    name: 'framefx',
    branch: 'yasvara-17.0',
    role: 'Lapis · Luwes · Kelir · Lepas',
    detail: '',
    url: 'https://github.com/Yasvara/android_frameworks_libs_framefx',
  },
  {
    name: 'Pentas',
    branch: 'yasvara-17.0',
    role: 'Game sidebar & Pantau HUD',
    detail: '',
    url: 'https://github.com/Yasvara/android_packages_apps_Pentas',
  },
  {
    name: 'Laras',
    branch: 'yasvara-17.0',
    role: 'Material 3 OKLab studio',
    detail: '',
    url: 'https://github.com/Yasvara/android_packages_apps_Laras',
  },
  {
    name: 'vendor_yasvara',
    branch: 'yasvara-17.0',
    role: 'Rust core · AutoFDO · R8',
    detail: '',
    url: 'https://github.com/Yasvara/android_vendor_yasvara',
  },
  {
    name: 'xiaomi_thermal',
    branch: 'yasvara-17.0',
    role: 'MiThermalEngine in Rust',
    detail: '',
    url: 'https://github.com/Yasvara/android_hardware_xiaomi_thermal',
  },
  {
    name: 'yv',
    branch: 'main',
    role: 'Build & CoW flash CLI',
    detail: '',
    url: 'https://github.com/Yasvara/yv',
  },
  {
    name: 'kawal',
    branch: 'main',
    role: 'Kernel & KABI audit CLI',
    detail: '',
    url: 'https://github.com/Yasvara/kawal',
  },
];
