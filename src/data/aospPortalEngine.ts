import {
  AOSP_BUILDS,
  AOSP_CHANGELOGS,
  AospBuildArtifact,
  AospBuildVariant,
  AospChangelogEntry,
  AospChangelogSubsystem,
  AospReleaseChannel,
} from './aospPortalData';

export type FlashSourceOs = 'hyperos-stock' | 'yasvara-update' | 'other-rom';
export type FlashMethod = 'recovery-sideload' | 'pasang-cow' | 'fastboot-partitions';

export interface BuildFilterOptions {
  readonly variant: AospBuildVariant | 'ALL';
  readonly channel: AospReleaseChannel | 'ALL';
}

export interface ChangelogFilterOptions {
  readonly subsystem: AospChangelogSubsystem;
  readonly query: string;
}

export type ChecksumStatus = 'empty' | 'invalid-format' | 'match' | 'mismatch';

export interface ChecksumVerificationResult {
  readonly status: ChecksumStatus;
  readonly normalizedInput: string;
  readonly expectedHash: string;
  readonly message: string;
}

export interface FlashPlanStep {
  readonly title: string;
  readonly detail: string;
  readonly command?: string;
}

export interface GeneratedFlashPlan {
  readonly summary: string;
  readonly requiresDataWipe: boolean;
  readonly wipeWarning: string;
  readonly combinedCommand: string;
  readonly steps: readonly FlashPlanStep[];
}

export function filterAospBuilds(
  builds: readonly AospBuildArtifact[],
  options: BuildFilterOptions,
): readonly AospBuildArtifact[] {
  return builds.filter((b) => {
    if (options.variant !== 'ALL' && b.variant !== options.variant) return false;
    if (options.channel !== 'ALL' && b.channel !== options.channel) return false;
    return true;
  });
}

export function getAospBuildById(id: string): AospBuildArtifact {
  return AOSP_BUILDS.find((b) => b.id === id) ?? AOSP_BUILDS[0];
}

export function filterAospChangelogs(
  entries: readonly AospChangelogEntry[],
  options: ChangelogFilterOptions,
): readonly AospChangelogEntry[] {
  const q = options.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (options.subsystem !== 'all' && entry.subsystem !== options.subsystem) {
      return false;
    }
    if (!q) return true;
    const haystack = `${entry.commit} ${entry.repo} ${entry.title} ${entry.detail} ${entry.tag ?? ''} ${entry.subsystemLabel}`.toLowerCase();
    return q
      .split(/\s+/)
      .filter(Boolean)
      .every((tok) => haystack.includes(tok));
  });
}

export function normalizeSha256(raw: string): string {
  // Handle common `sha256sum` output format: "<64-hex>  filename.zip"
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const firstToken = trimmed.split(/\s+/)[0] ?? '';
  return firstToken.replace(/^0x/i, '').toLowerCase();
}

export function verifySha256Checksum(
  rawInput: string,
  expectedHash: string,
): ChecksumVerificationResult {
  const normalizedExpected = normalizeSha256(expectedHash);
  const normalizedInput = normalizeSha256(rawInput);

  if (!normalizedInput) {
    return {
      status: 'empty',
      normalizedInput: '',
      expectedHash: normalizedExpected,
      message: 'Paste a SHA-256 digest or select a downloaded file to verify integrity.',
    };
  }

  if (!/^[0-9a-f]{64}$/.test(normalizedInput)) {
    return {
      status: 'invalid-format',
      normalizedInput,
      expectedHash: normalizedExpected,
      message: `Invalid SHA-256 format (${normalizedInput.length} chars). Expected 64 hexadecimal characters.`,
    };
  }

  if (normalizedInput === normalizedExpected) {
    return {
      status: 'match',
      normalizedInput,
      expectedHash: normalizedExpected,
      message: 'Verified match — cryptographic SHA-256 digest matches the signed official build.',
    };
  }

  return {
    status: 'mismatch',
    normalizedInput,
    expectedHash: normalizedExpected,
    message: 'Checksum mismatch — do not flash this artifact. Re-download from official GitHub Releases.',
  };
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export async function hashFileSha256(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return bytesToHex(new Uint8Array(digest));
}

export function generateFlashPlan(params: {
  readonly sourceOs: FlashSourceOs;
  readonly method: FlashMethod;
  readonly build: AospBuildArtifact;
}): GeneratedFlashPlan {
  const { sourceOs, method, build } = params;
  const requiresDataWipe = sourceOs !== 'yasvara-update';

  if (method === 'pasang-cow') {
    const cmd = [
      `# Verify SHA-256 before applying live CoW OTA`,
      `sha256sum ${build.filename}`,
      `adb push ${build.filename} /sdcard/Download/`,
      `# Open Laras -> System Update (Pasang) -> Local Install`,
      `# Or trigger via host yv CLI:`,
      `yv install ota ${build.filename}`,
    ].join('\n');

    return {
      summary: `Live Virtual A/B Copy-on-Write OTA (${build.variant}) — zero merge wait, preserves userdata.`,
      requiresDataWipe: false,
      wipeWarning:
        sourceOs === 'yasvara-update'
          ? 'Dirty update safe: Pasang applies directly to the inactive A/B slot while running Yasvara 17.0.'
          : 'Note: Pasang live CoW OTA requires an existing Yasvara AOSP 17.0 installation. Switch to Pulih Recovery Sideload for first-time migration.',
      combinedCommand: cmd,
      steps: [
        {
          title: 'Verify artifact checksum',
          detail: 'Confirm the SHA-256 matches the signed release manifest above before pushing to device.',
          command: `sha256sum ${build.filename}`,
        },
        {
          title: 'Stage payload to inactive slot via Pasang',
          detail: 'Push the ZIP to internal storage or invoke the yv Rust CLI to write CoW extents directly.',
          command: `yv install ota ${build.filename}`,
        },
        {
          title: 'Reboot into updated slot',
          detail: 'Reboot once Pasang verifies Ed25519 manifest integrity. GApps survive automatically via 50-yasvara.sh.',
        },
      ],
    };
  }

  if (method === 'fastboot-partitions') {
    const wipeCmd = requiresDataWipe ? '\nfastboot -w' : '';
    const cmd = [
      `adb reboot bootloader`,
      `fastboot flash boot boot.img`,
      `fastboot flash init_boot init_boot.img`,
      `fastboot flash vendor_boot vendor_boot.img`,
      `fastboot flash dtbo dtbo.img`,
      `fastboot flash recovery recovery.img${wipeCmd}`,
      `fastboot reboot recovery`,
    ].join('\n');

    return {
      summary: `Fastboot partition preparation for ${build.deviceName} (${build.deviceCodename}) — GKI 2.0 boot chain + Pulih Recovery.`,
      requiresDataWipe,
      wipeWarning: requiresDataWipe
        ? 'First-time installation from HyperOS or another ROM requires formatting /data (`fastboot -w` or Factory Reset in recovery).'
        : 'Updating from Yasvara 17.0 preserves /data — omit `fastboot -w` when refreshing boot partitions.',
      combinedCommand: cmd,
      steps: [
        {
          title: 'Enter Fastboot bootloader mode',
          detail: 'Connect POCO F7 over USB-C and confirm the unlocked bootloader responds to `fastboot devices`.',
          command: 'adb reboot bootloader && fastboot devices',
        },
        {
          title: 'Flash core GKI 2.0 & recovery partitions',
          detail: 'Flashes kernel, generic ramdisk, vendor DTB, overlay, and Pulih Recovery.',
          command:
            'fastboot flash boot boot.img && fastboot flash init_boot init_boot.img && fastboot flash vendor_boot vendor_boot.img && fastboot flash dtbo dtbo.img && fastboot flash recovery recovery.img',
        },
        {
          title: 'Boot Pulih Recovery and sideload ROM ZIP',
          detail: requiresDataWipe
            ? 'Run Factory Reset -> Format data in Pulih Recovery, then select Apply Update -> Apply from ADB.'
            : 'Select Apply Update -> Apply from ADB without formatting userdata.',
          command: `adb sideload ${build.filename}`,
        },
      ],
    };
  }

  // Default: recovery-sideload
  const cmd = requiresDataWipe
    ? [
        `adb reboot bootloader`,
        `fastboot flash boot boot.img`,
        `fastboot flash init_boot init_boot.img`,
        `fastboot flash vendor_boot vendor_boot.img`,
        `fastboot flash dtbo dtbo.img`,
        `fastboot flash recovery recovery.img`,
        `fastboot reboot recovery`,
        `# In Pulih Recovery: Factory Reset -> Format data / factory reset`,
        `# Then: Apply Update -> Apply from ADB`,
        `adb sideload ${build.filename}`,
      ].join('\n')
    : [
        `adb reboot recovery`,
        `# In Pulih Recovery: Apply Update -> Apply from ADB`,
        `adb sideload ${build.filename}`,
      ].join('\n');

  return {
    summary: requiresDataWipe
      ? `Clean flash via Pulih Recovery (${build.variant}) — recommended when migrating from ${sourceOs === 'hyperos-stock' ? 'HyperOS / Stock' : 'another custom ROM'}.`
      : `Dirty update via Pulih Recovery (${build.variant}) — preserves apps, data, and GApps.`,
    requiresDataWipe,
    wipeWarning: requiresDataWipe
      ? 'Clean flash required: Back up internal storage first. Format /data in Pulih Recovery before sideloading.'
      : 'Dirty flash safe: No data wipe required when upgrading between yasvara-17.0 builds.',
    combinedCommand: cmd,
    steps: requiresDataWipe
      ? [
          {
            title: 'Flash Pulih Recovery & GKI boot images',
            detail: 'With an unlocked bootloader, flash the matching release partition images in fastboot.',
            command:
              'fastboot flash boot boot.img && fastboot flash init_boot init_boot.img && fastboot flash vendor_boot vendor_boot.img && fastboot flash dtbo dtbo.img && fastboot flash recovery recovery.img && fastboot reboot recovery',
          },
          {
            title: 'Format /data in Pulih Recovery',
            detail: 'Select Factory Reset -> Format data / factory reset to initialize clean F2FS encryption.',
          },
          {
            title: `Sideload ${build.filename}`,
            detail: 'Select Apply Update -> Apply from ADB, run the sideload command, then tap Reboot system now.',
            command: `adb sideload ${build.filename}`,
          },
        ]
      : [
          {
            title: 'Reboot into Pulih Recovery',
            detail: 'Enter recovery via ADB or hold Volume Up + Power during boot.',
            command: 'adb reboot recovery',
          },
          {
            title: `Sideload ${build.filename}`,
            detail: 'Choose Apply Update -> Apply from ADB. 50-yasvara.sh automatically preserves addon.d packages.',
            command: `adb sideload ${build.filename}`,
          },
          {
            title: 'Reboot system now',
            detail: 'First boot after an update optimizes ART dex profiles in under 25 seconds.',
          },
        ],
  };
}

export function getPortalSummaryMetrics(): {
  readonly latestBuild: AospBuildArtifact;
  readonly totalBuilds: number;
  readonly totalChangelogs: number;
} {
  return {
    latestBuild: AOSP_BUILDS[0],
    totalBuilds: AOSP_BUILDS.length,
    totalChangelogs: AOSP_CHANGELOGS.length,
  };
}
