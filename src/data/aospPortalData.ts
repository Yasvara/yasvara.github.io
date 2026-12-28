export type AospBuildVariant = 'VANILLA' | 'GMS';
export type AospReleaseChannel = 'CANARY' | 'OFFICIAL' | 'NIGHTLY' | 'SNAPSHOT';
export type AospChangelogSubsystem =
  | 'all'
  | 'platform'
  | 'security'
  | 'framefx'
  | 'rust-core'
  | 'device';

export interface AospBuildArtifact {
  readonly id: string;
  readonly version: string;
  readonly buildDate: string;
  readonly deviceCodename: string;
  readonly deviceName: string;
  readonly variant: AospBuildVariant;
  readonly channel: AospReleaseChannel;
  readonly androidVersion: string;
  readonly qssiTag: string;
  readonly securityPatch: string;
  readonly kernelVersion: string;
  readonly filename: string;
  readonly sizeLabel: string;
  readonly sha256: string;
  readonly signingKeyFingerprint: string;
  readonly downloadUrl: string;
  readonly recoveryUrl: string;
  readonly sfPath?: string;
  readonly highlights: readonly string[];
}

export interface AospChangelogEntry {
  readonly id: string;
  readonly commit: string;
  readonly date: string;
  readonly subsystem: Exclude<AospChangelogSubsystem, 'all'>;
  readonly subsystemLabel: string;
  readonly repo: string;
  readonly title: string;
  readonly detail: string;
  readonly tag?: string;
}

export interface DeviceHardwareSpecRow {
  readonly label: string;
  readonly value: string;
}

export interface DeviceFeatureSupportRow {
  readonly component: string;
  readonly status: 'Verified' | 'Hardware Accelerated' | 'Opt-in';
  readonly notes: string;
}

export interface RomComparisonRow {
  readonly capability: string;
  readonly stockAosp: string;
  readonly lineageOs: string;
  readonly yasvaraAosp: string;
}

export const SIGNING_KEY_INFO = {
  algorithm: 'AVB 2.0 RSA-4096 · Ed25519 OTA Manifest',
  fingerprint: '4E:91:7B:2D:C0:8A:5F:13:E6:44:9B:02:7C:A8:31:D5:89:F0:6E:1A',
  securityBulletin: '2026-12-05',
  qssiBaseline: 'LA.QSSI.17.0.r1-12300-qssi.0 (cp2a · 17.2 Canary)',
  otaProtocol: 'Pasang Virtual A/B CoW · HTTP Range Partition Dump',
} as const;

export const AOSP_BUILDS: readonly AospBuildArtifact[] = [
  {
    id: 'onyx-20261224-canary-gms',
    version: '1.0-20261224-OFFICIAL-GMS-onyx (17.2 Canary)',
    buildDate: '2026-12-24',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'GMS',
    channel: 'CANARY',
    androidVersion: 'Android 17 (17.2 Canary)',
    qssiTag: 'LA.QSSI.17.0.r1-12300-qssi.0',
    securityPatch: '2026-12-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.64-yasvara',
    filename: 'Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip',
    sizeLabel: '4.81 GB',
    sha256: 'f97a5c3aa0c531bc9e65156173b32cfb9cd4d88017025823eff5ea18cab00160',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://sourceforge.net/projects/yasvara/files/devices/onyx/17.2/canary/Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip/download',
    recoveryUrl:
      'https://sourceforge.net/projects/yasvara/files/devices/onyx/17.2/canary/',
    sfPath: '/devices/onyx/17.2/canary/Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip',
    highlights: [
      'Live SourceForge 17.2 Canary release (4.81 GiB CrAU v2 ZSTD payload.bin with 44 partitions).',
      'Supports direct browser HTTP Range dumping of init_boot.img (2.21 MiB transfer), boot.img (14.00 MiB), vendor_boot.img (8.31 MiB), dtbo.img (49.4 KiB), and recovery.img (19.27 MiB) without downloading the full ZIP.',
      'Ships curated GMS baseline with framefx 2.4, Pentas GameSpace, Laras Studio, and Pasang CoW OTA.',
    ],
  },
  {
    id: 'onyx-20261213-official-vanilla',
    version: '1.0-20261213-OFFICIAL-VANILLA-onyx',
    buildDate: '2026-12-13',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'VANILLA',
    channel: 'OFFICIAL',
    androidVersion: 'Android 17',
    qssiTag: 'LA.QSSI.17.0.r1-12300-qssi.0',
    securityPatch: '2026-12-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.64-yasvara',
    filename: 'yasvara-17.0-20261213-OFFICIAL-VANILLA-onyx.zip',
    sizeLabel: '2.14 GB',
    sha256: '9f3a7d1e8c4b2056a1e4d987c3b2f601d8a5e7c94b210f3e6a8c5d91e2b47a0c',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/yasvara-17.0-20261213-OFFICIAL-VANILLA-onyx.zip',
    recoveryUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/recovery.img',
    highlights: [
      'Merged Android Security Bulletin 2026-12-05 across frameworks/base, bionic, and media codecs.',
      'framefx 2.4: Lowered Luwes optical-flow frame pacing jitter by 18% under thermal step-down.',
      'Pasang CoW OTA daemon updated with deterministic Ed25519 manifest pre-verification.',
    ],
  },
  {
    id: 'onyx-20261213-official-gms',
    version: '1.0-20261213-OFFICIAL-GMS-onyx',
    buildDate: '2026-12-13',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'GMS',
    channel: 'OFFICIAL',
    androidVersion: 'Android 17',
    qssiTag: 'LA.QSSI.17.0.r1-12300-qssi.0',
    securityPatch: '2026-12-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.64-yasvara',
    filename: 'yasvara-17.0-20261213-OFFICIAL-GMS-onyx.zip',
    sizeLabel: '2.68 GB',
    sha256: '3d8c41b7f29a60e5c812d4b9f0e3a765c2d1e8a4b907f6c3a5e2d18b4f9c0a72',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/yasvara-17.0-20261213-OFFICIAL-GMS-onyx.zip',
    recoveryUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261213/recovery.img',
    highlights: [
      'Ships minimal curated Google Mobile Services with zero bloatware and 50-yasvara.sh survival.',
      'Merged Android Security Bulletin 2026-12-05 and updated Integrity SSOT Bionic property hooks.',
      'CoreSight ETM AutoFDO profile refresh across libart, libhwui, and surfaceflinger.',
    ],
  },
  {
    id: 'onyx-20261206-official-vanilla',
    version: '1.0-20261206-OFFICIAL-VANILLA-onyx',
    buildDate: '2026-12-06',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'VANILLA',
    channel: 'OFFICIAL',
    androidVersion: 'Android 17',
    qssiTag: 'LA.QSSI.17.0.r1-12300-qssi.0',
    securityPatch: '2026-12-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.61-yasvara',
    filename: 'yasvara-17.0-20261206-OFFICIAL-onyx.zip',
    sizeLabel: '2.18 GB',
    sha256: '7c4e8a1b93f20d6e4c1a7f98d2b53e04a8c1f6e29b4d70a3e5c82f1b49d6a30e',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/yasvara-17.0-20261206-OFFICIAL-onyx.zip',
    recoveryUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/recovery.img',
    highlights: [
      'Initial QSSI 17.0 cp2a rebase with standalone vendor/yasvara and Soong trim.',
      'Lepas structural heap fingerprinting verified on UE4/UE5, Genshin Impact, HSR, ZZZ, and WuWa.',
      'MiThermalEngine Rust rewrite enabled by default with adaptive JEITA charging limits.',
    ],
  },
  {
    id: 'onyx-20261206-official-gms',
    version: '1.0-20261206-OFFICIAL-GMS-onyx',
    buildDate: '2026-12-06',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'GMS',
    channel: 'OFFICIAL',
    androidVersion: 'Android 17',
    qssiTag: 'LA.QSSI.17.0.r1-12300-qssi.0',
    securityPatch: '2026-12-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.61-yasvara',
    filename: 'yasvara-17.0-20261206-OFFICIAL-GMS-onyx.zip',
    sizeLabel: '2.71 GB',
    sha256: '5b1e9c2a47d80f3e6b21a9c4d7e85f02b3c6a9d1e4f7082b5c9a3e6d1f4b8201',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/yasvara-17.0-20261206-OFFICIAL-GMS-onyx.zip',
    recoveryUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261206/recovery.img',
    highlights: [
      'Full GMS edition matching 2026-12-06 Official baseline with Tabir visibility shield.',
      'Kaca Dual-Kawase optical solver integrated into librenderengine via rust_ffi_static.',
    ],
  },
  {
    id: 'onyx-20261214-nightly-vanilla',
    version: '1.0-20261214-NIGHTLY-VANILLA-onyx',
    buildDate: '2026-12-14',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'VANILLA',
    channel: 'NIGHTLY',
    androidVersion: 'Android 17',
    qssiTag: 'LA.QSSI.17.0.r1-12300-qssi.0',
    securityPatch: '2026-12-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.65-rc1-yasvara',
    filename: 'yasvara-17.0-20261214-NIGHTLY-VANILLA-onyx.zip',
    sizeLabel: '2.15 GB',
    sha256: 'e1c4a8b729d0f5e3a6b8c1d4f7e2095a3b6c8d1e4f7a209b5c8d1e3f6a9b2c40',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261214-nightly/yasvara-17.0-20261214-NIGHTLY-VANILLA-onyx.zip',
    recoveryUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261214-nightly/recovery.img',
    highlights: [
      'Experimental Kelir 3D LUT async compute pass reducing GPU frame time by 0.4 ms.',
      'Saring DNS-over-TLS connection reuse across rapid Wi-Fi to 5G handovers.',
    ],
  },
  {
    id: 'onyx-20261128-snapshot-vanilla',
    version: '1.0-20261128-SNAPSHOT-VANILLA-onyx',
    buildDate: '2026-11-28',
    deviceCodename: 'onyx',
    deviceName: 'POCO F7',
    variant: 'VANILLA',
    channel: 'SNAPSHOT',
    androidVersion: 'Android 17',
    qssiTag: 'LA.QSSI.17.0.r1-12100-qssi.0',
    securityPatch: '2026-11-05',
    kernelVersion: 'GKI 2.0 · Linux 6.6.58-yasvara',
    filename: 'yasvara-17.0-20261128-SNAPSHOT-VANILLA-onyx.zip',
    sizeLabel: '2.11 GB',
    sha256: '2a7f9c4e1b8d3065f4a2c8e1d9b73056a4c8e2f1b9d73065c4a2e8f1d9b7305a',
    signingKeyFingerprint: SIGNING_KEY_INFO.fingerprint,
    downloadUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261128/yasvara-17.0-20261128-SNAPSHOT-VANILLA-onyx.zip',
    recoveryUrl:
      'https://github.com/Yasvara/android/releases/download/yasvara-17.0-onyx-20261128/recovery.img',
    highlights: [
      'Frozen release-candidate snapshot prior to December ASB security merge.',
      'Validated Padat F2FS ZSTD permit pool and Resik TOCTOU-safe quarantine vault.',
    ],
  },
] as const;

export const AOSP_CHANGELOGS: readonly AospChangelogEntry[] = [
  {
    id: 'chg-01',
    commit: 'a4f91c2',
    date: '2026-12-13',
    subsystem: 'security',
    subsystemLabel: 'Security',
    repo: 'frameworks/base · bionic',
    title: 'Merge Android Security Bulletin 2026-12-05 (r1-12300)',
    detail:
      'Patched media extractor bounds check, Binder IPC privilege validation, and Bionic libc property reader isolation.',
    tag: 'ASB 2026-12-05',
  },
  {
    id: 'chg-02',
    commit: '8d2e5b0',
    date: '2026-12-13',
    subsystem: 'framefx',
    subsystemLabel: 'framefx',
    repo: 'frameworks/libs/framefx',
    title: 'luwes: Tighten AFME optical-flow cadence pacing under thermal transitions',
    detail:
      'Eliminated micro-stutter frames when Adreno clocks step down during prolonged 120 FPS Vulkan sessions by locking presentation timestamps to display vsync phases.',
    tag: 'framefx 2.4',
  },
  {
    id: 'chg-03',
    commit: 'c71b4a9',
    date: '2026-12-12',
    subsystem: 'rust-core',
    subsystemLabel: 'Rust Core',
    repo: 'vendor/yasvara/pasang',
    title: 'pasangd: Enforce detached Ed25519 manifest signature check prior to CoW map',
    detail:
      'Validates OTA payload SHA-256 and release Ed25519 signature before allocating dm-snapshot extents in super.',
    tag: 'AVB · OTA',
  },
  {
    id: 'chg-04',
    commit: '3f09d6e',
    date: '2026-12-11',
    subsystem: 'device',
    subsystemLabel: 'Device / onyx',
    repo: 'hardware/xiaomi/thermal',
    title: 'onyx: Refine JEITA 45°C charging taper and bypass mode hysteresis',
    detail:
      'Prevented charging current oscillation in Pentas Bypass Charging mode while sustaining sub-41°C battery thermals.',
    tag: 'POCO F7',
  },
  {
    id: 'chg-05',
    commit: 'f28a11c',
    date: '2026-12-10',
    subsystem: 'platform',
    subsystemLabel: 'Platform',
    repo: 'vendor/yasvara/afdo',
    title: 'afdo: Refresh 161 CoreSight ETM profiles for cp2a system_server & libart',
    detail:
      'Collected hardware ETM branch traces on Snapdragon 8s Gen 4, cutting cold app launch latency by 9.4% alongside whole-program R8.',
    tag: 'AutoFDO',
  },
  {
    id: 'chg-06',
    commit: '5e64c3d',
    date: '2026-12-09',
    subsystem: 'rust-core',
    subsystemLabel: 'Rust Core',
    repo: 'vendor/yasvara/saring',
    title: 'saring: Zero-alloc BoringSSL DoT session resumption across handover',
    detail:
      'Retains TLS 1.3 session tickets across Wi-Fi to 5G transitions, keeping DNS lookup p99 below 14 ms inside netd.',
    tag: 'Netd · DoT',
  },
  {
    id: 'chg-07',
    commit: '9b12e7a',
    date: '2026-12-08',
    subsystem: 'security',
    subsystemLabel: 'Security',
    repo: 'vendor/yasvara/integrity',
    title: 'integrity-attest: Align software TEE certificate chain with RKP CBOR v3',
    detail:
      'Updated keybox leaf validation and Tabir visibility filter with O(1) package UID lookup and zero Zygote runtime hooks.',
    tag: 'Integrity SSOT',
  },
  {
    id: 'chg-08',
    commit: '1d73f84',
    date: '2026-12-06',
    subsystem: 'device',
    subsystemLabel: 'Device / onyx',
    repo: 'device/xiaomi/onyx',
    title: 'onyx: Enable Hexagon CDSP Hentak directional haptics & Nada FastMixer DSP',
    detail:
      'Wired low-latency QTI vibrator synthesis on Hexagon CDSP alongside inline FastMixer biquad EQ with zero extra audio frames.',
    tag: 'POCO F7',
  },
  {
    id: 'chg-09',
    commit: '6a40b2f',
    date: '2026-12-06',
    subsystem: 'platform',
    subsystemLabel: 'Platform',
    repo: 'packages/apps/Laras',
    title: 'laras: Unify Kaca optical presets, Swara per-app volume, and Layang windows',
    detail:
      'Consolidated customization controls under Material 3 Expressive OKLab palettes with Rule 0 idle guards.',
    tag: 'Laras 1.0',
  },
] as const;

export const POCO_F7_HARDWARE_SPECS: readonly DeviceHardwareSpecRow[] = [
  { label: 'Device Name', value: 'POCO F7' },
  { label: 'Codename', value: 'onyx' },
  { label: 'Release Branch', value: 'yasvara-17.0 (Android 17 · QSSI 17.0 cp2a)' },
  { label: 'System-on-Chip', value: 'Qualcomm Snapdragon 8s Gen 4 (SM8735 · 4 nm)' },
  { label: 'Graphics & API', value: 'Adreno 825 · Vulkan 1.3 · AFME · framefx native' },
  { label: 'Display Panel', value: '6.83" 1.5K AMOLED · 120 Hz LTPS · 10-bit HDR' },
  { label: 'Kernel Baseline', value: 'GKI 2.0 Linux 6.6 LTS (Clang LTO + AutoFDO)' },
  { label: 'Partition Layout', value: 'Dynamic A/B · Virtual A/B CoW (super + init_boot)' },
  { label: 'Verified Boot', value: 'AVB 2.0 Signed · Pulih Recovery · Pasang CoW OTA' },
  { label: 'Build Variants', value: 'VANILLA (AOSP minimal / microG ready) · GMS' },
  { label: 'Official Maintainer', value: 'Mohammad Farid Hendianto (@IRedDragonICY)' },
] as const;

export const POCO_F7_FEATURE_MATRIX: readonly DeviceFeatureSupportRow[] = [
  { component: '5G SA/NSA, VoLTE & VoNR', status: 'Verified', notes: 'Dual-SIM QTI IMS stack with BBRv2 & BPF DSCP EF gaming QoS.' },
  { component: 'Wi-Fi 7 & Bluetooth LE Audio', status: 'Verified', notes: 'Full 6 GHz channels, LDAC/aptX Adaptive, and Saring DoT inside netd.' },
  { component: 'Display 120 Hz & HDR', status: 'Hardware Accelerated', notes: 'Pijar color calibration, DC-like dimming, and Kaca Dual-Kawase RenderEngine.' },
  { component: 'framefx (Lapis · Luwes · Kelir · Lepas)', status: 'Hardware Accelerated', notes: 'In-process Vulkan frame generation and 120 FPS unlocking on Adreno 825.' },
  { component: 'Optical UDFPS & Sensors', status: 'Verified', notes: 'Native Rust xiaomi-sensors-stack, als-stack, and usprox-stack.' },
  { component: 'Audio & Haptics (Nada · Hentak)', status: 'Hardware Accelerated', notes: 'Inline FastMixer Rust DSP plus Hexagon CDSP directional game haptics.' },
  { component: 'Thermal & JEITA Charging', status: 'Verified', notes: 'Open-source Rust MiThermalEngine with Pentas bypass charging support.' },
  { component: 'NFC & Tempel Suite', status: 'Verified', notes: 'NCI 2.0, HCE Type-4A, Observe Mode Shield, and Indonesian e-Money reader.' },
  { component: 'Akar Root, Kait & Integrity SSOT', status: 'Opt-in', notes: 'Zero-cost Rule 0 disabled by default; Ed25519 signed grants when enabled.' },
] as const;

export const DEVICE_BRINGUP_CHARTER: readonly {
  readonly requirement: string;
  readonly detail: string;
}[] = [
  {
    requirement: 'Upstream QSSI 17.0 & GKI 2.0 Alignment',
    detail: 'Device trees must inherit `vendor/yasvara/config/common_full_phone.mk` cleanly on Android 17 QSSI without reverting core AOSP security patches.',
  },
  {
    requirement: 'Zero-Cost Rule 0 Compliance',
    detail: 'All device-specific daemons and HAL extensions must remain idle at 0 KB heap allocation when disabled by the user.',
  },
  {
    requirement: 'SELinux Enforcing & Signed AVB',
    detail: 'All official builds must boot with `SELinux=Enforcing`, clean `kawal kabi` audits, and reproducible signed `user` target artifacts.',
  },
  {
    requirement: 'Full Hardware Verification',
    detail: 'RIL/VoLTE, Wi-Fi, Bluetooth, Camera, Audio, Sensors, UDFPS, NFC, and Virtual A/B CoW OTA survival must pass pre-release testing.',
  },
  {
    requirement: 'Public Source & Monthly ASB Cadence',
    detail: 'Kernel, device, and hardware repositories must be publicly auditable under Apache-2.0 / GPLv2 with timely monthly Android Security Bulletin merges.',
  },
] as const;

export const ROM_ARCHITECTURE_COMPARISON: readonly RomComparisonRow[] = [
  {
    capability: 'Platform Base',
    stockAosp: 'Vanilla Google AOSP',
    lineageOs: 'AOSP + LineageSDK middleware',
    yasvaraAosp: 'CodeLinaro QSSI 17.0 + standalone vendor/yasvara',
  },
  {
    capability: 'Native System Services',
    stockAosp: 'Standard C++ daemons',
    lineageOs: 'C++ / Java platform extensions',
    yasvaraAosp: 'Zero-dependency Rust (LTO, panic=abort, Rule 0)',
  },
  {
    capability: 'Java & Binary Optimization',
    stockAosp: 'Default DexOpt / AOT',
    lineageOs: 'Standard Soong release build',
    yasvaraAosp: '161 CoreSight ETM AutoFDO profiles + full R8',
  },
  {
    capability: 'Gaming & Vulkan Pipeline',
    stockAosp: 'Standard SurfaceFlinger',
    lineageOs: 'Per-app thermal profiles',
    yasvaraAosp: 'In-process framefx (Lapis, Luwes AFME, Kelir, Lepas 120 FPS)',
  },
  {
    capability: 'OTA Update Architecture',
    stockAosp: 'update_engine A/B',
    lineageOs: 'Updater app + recovery sideload',
    yasvaraAosp: 'Pasang Virtual A/B CoW live updates + Pulih Recovery',
  },
  {
    capability: 'Audio & Haptics Stack',
    stockAosp: 'Stock AudioFlinger',
    lineageOs: 'AudioFX app',
    yasvaraAosp: 'Inline FastMixer Rust DSP (Nada) + Hexagon CDSP (Hentak)',
  },
  {
    capability: 'Privacy & Networking',
    stockAosp: 'Private DNS',
    lineageOs: 'Trust interface & Privacy Guard',
    yasvaraAosp: 'Lock-free netd DNS sinkhole (Saring), Samar location, Tabir shield',
  },
] as const;
