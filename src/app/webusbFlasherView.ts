import { hashFileSha256 } from '../data/aospPortalEngine';
import { escapeHtml } from '../data/docsEngine';
import {
  autoMapFilenameToPartition,
  encodeSparseChunksSimd128,
  InspectedImageInfo,
  inspectPartitionImage,
  KNOWN_FASTBOOT_PARTITIONS,
  patchVbmetaFlags,
} from '../engine/androidSparse';
import {
  getWasmSimd128Capabilities,
  runSimd128Benchmark,
  Simd128BenchmarkResult,
} from '../engine/wasmSimd128';
import {
  buildCliFastbootScript,
  buildPosixFastbootShScript,
  buildWindowsFastbootBatScript,
  captureWebUsbEnvSnapshot,
  classifyWebUsbError,
  diagnoseWebUsbEnvironment,
  FastbootDeviceInfo,
  FastbootLogEntry,
  FastbootProgressEvent,
  FastbootSession,
  SimulatedFastbootTransport,
  WebUsbFastbootTransport,
} from '../engine/webusbFastboot';

import { mountRemotePayloadDumper } from './remoteDumperView';

export interface WebUsbFlasherMountOptions {
  readonly onCopyText: (text: string) => void;
}

interface QueuedPartitionImage {
  readonly id: string;
  readonly filename: string;
  partition: string;
  readonly bytes: Uint8Array;
  readonly inspection: InspectedImageInfo;
  readonly sha256Prefix: string;
  status: 'queued' | 'flashing' | 'flashed' | 'error';
  statusNote: string;
}

function formatBytesHuman(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${bytes} B`;
}

function writeAscii(buf: Uint8Array, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    buf[offset + i] = text.charCodeAt(i);
  }
}

/**
 * Generates deterministic, header-accurate synthetic POCO F7 (onyx) partition images
 * (ANDROID! v4 boot/init_boot, VNDRBOOT v4 vendor_boot, DTBO, and AVB0 vbmeta)
 * with realistic zero-padded slack blocks so Wasm SIMD128 sparse encoding and AVB0
 * flag patching execute on genuine binary structures during Dry-Run testing.
 */
function buildSyntheticPocoF7Pack(): readonly { readonly filename: string; readonly bytes: Uint8Array }[] {
  const fillDeterministic = (buf: Uint8Array, start: number, len: number, seed: number): void => {
    let x = seed >>> 0;
    const end = Math.min(buf.byteLength, start + len);
    for (let i = start; i < end; i++) {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      buf[i] = (x >>> 24) & 0xff;
    }
  };

  // 1. boot.img — 2 MiB ANDROID! v4 header (~68% sparse zero slack)
  const boot = new Uint8Array(2 * 1024 * 1024);
  writeAscii(boot, 0, 'ANDROID!');
  new DataView(boot.buffer).setUint32(40, 4, true);
  fillDeterministic(boot, 4096, 620 * 1024, 0x1701a501);

  // 2. init_boot.img — 512 KiB ANDROID! v4 ramdisk
  const initBoot = new Uint8Array(512 * 1024);
  writeAscii(initBoot, 0, 'ANDROID!');
  new DataView(initBoot.buffer).setUint32(40, 4, true);
  fillDeterministic(initBoot, 4096, 220 * 1024, 0x1702b602);

  // 3. vendor_boot.img — 2 MiB VNDRBOOT v4 header (~62% sparse zero slack)
  const vendorBoot = new Uint8Array(2 * 1024 * 1024);
  writeAscii(vendorBoot, 0, 'VNDRBOOT');
  new DataView(vendorBoot.buffer).setUint32(8, 4, true);
  fillDeterministic(vendorBoot, 4096, 760 * 1024, 0x1703c703);

  // 4. dtbo.img — 512 KiB Android DTBO table (0xd7b7ab1e BE)
  const dtbo = new Uint8Array(512 * 1024);
  new DataView(dtbo.buffer).setUint32(0, 0xd7b7ab1e, false);
  fillDeterministic(dtbo, 4096, 180 * 1024, 0x1704d804);

  // 5. vbmeta.img — 4 KiB AVB0 header (flags at offset 120 = 0x0, patched in-flight)
  const vbmeta = new Uint8Array(4096);
  writeAscii(vbmeta, 0, 'AVB0');
  new DataView(vbmeta.buffer).setUint32(4, 1, false); // avb major 1
  new DataView(vbmeta.buffer).setUint32(8, 2, false); // avb minor 2
  new DataView(vbmeta.buffer).setUint32(120, 0, false); // flags = 0

  return [
    { filename: 'boot.img', bytes: boot },
    { filename: 'init_boot.img', bytes: initBoot },
    { filename: 'vendor_boot.img', bytes: vendorBoot },
    { filename: 'dtbo.img', bytes: dtbo },
    { filename: 'vbmeta.img', bytes: vbmeta },
  ];
}

async function computeQuickSha256Prefix(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const file = new File([bytes.slice().buffer], 'image.bin');
      const digest = await hashFileSha256(file);
      return digest.slice(0, 14);
    } catch {
      // Fall through to non-crypto fallback
    }
  }
  return 'local-buffer';
}

function getStandaloneFlasherUrl(): string {
  if (typeof window === 'undefined') return '/docs/webusb-flasher/';
  try {
    const url = new URL('/docs/webusb-flasher/', window.location.origin);
    return url.toString();
  } catch {
    return '/docs/webusb-flasher/';
  }
}

function triggerBlobDownload(filename: string, data: BlobPart, mimeType: string): void {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountWebUsbFlasherPortal(
  root: HTMLElement,
  options: WebUsbFlasherMountOptions,
): void {
  const simdCaps = getWasmSimd128Capabilities();
  const envSnapshot = captureWebUsbEnvSnapshot();
  const usbDiag = diagnoseWebUsbEnvironment(envSnapshot);
  const standaloneUrl = getStandaloneFlasherUrl();

  let session: FastbootSession | null = null;
  let deviceInfo: FastbootDeviceInfo | null = null;
  let queue: QueuedPartitionImage[] = [];
  let forceStandalonePrompt = usbDiag.needsStandaloneTab;

  let logs: FastbootLogEntry[] = [
    {
      timestamp: new Date().toTimeString().slice(0, 8),
      level: 'simd',
      message: simdCaps.simd128Supported
        ? `WebAssembly SIMD128 (${simdCaps.engineLabel}) verified — 128-bit v128 sparse acceleration active.`
        : 'WebAssembly SIMD128 unavailable in this runtime — scalar fallback active.',
    },
    {
      timestamp: new Date().toTimeString().slice(0, 8),
      level: usbDiag.status === 'ready' ? 'info' : 'warn',
      message: `${usbDiag.headline}. ${usbDiag.detail}`,
    },
  ];

  let benchmark: Simd128BenchmarkResult | null = null;
  let benchmarkBusy = false;
  let busyOp = false;
  let busyLabel = '';
  let progress: FastbootProgressEvent | null = null;
  let noticeText =
    usbDiag.status !== 'ready'
      ? `${usbDiag.headline} — ${usbDiag.detail}`
      : envSnapshot.isEmbeddedIframe
        ? 'Embedded preview frame detected — browser Permissions-Policy blocks direct USB hardware in iframes. Open in a standalone Chrome, Edge, or Brave tab to connect your phone.'
        : '';
  let noticeTone: 'info' | 'warn' | 'err' | 'ok' =
    usbDiag.status !== 'ready' ? 'warn' : envSnapshot.isEmbeddedIframe ? 'info' : 'info';

  // Safety & optimization controls
  let guardCodename = true;
  let autoSparseSimd = true;
  let patchVbmeta = true;
  let wipeUserdataAfter = false;

  let nextItemSeq = 1;

  const pushLog = (level: FastbootLogEntry['level'], message: string): void => {
    logs = [
      ...logs.slice(-140),
      {
        timestamp: new Date().toTimeString().slice(0, 8),
        level,
        message,
      },
    ];
  };

  const setNotice = (tone: 'info' | 'warn' | 'err' | 'ok', text: string): void => {
    noticeTone = tone;
    noticeText = text;
  };

  const scrollConsoleToBottom = (): void => {
    const logEl = root.querySelector('[data-fb-console="1"]');
    if (logEl instanceof HTMLElement) {
      logEl.scrollTop = logEl.scrollHeight;
    }
  };

  const syncConsoleDom = (): void => {
    const logEl = root.querySelector('[data-fb-console="1"]');
    if (!(logEl instanceof HTMLElement)) return;
    logEl.innerHTML = logs
      .map(
        (entry) =>
          `<div class="yv-fb-log-line yv-fb-log-${escapeHtml(entry.level)}"><span class="yv-fb-log-ts">${escapeHtml(entry.timestamp)}</span><span class="yv-fb-log-lvl">${escapeHtml(entry.level.toUpperCase())}</span><span class="yv-fb-log-msg">${escapeHtml(entry.message)}</span></div>`,
      )
      .join('');
    logEl.scrollTop = logEl.scrollHeight;
  };

  const copyWithFeedback = (btn: HTMLButtonElement, text: string, defaultLabel: string): void => {
    options.onCopyText(text);
    btn.dataset.copied = '1';
    btn.textContent = 'Copied';
    window.setTimeout(() => {
      if (btn.isConnected) {
        btn.dataset.copied = '0';
        btn.textContent = defaultLabel;
      }
    }, 1500);
  };

  const ingestImageBuffers = async (
    entries: readonly { readonly filename: string; readonly bytes: Uint8Array }[],
  ): Promise<void> => {
    if (entries.length === 0) return;
    busyOp = true;
    busyLabel = `Inspecting ${entries.length} image${entries.length > 1 ? 's' : ''} with Wasm SIMD128…`;
    render();

    try {
      const added: QueuedPartitionImage[] = [];
      for (const entry of entries) {
        const partition = autoMapFilenameToPartition(entry.filename);
        const inspection = await inspectPartitionImage(entry.bytes);
        const sha256Prefix = await computeQuickSha256Prefix(entry.bytes);

        added.push({
          id: `img-${nextItemSeq++}`,
          filename: entry.filename,
          partition,
          bytes: entry.bytes,
          inspection,
          sha256Prefix,
          status: 'queued',
          statusNote:
            inspection.savingsPercent > 0
              ? `Sparse saves ${inspection.savingsPercent}%`
              : inspection.headerDetail,
        });

        pushLog(
          'simd',
          `Inspected ${entry.filename} -> ${partition} (${inspection.formatLabel}, ${formatBytesHuman(entry.bytes.byteLength)}, ${inspection.savingsPercent}% zero-block slack, XOR ${inspection.xorFoldHex}, ${inspection.scanMs} ms via ${inspection.usedSimd128 ? 'SIMD128' : 'Scalar'})`,
        );
      }

      // Replace existing queued entries with same partition if reloading clean pack, otherwise append
      const existingByPart = new Map(queue.map((q) => [q.partition, q]));
      for (const item of added) {
        existingByPart.set(item.partition, item);
      }
      queue = Array.from(existingByPart.values());
      setNotice(
        'ok',
        `Loaded ${added.length} partition image${added.length > 1 ? 's' : ''} into the Fastboot queue.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to inspect image files.';
      pushLog('err', msg);
      setNotice('err', msg);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const connectRealWebUsb = async (): Promise<void> => {
    const liveDiag = diagnoseWebUsbEnvironment(captureWebUsbEnvSnapshot());
    if (!liveDiag.canAttemptUsb) {
      forceStandalonePrompt = liveDiag.needsStandaloneTab;
      pushLog('warn', `${liveDiag.headline}: ${liveDiag.detail}`);
      setNotice('warn', `${liveDiag.headline} — ${liveDiag.detail}`);
      render();
      scrollConsoleToBottom();
      return;
    }

    busyOp = true;
    busyLabel = 'Waiting for USB Fastboot device permission…';
    render();

    try {
      if (session) {
        await session.close();
        session = null;
        deviceInfo = null;
      }
      const transport = await WebUsbFastbootTransport.requestAndConnect();
      const nextSession = new FastbootSession(transport, (entry) => {
        logs = [...logs.slice(-140), entry];
      });
      const info = await nextSession.probeDeviceInfo();
      session = nextSession;
      deviceInfo = info;
      setNotice(
        info.unlocked ? 'ok' : 'warn',
        info.unlocked
          ? `Connected to ${info.product} (${info.serialno}) over WebUSB.`
          : `Connected to ${info.product}, but bootloader is LOCKED. Flashing is blocked until unlocked.`,
      );
    } catch (err) {
      const classified = classifyWebUsbError(err, envSnapshot.isEmbeddedIframe);
      if (classified.needsStandaloneTab) {
        forceStandalonePrompt = true;
      }
      pushLog('err', classified.message);
      setNotice(classified.needsStandaloneTab ? 'warn' : 'err', classified.message);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const connectSimulator = async (): Promise<void> => {
    busyOp = true;
    busyLabel = 'Initializing POCO F7 (onyx) Fastboot simulator…';
    render();

    try {
      if (session) {
        await session.close();
      }
      const transport = new SimulatedFastbootTransport({
        product: 'onyx',
        unlocked: true,
      });
      const nextSession = new FastbootSession(transport, (entry) => {
        logs = [...logs.slice(-140), entry];
      });
      const info = await nextSession.probeDeviceInfo();
      session = nextSession;
      deviceInfo = info;
      setNotice(
        'ok',
        'Dry-Run Simulator attached for POCO F7 (onyx). Every Wasm SIMD128 sparse pass, AVB0 patch, and Fastboot packet executes locally with zero hardware risk.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start simulator.';
      pushLog('err', msg);
      setNotice('err', msg);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const disconnectDevice = async (): Promise<void> => {
    if (!session) return;
    busyOp = true;
    busyLabel = 'Closing USB session…';
    render();
    try {
      await session.close();
    } finally {
      session = null;
      deviceInfo = null;
      progress = null;
      busyOp = false;
      busyLabel = '';
      setNotice('info', 'Fastboot session disconnected.');
      render();
      scrollConsoleToBottom();
    }
  };

  const runBenchmark = async (): Promise<void> => {
    if (benchmarkBusy) return;
    benchmarkBusy = true;
    render();

    // Yield one frame so the button label reflects the running benchmark
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

    try {
      const result = await runSimd128Benchmark(16);
      benchmark = result;
      pushLog(
        'simd',
        `16 MiB Wasm SIMD128 benchmark: SIMD128 ${result.simdThroughputGBs.toFixed(2)} GB/s (${result.simdMs} ms) vs Scalar ${result.scalarThroughputGBs.toFixed(2)} GB/s (${result.scalarMs} ms) — ${result.speedupFactor.toFixed(2)}x speedup (${result.uniformBlocksFound}/${result.blockCount} uniform 4 KiB blocks detected).`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Benchmark failed.';
      pushLog('err', msg);
    } finally {
      benchmarkBusy = false;
      render();
      scrollConsoleToBottom();
    }
  };

  const flashPartitionItems = async (items: readonly QueuedPartitionImage[]): Promise<void> => {
    if (!session || !deviceInfo) {
      setNotice('warn', 'Connect a Fastboot device or start the Dry-Run Simulator before flashing.');
      render();
      return;
    }
    if (items.length === 0) {
      setNotice('warn', 'Queue at least one partition image first.');
      render();
      return;
    }

    busyOp = true;
    busyLabel = `Flashing ${items.length} partition${items.length > 1 ? 's' : ''}…`;
    setNotice('info', `Starting Fastboot sequence for ${items.length} partition${items.length > 1 ? 's' : ''}…`);
    render();

    let succeeded = 0;
    try {
      for (const item of items) {
        item.status = 'flashing';
        item.statusNote = 'Encoding / Transferring…';
        render();

        const res = await session.downloadAndFlash(item.partition, item.bytes, {
          autoSparseSimd128: autoSparseSimd,
          disableVerity: patchVbmeta,
          disableVerification: patchVbmeta,
          expectedCodename: guardCodename ? 'onyx' : undefined,
          onProgress: (ev) => {
            progress = ev;
            updateProgressDom();
          },
        });

        item.status = 'flashed';
        item.statusNote = `Flashed ${formatBytesHuman(res.bytesTransferred)} (${res.chunksSent} chunk${res.chunksSent > 1 ? 's' : ''}${res.usedSparseSimd ? ', SIMD128 sparse' : ''})`;
        succeeded += 1;
        render();
        scrollConsoleToBottom();
      }

      if (wipeUserdataAfter && items.length > 1) {
        await session.erasePartition('userdata');
        await session.erasePartition('metadata');
      }

      setNotice(
        'ok',
        `Completed flashing ${succeeded} of ${items.length} partition${items.length > 1 ? 's' : ''} on ${deviceInfo.product}${wipeUserdataAfter && items.length > 1 ? ' + erased userdata/metadata' : ''}.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Flashing aborted due to Fastboot error.';
      for (const item of items) {
        if (item.status === 'flashing') {
          item.status = 'error';
          item.statusNote = msg;
        }
      }
      pushLog('err', msg);
      setNotice('err', msg);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const bootSingleImage = async (item: QueuedPartitionImage): Promise<void> => {
    if (!session || !deviceInfo) {
      setNotice('warn', 'Connect a Fastboot device or start the Dry-Run Simulator first.');
      render();
      return;
    }
    busyOp = true;
    busyLabel = `Booting ${item.filename} into RAM…`;
    render();
    try {
      await session.bootImage(item.bytes, (ev) => {
        progress = ev;
        updateProgressDom();
      });
      setNotice('ok', `Sent temporary RAM boot for ${item.filename}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'RAM boot failed.';
      pushLog('err', msg);
      setNotice('err', msg);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const switchActiveSlot = async (): Promise<void> => {
    if (!session || !deviceInfo) return;
    const nextSlot: 'a' | 'b' = deviceInfo.currentSlot.toLowerCase() === 'a' ? 'b' : 'a';
    busyOp = true;
    busyLabel = `Switching active slot to ${nextSlot.toUpperCase()}…`;
    render();
    try {
      await session.setActiveSlot(nextSlot);
      deviceInfo = session.info;
      setNotice('ok', `Active A/B slot changed to Slot ${nextSlot.toUpperCase()}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to switch slot.';
      setNotice('err', msg);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const sendReboot = async (target: 'system' | 'bootloader' | 'recovery' | 'fastboot'): Promise<void> => {
    if (!session) return;
    busyOp = true;
    busyLabel = `Rebooting target (${target})…`;
    render();
    try {
      await session.reboot(target);
      setNotice('ok', `Sent fastboot reboot command (${target}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reboot command failed.';
      setNotice('err', msg);
    } finally {
      busyOp = false;
      busyLabel = '';
      render();
      scrollConsoleToBottom();
    }
  };

  const updateProgressDom = (): void => {
    const wrap = root.querySelector('[data-fb-progress="1"]');
    if (!(wrap instanceof HTMLElement) || !progress) return;
    wrap.dataset.active = '1';
    const fill = wrap.querySelector('.yv-fb-progress-fill');
    const label = wrap.querySelector('.yv-fb-progress-label');
    const stat = wrap.querySelector('.yv-fb-progress-stat');
    if (fill instanceof HTMLElement) {
      fill.style.width = `${Math.max(2, Math.min(100, progress.percent))}%`;
    }
    const phaseText =
      progress.phase === 'simd-sparse'
        ? 'Wasm SIMD128 sparse pass'
        : progress.phase === 'transfer'
          ? 'USB bulk transfer'
          : progress.phase === 'flashing'
            ? 'Writing flash partition'
            : 'Complete';
    if (label instanceof HTMLElement) {
      label.textContent = `${progress.partition} · ${phaseText} (chunk ${progress.chunkIndex}/${progress.chunkTotal})`;
    }
    if (stat instanceof HTMLElement) {
      const speed = progress.throughputMBs > 0 ? `${progress.throughputMBs.toFixed(1)} MB/s · ` : '';
      stat.textContent = `${speed}${progress.percent}%`;
    }
  };

  const render = (): void => {
    const info = deviceInfo;
    const isConnected = Boolean(session && info);

    const targetValue = info
      ? `${info.product} (${info.isUserspace ? 'fastbootd' : 'bootloader'})${info.simulated ? ' · Sim' : ''}`
      : 'Disconnected';
    const slotValue = info
      ? `${info.unlocked ? 'Unlocked' : 'Locked'} · Slot ${info.currentSlot.toUpperCase()}`
      : 'Awaiting USB';
    const engineValue = simdCaps.simd128Supported ? 'SIMD128 (v128)' : 'Scalar JS';
    const maxDlValue = info
      ? `${Math.round(info.maxDownloadSize / (1024 * 1024))} MiB`
      : '256 MiB max';

    const benchmarkReadoutHtml = benchmark
      ? `<div class="yv-fb-bench-metrics notranslate" translate="no">
  <span><strong>SIMD128:</strong> ${benchmark.simdThroughputGBs.toFixed(2)} GB/s (${benchmark.simdMs} ms)</span>
  <span class="yv-sep" aria-hidden="true">·</span>
  <span><strong>Scalar JS:</strong> ${benchmark.scalarThroughputGBs.toFixed(2)} GB/s (${benchmark.scalarMs} ms)</span>
  <span class="yv-sep" aria-hidden="true">·</span>
  <span class="yv-fb-speedup">${benchmark.speedupFactor.toFixed(2)}× faster</span>
  <span class="yv-fb-bench-blocks">(${benchmark.uniformBlocksFound}/${benchmark.blockCount} uniform 4 KiB blocks)</span>
</div>`
      : `<div class="yv-fb-bench-metrics">16-byte parallel <code>i32x4.splat</code> + <code>v128.load</code> + <code>v128.xor</code> kernel accelerates Android Sparse <code>DONT_CARE</code> zero-block skipping in browser memory.</div>`;

    const queueRowsHtml =
      queue.length === 0
        ? `<div class="yv-portal-empty">No partition images queued yet. Drop <code>.img</code> files above or click <strong>Load Synthetic Clean-Flash Pack (POCO F7)</strong> to test end-to-end.</div>`
        : queue
            .map((item) => {
              const partOpts = KNOWN_FASTBOOT_PARTITIONS.map(
                (p) =>
                  `<option value="${escapeHtml(p)}"${item.partition === p ? ' selected' : ''}>${escapeHtml(p)}</option>`,
              ).join('');
              const canRamBoot =
                item.partition === 'boot' ||
                item.partition === 'init_boot' ||
                item.partition === 'recovery';

              return `<article class="yv-fb-q-row" data-status="${escapeHtml(item.status)}">
  <div class="yv-fb-q-top">
    <div class="yv-fb-q-ident">
      <span class="yv-mono-strong notranslate" translate="no">${escapeHtml(item.filename)}</span>
      <span class="yv-sep" aria-hidden="true">·</span>
      <span class="yv-fb-q-format">${escapeHtml(item.inspection.formatLabel)} (${escapeHtml(item.inspection.headerDetail)})</span>
      <span class="yv-sep" aria-hidden="true">·</span>
      <span class="yv-fb-q-size notranslate" translate="no">${escapeHtml(formatBytesHuman(item.bytes.byteLength))}${
        item.inspection.savingsPercent > 0 ? ` (-${item.inspection.savingsPercent}% SIMD128)` : ''
      }</span>
    </div>
    <span class="yv-fb-row-status yv-fb-row-status-${escapeHtml(item.status)}">${
      item.status === 'flashed'
        ? 'Flashed'
        : item.status === 'flashing'
          ? 'Flashing…'
          : item.status === 'error'
            ? 'Failed'
            : 'Queued'
    }</span>
  </div>
  <div class="yv-fb-q-bottom">
    <div class="yv-fb-q-controls">
      <label class="yv-fb-part-label">
        <span>Target</span>
        <select class="yv-fb-part-select notranslate" translate="no" data-fb-part="${escapeHtml(item.id)}" aria-label="Target partition for ${escapeHtml(item.filename)}" ${busyOp ? 'disabled' : ''}>
          ${partOpts}
        </select>
      </label>
      <span class="yv-table-sub notranslate" translate="no">SHA-256 ${escapeHtml(item.sha256Prefix)}… · XOR ${escapeHtml(item.inspection.xorFoldHex)}${
        item.status === 'flashed' || item.status === 'error' ? ` · ${escapeHtml(item.statusNote)}` : ''
      }</span>
    </div>
    <div class="yv-fb-q-actions">
      <button type="button" class="yv-inline-action-btn" data-fb-flash-one="${escapeHtml(item.id)}" ${busyOp || !isConnected ? 'disabled' : ''}>Flash</button>
      ${
        canRamBoot
          ? `<span class="yv-sep" aria-hidden="true">·</span>
      <button type="button" class="yv-inline-action-btn" data-fb-boot-one="${escapeHtml(item.id)}" ${busyOp || !isConnected ? 'disabled' : ''}>Boot RAM</button>`
          : ''
      }
      <span class="yv-sep" aria-hidden="true">·</span>
      <button type="button" class="yv-inline-action-btn" data-fb-export-one="${escapeHtml(item.id)}" ${busyOp ? 'disabled' : ''}>Export SIMD .img</button>
      <span class="yv-sep" aria-hidden="true">·</span>
      <button type="button" class="yv-inline-action-btn" data-fb-remove="${escapeHtml(item.id)}" ${busyOp ? 'disabled' : ''}>Remove</button>
    </div>
  </div>
</article>`;
            })
            .join('');

    const consoleLinesHtml = logs
      .map(
        (entry) =>
          `<div class="yv-fb-log-line yv-fb-log-${escapeHtml(entry.level)}"><span class="yv-fb-log-ts">${escapeHtml(entry.timestamp)}</span><span class="yv-fb-log-lvl">${escapeHtml(entry.level.toUpperCase())}</span><span class="yv-fb-log-msg">${escapeHtml(entry.message)}</span></div>`,
      )
      .join('');

    const progressVisible = progress !== null;
    const progressPct = progress ? Math.max(2, Math.min(100, progress.percent)) : 0;
    const progressLabel = progress
      ? `${progress.partition} · ${
          progress.phase === 'simd-sparse'
            ? 'Wasm SIMD128 sparse pass'
            : progress.phase === 'transfer'
              ? 'USB bulk transfer'
              : progress.phase === 'flashing'
                ? 'Writing flash partition'
                : 'Complete'
        } (chunk ${progress.chunkIndex}/${progress.chunkTotal})`
      : 'Idle';
    const progressStat = progress
      ? `${progress.throughputMBs > 0 ? `${progress.throughputMBs.toFixed(1)} MB/s · ` : ''}${progress.percent}%`
      : '0%';

    root.innerHTML = `<div class="yv-portal-root">
  <div class="yv-spec-strip" aria-label="WebUSB Fastboot hardware and Wasm engine summary">
    <div class="yv-spec-cell">
      <div class="yv-spec-label">USB Target</div>
      <div class="yv-spec-value notranslate" translate="no">${escapeHtml(targetValue)}</div>
    </div>
    <div class="yv-spec-cell">
      <div class="yv-spec-label">Bootloader &amp; Slot</div>
      <div class="yv-spec-value notranslate" translate="no">${escapeHtml(slotValue)}</div>
    </div>
    <div class="yv-spec-cell">
      <div class="yv-spec-label">Wasm Engine</div>
      <div class="yv-spec-value notranslate" translate="no">${escapeHtml(engineValue)}</div>
    </div>
    <div class="yv-spec-cell">
      <div class="yv-spec-label">Max Download</div>
      <div class="yv-spec-value notranslate" translate="no">${escapeHtml(maxDlValue)}</div>
    </div>
  </div>

  <section class="yv-inspector-panel" aria-label="USB device connection and bootloader controls">
    <div class="yv-inspector-head">
      <div>
        <div class="yv-inspector-kicker">W3C WebUSB Fastboot v1 · 0xFF / 0x42 / 0x03</div>
        <h3 class="yv-inspector-title">${
          info
            ? `${escapeHtml(info.product)} · ${escapeHtml(info.usbProductName)} (${escapeHtml(info.serialno)})`
            : 'Connect Android Bootloader or Launch Dry-Run Simulator'
        }</h3>
      </div>
      <div class="yv-inspector-actions">
        ${
          forceStandalonePrompt
            ? `<a class="yv-btn-primary" href="${escapeHtml(standaloneUrl)}" target="_blank" rel="noopener noreferrer" data-fb-open-standalone="1">Open Standalone Tab (Enable WebUSB) ↗</a>
        <button type="button" class="yv-btn-secondary" data-fb-connect-sim="1" ${busyOp ? 'disabled' : ''}>Dry-Run Simulator (POCO F7)</button>`
            : usbDiag.status === 'unsupported-browser'
              ? `<button type="button" class="yv-btn-primary" data-fb-connect-sim="1" ${busyOp ? 'disabled' : ''}>Launch Dry-Run Simulator (POCO F7)</button>
        <button type="button" class="yv-btn-secondary" data-fb-copy-url="1" ${busyOp ? 'disabled' : ''}>Copy URL for Chrome/Edge</button>`
              : `<button type="button" class="yv-btn-primary" data-fb-connect-usb="1" ${busyOp ? 'disabled' : ''}>${
                  isConnected && !info?.simulated ? 'Reconnect USB Device' : 'Connect Fastboot Device'
                }</button>
        <button type="button" class="yv-btn-secondary" data-fb-connect-sim="1" ${busyOp ? 'disabled' : ''}>Dry-Run Simulator (POCO F7)</button>`
        }
        ${
          isConnected
            ? `<button type="button" class="yv-btn-secondary" data-fb-disconnect="1" ${busyOp ? 'disabled' : ''}>Disconnect</button>`
            : ''
        }
      </div>
    </div>

    ${
      isConnected
        ? `<div class="yv-fb-device-bar" role="group" aria-label="Bootloader device actions">
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-switch-slot="1" ${busyOp ? 'disabled' : ''}>Switch Slot (${info?.currentSlot.toUpperCase() === 'A' ? 'A → B' : 'B → A'})</button>
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-reboot="recovery" ${busyOp ? 'disabled' : ''}>Reboot Recovery</button>
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-reboot="bootloader" ${busyOp ? 'disabled' : ''}>Reboot Bootloader</button>
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-reboot="fastboot" ${busyOp ? 'disabled' : ''}>Reboot fastbootd</button>
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-reboot="system" ${busyOp ? 'disabled' : ''}>Reboot System</button>
    </div>`
        : ''
    }

    ${
      noticeText
        ? `<div class="yv-fb-notice yv-fb-notice-${escapeHtml(noticeTone)}" role="status">${escapeHtml(noticeText)}</div>`
        : ''
    }
  </section>

  <section class="yv-fb-simd-bar" aria-label="WebAssembly SIMD128 acceleration benchmark">
    <div class="yv-fb-simd-head">
      <div>
        <div class="yv-inspector-kicker">WebAssembly SIMD128 Acceleration Kernel</div>
        ${benchmarkReadoutHtml}
      </div>
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-run-bench="1" ${benchmarkBusy || busyOp ? 'disabled' : ''}>${
        benchmarkBusy ? 'Running 16 MiB benchmark…' : 'Run SIMD128 Benchmark (16 MiB)'
      }</button>
    </div>
  </section>

  <div data-sf-dumper-slot="1"></div>

  <section class="yv-verifier-panel" aria-label="Partition image queue and SIMD128 sparse flasher">
    <div class="yv-verifier-head">
      <div>
        <div class="yv-inspector-kicker">Partition Image Queue &amp; Binary Header Inspector</div>
        <h3 class="yv-inspector-title">Drop Fastboot Images (boot, init_boot, vendor_boot, dtbo, vbmeta, super)</h3>
      </div>
      <div class="yv-inspector-actions">
        <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-load-pack="1" ${busyOp ? 'disabled' : ''}>Load Synthetic Clean-Flash Pack (POCO F7)</button>
        ${
          queue.length > 0
            ? `<button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-copy-cli="1" ${busyOp ? 'disabled' : ''}>Copy CLI Script</button>
        <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-dl-sh="1" ${busyOp ? 'disabled' : ''}>Download .sh</button>
        <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-dl-bat="1" ${busyOp ? 'disabled' : ''}>Download .bat</button>
        <button type="button" class="yv-btn-secondary yv-btn-compact" data-fb-clear-queue="1" ${busyOp ? 'disabled' : ''}>Clear Queue</button>`
            : ''
        }
      </div>
    </div>

    <div class="yv-fb-dropzone" data-fb-dropzone="1">
      <div class="yv-fb-dropzone-text">
        <strong>Drop local <code>.img</code> or <code>.bin</code> files here</strong>
        <span>Auto-maps partition names, verifies binary magic headers (<code>ANDROID!</code>, <code>VNDRBOOT</code>, <code>AVB0</code>, <code>DTBO</code>), and scans 4 KiB blocks via Wasm SIMD128.</span>
      </div>
      <label class="yv-btn-secondary yv-file-label">
        <span>Choose .img Files</span>
        <input type="file" class="yv-sr-only" data-fb-file-input="1" multiple accept=".img,.bin,.raw" ${busyOp ? 'disabled' : ''} />
      </label>
    </div>

    <div class="yv-fb-queue-list" role="list" aria-label="Queued Fastboot partition images">${queueRowsHtml}</div>

    <div class="yv-fb-safety-grid" role="group" aria-label="Fastboot safety and sparse optimization options">
      <label class="yv-fb-check">
        <input type="checkbox" data-fb-opt="guardCodename" ${guardCodename ? 'checked' : ''} ${busyOp ? 'disabled' : ''} />
        <span>Verify device codename matches <code>onyx</code></span>
      </label>
      <label class="yv-fb-check">
        <input type="checkbox" data-fb-opt="autoSparseSimd" ${autoSparseSimd ? 'checked' : ''} ${busyOp ? 'disabled' : ''} />
        <span>Auto-sparse images via Wasm SIMD128 (<code>0xED26FF3A</code>)</span>
      </label>
      <label class="yv-fb-check">
        <input type="checkbox" data-fb-opt="patchVbmeta" ${patchVbmeta ? 'checked' : ''} ${busyOp ? 'disabled' : ''} />
        <span>Patch <code>vbmeta</code> flags (<code>--disable-verity --disable-verification</code>)</span>
      </label>
      <label class="yv-fb-check">
        <input type="checkbox" data-fb-opt="wipeUserdataAfter" ${wipeUserdataAfter ? 'checked' : ''} ${busyOp ? 'disabled' : ''} />
        <span>Erase <code>userdata</code> &amp; <code>metadata</code> after multi-partition flash (clean install)</span>
      </label>
    </div>

    <div class="yv-fb-exec-bar">
      <div class="yv-fb-progress-wrap" data-fb-progress="1" data-active="${progressVisible ? '1' : '0'}">
        <div class="yv-fb-progress-meta">
          <span class="yv-fb-progress-label notranslate" translate="no">${escapeHtml(busyOp && busyLabel ? busyLabel : progressLabel)}</span>
          <span class="yv-fb-progress-stat notranslate" translate="no">${escapeHtml(progressStat)}</span>
        </div>
        <div class="yv-fb-progress-track">
          <div class="yv-fb-progress-fill" style="width:${progressPct}%"></div>
        </div>
      </div>

      <button type="button" class="yv-btn-primary" data-fb-flash-all="1" ${
        busyOp || !isConnected || queue.length === 0 ? 'disabled' : ''
      }>${
        busyOp ? 'Flashing in progress…' : `Flash All Queued (${queue.length})`
      }</button>
    </div>
  </section>

  <section class="yv-fb-console-panel" aria-label="Live Fastboot USB protocol console">
    <div class="yv-fb-console-head">
      <span class="yv-code-label notranslate" translate="no">Fastboot Protocol Terminal</span>
      <div class="yv-inspector-actions">
        <button type="button" class="yv-copy-btn" data-fb-copy-log="1">Copy Log</button>
        <button type="button" class="yv-copy-btn" data-fb-clear-log="1">Clear</button>
      </div>
    </div>
    <div class="yv-fb-console-body notranslate" translate="no" data-fb-console="1" role="log" aria-live="polite">${consoleLinesHtml}</div>
  </section>
</div>`;

    const dumperSlot = root.querySelector('[data-sf-dumper-slot="1"]');
    if (dumperSlot instanceof HTMLElement) {
      dumperSlot.replaceWith(remoteDumperHost);
    }

    // Bind file picker and drag-and-drop listeners
    const fileInput = root.querySelector('[data-fb-file-input="1"]');
    if (fileInput instanceof HTMLInputElement) {
      fileInput.addEventListener('change', async () => {
        const files = fileInput.files ? Array.from(fileInput.files) : [];
        if (files.length === 0) return;
        const buffers: { filename: string; bytes: Uint8Array }[] = [];
        for (const f of files) {
          const ab = await f.arrayBuffer();
          buffers.push({ filename: f.name, bytes: new Uint8Array(ab) });
        }
        await ingestImageBuffers(buffers);
      });
    }

    const dropzone = root.querySelector('[data-fb-dropzone="1"]');
    if (dropzone instanceof HTMLElement) {
      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.dataset.dragOver = '1';
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.dataset.dragOver = '0';
      });
      dropzone.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropzone.dataset.dragOver = '0';
        const dtFiles = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
        if (dtFiles.length === 0) return;
        const buffers: { filename: string; bytes: Uint8Array }[] = [];
        for (const f of dtFiles) {
          const ab = await f.arrayBuffer();
          buffers.push({ filename: f.name, bytes: new Uint8Array(ab) });
        }
        await ingestImageBuffers(buffers);
      });
    }

    root.querySelectorAll<HTMLSelectElement>('[data-fb-part]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const id = sel.dataset.fbPart;
        const item = queue.find((q) => q.id === id);
        if (item) {
          item.partition = sel.value;
          render();
        }
      });
    });

    root.querySelectorAll<HTMLInputElement>('[data-fb-opt]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const key = chk.dataset.fbOpt;
        if (key === 'guardCodename') guardCodename = chk.checked;
        if (key === 'autoSparseSimd') autoSparseSimd = chk.checked;
        if (key === 'patchVbmeta') patchVbmeta = chk.checked;
        if (key === 'wipeUserdataAfter') wipeUserdataAfter = chk.checked;
      });
    });
  };

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    if (target.closest('[data-fb-connect-usb="1"]')) {
      void connectRealWebUsb();
      return;
    }

    if (target.closest('[data-fb-connect-sim="1"]')) {
      void connectSimulator();
      return;
    }

    if (target.closest('[data-fb-disconnect="1"]')) {
      void disconnectDevice();
      return;
    }

    if (target.closest('[data-fb-run-bench="1"]')) {
      void runBenchmark();
      return;
    }

    if (target.closest('[data-fb-load-pack="1"]')) {
      const pack = buildSyntheticPocoF7Pack();
      void ingestImageBuffers(pack);
      return;
    }

    const copyUrlBtn = target.closest('[data-fb-copy-url="1"]');
    if (copyUrlBtn instanceof HTMLButtonElement) {
      copyWithFeedback(copyUrlBtn, standaloneUrl, 'Copy URL for Chrome/Edge');
      pushLog('info', `Copied flasher URL (${standaloneUrl}) for Chrome/Edge/Brave.`);
      return;
    }

    const copyCliBtn = target.closest('[data-fb-copy-cli="1"]');
    if (copyCliBtn instanceof HTMLButtonElement) {
      const script = buildCliFastbootScript(
        queue.map((q) => ({ partition: q.partition, filename: q.filename })),
        { patchVbmeta, wipeUserdata: wipeUserdataAfter },
      );
      copyWithFeedback(copyCliBtn, script, 'Copy CLI Script');
      pushLog('info', `Copied ${queue.length}-partition Fastboot CLI script to clipboard.`);
      return;
    }

    if (target.closest('[data-fb-dl-sh="1"]')) {
      const sh = buildPosixFastbootShScript(
        queue.map((q) => ({ partition: q.partition, filename: q.filename })),
        {
          patchVbmeta,
          wipeUserdata: wipeUserdataAfter,
          expectedCodename: guardCodename ? 'onyx' : undefined,
        },
      );
      triggerBlobDownload('flash_yasvara_onyx.sh', sh, 'text/x-shellscript');
      pushLog('ok', `Downloaded flash_yasvara_onyx.sh (${queue.length} partitions).`);
      render();
      scrollConsoleToBottom();
      return;
    }

    if (target.closest('[data-fb-dl-bat="1"]')) {
      const bat = buildWindowsFastbootBatScript(
        queue.map((q) => ({ partition: q.partition, filename: q.filename })),
        { patchVbmeta, wipeUserdata: wipeUserdataAfter },
      );
      triggerBlobDownload('flash_yasvara_onyx.bat', bat, 'application/x-bat');
      pushLog('ok', `Downloaded flash_yasvara_onyx.bat (${queue.length} partitions).`);
      render();
      scrollConsoleToBottom();
      return;
    }

    const exportOneBtn = target.closest('[data-fb-export-one]');
    if (exportOneBtn instanceof HTMLButtonElement) {
      const id = exportOneBtn.dataset.fbExportOne;
      const item = queue.find((q) => q.id === id);
      if (item) {
        void (async () => {
          let outBytes = item.bytes;
          let suffix = 'optimized';
          if (
            (item.partition === 'vbmeta' ||
              item.partition === 'vbmeta_system' ||
              item.partition === 'vbmeta_vendor') &&
            patchVbmeta
          ) {
            const patched = patchVbmetaFlags(outBytes, {
              disableVerity: true,
              disableVerification: true,
            });
            if (patched.patched) {
              outBytes = patched.bytes;
              suffix = 'patched-avb0';
              pushLog('info', `Patched AVB0 flags -> 0x${patched.flags.toString(16)} for ${item.filename}.`);
            }
          } else if (autoSparseSimd && !item.inspection.isSparseAlready && outBytes.byteLength >= 4096) {
            const encoded = await encodeSparseChunksSimd128(outBytes, 256 * 1024 * 1024);
            if (encoded.chunks.length === 1 && encoded.sparseTotalBytes < outBytes.byteLength) {
              outBytes = encoded.chunks[0];
              suffix = 'sparse-simd128';
              pushLog(
                'simd',
                `Exported ${item.filename} as SIMD128 Android Sparse (${formatBytesHuman(item.bytes.byteLength)} -> ${formatBytesHuman(outBytes.byteLength)}, ${encoded.skippedZeroBlocks} zero blocks skipped).`,
              );
            }
          }
          const outName = item.filename.replace(/(\.[^.]+)?$/, `.${suffix}.img`);
          triggerBlobDownload(outName, outBytes.slice().buffer, 'application/octet-stream');
          setNotice('ok', `Saved ${outName} (${formatBytesHuman(outBytes.byteLength)}).`);
          render();
          scrollConsoleToBottom();
        })();
      }
      return;
    }

    if (target.closest('[data-fb-clear-queue="1"]')) {
      queue = [];
      progress = null;
      setNotice('info', 'Cleared queued partition images.');
      render();
      return;
    }

    if (target.closest('[data-fb-flash-all="1"]')) {
      void flashPartitionItems(queue);
      return;
    }

    if (target.closest('[data-fb-switch-slot="1"]')) {
      void switchActiveSlot();
      return;
    }

    const rebootBtn = target.closest('[data-fb-reboot]');
    if (rebootBtn instanceof HTMLButtonElement) {
      const mode = rebootBtn.dataset.fbReboot as 'system' | 'bootloader' | 'recovery' | 'fastboot' | undefined;
      if (mode) void sendReboot(mode);
      return;
    }

    const flashOneBtn = target.closest('[data-fb-flash-one]');
    if (flashOneBtn instanceof HTMLButtonElement) {
      const id = flashOneBtn.dataset.fbFlashOne;
      const item = queue.find((q) => q.id === id);
      if (item) void flashPartitionItems([item]);
      return;
    }

    const bootOneBtn = target.closest('[data-fb-boot-one]');
    if (bootOneBtn instanceof HTMLButtonElement) {
      const id = bootOneBtn.dataset.fbBootOne;
      const item = queue.find((q) => q.id === id);
      if (item) void bootSingleImage(item);
      return;
    }

    const removeBtn = target.closest('[data-fb-remove]');
    if (removeBtn instanceof HTMLButtonElement) {
      const id = removeBtn.dataset.fbRemove;
      queue = queue.filter((q) => q.id !== id);
      render();
      return;
    }

    const copyLogBtn = target.closest('[data-fb-copy-log="1"]');
    if (copyLogBtn instanceof HTMLButtonElement) {
      const dump = logs.map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] ${l.message}`).join('\n');
      copyWithFeedback(copyLogBtn, dump, 'Copy Log');
      return;
    }

    if (target.closest('[data-fb-clear-log="1"]')) {
      logs = [
        {
          timestamp: new Date().toTimeString().slice(0, 8),
          level: 'info',
          message: 'Console cleared.',
        },
      ];
      render();
    }
  });

  const remoteDumperHost = document.createElement('div');
  mountRemotePayloadDumper(remoteDumperHost, {
    onCopyText: options.onCopyText,
    onQueueImages: async (entries) => {
      await ingestImageBuffers(entries);
    },
    onLog: (level, message) => {
      pushLog(level, message);
      syncConsoleDom();
    },
  });

  render();
}
