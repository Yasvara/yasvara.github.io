import {
  DEVICE_BRINGUP_CHARTER,
  POCO_F7_FEATURE_MATRIX,
  POCO_F7_HARDWARE_SPECS,
  ROM_ARCHITECTURE_COMPARISON,
} from './aospPortalData';

export type DocCategoryId =
  | 'getting-started'
  | 'releases'
  | 'installation'
  | 'gaming'
  | 'customization'
  | 'vendor-core'
  | 'reference';

export interface DocCategoryMeta {
  readonly id: DocCategoryId;
  readonly label: string;
}

export type DocBlock =
  | {
      readonly type: 'paragraph';
      readonly text: string;
    }
  | {
      readonly type: 'callout';
      readonly tone: 'info' | 'warning' | 'tip';
      readonly title: string;
      readonly text: string;
    }
  | {
      readonly type: 'code';
      readonly language: string;
      readonly label?: string;
      readonly code: string;
    }
  | {
      readonly type: 'list';
      readonly ordered?: boolean;
      readonly items: readonly {
        readonly lead?: string;
        readonly text: string;
      }[];
    }
  | {
      readonly type: 'table';
      readonly headers: readonly string[];
      readonly rows: readonly (readonly string[])[];
    }
  | {
      readonly type: 'portal';
      readonly widget: 'builds-portal' | 'changelogs-portal' | 'webusb-flasher';
      readonly fallbackText: string;
    };

export interface DocSection {
  readonly id: string;
  readonly heading: string;
  readonly blocks: readonly DocBlock[];
}

export interface DocFaqItem {
  readonly question: string;
  readonly answer: string;
}

export interface DocPage {
  readonly slug: string;
  readonly category: DocCategoryId;
  readonly navLabel: string;
  readonly title: string;
  readonly seoTitle: string;
  readonly description: string;
  readonly summary: string;
  readonly readTime: string;
  readonly updatedAt: string;
  readonly sourceRepo: {
    readonly label: string;
    readonly url: string;
  };
  readonly keywords: readonly string[];
  readonly schemaKind: 'TechArticle' | 'HowTo' | 'FAQPage';
  readonly faqItems?: readonly DocFaqItem[];
  readonly sections: readonly DocSection[];
}

export const DOC_CATEGORIES: readonly DocCategoryMeta[] = [
  { id: 'getting-started', label: 'Getting Started' },
  { id: 'releases', label: 'Releases & Device Wiki' },
  { id: 'installation', label: 'Installation & Tooling' },
  { id: 'gaming', label: 'Pentas & framefx' },
  { id: 'customization', label: 'Laras & Visuals' },
  { id: 'vendor-core', label: 'Vendor Rust Core' },
  { id: 'reference', label: 'FAQ & Reference' },
] as const;

export const DEFAULT_DOC_SLUG = 'overview';

export const DOC_PAGES: readonly DocPage[] = [
  {
    slug: 'overview',
    category: 'getting-started',
    navLabel: 'Overview',
    title: 'Yasvara AOSP Architecture Overview',
    seoTitle: 'Yasvara AOSP Docs — Architecture & QSSI 17.0 Overview',
    description:
      'Complete technical documentation for Yasvara AOSP: CodeLinaro QSSI 17.0 base, zero-dependency Rust subsystems, framefx Vulkan pipeline, Pentas GameSpace, and Laras Studio.',
    summary:
      'Performance-first Android 17 custom ROM built in Indonesia on Qualcomm CodeLinaro QSSI 17.0 with a dependency-free Rust native core and in-process Vulkan graphics tooling.',
    readTime: '4 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android',
      url: 'https://github.com/Yasvara/android/tree/yasvara-17.0',
    },
    keywords: [
      'yasvara aosp',
      'android 17',
      'qssi 17.0',
      'codelinaro',
      'cp2a',
      'rust core',
      'manifest',
      'architecture',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'platform-foundation',
        heading: 'Platform Foundation (QSSI 17.0)',
        blocks: [
          {
            type: 'paragraph',
            text: 'Yasvara AOSP rebases directly onto Qualcomm CodeLinaro QSSI 17.0 (`LA.QSSI.17.0.r1-12300-qssi.0`, release `cp2a`) rather than inheriting legacy custom-ROM middleware. Core native services are authored in zero-dependency Rust (`opt-level=3`, `lto=true`, `panic="abort"`), paired with whole-program R8 Java optimization across `system_server` and `SystemUI`.',
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'Standalone Vendor Tree',
            text: '`vendor/yasvara` is completely standalone with zero LineageOS runtime overhead. Retired legacy apps and car/TV build targets are pruned out of Soong scanning via `snippets/trim.xml` and `PRODUCT_SOURCE_ROOT_DIRS`.',
          },
          {
            type: 'table',
            headers: ['Manifest Layer', 'Source Path', 'Responsibility'],
            rows: [
              [
                'Base QSSI',
                '`clo.xml`',
                'Unmodified Qualcomm CodeLinaro QSSI 17.0 (`LA.QSSI.17.0.r1-12300-qssi.0`) platform baseline.',
              ],
              [
                'Yasvara Overlay',
                '`snippets/yasvara.xml`',
                'Tracks `vendor/yasvara`, `framefx`, `Pentas`, `Laras`, `Rekam`, `MiThermalEngine`, and patched AOSP repos.',
              ],
              [
                'Soong Trim',
                '`snippets/trim.xml`',
                'Removes 20+ legacy apps (Aperture, AudioFX, Etar, Glimpse, Jelly, Updater, Seedvault) and unused dev-board trees.',
              ],
            ],
          },
        ],
      },
      {
        id: 'system-pillars',
        heading: 'Core System Pillars',
        blocks: [
          {
            type: 'list',
            items: [
              {
                lead: 'framefx Graphics Pipeline:',
                text: 'In-process Vulkan/GLES layer (`libframefx.so`) housing Lapis render-graph pass splitting, Luwes HUD-clean frame generation (Qualcomm AFME or optical flow + SGSR upscaling), Kelir depth-aware post-processing, and Lepas zero-offset 120 FPS unlocking.',
              },
              {
                lead: 'Pentas GameSpace:',
                text: 'Non-persistent Jetpack Compose game sidebar (`org.yasvara.pentas`) that stays at 0 KB RAM when idle and exposes live hardware controls for framefx, Pantau NEON HUD, thermal/JEITA charging curves, and Super Touch.',
              },
              {
                lead: 'Laras Customization Studio:',
                text: 'Unified Material 3 Expressive control hub (`org.yasvara.laras`) powering OKLab Monet palettes, Kaca optical glass, Lockscreen depth clocks, Layang floating windows, Swara per-app sound, Raba haptics, Nada DSP, and Pasang live CoW OTA.',
              },
              {
                lead: 'Vendor Yasvara Rust Core:',
                text: 'Zero-external-crate Rust subsystems under `vendor/yasvara/` including Akar static root, ROM-native 64-bit Zygisk, Kait rootless hooking, Integrity SSOT, Tabir visibility shield, Saring DNS sinkhole, Samar location privacy, Tempel NFC, Padat F2FS compression, and Resik storage intelligence.',
              },
            ],
          },
        ],
      },
      {
        id: 'version-properties',
        heading: 'Build Identity & System Properties',
        blocks: [
          {
            type: 'paragraph',
            text: 'Version metadata is emitted from `vendor/yasvara/config/version.mk` into `product` properties so OTA tooling (`pasangd`) and diagnostics can identify exact build variants reliably.',
          },
          {
            type: 'code',
            language: 'properties',
            label: 'vendor/yasvara/config/version.mk',
            code: `ro.yasvara.version=1.0-YYYYMMDD-OFFICIAL-VANILLA-onyx
ro.yasvara.build.version=1.0
ro.yasvara.variant=VANILLA        # or GMS when WITH_GMS=true
ro.yasvara.releasetype=OFFICIAL   # OFFICIAL | RELEASE | NIGHTLY | SNAPSHOT | EXPERIMENTAL | UNOFFICIAL
ro.yasvara.base=aosp-17`,
          },
        ],
      },
    ],
  },
  {
    slug: 'builds-downloads',
    category: 'releases',
    navLabel: 'Builds & Verification',
    title: 'Official Builds, Remote Dumper & Checksums',
    seoTitle: 'Yasvara AOSP Downloads — SourceForge Canary, Remote Partition Dumper & Verifier',
    description:
      'Download Yasvara AOSP 17.2 Canary and 17.0 builds for POCO F7 (onyx), dump individual init_boot/boot/vendor_boot/dtbo/recovery images directly from SourceForge via HTTP Range without downloading the 4.81 GiB ZIP, and verify SHA-256 checksums.',
    summary:
      'Signed Android 17 releases for POCO F7 (`onyx`) on SourceForge (`17.2/canary`) with browser-side HTTP Range `payload.bin` partition dumping, Web Crypto SHA-256 verification, and deterministic installation sequences.',
    readTime: 'Interactive',
    updatedAt: '2026-12-27',
    sourceRepo: {
      label: 'SourceForge Yasvara 17.2 Canary',
      url: 'https://sourceforge.net/projects/yasvara/files/devices/onyx/17.2/canary/',
    },
    keywords: [
      'downloads',
      'builds',
      'canary',
      'sourceforge',
      'payload dumper',
      'init_boot',
      'boot.img',
      'official',
      'vanilla',
      'gms',
      'sha256',
      'verify',
      'poco f7',
      'onyx',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'official-release-portal',
        heading: 'Signed Builds, Remote Partition Dumper & Verifier',
        blocks: [
          {
            type: 'portal',
            widget: 'builds-portal',
            fallbackText:
              'Official Yasvara AOSP 17.2 Canary and 17.0 builds for POCO F7 (onyx), remote SourceForge HTTP Range partition dumper, SHA-256 verifier, and interactive installation planner.',
          },
        ],
      },
      {
        id: 'variant-guide',
        heading: 'Choosing VANILLA vs GMS Builds',
        blocks: [
          {
            type: 'table',
            headers: ['Variant', 'Included Services', 'Best For'],
            rows: [
              [
                '`VANILLA`',
                'Pure AOSP 17 + Yasvara Rust core, Laras, Pentas, Rekam. No proprietary Google apps.',
                'Privacy-focused setups, microG users, or custom minimal GApps packages.',
              ],
              [
                '`GMS`',
                'Minimal curated Google Play Services & Play Store with `50-yasvara.sh` OTA survival.',
                'Ready-to-use daily driver with banking apps, Play Integrity SSOT, and zero OEM bloat.',
              ],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'webusb-flasher',
    category: 'releases',
    navLabel: 'WebUSB Flasher',
    title: 'Browser WebUSB Fastboot Flasher & Remote Dumper',
    seoTitle: 'Yasvara AOSP WebUSB Fastboot Flasher & SourceForge Remote Partition Dumper',
    description:
      'Extract init_boot, boot, vendor_boot, dtbo, and recovery directly from SourceForge ROM ZIPs over HTTP Range and flash them over W3C WebUSB Fastboot accelerated with WebAssembly SIMD128.',
    summary:
      'Zero-install browser Fastboot v1 flasher paired with a Remote SourceForge HTTP Range `payload.bin` (ZIP64 + CrAU v2 + ZSTD) partition dumper, WebAssembly SIMD128 sparse encoder, AVB 2.0 `vbmeta` patcher, and POCO F7 (`onyx`) simulator.',
    readTime: 'WebUSB + Range Dump',
    updatedAt: '2026-12-27',
    sourceRepo: {
      label: 'SourceForge Yasvara 17.2 Canary',
      url: 'https://sourceforge.net/projects/yasvara/files/devices/onyx/17.2/canary/',
    },
    keywords: [
      'webusb',
      'fastboot',
      'flasher',
      'remote payload dumper',
      'sourceforge',
      'init_boot',
      'zstd',
      'wasm',
      'simd128',
      'android sparse',
      'vbmeta',
      'poco f7',
      'onyx',
    ],
    schemaKind: 'HowTo',
    sections: [
      {
        id: 'interactive-webusb-flasher',
        heading: 'WebUSB Fastboot Station & Remote SourceForge Dumper',
        blocks: [
          {
            type: 'portal',
            widget: 'webusb-flasher',
            fallbackText:
              'Browser-based W3C WebUSB Fastboot flasher with Remote SourceForge HTTP Range partition dumping, WebAssembly SIMD128 sparse block encoding, AVB0 vbmeta patching, and POCO F7 dry-run simulator.',
          },
        ],
      },
      {
        id: 'simd128-architecture',
        heading: 'How WebAssembly SIMD128 Accelerates Browser Flashing',
        blocks: [
          {
            type: 'paragraph',
            text: 'Raw Android partition images (`boot.img`, `vendor_boot.img`, `super.img`) often contain tens or hundreds of megabytes of zero-padded slack blocks. Sending raw zeroes over USB bulk endpoints wastes bandwidth and risks hitting the bootloader `max-download-size` ceiling.',
          },
          {
            type: 'list',
            items: [
              {
                lead: '128-bit v128 Uniform Block Scan:',
                text: 'Each 4096-byte Android Sparse block is scanned 16 bytes per cycle using native WebAssembly `i32x4.splat`, `v128.load`, `i32x4.eq`, and `v128.all_true` instructions to classify `DONT_CARE` (zero) and `FILL` runs at multi-GB/s speeds inside browser memory.',
              },
              {
                lead: 'Automatic Multi-Chunk Splitting:',
                text: 'When a payload exceeds the device-reported `getvar:max-download-size`, the encoder emits canonical `0xED26FF3A` Android Sparse chunks sized safely under the bootloader buffer limit.',
              },
              {
                lead: 'In-Flight AVB0 VBMeta Flag Patching:',
                text: 'When enabled, `vbmeta` images carrying the `AVB0` magic header have their big-endian flags word at byte offset `120` patched in memory (`0x1 | 0x2`)—mirroring `fastboot --disable-verity --disable-verification` without mutating files on disk.',
              },
            ],
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'USB Driver & Browser Prerequisites',
            text: 'Use Chromium-based browsers (Chrome, Edge, Brave, Opera) over HTTPS or localhost. On Windows, ensure the Google USB Fastboot driver (WinUSB) is installed and close any running `adb`/`fastboot` terminal holding the USB interface. On Linux, configure standard `51-android.rules` udev permissions.',
          },
        ],
      },
    ],
  },
  {
    slug: 'changelogs',
    category: 'releases',
    navLabel: 'Changelogs & Security',
    title: 'Live Git Changelogs & Security Bulletins',
    seoTitle: 'Yasvara AOSP Live Git Changelogs — Yasvara & Yasvara-Devices',
    description:
      'Real-time GitHub commit history and repository activity across every Yasvara and Yasvara-Devices repository, plus Android Security Bulletin tracking.',
    summary:
      'Real-time commit feed synchronized directly from `github.com/Yasvara` and `github.com/Yasvara-Devices` with exact git timestamps, active branches, GPG verification, and per-repository history inspection.',
    readTime: 'Live GitHub',
    updatedAt: '2026-12-15',
    sourceRepo: {
      label: 'Yasvara & Yasvara-Devices',
      url: 'https://github.com/Yasvara',
    },
    keywords: [
      'changelog',
      'git log',
      'github commits',
      'yasvara-devices',
      'security patch',
      'asb',
      'commits',
      'updates',
      'release notes',
      'framefx',
      'pasang',
      'onyx',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'commit-feed',
        heading: 'Verified Subsystem Changes',
        blocks: [
          {
            type: 'portal',
            widget: 'changelogs-portal',
            fallbackText:
              'Filterable Yasvara AOSP commit changelog covering Android Security Bulletin 2026-12-05, framefx 2.4, Pasang Ed25519 OTA, and POCO F7 hardware fixes.',
          },
        ],
      },
    ],
  },
  {
    slug: 'device-wiki-onyx',
    category: 'releases',
    navLabel: 'POCO F7 (onyx) Wiki',
    title: 'POCO F7 (onyx) Device Wiki & Charter',
    seoTitle: 'POCO F7 (onyx) Device Wiki — Specs, Support Matrix & Charter',
    description:
      'Complete LineageOS-grade device wiki for POCO F7 (onyx) on Yasvara AOSP 17.0: Snapdragon 8s Gen 4 specs, verified hardware matrix, and official Device Bringup Charter.',
    summary:
      'Hardware dossier, subsystem verification matrix, and official maintainer charter for POCO F7 (`onyx`) running Yasvara AOSP Android 17 (`yasvara-17.0`).',
    readTime: '4 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_device_xiaomi_onyx',
      url: 'https://github.com/Yasvara',
    },
    keywords: [
      'poco f7',
      'onyx',
      'device wiki',
      'hardware specs',
      'snapdragon 8s gen 4',
      'sm8735',
      'maintainer charter',
      'bringup',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'hardware-specifications',
        heading: 'Hardware & Platform Dossier',
        blocks: [
          {
            type: 'table',
            headers: ['Specification', 'Details'],
            rows: POCO_F7_HARDWARE_SPECS.map((r) => [r.label, r.value]),
          },
        ],
      },
      {
        id: 'hardware-support-matrix',
        heading: 'Verified Hardware Support Matrix',
        blocks: [
          {
            type: 'paragraph',
            text: 'Every hardware interface on POCO F7 (`onyx`) is validated against SELinux Enforcing policy and Rule 0 zero-idle overhead prior to promoting a build to the `OFFICIAL` channel.',
          },
          {
            type: 'table',
            headers: ['Component', 'Status', 'Implementation Notes'],
            rows: POCO_F7_FEATURE_MATRIX.map((r) => [r.component, r.status, r.notes]),
          },
        ],
      },
      {
        id: 'device-bringup-charter',
        heading: 'Official Device Bringup Charter',
        blocks: [
          {
            type: 'paragraph',
            text: 'Contributors porting Yasvara AOSP to additional Qualcomm QSSI devices must satisfy five engineering standards modeled on disciplined open-source ROM governance:',
          },
          {
            type: 'list',
            ordered: true,
            items: DEVICE_BRINGUP_CHARTER.map((c) => ({
              lead: `${c.requirement}:`,
              text: c.detail,
            })),
          },
        ],
      },
    ],
  },
  {
    slug: 'architecture-comparison',
    category: 'releases',
    navLabel: 'Architecture Matrix',
    title: 'Platform Comparison: AOSP, LineageOS & Yasvara',
    seoTitle: 'Yasvara AOSP vs LineageOS vs Stock AOSP — Engineering Matrix',
    description:
      'Objective engineering comparison of Stock AOSP 17, LineageOS, and Yasvara AOSP 17.0 across native Rust services, AutoFDO/R8, Vulkan framefx, and Virtual A/B CoW OTA.',
    summary:
      'Factual breakdown of how Yasvara AOSP diverges from stock Android 17 and traditional custom ROM distributions in compiler optimization, native Rust services, and graphics architecture.',
    readTime: '3 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_vendor_yasvara',
      url: 'https://github.com/Yasvara/android_vendor_yasvara',
    },
    keywords: [
      'comparison',
      'lineageos',
      'stock aosp',
      'architecture',
      'rust core',
      'autofdo',
      'r8',
      'framefx',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'engineering-matrix',
        heading: 'Distribution Engineering Matrix',
        blocks: [
          {
            type: 'table',
            headers: ['Subsystem', 'Stock AOSP 17', 'LineageOS', 'Yasvara AOSP 17.0'],
            rows: ROM_ARCHITECTURE_COMPARISON.map((r) => [
              r.capability,
              r.stockAosp,
              r.lineageOs,
              r.yasvaraAosp,
            ]),
          },
          {
            type: 'callout',
            tone: 'tip',
            title: 'Engineering Respect for Upstream',
            text: 'Yasvara AOSP builds directly on AOSP and CodeLinaro QSSI while adopting disciplined open-source device bringup practices pioneered by LineageOS — replacing legacy Java/C++ middleware with zero-cost Rust services.',
          },
        ],
      },
    ],
  },
  {
    slug: 'flashing-poco-f7',
    category: 'installation',
    navLabel: 'Flashing POCO F7',
    title: 'Flashing Yasvara AOSP on POCO F7 (onyx)',
    seoTitle: 'Flashing Yasvara AOSP on POCO F7 (onyx) — Install Guide',
    description:
      'Step-by-step clean flash, partition images, ADB sideload, and live in-OS Pasang Copy-on-Write OTA guide for installing Yasvara AOSP Android 17 on POCO F7 (onyx).',
    summary:
      'Official installation guide for POCO F7 (`onyx`) covering partition images, clean ADB sideload flashing, and zero-merge live in-OS updates via Pasang.',
    readTime: '5 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_vendor_yasvara (pasang)',
      url: 'https://github.com/Yasvara/android_vendor_yasvara/tree/yasvara-17.0/pasang',
    },
    keywords: [
      'poco f7',
      'onyx',
      'install',
      'flash',
      'fastboot',
      'adb sideload',
      'boot.img',
      'vendor_boot',
      'pasang',
      'pulih recovery',
      'ota',
    ],
    schemaKind: 'HowTo',
    sections: [
      {
        id: 'prerequisites',
        heading: 'Prerequisites & Safety',
        blocks: [
          {
            type: 'callout',
            tone: 'warning',
            title: 'Back Up Your Internal Storage First',
            text: 'First-time installation from HyperOS or another custom ROM requires formatting `/data` in recovery. Unlock the POCO F7 bootloader and verify `adb` / `fastboot` platform-tools are up to date before starting.',
          },
          {
            type: 'list',
            items: [
              {
                lead: 'Target Device:',
                text: 'POCO F7 (`onyx`), branch `yasvara-17.0` (`QSSI 17.0 / cp2a`).',
              },
              {
                lead: 'Required Clean-Flash Images:',
                text: '`boot.img` (GKI 2.0 kernel), `init_boot.img`, `vendor_boot.img`, `dtbo.img`, and optionally `recovery.img` (Pulih / Yasvara Recovery).',
              },
              {
                lead: 'OTA Package:',
                text: 'Official signed ROM package such as `Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip` on SourceForge (`17.2/canary`).',
              },
            ],
          },
        ],
      },
      {
        id: 'fastboot-partitions',
        heading: '1. Flash Boot & Recovery Partitions',
        blocks: [
          {
            type: 'paragraph',
            text: 'Reboot the POCO F7 into bootloader mode (`adb reboot bootloader`), then flash the core GKI 2.0 boot chain images before entering recovery.',
          },
          {
            type: 'code',
            language: 'bash',
            label: 'Fastboot core partition sequence',
            code: `fastboot flash boot boot.img
fastboot flash init_boot init_boot.img
fastboot flash vendor_boot vendor_boot.img
fastboot flash dtbo dtbo.img
fastboot flash recovery recovery.img
fastboot reboot recovery`,
          },
          {
            type: 'table',
            headers: ['Image File', 'Partition', 'Role', 'Clean Flash'],
            rows: [
              ['`boot.img`', '`boot`', 'GKI 2.0 kernel (96 MB raw / 14.0 MiB Range dump)', 'Required'],
              ['`init_boot.img`', '`init_boot`', 'Generic ramdisk init (8 MB raw / 2.21 MiB Range dump)', 'Required'],
              ['`vendor_boot.img`', '`vendor_boot`', 'Vendor ramdisk & DTB (96 MB raw / 8.31 MiB Range dump)', 'Required'],
              ['`dtbo.img`', '`dtbo`', 'Device tree overlay (24 MB raw / 49.4 KiB Range dump)', 'Required'],
              ['`recovery.img`', '`recovery`', 'Yasvara / Pulih recovery (100 MB raw / 19.3 MiB Range dump)', 'Recommended'],
              ['`vbmeta.img`', '`vbmeta`', 'AVB root descriptor (`--disable-verity`)', 'Optional'],
              ['`super_empty.img`', '`super`', 'Dynamic A/B super map (`wipe-super`)', 'Reset only'],
            ],
          },
        ],
      },
      {
        id: 'adb-sideload',
        heading: '2. Format Data & ADB Sideload',
        blocks: [
          {
            type: 'list',
            ordered: true,
            items: [
              {
                lead: 'Factory Reset:',
                text: 'In Yasvara Recovery, select Factory Reset -> Format data / factory reset to clear incompatible encryption keys.',
              },
              {
                lead: 'Start Sideload:',
                text: 'Choose Apply update -> Apply from ADB on the phone.',
              },
              {
                lead: 'Push the ROM ZIP:',
                text: 'Run the sideload command from your workstation and reboot into Android once verification reaches 100%.',
              },
            ],
          },
          {
            type: 'code',
            language: 'bash',
            label: 'ADB sideload ROM archive',
            code: `adb sideload Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip`,
          },
          {
            type: 'callout',
            tone: 'tip',
            title: 'MindTheGapps OTA Survival',
            text: 'Yasvara includes `backuptool.sh` and `system/addon.d/50-yasvara.sh` so GApps packages installed on VANILLA builds survive subsequent OTA updates cleanly.',
          },
        ],
      },
      {
        id: 'pasang-cow-ota',
        heading: '3. Live In-OS CoW OTA with Pasang & Pulih',
        blocks: [
          {
            type: 'paragraph',
            text: 'Once running Yasvara AOSP, future OS and kernel updates are handled by **Pasang** (`vendor/yasvara/pasang`), a zero-dependency Rust engine (`pasang-core`) shared between the in-OS daemon (`pasangd`), `/system_ext/bin/pasang`, the host `yv` CLI, and **Pulih** 120 Hz Material You Recovery.',
          },
          {
            type: 'paragraph',
            text: 'Open **Laras -> System Update** to inspect active A/B slot status, free space in `/dev/block/by-name/super`, and apply local or online Copy-on-Write updates with 0-second post-boot merge overhead.',
          },
        ],
      },
    ],
  },
  {
    slug: 'build-from-source',
    category: 'installation',
    navLabel: 'Build from Source',
    title: 'Building Yasvara AOSP from Source',
    seoTitle: 'Build Yasvara AOSP from Source — Maintainer Bringup Guide',
    description:
      'Sync the Yasvara/android yasvara-17.0 manifest, adapt vendor/yasvara device makefiles, configure WITH_GMS and R8 optimization flags, and compile OTA builds.',
    summary:
      'Complete maintainer workflow for syncing the `yasvara-17.0` tree, wiring `vendor/yasvara` into a device tree, and compiling optimized builds.',
    readTime: '5 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_vendor_yasvara',
      url: 'https://github.com/Yasvara/android_vendor_yasvara/tree/yasvara-17.0/config',
    },
    keywords: [
      'build',
      'source',
      'repo init',
      'repo sync',
      'breakfast',
      'mka bacon',
      'brunch',
      'omnom',
      'vendor/yasvara',
      'WITH_GMS',
      'FULL_SYSTEM_OPTIMIZE_JAVA',
    ],
    schemaKind: 'HowTo',
    sections: [
      {
        id: 'sync-manifest',
        heading: '1. Sync the yasvara-17.0 Source Tree',
        blocks: [
          {
            type: 'paragraph',
            text: 'Initialize the repo workspace with Git LFS enabled. Git LFS is required to pull prebuilt toolchains, 161 CoreSight ETM AutoFDO profiles under `vendor/yasvara/afdo/`, and Hexagon CDSP/AFME binaries.',
          },
          {
            type: 'code',
            language: 'bash',
            label: 'Initialize and sync repository',
            code: `mkdir -p yasvara-17.0 && cd yasvara-17.0
repo init -u https://github.com/Yasvara/android.git -b yasvara-17.0 --git-lfs
repo sync -c -j$(nproc --all) --force-sync --no-clone-bundle --no-tags`,
          },
        ],
      },
      {
        id: 'device-bringup',
        heading: '2. Device Tree Integration',
        blocks: [
          {
            type: 'paragraph',
            text: 'Inherit `vendor/yasvara/config/common_full_phone.mk` in your device product makefile (`device/<oem>/<device>/yasvara_<device>.mk`). For Qualcomm QSSI targets, set `BOARD_USES_QCOM_HARDWARE := true` in `BoardConfig.mk` so `BoardConfigYasvara.mk` automatically includes `BoardConfigQcom.mk` and `vendor/yasvara/sepolicy/qcom/sepolicy.mk`.',
          },
          {
            type: 'code',
            language: 'makefile',
            label: 'device/<oem>/<device>/yasvara_<device>.mk',
            code: `$(call inherit-product, vendor/yasvara/config/common_full_phone.mk)

PRODUCT_NAME := yasvara_<device>
PRODUCT_DEVICE := <device>
PRODUCT_BRAND := <oem>
PRODUCT_MODEL := <model>
PRODUCT_MANUFACTURER := <oem>`,
          },
        ],
      },
      {
        id: 'build-flags',
        heading: '3. Build Flags & Variants',
        blocks: [
          {
            type: 'table',
            headers: ['Flag', 'Values', 'Default', 'Behavior'],
            rows: [
              ['`WITH_GMS`', '`true` / `false`', '`false` (`VANILLA`)', 'Builds GMS variant when `true`; otherwise produces clean VANILLA build.'],
              ['`YASVARA_BUILDTYPE`', '`OFFICIAL`, `RELEASE`, `NIGHTLY`, `SNAPSHOT`, `EXPERIMENTAL`, `UNOFFICIAL`', '`UNOFFICIAL`', 'Sets `ro.yasvara.releasetype` and OTA release channel metadata.'],
              ['`FULL_SYSTEM_OPTIMIZE_JAVA`', '`true` / `false`', '`true`', 'Enables whole-program R8 optimization across `system_server` and `SystemUI`.'],
              ['`TARGET_BOOTANIMATION`', 'Path to zip', 'Dynamic color bootanim', 'Overrides the default Yasvara dynamic-color boot animation via `BoardConfigSoong.mk`.'],
              ['`WITH_ADB_INSECURE`', 'Defined / unset', 'Unset (`ro.adb.secure=1`)', 'Optional developer override; default keeps ADB secure and disables StrictMode nag.'],
            ],
          },
        ],
      },
      {
        id: 'compile-ota',
        heading: '4. Compile & Sideload',
        blocks: [
          {
            type: 'code',
            language: 'bash',
            label: 'Standard Soong build commands',
            code: `source build/envsetup.sh
breakfast onyx          # configures yasvara_onyx-cp2a-userdebug
mka bacon               # or single-step: brunch onyx
# Build + auto-sideload via ADB recovery:
omnom onyx`,
          },
        ],
      },
    ],
  },
  {
    slug: 'yv-kawal-cli',
    category: 'installation',
    navLabel: 'yv & kawal CLI',
    title: 'yv & kawal Rust Developer Tooling',
    seoTitle: 'yv & kawal Rust CLI — AOSP CoW Flashing & Kernel Audits',
    description:
      'Reference for Yasvara zero-dependency Rust CLIs: yv in-OS Copy-on-Write super kernel flashing and bootloop guards, plus kawal 3-way kernel merges and rawdump forensics.',
    summary:
      'Two zero-dependency Rust command-line tools powering Yasvara ROM development: `yv` for cgroup-guarded builds and in-OS CoW flashing, and `kawal` for kernel merges and crash forensics.',
    readTime: '5 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/yv & Yasvara/kawal',
      url: 'https://github.com/Yasvara/yv',
    },
    keywords: [
      'yv',
      'kawal',
      'cow flash',
      'super',
      'liblp',
      'dt_needed',
      'bootloop guard',
      'merge3',
      'kabi',
      'rawdump',
      'kernel',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'yv-cli',
        heading: 'yv (`yv-cli`) — Build, Guard & In-OS CoW Flash',
        blocks: [
          {
            type: 'paragraph',
            text: '`yv` unifies AOSP building, incremental overlayfs deployment, pre-push bootloop guards, and **in-OS Copy-on-Write `super` kernel flashing** with zero `fastbootd` trips. Symlinking `build.sh`, `install.sh`, and `uninstall.sh` to `yv` dispatches automatically by `argv[0]`.',
          },
          {
            type: 'code',
            language: 'bash',
            label: 'Common yv workflows',
            code: `yv build onyx kernel                     # cgroup-guarded build (MemoryHigh=75%, MemoryMax=82%)
yv install -s <serial> kernel            # In-OS CoW super flash (1 reboot, 0 fastbootd)
yv install -s <serial> -b auto           # Auto-detect dirty repos, build, guard & push
yv check SystemUI                        # Read-only ELF DT_NEEDED, init .rc & VINTF audit
yv clean check                           # Inspect overlayfs mounts & /data APK overrides
yv props list persist.yasvara            # Inspect protobuf persistent_properties`,
          },
          {
            type: 'list',
            items: [
              {
                lead: 'Pre-Push Bootloop Guards:',
                text: 'Verifies ELF64/ELF32 `DT_NEEDED` shared-library resolution, detects conflicting init `.rc` services without `override`, checks VINTF HAL duplicates, validates boot-image ZIP DEX CRC32 against `boot-*.oat`/`vdex`, and checks SELinux `precompiled_sepolicy.sha256` & `.cil` freshness.',
              },
              {
                lead: 'Pure-Rust `liblp` v10.x CoW Flasher:',
                text: 'Writes `vendor_dlkm` and `system_dlkm` strictly into unused 1 MiB-aligned free extents of `/dev/block/by-name/super`, verifies SHA-256 readback, runs host `lpdump` + `kawal img-audit`, skips unchanged partitions, respects foreground-game reboot guards, and falls back safely to `fastbootd` if needed.',
              },
            ],
          },
        ],
      },
      {
        id: 'kawal-cli',
        heading: 'kawal — Kernel Merge, KABI & Crash Forensics',
        blocks: [
          {
            type: 'paragraph',
            text: '`kawal` (*guard / escort*) is a zero-dependency Rust CLI built for Android & Linux kernel maintainers (`cargo install kawal`) to catch silent merge bugs, KABI breaks, and hardware crashes before release.',
          },
          {
            type: 'table',
            headers: ['Command Group', 'Subcommands', 'What It Audits'],
            rows: [
              ['Merge & Triage', '`merge3`, `triage`, `verify`, `backport-check`, `preflight`', 'Explicit-base 3-way CLO/ACK merges with `ACK-KMI-GUARD` / `CLO-SOC-OWNED` bucketing and 16-gate static bug detection.'],
              ['Kernel Porting', '`port delta`, `port api-scan`, `port kabi-check`, `port build-diag`', 'Preprocessor-aware breaking API scanner (6.6 -> 6.12 / 6.18) and automated build-log root-cause triage.'],
              ['DTB & Images', '`dt-check`, `img-audit`', 'Real `dtc` + `fdtoverlay` reserved-memory/regulator checks plus ELF64 `.ko` vermagic, `SHN_UNDEF`, `__versions` CRC, and AVB footer audits.'],
              ['Live Forensics', '`live-audit`, `runtime-audit`, `crash-log`, `rawdump`', 'Idle CPU/IRQ/slab/DMA-BUF/FD leak diffs plus pure-Rust Qualcomm `Raw_Dmp!` v2 minidump decoding (Gunyah EL2, SMMUv2, PMIC PON, KGSL).'],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'pentas-gamespace',
    category: 'gaming',
    navLabel: 'Pentas GameSpace',
    title: 'Pentas GameSpace & In-Game Sidebar',
    seoTitle: 'Pentas GameSpace Docs — Yasvara AOSP Gaming Sidebar & HUD',
    description:
      'Complete documentation for Pentas (org.yasvara.pentas): zero-RAM idle GameSpace sidebar, live Luwes/Kelir/Lepas/SGSR tuners, Pantau NEON HUD, thermal & JEITA charging curves.',
    summary:
      'Yasvara AOSP’s modern GameSpace (`org.yasvara.pentas`) that consumes 0 KB RAM when idle and shares identical real-time hardware tuners between its launcher app and in-game sidebar.',
    readTime: '6 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_packages_apps_Pentas',
      url: 'https://github.com/Yasvara/android_packages_apps_Pentas',
    },
    keywords: [
      'pentas',
      'gamespace',
      'sidebar',
      'pantau',
      'fps hud',
      'charging curve',
      'jeita',
      'thermal profile',
      'super touch',
      'fast touch',
      'hide hud',
      'rekam',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'zero-idle-architecture',
        heading: 'Zero-RAM Idle Architecture',
        blocks: [
          {
            type: 'paragraph',
            text: 'Unlike persistent gaming overlays that occupy background memory permanently, `org.yasvara.pentas` is deliberately non-persistent. Thermal policies and touch orientation live inside `system_server`, while `mi_thermal_engine` enforces user clock caps natively. Pentas only spawns when a registered game or video session binds—or when opened directly—remaining at **0 KB RAM while idle**.',
          },
          {
            type: 'callout',
            tone: 'tip',
            title: 'Unified Live Tuning Composables',
            text: 'The in-game sidebar (`Sidebar.kt`) and the per-game configuration page (`GameActivity.kt`) render the exact same Jetpack Compose editors (`ui/tuning/Tuning.kt`). Every slider and toggle reaches the active hardware session immediately.',
          },
        ],
      },
      {
        id: 'per-game-tuners',
        heading: 'Per-Game Tuning Suite',
        blocks: [
          {
            type: 'table',
            headers: ['Tuner Module', 'Source Package', 'Capabilities'],
            rows: [
              ['Luwes Frame Gen', '`luwes/` · `LuwesEditor`', 'Multiplier (`2x`/`3x`), `EXTRAPOLATE` (zero added latency) vs `INTERPOLATE` (smoother), HUD protection toggle, and Qualcomm AFME vs compute optical flow.'],
              ['Kelir Depth ReShade', '`kelir/` · `KelirEditor`', 'Multi-node post-processing stack with preset browser (`KelirPresetBrowser`), live A/B split compare (`KelirCompare`), 3D LUTs, sharpen, grain, tilt-shift, retro, and vignette.'],
              ['Lepas 120 Hz Unlocker', '`lepas/` · `LepasEditor`', 'Lifts a game’s internal FPS cap to `90` or `120` FPS via `lepasd` (wire `SECTION_ID = 8`) while synchronizing window refresh rate.'],
              ['Upscale & Texture', '`upscale/` · `texture/`', 'Snapdragon GSR 1 & 2 upscaling (`UpscaleEditor`), texture filtering, ANGLE driver toggle (`AngleDriver`), and video path enhancements.'],
              ['Audio & Spatial', '`audio/` · `NadaEditor`', 'Real-time FastMixer Nada DSP presets and Dolby bridge controls (`DolbyController`).'],
              ['Thermal & JEITA Charging', '`thermal/` · `charging/`', 'Custom `ThermalProfiles` with `CurveSuggestionEngine` plus custom JEITA charging curves (`ChargingPolicyPresets`, float-voltage & bypass limits).'],
              ['Touch & Network', '`touch/` · `telemetry/`', 'Super Touch, Fast Touch, live touch-rate metering (`RateMeter`), Xiaomi touch HAL client, and `WifiLowLatencyLock`.'],
            ],
          },
        ],
      },
      {
        id: 'pantau-neon-hud',
        heading: 'Pantau NEON Telemetry HUD',
        blocks: [
          {
            type: 'paragraph',
            text: 'Pentas integrates directly with **Pantau** (`vendor/yasvara/pantau`), reading a lock-free 64-byte aligned shared telemetry snapshot (`PantauLayout`, magic `0x31544E50`, `2688` bytes) with zero binder round-trips per frame.',
          },
          {
            type: 'list',
            items: [
              {
                lead: 'CPU & Cluster Profiling:',
                text: 'Tracks up to 16 cores and 6 clusters with per-core utilization, clock frequency (`kHz`), ceiling caps, and per-process top consumers.',
              },
              {
                lead: 'Frametime & Session Recording:',
                text: 'Maintains a 120-frame FPS history ring and 60-sample metric history with microsecond self-tick/draw budgets, exportable to `FpsStatsActivity` session charts.',
              },
              {
                lead: 'Hide HUD & Quick Tiles:',
                text: 'Includes 25+ in-game quick tiles (DND, Lock Gestures, Rotation Lock, Super/Fast Touch, Kelir, Rekam screen/internal-audio recorder, Layang floating apps, and Lapis-powered Hide HUD for clean gameplay screenshots).',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'framefx-pipeline',
    category: 'gaming',
    navLabel: 'framefx Pipeline',
    title: 'framefx In-Process Vulkan Pipeline',
    seoTitle: 'framefx Vulkan Pipeline — Lapis, Luwes & Kelir Docs',
    description:
      'Deep technical guide to Yasvara framefx (libframefx.so): Lapis runtime Vulkan render-graph splitting, Luwes AFME/optical-flow frame generation, and Kelir depth ReShade.',
    summary:
      'In-process Vulkan and OpenGL ES render-graph interceptor (`android_frameworks_libs_framefx`) delivering HUD-clean frame generation and depth-aware shaders without per-game offset tables.',
    readTime: '6 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_frameworks_libs_framefx',
      url: 'https://github.com/Yasvara/android_frameworks_libs_framefx',
    },
    keywords: [
      'framefx',
      'lapis',
      'luwes',
      'kelir',
      'vulkan',
      'afme',
      'sgsr',
      'reshade',
      'optical flow',
      'render graph',
      'hud protection',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'lapis-render-graph',
        heading: 'Lapis — Runtime Render-Graph Splitting',
        blocks: [
          {
            type: 'paragraph',
            text: '**Lapis** (`lapis/rust/src/`) classifies every game’s Vulkan/GLES passes at runtime without hardcoding per-game shader hashes or memory offsets. It separates the 3D Scene color buffer (`S`), Depth buffer (`D`), motion Velocity (`V`), camera/projection signals, and screen-fixed HUD draws (`hud/classifier`, `hud/crosscheck`, `hud/projection`).',
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'Why Splitting Before UI Matters',
            text: 'Traditional external frame interpolators smear health bars, minimaps, and dialogue text. Because Lapis intercepts the exact boundary before UI compositing, Luwes and Kelir operate strictly on the 3D world and composite native HUD passes crisply on top.',
          },
        ],
      },
      {
        id: 'luwes-frame-gen',
        heading: 'Luwes — HUD-Clean Frame Generation & SGSR',
        blocks: [
          {
            type: 'paragraph',
            text: '**Luwes** (`luwes/`) synthesizes intermediate frames on the HUD-less scene buffer using either **Qualcomm AFME** hardware optical flow on Adreno or Luwes’s built-in Rust/compute optical-flow solver (`solver/decide.rs`, `solver/fieldops.rs`, `fusion.rs`), paired with Snapdragon Game Super Resolution (SGSR 1 & 2) upscaling and calibrated `ANativeWindow` pacing.',
          },
          {
            type: 'table',
            headers: ['Luwes Mode', 'Wire Value', 'Latency Profile', 'Best Use Case'],
            rows: [
              ['`EXTRAPOLATE`', '`0`', 'Zero added frame latency — real frame presented first, generated frames projected forward.', 'Competitive shooters, action RPGs, fast camera pans.'],
              ['`INTERPOLATE`', '`1`', 'One frame interval latency — generated frames solved between the last two real frames.', 'Cinematic open-world exploration with maximum temporal stability.'],
            ],
          },
        ],
      },
      {
        id: 'kelir-depth-reshade',
        heading: 'Kelir — Multi-Node Depth ReShade Below HUD',
        blocks: [
          {
            type: 'paragraph',
            text: '**Kelir** (`kelir/rust/src/` + `kelir/shaders/*.glsl` compiled to SPIR-V) executes a composable post-processing stack strictly beneath the native UI layer. Built-in shader stages include 3D LUT baking, adaptive sharpening (`sharpen.glsl`), film grain (`grain.glsl`), tilt-shift (`tiltshift.glsl`), vignette, halftone, painterly, watercolor, old film, retro, and tone-mapped finishing passes.',
          },
          {
            type: 'code',
            language: 'text',
            label: 'In-process framefx execution order',
            code: `Game 3D Passes -> [Lapis Scene/Depth/Velocity Split]
               -> [Kelir Depth-Aware Post-Processing & 3D LUT]
               -> [Luwes SGSR Upscale + AFME / Optical-Flow Frame Gen]
               -> [Native UI / HUD Composite] -> Calibrated ANativeWindow Present`,
          },
        ],
      },
    ],
  },
  {
    slug: 'lepas-120fps',
    category: 'gaming',
    navLabel: 'Lepas 120 FPS',
    title: 'Lepas Zero-Offset 120 FPS Unlocker',
    seoTitle: 'Lepas 120 FPS Unlocker — Supported Android Games List',
    description:
      'How Yasvara AOSP Lepas (lepasd) unlocks native 90/120 FPS across All Unreal Engine games, Delta Force, Roblox, Genshin Impact, Honkai: Star Rail, ZZZ, and Wuthering Waves.',
    summary:
      'Engine-agnostic native 90/120 FPS cap unlocker (`lepasd`) using structural heap fingerprinting without fragile per-game version offset tables.',
    readTime: '4 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_frameworks_libs_framefx (lepas)',
      url: 'https://github.com/Yasvara/android_frameworks_libs_framefx/tree/yasvara-17.0/lepas',
    },
    keywords: [
      'lepas',
      'lepasd',
      '120 fps',
      'genshin impact 120 fps',
      'wuthering waves 120 fps',
      'delta force 120 fps',
      'honkai star rail 120 fps',
      'zzz 120 fps',
      'roblox 120 fps',
      'unreal engine 120 fps',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'how-lepas-works',
        heading: 'How Lepas Unlocks Native 120 FPS',
        blocks: [
          {
            type: 'paragraph',
            text: '`lepasd` (Rust daemon in `frameworks/libs/framefx/lepas/src/`) discovers the active frame-rate cap value from outside the game via structural heap fingerprinting rather than brittle hardcoded memory offsets. When enabled per game in Pentas (`LepasSettings`, `SECTION_ID = 8`), the framefx broker simultaneously moves the game window’s display refresh rate to the requested target (`90` or `120` Hz).',
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'Applies on Next Game Launch',
            text: 'Changing a game’s Lepas target (`Game default`, `90 FPS`, or `120 FPS`) in Pentas writes a 4-byte v1 section to the game’s `framefx` channel and takes effect cleanly on the game’s next launch.',
          },
        ],
      },
      {
        id: 'verified-games',
        heading: 'Verified 120 FPS Supported Games',
        blocks: [
          {
            type: 'table',
            headers: ['Game / Engine', 'Engine', 'Unlock Strategy', 'Verified Cap'],
            rows: [
              ['All Unreal Engine Games', 'UE4 / UE5', 'Universal Fingerprint', '120 FPS'],
              ['Delta Force', 'Unreal Engine', 'Native Unlock', '120 FPS'],
              ['Roblox', 'Luau / Vulkan', 'Refresh Unlock', '120 FPS'],
              ['Genshin Impact', 'Unity', 'Heap Fingerprint', '120 FPS'],
              ['Honkai: Star Rail', 'Unity', 'Heap Fingerprint', '120 FPS'],
              ['Zenless Zone Zero (ZZZ)', 'Unity', 'Heap Fingerprint', '120 FPS'],
              ['Wuthering Waves', 'Unreal Engine', 'Native Unlock', '120 FPS'],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'laras-studio',
    category: 'customization',
    navLabel: 'Laras Studio & Kaca',
    title: 'Laras Customization Studio & Kaca Optical Engine',
    seoTitle: 'Laras Studio & Kaca Engine — Yasvara AOSP Customization Docs',
    description:
      'Full guide to Laras (org.yasvara.laras): Material 3 Expressive OKLab Monet theming, Kaca no_std Dual-Kawase glass, Lockscreen depth clocks, Layang, Swara, Raba, and Nada.',
    summary:
      'Yasvara’s unified Material 3 Expressive customization studio (`org.yasvara.laras`) and the `#![no_std]` Rust **Kaca** optical blur engine inside `librenderengine`.',
    readTime: '6 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_packages_apps_Laras',
      url: 'https://github.com/Yasvara/android_packages_apps_Laras',
    },
    keywords: [
      'laras',
      'kaca',
      'monet',
      'oklab',
      'clockface',
      'lockscreen',
      'layang',
      'swara',
      'raba',
      'nada',
      'pijar',
      'ketik',
      'lelap',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'live-surfaces',
        heading: 'Live Surface Customization & Monet Studio',
        blocks: [
          {
            type: 'paragraph',
            text: '**Laras** (`android_packages_apps_Laras`) provides live interactive previews for four core Android 17 surfaces—**Lock screen**, **Notification shade**, **Home screen**, and **Always-on display**—backed by OKLab Monet color generation (`ThemeApplier.kt`, `ThemeCommitter.kt`, `YasThemeJson.kt`).',
          },
          {
            type: 'list',
            items: [
              {
                lead: 'Lockscreen Clocks & Depth Segmentation:',
                text: 'Custom `ClockFace` layouts with Google Sans Flex variable typography, wallpaper subject depth segmentation, and customizable UDFPS fingerprint icons (`YasUdfpsIconProvider`).',
              },
              {
                lead: 'Home Icons & Packs:',
                text: 'System-wide icon shape overrides (home, Settings, share sheet, notifications), themed OKLab icons, and direct support for Play Store Nova/ADW icon packs (`LauncherIcons.kt`).',
              },
              {
                lead: 'Typography & Emoji Fonts:',
                text: 'Hot-swappable system font and emoji packs via `EmojiFontApplier.kt`.',
              },
            ],
          },
        ],
      },
      {
        id: 'kaca-optical-engine',
        heading: 'Kaca Optical Glass Engine (`theme-core/kaca`)',
        blocks: [
          {
            type: 'paragraph',
            text: 'Yasvara’s translucent glass aesthetics are computed by **Kaca** (`vendor/yasvara/theme-core/kaca`), a `#![no_std]`, zero-allocation Rust optical & Dual-Kawase R8 solver linked directly into `librenderengine` via `rust_ffi_static` and LLVM ThinLTO. Transcendental bevel and refraction constants are solved once per frame in Rust so Adreno SkSL fragment shaders stay branch-minimal and FP16-hot.',
          },
          {
            type: 'table',
            headers: ['Archetype Constant', 'Visual Profile', 'Behavior'],
            rows: [
              ['`ARCH_OFF` / `ARCH_STOCK_AOSP`', 'Matte / Stock AOSP', 'Crisp opaque Material 3 Expressive tonal surfaces with zero backdrop blur cost.'],
              ['`ARCH_FROSTED_HAZE` / `ARCH_HYPER_FROST`', 'Frosted & Hyper Frost', 'High-diffusion Dual-Kawase frosted acrylic surfaces for maximum text legibility.'],
              ['`ARCH_LIQUID_GLASS_REGULAR`', 'Liquid Glass', 'Refractive edge bevels, specular rim lighting, and luminous tinted glass across QS, dock, and dialogs.'],
            ],
          },
        ],
      },
      {
        id: 'integrated-system-modules',
        heading: 'Integrated System Control Suites in Laras',
        blocks: [
          {
            type: 'table',
            headers: ['Module', 'Package / Data Layer', 'User Capabilities'],
            rows: [
              ['Layang', '`strings_layang.xml`', 'Floating windows launched from Recents, long-press, or Pentas with status-bar chip, per-app size/position memory, and simultaneous multi-window audio.'],
              ['Swara', '`strings_swara.xml`', 'Per-app volume scaling on top of system volume, per-app microphone mute, and audio output routing visible right inside the volume panel.'],
              ['Raba', '`data/raba/RabaSettings.kt`', 'HyperOS-grade haptic textures for taps, switches, sliders, and edges; strength up to 150% 4D game hits with automatic thermal beat-throttling during long typing.'],
              ['Nada', '`NadaActivity.kt` · `data/sound/`', 'FastMixer Rust audio DSP tuning and system sound shortcuts.'],
              ['Pijar & Ketik', '`data/brightness/` · `data/ketik/`', 'Display brightness/color tuning (`Pijar`) and keyboard hook customization with safe revert receiver (`Ketik`).'],
              ['Lelap & Connectivity', '`data/lelap/` · `data/connectivity/`', 'Deep sleep / idle optimization profiles (`Lelap`) and advanced network toggles.'],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'vendor-rust-subsystems',
    category: 'vendor-core',
    navLabel: 'Vendor Rust Subsystems',
    title: 'Vendor Yasvara Rust Subsystems Reference',
    seoTitle: 'Vendor Yasvara Rust Subsystems — Akar, Kait, Saring, Tempel, Padat',
    description:
      'Authoritative reference of every Rust subsystem in android_vendor_yasvara: Akar root, ROM-native Zygisk, Kait hooking, Integrity SSOT, Tabir, Saring DNS, Samar, Tempel NFC, Padat, and Resik.',
    summary:
      'Complete architectural map of the dependency-free Rust daemons, FFI libraries, and hardware stacks inside `Yasvara/android_vendor_yasvara` (`yasvara-17.0`).',
    readTime: '7 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara/android_vendor_yasvara',
      url: 'https://github.com/Yasvara/android_vendor_yasvara',
    },
    keywords: [
      'vendor/yasvara',
      'akar',
      'zygisk',
      'kait',
      'integrity',
      'tabir',
      'saring',
      'samar',
      'tempel',
      'padat',
      'resik',
      'mithermalengine',
      'autofdo',
    ],
    schemaKind: 'TechArticle',
    sections: [
      {
        id: 'root-zygisk-kait',
        heading: 'Root, Zygisk & Rootless Hooking (Akar, Zygisk, Kait)',
        blocks: [
          {
            type: 'table',
            headers: ['Subsystem', 'Vendor Path', 'Architecture & Security Design'],
            rows: [
              ['Akar', '`vendor/yasvara/root/`', 'Static Rust `yasvara_rootd` daemon and `su` client in `/system/xbin` (`root:shell 0750`). Zero dynamic linker prevents `LD_PRELOAD` / `LD_LIBRARY_PATH` tampering; shares `libyasvara_root_proto` (`grants.v1`).'],
              ['ROM-Native Zygisk', '`vendor/yasvara/zygisk/`', '64-bit `libyasvara_zygisk.so` + `yasvara_zygisk_companion` (Magisk Zygisk C-ABI v1–v5). Loaded lazily inside scoped Zygote children only—zero Zygote pollution and zero idle daemon.'],
              ['Kait', '`vendor/yasvara/kait/`', 'ROM-native rootless ART hooking framework (Rust core + `libyasvara_kait.so` + `yasvara-kait.jar`). Supports `libxposed` API 101/102 & legacy Xposed bridge strictly inside processes flagged `Zygote.YASVARA_KAIT`.'],
            ],
          },
        ],
      },
      {
        id: 'integrity-and-tabir',
        heading: 'Integrity SSOT & Tabir Visibility Shield',
        blocks: [
          {
            type: 'paragraph',
            text: '`vendor/yasvara/integrity/` implements a unified Rust Single Source of Truth across Bionic, Keystore2, RKP, and `system_server`, paired with Laras’s opt-in keybox/PIF rotation (`data/integrity/`) and **Tabir** native visibility & Dev/ADB shielding (`O(1)` framework lookup with zero app hooks).',
          },
          {
            type: 'list',
            items: [
              {
                lead: '`integrity-core` & `integrity-bionic`:',
                text: '`#![no_std]` (`#![forbid(unsafe_code)]` in core), zero-alloc, lock-free Rust linked directly into Bionic `libc.so` (`libc_system_property_api_yasvara`) for property policy.',
              },
              {
                lead: '`integrity-attest` & `rkp-ta`:',
                text: 'Shared BoringSSL X.509/keybox/leaf/`PURPOSE_ATTEST_KEY` and software TEE (`sw_tee`) engine linked by `keystore2`, plus CBOR RKP provisioning parsing and Soong `integrity-codegen` contract generation.',
              },
            ],
          },
          {
            type: 'code',
            language: 'bash',
            label: 'Host regression test suite (from AOSP root)',
            code: `(cd vendor/yasvara/integrity && cargo test && cargo check -p yasvara-integrity-core --no-default-features && cargo check -p yasvara-integrity-bionic)
python3 -B bionic/tests/yasvara_prop_host_test.py --sanitize thread
python3 -B vendor/yasvara/tests/integrity/keybox_ssot_contract_test.py`,
          },
        ],
      },
      {
        id: 'privacy-network-nfc',
        heading: 'Networking, Location Privacy & NFC (Saring, Samar, Tempel)',
        blocks: [
          {
            type: 'list',
            items: [
              {
                lead: 'Saring (`vendor/yasvara/saring`):',
                text: 'Lock-free binary `SRNG` sorted 64-bit domain-hash table read by `netd` and web layers. Right-to-left label hashing checks parent domains in a single non-allocating probe, supporting `DENY`, `ALLOW`, `BLOCK`, `THIRD`, `POPUP`, and BoringSSL DNS-over-TLS (`DoT`).',
              },
              {
                lead: 'Samar (`vendor/yasvara/samar`):',
                text: 'System-level location override and radio/media/LAN privacy layers (`policy`, `motion`, `sky` simulated satellite view, `geo` parser for coordinates, map links, and plus codes) with MapLibre map picking in Laras.',
              },
              {
                lead: 'Tempel (`vendor/yasvara/tempel`):',
                text: 'Zero-allocation Rust NFC suite supporting NCI 2.0 Listen-A/B/F encoding, hardware `2F 45` 40-key MIFARE batching, Type-4A NDEF/APDU HCE, `.mct`/`.nfc`/`.bin` dump codecs, Indonesian e-Money read-only decoding, physical magic card writing (Gen2/CUID/FUID, Gen3, Gen4, NTAG, NFC-V, FeliCa Lite-S), Observe Mode Shield, and auto-revert vault.',
              },
            ],
          },
        ],
      },
      {
        id: 'storage-and-hardware-stacks',
        heading: 'Storage Intelligence & Hardware Stacks (Padat, Resik, Thermal, AutoFDO)',
        blocks: [
          {
            type: 'table',
            headers: ['Component', 'Path', 'Technical Role'],
            rows: [
              ['Padat', '`vendor/yasvara/padat/`', 'Adaptive F2FS compression engine (`ioctl`, per-app policy, concurrent worker permit pool capped at 3 active jobs).'],
              ['Resik', '`vendor/yasvara/resik/`', 'Descriptor-validated TOCTOU-safe storage engine: `AppCache`, `OrphanedData` via `packages.xml`, 5-stage 64 KiB byte-verified `ExactDuplicate`, and atomic `RecoveryBin` quarantine vault.'],
              ['MiThermalEngine', '`hardware/xiaomi/thermal`', 'Open-source Rust thermal & charging daemon enforcing JEITA charging curves and Pentas clock caps natively.'],
              ['Hardware Rust Stacks', '`vendor/yasvara/*-stack`', 'Modular Rust/native stacks for `sdm-stack`/`sde-drm`/`displayfeature-stack`, `touch-stack`, `charging-stack`, `als-stack`, `usprox-stack`, `hwdsp-stack`, and `xiaomi-sensors-stack`.'],
              ['CoreSight ETM AutoFDO', '`vendor/yasvara/afdo/`', '161 hardware-collected CoreSight ETM AutoFDO profiles optimizing hot AOSP, ART, and framework code paths.'],
            ],
          },
        ],
      },
    ],
  },
  {
    slug: 'faq-troubleshooting',
    category: 'reference',
    navLabel: 'FAQ & Troubleshooting',
    title: 'FAQ, Security Rules & Troubleshooting',
    seoTitle: 'Yasvara AOSP FAQ & Troubleshooting — 120 FPS, Flashing, Integrity',
    description:
      'Answers to common Yasvara AOSP questions: supported POCO F7 builds, Lepas 120 FPS behavior, Play Integrity & Keybox, Hide HUD, and automatic Google Translate support.',
    summary:
      'Quick answers to frequent installation, gaming, privacy, and translation questions across Yasvara AOSP.',
    readTime: '4 min read',
    updatedAt: '2026-12-13',
    sourceRepo: {
      label: 'Yasvara Organization',
      url: 'https://github.com/Yasvara',
    },
    keywords: [
      'faq',
      'troubleshooting',
      'help',
      'rule 0',
      'play integrity',
      'keybox',
      'hide hud',
      'google translate',
      'bootloop',
      'clean flash',
    ],
    schemaKind: 'FAQPage',
    faqItems: [
      {
        question: 'Which devices are officially supported by Yasvara AOSP?',
        answer:
          'Yasvara AOSP officially targets POCO F7 (codename onyx) on CodeLinaro QSSI 17.0 (branch yasvara-17.0). Other Qualcomm QSSI devices can bring up Yasvara by inheriting vendor/yasvara/config/common_full_phone.mk.',
      },
      {
        question: 'Which games support native 120 FPS via Lepas?',
        answer:
          'Lepas unlocks native 120 FPS across All Unreal Engine games (UE4/UE5), Delta Force, Roblox, Genshin Impact, Honkai: Star Rail, Zenless Zone Zero (ZZZ), and Wuthering Waves using engine-agnostic structural heap fingerprinting.',
      },
      {
        question: 'Does Pentas GameSpace drain battery or RAM in the background?',
        answer:
          'No. Pentas is non-persistent and remains at 0 KB RAM while idle; it only starts while a game or video session is active or when opened by the user.',
      },
      {
        question: 'Why does Hide HUD say a game requires a restart or is unavailable?',
        answer:
          'Hide HUD relies on Lapis separating 3D world geometry from 2D UI passes. It applies cleanly after restarting the game, and is disabled automatically for titles that do not render 3D passes separately from their HUD.',
      },
      {
        question: 'Can I translate the Yasvara AOSP documentation with Google Translate?',
        answer:
          'Yes. Every documentation page is rendered in real semantic HTML so Chrome and Google Translate can translate all explanations automatically, while terminal commands and system properties are marked notranslate so copy-pasted commands remain valid.',
      },
    ],
    sections: [
      {
        id: 'common-questions',
        heading: 'Frequently Asked Questions',
        blocks: [
          {
            type: 'callout',
            tone: 'info',
            title: 'Auto-Translate Friendly Documentation',
            text: 'All documentation prose uses semantic HTML (`lang="en" translate="yes"`), so Google Translate translates explanations into Indonesian or any language automatically while code blocks (`translate="no"`) stay untouched and safe to copy.',
          },
          {
            type: 'list',
            items: [
              {
                lead: 'Clean Flash vs Dirty Flash:',
                text: 'Always format `/data` when migrating from HyperOS or another ROM. Updating between `yasvara-17.0` builds can be done dirty via **Laras -> System Update (Pasang)** or `adb sideload` with `50-yasvara.sh` preserving GApps.',
              },
              {
                lead: 'Play Integrity & Keybox Providers:',
                text: 'Integrity SSOT (`vendor/yasvara/integrity`) ships with opt-in keybox management inside Laras (supporting verified providers such as AlwaysStrong/Evoker and KOWX712) plus Tabir native visibility shielding.',
              },
              {
                lead: 'Pentas Idle Footprint:',
                text: 'Pentas stays at 0 KB RAM when no game is running; thermal rules and touch orientation remain natively enforced inside `system_server` and `mi_thermal_engine`.',
              },
              {
                lead: 'Hide HUD Availability:',
                text: 'Hide HUD applies after restarting the target game. If a 2D or flat-composited game does not separate its 3D scene from its UI passes, Pentas reports that the game does not expose a separate 3D pass.',
              },
            ],
          },
        ],
      },
      {
        id: 'bootloop-recovery',
        heading: 'Bootloop Prevention & Crash Recovery',
        blocks: [
          {
            type: 'paragraph',
            text: 'Developers pushing incremental builds should always run `yv check` before flashing and use `yv install kernel` so `liblp` writes new DLKM partitions strictly into free `super` extents without corrupting the active slot.',
          },
          {
            type: 'code',
            language: 'bash',
            label: 'Inspect crash logs & undo overlayfs changes',
            code: `yv clean check                  # Check active overlayfs & /data overrides
kawal crash-log                 # Decode pstore, tombstones & KGSL GPU faults
kawal rawdump                   # Decode Qualcomm Raw_Dmp! v2 minidump`,
          },
        ],
      },
    ],
  },
] as const;
