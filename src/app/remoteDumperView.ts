import workerSourceRaw from '../../workers/sf-range-proxy/worker.js?raw';
import { escapeHtml } from '../data/docsEngine';
import {
  ByteRangeReader,
  DEFAULT_CANARY_SF_PATH,
  DEFAULT_SF_PROXY_URL,
  DEV_SF_PROXY_PATH,
  DumpedPartitionResult,
  dumpPartitionFromReader,
  DumpProgressEvent,
  fetchSourceForgeBestRelease,
  inspectPayloadFromReader,
  LocalBlobRangeReader,
  PARTITION_DUMP_PRESETS,
  PayloadPartitionInfo,
  RemotePayloadInspection,
  resolveDefaultSfProxyBaseUrl,
  sanitizeProxyBaseUrl,
  sanitizeSourceForgePath,
  SourceForgeProxyRangeReader,
} from '../engine/remotePayloadDumper';

export interface RemoteDumperMountOptions {
  readonly initialSfPath?: string;
  readonly onCopyText: (text: string) => void;
  readonly onQueueImages?: (
    entries: readonly { readonly filename: string; readonly bytes: Uint8Array }[],
  ) => Promise<void>;
  readonly onLog?: (level: 'info' | 'ok' | 'warn' | 'err' | 'simd', message: string) => void;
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

function triggerImgDownload(filename: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface RemoteDumperController {
  setSourceForgePath(sfPath: string): void;
}

export function mountRemotePayloadDumper(
  root: HTMLElement,
  options: RemoteDumperMountOptions,
): RemoteDumperController {
  const envProxy =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_SF_PROXY_URL as string | undefined)
      : undefined;

  let sfPathInput = options.initialSfPath ?? DEFAULT_CANARY_SF_PATH;
  let proxyUrlInput = resolveDefaultSfProxyBaseUrl(envProxy);
  let activeReader: ByteRangeReader | null = null;
  let inspection: RemotePayloadInspection | null = null;
  const queryDumpParts = (() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('dump');
    if (!raw) return null;
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-z0-9_]+$/i.test(s));
    return list.length > 0 ? list : null;
  })();
  let selectedNames = new Set<string>(queryDumpParts ?? ['init_boot', 'boot']);
  let showScope: 'boot' | 'all' = 'boot';
  let filterQuery = '';
  let busy = false;
  let busyLabel = '';
  let progress: DumpProgressEvent | null = null;
  let noticeTone: 'info' | 'ok' | 'warn' | 'err' = 'info';
  let noticeText = '';
  let lastDumped: readonly DumpedPartitionResult[] = [];
  let workerGuideOpen = false;

  const setNotice = (tone: 'info' | 'ok' | 'warn' | 'err', text: string): void => {
    noticeTone = tone;
    noticeText = text;
  };

  const getFilteredPartitions = (): readonly PayloadPartitionInfo[] => {
    if (!inspection) return [];
    const q = filterQuery.trim().toLowerCase();
    return inspection.partitions.filter((p) => {
      if (showScope === 'boot' && !p.isBootGroup && !q) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.filename.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  };

  const getSelectedPartitions = (): readonly PayloadPartitionInfo[] => {
    if (!inspection) return [];
    return inspection.partitions.filter((p) => selectedNames.has(p.name) && p.supportedInBrowser);
  };

  const updateProgressBarDom = (): void => {
    const wrap = root.querySelector('[data-sf-progress="1"]');
    if (!(wrap instanceof HTMLElement) || !progress) return;
    wrap.dataset.active = '1';
    const fill = wrap.querySelector('.yv-fb-progress-fill');
    const label = wrap.querySelector('.yv-fb-progress-label');
    const stat = wrap.querySelector('.yv-fb-progress-stat');
    if (fill instanceof HTMLElement) {
      fill.style.width = `${Math.max(2, Math.min(100, progress.percent))}%`;
    }
    const phaseText =
      progress.phase === 'downloading'
        ? 'HTTP Range fetch'
        : progress.phase === 'decompressing'
          ? 'ZSTD decompressing'
          : progress.phase === 'verifying'
            ? 'Web Crypto SHA-256 verify'
            : 'Verified';
    if (label instanceof HTMLElement) {
      label.textContent = `${progress.partition}.img · ${phaseText}`;
    }
    if (stat instanceof HTMLElement) {
      stat.textContent = `${formatBytesHuman(progress.downloadedBytes)} / ${formatBytesHuman(progress.totalDownloadBytes)} · ${progress.percent}%`;
    }
  };

  const inspectWithReader = async (reader: ByteRangeReader, sourceDesc: string): Promise<void> => {
    busy = true;
    busyLabel = `Reading ZIP64 EOCD & CrAU v2 manifest from ${sourceDesc}…`;
    progress = null;
    setNotice('info', `Inspecting ${sourceDesc} via HTTP Range (only ~51 KiB manifest fetched)…`);
    render();

    try {
      const result = await inspectPayloadFromReader(reader);
      activeReader = reader;
      inspection = result;

      const availableNames = new Set(result.partitions.filter((p) => p.supportedInBrowser).map((p) => p.name));
      const nextSelected = new Set<string>();
      for (const name of selectedNames) {
        if (availableNames.has(name)) nextSelected.add(name);
      }
      if (nextSelected.size === 0) {
        for (const fallback of ['init_boot', 'boot']) {
          if (availableNames.has(fallback)) nextSelected.add(fallback);
        }
      }
      selectedNames = nextSelected;

      const msg = `Indexed ${result.partitions.length} partitions from ${result.sourceLabel} (${formatBytesHuman(result.zipSizeBytes)} archive) using only ${formatBytesHuman(result.manifestBytesFetched)} transferred.`;
      setNotice('ok', msg);
      options.onLog?.('ok', `[SF Range Dump] ${msg}`);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to inspect remote ROM payload.';
      const isProxyUnreachable =
        /failed to fetch|networkerror|load failed|cors|502|503|404/i.test(rawMsg) &&
        proxyUrlInput.includes('workers.dev');
      if (isProxyUnreachable) {
        workerGuideOpen = true;
        setNotice(
          'warn',
          `${rawMsg} — Deploy workers/sf-range-proxy/worker.js to ${DEFAULT_SF_PROXY_URL} (expand Proxy Setup below and click Copy Worker Code).`,
        );
      } else {
        setNotice('err', rawMsg);
      }
      options.onLog?.('err', `[SF Range Dump] ${rawMsg}`);
    } finally {
      busy = false;
      busyLabel = '';
      render();
    }
  };

  const inspectSourceForge = async (): Promise<void> => {
    try {
      const cleanPath = sanitizeSourceForgePath(sfPathInput);
      const cleanProxy = sanitizeProxyBaseUrl(proxyUrlInput);
      sfPathInput = cleanPath;
      proxyUrlInput = cleanProxy;
      const reader = new SourceForgeProxyRangeReader(cleanProxy, cleanPath);
      await inspectWithReader(reader, cleanPath.split('/').pop() || cleanPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid SourceForge path or proxy URL.';
      setNotice('err', msg);
      render();
    }
  };

  const checkLatestSourceForge = async (): Promise<void> => {
    busy = true;
    busyLabel = 'Querying SourceForge latest release metadata…';
    render();
    try {
      const cleanProxy = sanitizeProxyBaseUrl(proxyUrlInput);
      proxyUrlInput = cleanProxy;
      const latest = await fetchSourceForgeBestRelease(cleanProxy);
      sfPathInput = latest.sfPath;
      setNotice(
        'ok',
        `Latest SourceForge build detected: ${latest.filename}${latest.publishedAt ? ` (${latest.publishedAt})` : ''}. Click Inspect Partitions to load its manifest.`,
      );
      options.onLog?.('info', `[SF Range Dump] Latest SourceForge release: ${latest.sfPath}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not fetch SourceForge metadata.';
      setNotice('warn', msg);
    } finally {
      busy = false;
      busyLabel = '';
      render();
    }
  };

  const inspectLocalFile = async (file: File): Promise<void> => {
    const reader = new LocalBlobRangeReader(file, file.name);
    await inspectWithReader(reader, `${file.name} (local file)`);
  };

  const extractPartitions = async (
    targets: readonly PayloadPartitionInfo[],
    mode: 'download' | 'queue',
  ): Promise<void> => {
    if (!activeReader || !inspection || targets.length === 0) return;

    const totalRaw = targets.reduce((sum, p) => sum + p.outputSizeBytes, 0);
    if (totalRaw > 768 * 1024 * 1024) {
      setNotice(
        'warn',
        `Selected partitions expand to ${formatBytesHuman(totalRaw)} in browser RAM. Dump boot/vendor_boot/recovery/dtbo/init_boot here, or dump huge super partitions one at a time.`,
      );
      render();
      return;
    }

    busy = true;
    busyLabel = `Extracting ${targets.length} partition${targets.length > 1 ? 's' : ''} via HTTP Range…`;
    lastDumped = [];
    render();

    const results: DumpedPartitionResult[] = [];
    try {
      for (const part of targets) {
        const res = await dumpPartitionFromReader(activeReader, inspection, part, (ev) => {
          progress = ev;
          updateProgressBarDom();
        });
        results.push(res);
        options.onLog?.(
          'ok',
          `[SF Range Dump] Extracted ${res.filename}: ${formatBytesHuman(res.downloadedBytes)} fetched -> ${formatBytesHuman(res.outputBytes)} raw, SHA-256 ${res.sha256Hex.slice(0, 14)}… verified (${res.elapsedMs} ms)`,
        );
        if (mode === 'download') {
          triggerImgDownload(res.filename, res.bytes);
        }
      }

      lastDumped = results;
      const totalDl = results.reduce((acc, r) => acc + r.downloadedBytes, 0);
      const totalOut = results.reduce((acc, r) => acc + r.outputBytes, 0);
      const savedPct =
        inspection.zipSizeBytes > 0
          ? Math.max(0, (1 - totalDl / inspection.zipSizeBytes) * 100).toFixed(2)
          : '0';

      if (mode === 'queue' && options.onQueueImages) {
        await options.onQueueImages(
          results.map((r) => ({ filename: r.filename, bytes: r.bytes })),
        );
        setNotice(
          'ok',
          `Dumped & queued ${results.length} verified image${results.length > 1 ? 's' : ''} (${formatBytesHuman(totalDl)} fetched -> ${formatBytesHuman(totalOut)} raw, ${savedPct}% bandwidth saved vs full ZIP). Ready to flash below.`,
        );
      } else {
        setNotice(
          'ok',
          `Downloaded ${results.length} SHA-256 verified image${results.length > 1 ? 's' : ''} (${formatBytesHuman(totalDl)} fetched -> ${formatBytesHuman(totalOut)} raw, ${savedPct}% bandwidth saved vs full ZIP).`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Partition extraction failed.';
      setNotice('err', msg);
      options.onLog?.('err', `[SF Range Dump] ${msg}`);
    } finally {
      busy = false;
      busyLabel = '';
      render();
    }
  };

  const render = (): void => {
    const selectedParts = getSelectedPartitions();
    const selectedDownloadBytes = selectedParts.reduce((s, p) => s + p.compressedBlobBytes, 0);
    const selectedOutputBytes = selectedParts.reduce((s, p) => s + p.outputSizeBytes, 0);
    const visibleParts = getFilteredPartitions();
    const bootCount = inspection ? inspection.partitions.filter((p) => p.isBootGroup).length : 0;
    const allCount = inspection ? inspection.partitions.length : 0;
    const savedPct =
      inspection && inspection.zipSizeBytes > 0 && selectedDownloadBytes > 0
        ? ((1 - selectedDownloadBytes / inspection.zipSizeBytes) * 100).toFixed(2)
        : null;

    const presetsHtml = PARTITION_DUMP_PRESETS.map((pr) => {
      const available = pr.partitions.filter((n) =>
        inspection?.partitions.some((p) => p.name === n && p.supportedInBrowser),
      );
      const isPresetActive =
        available.length > 0 &&
        selectedNames.size === available.length &&
        available.every((n) => selectedNames.has(n));
      return `<button type="button" class="yv-seg-btn" data-sf-preset="${escapeHtml(pr.id)}" aria-pressed="${isPresetActive ? 'true' : 'false'}" title="${escapeHtml(pr.description)}" ${busy ? 'disabled' : ''}>${escapeHtml(pr.label)}</button>`;
    }).join('');

    const rowsHtml =
      visibleParts.length === 0
        ? `<tr><td colspan="5" class="yv-portal-empty-cell">No partitions match this filter.</td></tr>`
        : visibleParts
            .map((p) => {
              const checked = selectedNames.has(p.name);
              const isLarge = p.outputSizeBytes > 256 * 1024 * 1024;
              return `<tr class="${checked ? 'is-selected' : ''}">
  <td>
    <label class="yv-sf-part-check">
      <input type="checkbox" data-sf-pick="${escapeHtml(p.name)}" ${checked ? 'checked' : ''} ${busy || !p.supportedInBrowser ? 'disabled' : ''} aria-label="Select ${escapeHtml(p.filename)}" />
      <span class="yv-mono-strong notranslate" translate="no">${escapeHtml(p.filename)}</span>
    </label>
  </td>
  <td class="notranslate" translate="no">${escapeHtml(formatBytesHuman(p.outputSizeBytes))}${isLarge ? ' <span class="yv-sf-large-note">(large)</span>' : ''}</td>
  <td class="notranslate" translate="no"><strong>${escapeHtml(formatBytesHuman(p.compressedBlobBytes))}</strong></td>
  <td class="notranslate" translate="no"><span class="yv-table-sub">${escapeHtml(p.opSummary)}</span></td>
  <td class="yv-build-actions-cell">
    ${
      options.onQueueImages
        ? `<button type="button" class="yv-inline-action-btn" data-sf-one-queue="${escapeHtml(p.name)}" ${busy || !p.supportedInBrowser ? 'disabled' : ''}>Queue</button>
    <span class="yv-sep" aria-hidden="true">·</span>`
        : ''
    }
    <button type="button" class="yv-inline-action-btn" data-sf-one-dl="${escapeHtml(p.name)}" ${busy || !p.supportedInBrowser ? 'disabled' : ''}>Dump .img</button>
  </td>
</tr>`;
            })
            .join('');

    const dumpedSummaryHtml =
      lastDumped.length > 0
        ? `<div class="yv-sf-dumped-strip" aria-label="Recently verified dumped images">
  ${lastDumped
    .map(
      (r) =>
        `<div class="yv-sf-dumped-item notranslate" translate="no"><strong>${escapeHtml(r.filename)}</strong> · ${escapeHtml(formatBytesHuman(r.downloadedBytes))} → ${escapeHtml(formatBytesHuman(r.outputBytes))} · SHA-256 ${escapeHtml(r.sha256Hex.slice(0, 12))}… ✓ (${r.elapsedMs} ms)</div>`,
    )
    .join('')}
</div>`
        : '';

    const progressVisible = progress !== null || busy;
    const progressPct = progress ? Math.max(2, Math.min(100, progress.percent)) : busy ? 18 : 0;
    const progressLabel = busy
      ? busyLabel || 'Working…'
      : progress
        ? `${progress.partition}.img · ${progress.phase === 'done' ? 'SHA-256 Verified' : progress.phase}`
        : 'Ready';
    const progressStat = progress
      ? `${formatBytesHuman(progress.downloadedBytes)} / ${formatBytesHuman(progress.totalDownloadBytes)} · ${progress.percent}%`
      : '';

    root.innerHTML = `<section id="remote-sf-dumper" class="yv-verifier-panel yv-sf-dumper-panel" aria-label="Remote SourceForge OTA Payload Dumper">
  <div class="yv-verifier-head">
    <div>
      <div class="yv-inspector-kicker">HTTP Range ZIP64 + CrAU v2 + ZSTD · Zero Full-ROM Download</div>
      <h3 class="yv-inspector-title">Remote SourceForge Partition Dumper (init_boot, boot, vendor_boot, dtbo, recovery)</h3>
      <p class="yv-panel-sub">Extracts individual <code>.img</code> partitions directly from the 4.81 GiB SourceForge Canary ZIP by fetching only the ~51 KiB manifest and the compressed ZSTD blocks for the partitions you select, then verifies SHA-256 in browser memory.</p>
    </div>
    <div class="yv-inspector-actions">
      <button type="button" class="yv-btn-secondary yv-btn-compact" data-sf-latest="1" ${busy ? 'disabled' : ''}>Check Latest SF</button>
      <label class="yv-btn-secondary yv-btn-compact yv-file-label">
        <span>Open Local .zip / .bin</span>
        <input type="file" class="yv-sr-only" data-sf-local-file="1" accept=".zip,.bin" ${busy ? 'disabled' : ''} />
      </label>
    </div>
  </div>

  <div class="yv-sf-source-row">
    <label class="yv-sr-only" for="yv-sf-path-input">SourceForge Yasvara ROM path or URL</label>
    <input
      id="yv-sf-path-input"
      type="text"
      class="yv-portal-input notranslate"
      translate="no"
      value="${escapeHtml(sfPathInput)}"
      placeholder="/devices/onyx/17.2/canary/Yasvara-1.0-20261224-OFFICIAL-GMS-onyx.zip"
      autocomplete="off"
      spellcheck="false"
      ${busy ? 'disabled' : ''}
    />
    <button type="button" class="yv-btn-primary" data-sf-inspect="1" ${busy ? 'disabled' : ''}>${
      busy ? 'Inspecting…' : 'Inspect Partitions (51 KiB)'
    }</button>
  </div>

  <details class="yv-sf-proxy-details"${workerGuideOpen ? ' open' : ''}>
    <summary class="yv-sf-proxy-summary" data-sf-proxy-toggle="1">
      <span>Range Proxy Endpoint: <code class="notranslate" translate="no">${escapeHtml(proxyUrlInput)}</code></span>
      <span class="yv-repo-dir-hint">Cloudflare Worker (<code>ireddragonicy.workers.dev</code>) setup &amp; script</span>
    </summary>
    <div class="yv-sf-proxy-body">
      <div class="yv-sf-proxy-input-row">
        <label class="yv-sf-proxy-label" for="yv-sf-proxy-input">Proxy Base URL</label>
        <input
          id="yv-sf-proxy-input"
          type="text"
          class="yv-portal-input notranslate"
          translate="no"
          value="${escapeHtml(proxyUrlInput)}"
          placeholder="${escapeHtml(DEFAULT_SF_PROXY_URL)}"
          autocomplete="off"
          spellcheck="false"
        />
        <button type="button" class="yv-btn-secondary yv-btn-compact" data-sf-use-prod-proxy="1">Use ireddragonicy.workers.dev</button>
        <button type="button" class="yv-btn-secondary yv-btn-compact" data-sf-copy-worker="1">Copy Worker Code</button>
      </div>
      <p class="yv-panel-sub">SourceForge mirrors omit browser CORS headers. In local dev this page uses <code>${DEV_SF_PROXY_PATH}</code> automatically; on GitHub Pages it calls <code>${DEFAULT_SF_PROXY_URL}</code>. To activate on Cloudflare Workers (free plan, no credit card): create worker <code>yasvara-sf-proxy</code> under <code>ireddragonicy.workers.dev</code>, paste the copied <code>workers/sf-range-proxy/worker.js</code>, and click <strong>Deploy</strong>.</p>
    </div>
  </details>

  ${
    noticeText
      ? `<div class="yv-fb-notice yv-fb-notice-${escapeHtml(noticeTone)}" role="status" aria-live="polite">${escapeHtml(noticeText)}</div>`
      : ''
  }

  ${
    inspection
      ? `<div class="yv-sf-manifest-box">
    <div class="yv-spec-strip" aria-label="Inspected remote ROM payload metrics">
      <div class="yv-spec-cell">
        <div class="yv-spec-label">Archive Size</div>
        <div class="yv-spec-val notranslate" translate="no">${escapeHtml(formatBytesHuman(inspection.zipSizeBytes))}</div>
      </div>
      <div class="yv-spec-cell">
        <div class="yv-spec-label">Manifest Fetched</div>
        <div class="yv-spec-val notranslate" translate="no">${escapeHtml(formatBytesHuman(inspection.manifestBytesFetched))} (CrAU v${inspection.crauVersion})</div>
      </div>
      <div class="yv-spec-cell">
        <div class="yv-spec-label">Selected Transfer</div>
        <div class="yv-spec-val notranslate" translate="no">${escapeHtml(formatBytesHuman(selectedDownloadBytes))}${savedPct ? ` (-${savedPct}%)` : ''}</div>
      </div>
      <div class="yv-spec-cell">
        <div class="yv-spec-label">Extracted Output</div>
        <div class="yv-spec-val notranslate" translate="no">${selectedParts.length} img · ${escapeHtml(formatBytesHuman(selectedOutputBytes))}</div>
      </div>
    </div>

    <div class="yv-portal-toolbar" role="region" aria-label="Partition presets and scope filter">
      <div class="yv-seg-group" role="group" aria-label="Quick partition dump presets">
        ${presetsHtml}
        <button type="button" class="yv-seg-btn" data-sf-preset="clear" ${busy ? 'disabled' : ''}>Clear</button>
      </div>
      <div class="yv-seg-group" role="group" aria-label="Partition scope">
        <button type="button" class="yv-seg-btn" data-sf-scope="boot" aria-pressed="${showScope === 'boot' ? 'true' : 'false'}">Boot &amp; Flash (${bootCount})</button>
        <button type="button" class="yv-seg-btn" data-sf-scope="all" aria-pressed="${showScope === 'all' ? 'true' : 'false'}">All Partitions (${allCount})</button>
      </div>
      <div class="yv-sf-search-wrap">
        <label class="yv-sr-only" for="yv-sf-part-search">Filter partitions</label>
        <input
          id="yv-sf-part-search"
          type="search"
          class="yv-portal-input"
          value="${escapeHtml(filterQuery)}"
          placeholder="Search partition (init_boot, modem, tz…)"
          autocomplete="off"
        />
      </div>
    </div>

    <div class="yv-table-wrap yv-sf-table-wrap">
      <table class="yv-doc-table yv-sf-table">
        <thead>
          <tr>
            <th scope="col">Partition Image</th>
            <th scope="col">Raw Output</th>
            <th scope="col">Range Transfer</th>
            <th scope="col">Payload Ops</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>

    <div class="yv-fb-exec-bar">
      <div class="yv-fb-progress-wrap" data-sf-progress="1" data-active="${progressVisible ? '1' : '0'}">
        <div class="yv-fb-progress-meta">
          <span class="yv-fb-progress-label notranslate" translate="no">${escapeHtml(progressLabel)}</span>
          <span class="yv-fb-progress-stat notranslate" translate="no">${escapeHtml(progressStat)}</span>
        </div>
        <div class="yv-fb-progress-track">
          <div class="yv-fb-progress-fill" style="width:${progressPct}%"></div>
        </div>
      </div>

      <div class="yv-inspector-actions">
        ${
          options.onQueueImages
            ? `<button type="button" class="yv-btn-primary" data-sf-dump-queue="1" ${busy || selectedParts.length === 0 ? 'disabled' : ''}>Dump &amp; Queue for Fastboot (${selectedParts.length})</button>
        <button type="button" class="yv-btn-secondary" data-sf-dump-dl="1" ${busy || selectedParts.length === 0 ? 'disabled' : ''}>Download .img (${selectedParts.length})</button>`
            : `<button type="button" class="yv-btn-primary" data-sf-dump-dl="1" ${busy || selectedParts.length === 0 ? 'disabled' : ''}>Dump &amp; Download .img (${selectedParts.length})</button>
        <a class="yv-btn-secondary" href="/docs/webusb-flasher/" data-doc-slug="webusb-flasher">Open WebUSB Flasher ↗</a>`
        }
      </div>
    </div>

    ${dumpedSummaryHtml}
  </div>`
      : ''
  }
</section>`;

    const pathEl = root.querySelector('#yv-sf-path-input');
    if (pathEl instanceof HTMLInputElement) {
      pathEl.addEventListener('input', () => {
        sfPathInput = pathEl.value;
      });
      pathEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void inspectSourceForge();
        }
      });
    }

    const proxyEl = root.querySelector('#yv-sf-proxy-input');
    if (proxyEl instanceof HTMLInputElement) {
      proxyEl.addEventListener('input', () => {
        proxyUrlInput = proxyEl.value;
      });
    }

    const searchEl = root.querySelector('#yv-sf-part-search');
    if (searchEl instanceof HTMLInputElement) {
      searchEl.addEventListener('input', () => {
        filterQuery = searchEl.value;
        render();
        const refocused = root.querySelector('#yv-sf-part-search');
        if (refocused instanceof HTMLInputElement) {
          refocused.focus();
          refocused.setSelectionRange(filterQuery.length, filterQuery.length);
        }
      });
    }

    const localInput = root.querySelector('[data-sf-local-file="1"]');
    if (localInput instanceof HTMLInputElement) {
      localInput.addEventListener('change', () => {
        const picked = localInput.files?.[0];
        if (picked) {
          void inspectLocalFile(picked);
        }
      });
    }

    root.querySelectorAll<HTMLInputElement>('[data-sf-pick]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const name = chk.dataset.sfPick;
        if (!name) return;
        if (chk.checked) {
          selectedNames.add(name);
        } else {
          selectedNames.delete(name);
        }
        render();
      });
    });

    const detailsEl = root.querySelector('.yv-sf-proxy-details');
    if (detailsEl instanceof HTMLDetailsElement) {
      detailsEl.addEventListener('toggle', () => {
        workerGuideOpen = detailsEl.open;
      });
    }
  };

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    if (target.closest('[data-sf-inspect="1"]')) {
      void inspectSourceForge();
      return;
    }

    if (target.closest('[data-sf-latest="1"]')) {
      void checkLatestSourceForge();
      return;
    }

    if (target.closest('[data-sf-use-prod-proxy="1"]')) {
      proxyUrlInput = DEFAULT_SF_PROXY_URL;
      setNotice('info', `Switched Range Proxy to ${DEFAULT_SF_PROXY_URL}.`);
      render();
      return;
    }

    const copyWorkerBtn = target.closest('[data-sf-copy-worker="1"]');
    if (copyWorkerBtn instanceof HTMLButtonElement) {
      options.onCopyText(workerSourceRaw);
      copyWorkerBtn.textContent = 'Copied worker.js';
      window.setTimeout(() => {
        if (copyWorkerBtn.isConnected) copyWorkerBtn.textContent = 'Copy Worker Code';
      }, 1800);
      return;
    }

    const presetBtn = target.closest('[data-sf-preset]');
    if (presetBtn instanceof HTMLElement && inspection) {
      const presetId = presetBtn.dataset.sfPreset;
      if (presetId === 'clear') {
        selectedNames = new Set();
        render();
        return;
      }
      const preset = PARTITION_DUMP_PRESETS.find((p) => p.id === presetId);
      if (preset) {
        const available = new Set(
          inspection.partitions.filter((p) => p.supportedInBrowser).map((p) => p.name),
        );
        selectedNames = new Set(preset.partitions.filter((n) => available.has(n)));
        render();
      }
      return;
    }

    const scopeBtn = target.closest('[data-sf-scope]');
    if (scopeBtn instanceof HTMLElement) {
      showScope = scopeBtn.dataset.sfScope === 'all' ? 'all' : 'boot';
      render();
      return;
    }

    if (target.closest('[data-sf-dump-queue="1"]')) {
      void extractPartitions(getSelectedPartitions(), 'queue');
      return;
    }

    if (target.closest('[data-sf-dump-dl="1"]')) {
      void extractPartitions(getSelectedPartitions(), 'download');
      return;
    }

    const oneQueueBtn = target.closest('[data-sf-one-queue]');
    if (oneQueueBtn instanceof HTMLElement && inspection) {
      const part = inspection.partitions.find((p) => p.name === oneQueueBtn.dataset.sfOneQueue);
      if (part) void extractPartitions([part], 'queue');
      return;
    }

    const oneDlBtn = target.closest('[data-sf-one-dl]');
    if (oneDlBtn instanceof HTMLElement && inspection) {
      const part = inspection.partitions.find((p) => p.name === oneDlBtn.dataset.sfOneDl);
      if (part) void extractPartitions([part], 'download');
    }
  });

  render();

  return {
    setSourceForgePath(nextPath: string): void {
      if (!nextPath || nextPath === sfPathInput) return;
      sfPathInput = nextPath;
      inspection = null;
      activeReader = null;
      lastDumped = [];
      progress = null;
      setNotice('info', `Target build synced to ${nextPath.split('/').pop() || nextPath}. Click Inspect Partitions.`);
      render();
    },
  };
}
