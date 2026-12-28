import {
  AOSP_BUILDS,
  AospBuildArtifact,
  AospBuildVariant,
  AospChangelogSubsystem,
  AospReleaseChannel,
  SIGNING_KEY_INFO,
} from '../data/aospPortalData';
import {
  filterAospBuilds,
  FlashMethod,
  FlashSourceOs,
  generateFlashPlan,
  getAospBuildById,
  hashFileSha256,
  verifySha256Checksum,
} from '../data/aospPortalEngine';
import { escapeHtml } from '../data/docsEngine';
import {
  buildBaselineGitCommits,
  fetchLiveYasvaraGitFeed,
  fetchRepoCommitsOnDemand,
  filterLiveGitCommits,
  formatExactGitTimestamp,
  formatRelativeGitTime,
  LiveGitCommit,
  LiveGitFeedSnapshot,
  LiveGitRepo,
  mergeAndSortGitCommits,
  YasvaraGitOrg,
} from '../data/liveGitFeed';
import { mountRemotePayloadDumper } from './remoteDumperView';
import { mountWebUsbFlasherPortal } from './webusbFlasherView';

export interface PortalHydrateOptions {
  readonly onCopyText: (text: string) => void;
}

const SUBSYSTEM_FILTERS: readonly {
  readonly id: AospChangelogSubsystem;
  readonly label: string;
}[] = [
  { id: 'all', label: 'All Changes' },
  { id: 'security', label: 'Security' },
  { id: 'platform', label: 'Platform' },
  { id: 'framefx', label: 'framefx' },
  { id: 'rust-core', label: 'Rust Core' },
  { id: 'device', label: 'Devices & Kernel' },
] as const;

export function hydrateDocsPortals(container: HTMLElement, options: PortalHydrateOptions): void {
  const buildsMount = container.querySelector('[data-portal="builds-portal"]');
  if (buildsMount instanceof HTMLElement) {
    mountBuildsPortal(buildsMount, options);
  }

  const changelogsMount = container.querySelector('[data-portal="changelogs-portal"]');
  if (changelogsMount instanceof HTMLElement) {
    mountChangelogsPortal(changelogsMount, options);
  }

  const flasherMount = container.querySelector('[data-portal="webusb-flasher"]');
  if (flasherMount instanceof HTMLElement) {
    mountWebUsbFlasherPortal(flasherMount, options);
  }
}

function mountBuildsPortal(root: HTMLElement, options: PortalHydrateOptions): void {
  let variantFilter: AospBuildVariant | 'ALL' = 'ALL';
  let channelFilter: AospReleaseChannel | 'ALL' = 'ALL';
  let selectedBuildId = AOSP_BUILDS[0].id;
  let checksumInput = '';
  let fileVerifyBusy = false;
  let fileVerifyLabel = '';
  let sourceOs: FlashSourceOs = 'hyperos-stock';
  let flashMethod: FlashMethod = 'recovery-sideload';

  const remoteDumperHost = document.createElement('div');
  const remoteDumperCtrl = mountRemotePayloadDumper(remoteDumperHost, {
    initialSfPath: AOSP_BUILDS[0].sfPath,
    onCopyText: options.onCopyText,
  });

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

  const render = (): void => {
    const filtered = filterAospBuilds(AOSP_BUILDS, {
      variant: variantFilter,
      channel: channelFilter,
    });
    const activeBuild: AospBuildArtifact =
      filtered.find((b) => b.id === selectedBuildId) ?? filtered[0] ?? getAospBuildById(selectedBuildId);
    selectedBuildId = activeBuild.id;

    const checksumResult = verifySha256Checksum(checksumInput, activeBuild.sha256);
    const flashPlan = generateFlashPlan({
      sourceOs,
      method: flashMethod,
      build: activeBuild,
    });

    const variantBtns = (['ALL', 'VANILLA', 'GMS'] as const)
      .map(
        (v) =>
          `<button type="button" class="yv-seg-btn" data-variant="${v}" aria-pressed="${variantFilter === v ? 'true' : 'false'}">${v === 'ALL' ? 'All Variants' : v}</button>`,
      )
      .join('');

    const channelBtns = (['ALL', 'CANARY', 'OFFICIAL', 'NIGHTLY', 'SNAPSHOT'] as const)
      .map(
        (ch) =>
          `<button type="button" class="yv-seg-btn" data-channel="${ch}" aria-pressed="${channelFilter === ch ? 'true' : 'false'}">${ch === 'ALL' ? 'All Channels' : ch[0] + ch.slice(1).toLowerCase()}</button>`,
      )
      .join('');

    const rowsHtml =
      filtered.length === 0
        ? `<tr><td colspan="6" class="yv-portal-empty-cell">No builds match this variant and channel combination. Reset filters to view official POCO F7 releases.</td></tr>`
        : filtered
            .map((b) => {
              const isSelected = b.id === activeBuild.id;
              return `<tr class="yv-build-row${isSelected ? ' is-selected' : ''}" data-select-build="${escapeHtml(b.id)}">
  <td>
    <button type="button" class="yv-build-select-btn" data-select-build="${escapeHtml(b.id)}" aria-pressed="${isSelected ? 'true' : 'false'}">
      <span class="yv-build-date notranslate" translate="no">${escapeHtml(b.buildDate)}</span>
      <span class="yv-build-sub notranslate" translate="no">${escapeHtml(b.channel)} · ${escapeHtml(b.variant)}</span>
    </button>
  </td>
  <td class="notranslate" translate="no">
    <div class="yv-mono-strong">${escapeHtml(b.filename)}</div>
    <div class="yv-table-sub">${escapeHtml(b.kernelVersion)}</div>
  </td>
  <td class="notranslate" translate="no">${escapeHtml(b.securityPatch)}</td>
  <td class="notranslate" translate="no">${escapeHtml(b.sizeLabel)}</td>
  <td class="yv-build-actions-cell">
    <a class="yv-inline-action" href="${escapeHtml(b.downloadUrl)}" target="_blank" rel="noopener noreferrer">ZIP ↗</a>
    <span class="yv-sep" aria-hidden="true">·</span>
    <a class="yv-inline-action" href="${escapeHtml(b.recoveryUrl)}" target="_blank" rel="noopener noreferrer">Recovery ↗</a>
    <span class="yv-sep" aria-hidden="true">·</span>
    <button type="button" class="yv-inline-action-btn" data-copy-sha="${escapeHtml(b.sha256)}">SHA-256</button>
  </td>
</tr>`;
            })
            .join('');

    const highlightsHtml = activeBuild.highlights
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

    const sourceOsBtns: readonly { id: FlashSourceOs; label: string }[] = [
      { id: 'hyperos-stock', label: 'From HyperOS / Stock' },
      { id: 'yasvara-update', label: 'Updating Yasvara 17.0' },
      { id: 'other-rom', label: 'From Another ROM' },
    ];
    const methodBtns: readonly { id: FlashMethod; label: string }[] = [
      { id: 'recovery-sideload', label: 'Pulih Recovery Sideload' },
      { id: 'pasang-cow', label: 'Pasang Live CoW OTA' },
      { id: 'fastboot-partitions', label: 'Fastboot Partitions' },
    ];

    const stepsHtml = flashPlan.steps
      .map(
        (step, idx) => `<li class="yv-flash-step">
  <div class="yv-flash-step-head">
    <span class="yv-step-num">${String(idx + 1).padStart(2, '0')}</span>
    <span class="yv-step-title">${escapeHtml(step.title)}</span>
  </div>
  <p class="yv-flash-step-detail">${escapeHtml(step.detail)}</p>
  ${step.command ? `<code class="yv-flash-step-cmd notranslate" translate="no">${escapeHtml(step.command)}</code>` : ''}
</li>`,
      )
      .join('');

    root.innerHTML = `
      <div class="yv-portal-stack">
        <!-- Release Integrity Summary Strip -->
        <div class="yv-spec-strip" aria-label="Release baseline metadata">
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Platform Baseline</div>
            <div class="yv-spec-val notranslate" translate="no">${escapeHtml(SIGNING_KEY_INFO.qssiBaseline)}</div>
          </div>
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Security Bulletin</div>
            <div class="yv-spec-val notranslate" translate="no">ASB ${escapeHtml(SIGNING_KEY_INFO.securityBulletin)}</div>
          </div>
          <div class="yv-spec-cell">
            <div class="yv-spec-label">OTA Mechanism</div>
            <div class="yv-spec-val">${escapeHtml(SIGNING_KEY_INFO.otaProtocol)}</div>
          </div>
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Build Signing</div>
            <div class="yv-spec-val notranslate" translate="no">${escapeHtml(SIGNING_KEY_INFO.algorithm)}</div>
          </div>
        </div>

        <!-- Filter Controls -->
        <div class="yv-portal-toolbar" role="region" aria-label="Filter official builds">
          <div class="yv-seg-group" role="group" aria-label="Filter by build variant">${variantBtns}</div>
          <div class="yv-seg-group" role="group" aria-label="Filter by release channel">${channelBtns}</div>
        </div>

        <!-- Builds Matrix Table -->
        <div class="yv-table-wrap">
          <table class="yv-doc-table yv-builds-table">
            <thead>
              <tr>
                <th scope="col">Build</th>
                <th scope="col">Artifact &amp; Kernel</th>
                <th scope="col">ASB Patch</th>
                <th scope="col">Size</th>
                <th scope="col">Downloads</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <!-- Selected Release Inspector -->
        <div class="yv-inspector-panel" aria-label="Selected release details">
          <div class="yv-inspector-head">
            <div>
              <div class="yv-inspector-kicker notranslate" translate="no">${escapeHtml(activeBuild.deviceName)} (${escapeHtml(activeBuild.deviceCodename)}) · ${escapeHtml(activeBuild.channel)} · ${escapeHtml(activeBuild.variant)}</div>
              <h3 class="yv-inspector-title notranslate" translate="no">${escapeHtml(activeBuild.version)}</h3>
            </div>
            <div class="yv-inspector-actions">
              <a class="yv-btn-primary" href="${escapeHtml(activeBuild.downloadUrl)}" target="_blank" rel="noopener noreferrer">Download ZIP (${escapeHtml(activeBuild.sizeLabel)})</a>
              <button type="button" class="yv-btn-secondary" data-copy-sha="${escapeHtml(activeBuild.sha256)}">Copy SHA-256</button>
            </div>
          </div>

          <div class="yv-digest-row">
            <span class="yv-digest-label">SHA-256</span>
            <code class="yv-digest-value notranslate" translate="no">${escapeHtml(activeBuild.sha256)}</code>
          </div>
          <div class="yv-digest-row">
            <span class="yv-digest-label">AVB Key</span>
            <code class="yv-digest-value notranslate" translate="no">${escapeHtml(activeBuild.signingKeyFingerprint)}</code>
          </div>

          <div class="yv-inspector-notes">
            <div class="yv-inspector-subhead">Release Highlights</div>
            <ul class="yv-doc-list yv-compact-list">${highlightsHtml}</ul>
          </div>
        </div>

        <!-- Remote SourceForge Partition Dumper -->
        <div data-sf-dumper-slot="1"></div>

        <!-- Cryptographic SHA-256 Verifier -->
        <div class="yv-verifier-panel" aria-label="SHA-256 build checksum verifier">
          <div class="yv-verifier-head">
            <div>
              <h3 class="yv-panel-h3">Verify Build Integrity (SHA-256)</h3>
              <p class="yv-panel-sub">Compare a downloaded file or paste output from <code class="yv-inline-code notranslate" translate="no">sha256sum</code> against <code class="yv-inline-code notranslate" translate="no">${escapeHtml(activeBuild.filename)}</code>. Verification runs locally via Web Crypto.</p>
            </div>
          </div>
          <div class="yv-verifier-controls">
            <label class="yv-sr-only" for="yv-sha-input">Paste SHA-256 digest</label>
            <input
              id="yv-sha-input"
              type="text"
              class="yv-portal-input notranslate"
              translate="no"
              value="${escapeHtml(checksumInput)}"
              placeholder="Paste 64-character SHA-256 hash or sha256sum output…"
              autocomplete="off"
              spellcheck="false"
            />
            <button type="button" class="yv-btn-secondary" data-fill-sample-sha="${escapeHtml(activeBuild.sha256)}">Use Expected</button>
            <label class="yv-btn-secondary yv-file-btn">
              <input type="file" class="yv-sr-only" data-verify-file="1" />
              <span>${fileVerifyBusy ? 'Hashing…' : 'Verify Local File'}</span>
            </label>
          </div>
          <div class="yv-verify-status yv-verify-${checksumResult.status}" role="status" aria-live="polite">
            <span class="yv-verify-tag">${
              checksumResult.status === 'match'
                ? 'Verified Match'
                : checksumResult.status === 'mismatch'
                  ? 'Mismatch'
                  : checksumResult.status === 'invalid-format'
                    ? 'Invalid Format'
                    : 'Ready'
            }</span>
            <span class="yv-verify-msg">${escapeHtml(fileVerifyLabel ? `${fileVerifyLabel} — ${checksumResult.message}` : checksumResult.message)}</span>
          </div>
        </div>

        <!-- Interactive Flash Command Builder -->
        <div class="yv-flasher-panel" aria-label="Interactive installation command builder">
          <div class="yv-verifier-head">
            <div>
              <h3 class="yv-panel-h3">Interactive Installation Planner</h3>
              <p class="yv-panel-sub">${escapeHtml(flashPlan.summary)}</p>
            </div>
          </div>

          <div class="yv-flasher-controls">
            <div class="yv-control-col">
              <div class="yv-control-label">Current System</div>
              <div class="yv-seg-group" role="group" aria-label="Select current operating system">
                ${sourceOsBtns
                  .map(
                    (o) =>
                      `<button type="button" class="yv-seg-btn" data-source-os="${o.id}" aria-pressed="${sourceOs === o.id ? 'true' : 'false'}">${escapeHtml(o.label)}</button>`,
                  )
                  .join('')}
              </div>
            </div>
            <div class="yv-control-col">
              <div class="yv-control-label">Installation Method</div>
              <div class="yv-seg-group" role="group" aria-label="Select installation method">
                ${methodBtns
                  .map(
                    (m) =>
                      `<button type="button" class="yv-seg-btn" data-flash-method="${m.id}" aria-pressed="${flashMethod === m.id ? 'true' : 'false'}">${escapeHtml(m.label)}</button>`,
                  )
                  .join('')}
              </div>
            </div>
          </div>

          <div class="yv-doc-callout ${flashPlan.requiresDataWipe ? 'yv-doc-callout-warning' : 'yv-doc-callout-info'}" role="note">
            <div class="yv-doc-callout-title">${flashPlan.requiresDataWipe ? 'Data Format Required' : 'Userdata Preserved'}</div>
            <p class="yv-doc-callout-body">${escapeHtml(flashPlan.wipeWarning)}</p>
          </div>

          <ol class="yv-flash-steps">${stepsHtml}</ol>

          <div class="yv-code-block">
            <div class="yv-code-head">
              <span class="yv-code-label notranslate" translate="no">Generated sequence · ${escapeHtml(activeBuild.deviceCodename)} (${escapeHtml(activeBuild.variant)})</span>
              <button type="button" class="yv-copy-btn" data-copy-plan="1" aria-label="Copy generated installation commands">Copy Script</button>
            </div>
            <pre class="yv-code-pre notranslate" translate="no"><code class="language-bash notranslate" translate="no">${escapeHtml(flashPlan.combinedCommand)}</code></pre>
          </div>
        </div>
      </div>
    `;

    const dumperSlot = root.querySelector('[data-sf-dumper-slot="1"]');
    if (dumperSlot instanceof HTMLElement) {
      dumperSlot.replaceWith(remoteDumperHost);
    }

    const shaInputEl = root.querySelector('#yv-sha-input');
    if (shaInputEl instanceof HTMLInputElement) {
      shaInputEl.addEventListener('input', () => {
        checksumInput = shaInputEl.value;
        fileVerifyLabel = '';
        const res = verifySha256Checksum(checksumInput, activeBuild.sha256);
        const statusEl = root.querySelector('.yv-verify-status');
        if (statusEl instanceof HTMLElement) {
          statusEl.className = `yv-verify-status yv-verify-${res.status}`;
          const tagEl = statusEl.querySelector('.yv-verify-tag');
          const msgEl = statusEl.querySelector('.yv-verify-msg');
          if (tagEl) {
            tagEl.textContent =
              res.status === 'match'
                ? 'Verified Match'
                : res.status === 'mismatch'
                  ? 'Mismatch'
                  : res.status === 'invalid-format'
                    ? 'Invalid Format'
                    : 'Ready';
          }
          if (msgEl) msgEl.textContent = res.message;
        }
      });
    }

    const fileInputEl = root.querySelector('[data-verify-file="1"]');
    if (fileInputEl instanceof HTMLInputElement) {
      fileInputEl.addEventListener('change', () => {
        const picked = fileInputEl.files?.[0];
        if (!picked) return;
        fileVerifyBusy = true;
        fileVerifyLabel = picked.name;
        render();
        void hashFileSha256(picked)
          .then((digest) => {
            checksumInput = digest;
            fileVerifyBusy = false;
            render();
          })
          .catch(() => {
            fileVerifyBusy = false;
            fileVerifyLabel = 'Unable to read local file in browser';
            render();
          });
      });
    }
  };

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const varBtn = target.closest('[data-variant]');
    if (varBtn instanceof HTMLElement) {
      variantFilter = (varBtn.dataset.variant as AospBuildVariant | 'ALL') ?? 'ALL';
      render();
      return;
    }

    const chBtn = target.closest('[data-channel]');
    if (chBtn instanceof HTMLElement) {
      channelFilter = (chBtn.dataset.channel as AospReleaseChannel | 'ALL') ?? 'ALL';
      render();
      return;
    }

    const selRow = target.closest('[data-select-build]');
    if (selRow instanceof HTMLElement && !target.closest('a, [data-copy-sha]')) {
      const id = selRow.dataset.selectBuild;
      if (id && id !== selectedBuildId) {
        selectedBuildId = id;
        const picked = getAospBuildById(id);
        if (picked.sfPath) {
          remoteDumperCtrl.setSourceForgePath(picked.sfPath);
        }
        render();
      }
      return;
    }

    const copyShaBtn = target.closest('[data-copy-sha]');
    if (copyShaBtn instanceof HTMLButtonElement) {
      e.preventDefault();
      const sha = copyShaBtn.dataset.copySha ?? '';
      if (sha) {
        copyWithFeedback(copyShaBtn, sha, copyShaBtn.textContent || 'Copy SHA-256');
      }
      return;
    }

    const fillSampleBtn = target.closest('[data-fill-sample-sha]');
    if (fillSampleBtn instanceof HTMLElement) {
      checksumInput = fillSampleBtn.dataset.fillSampleSha ?? '';
      fileVerifyLabel = '';
      render();
      return;
    }

    const osBtn = target.closest('[data-source-os]');
    if (osBtn instanceof HTMLElement) {
      sourceOs = (osBtn.dataset.sourceOs as FlashSourceOs) ?? 'hyperos-stock';
      render();
      return;
    }

    const methBtn = target.closest('[data-flash-method]');
    if (methBtn instanceof HTMLElement) {
      flashMethod = (methBtn.dataset.flashMethod as FlashMethod) ?? 'recovery-sideload';
      render();
      return;
    }

    const copyPlanBtn = target.closest('[data-copy-plan="1"]');
    if (copyPlanBtn instanceof HTMLButtonElement) {
      const activeBuild = getAospBuildById(selectedBuildId);
      const plan = generateFlashPlan({ sourceOs, method: flashMethod, build: activeBuild });
      copyWithFeedback(copyPlanBtn, plan.combinedCommand, 'Copy Script');
    }
  });

  render();
}

function mountChangelogsPortal(root: HTMLElement, options: PortalHydrateOptions): void {
  let orgFilter: YasvaraGitOrg | 'ALL' = 'ALL';
  let repoFilter: string | 'ALL' = 'ALL';
  let subsystem: AospChangelogSubsystem = 'all';
  let query = '';
  let loading = true;
  let repoLoadingName: string | null = null;
  let noticeMessage = '';
  let snapshot: LiveGitFeedSnapshot = {
    fetchedAt: 0,
    repos: [],
    commits: buildBaselineGitCommits(),
    orgRepoCounts: { Yasvara: 0, 'Yasvara-Devices': 0 },
    loadedRepoFullNames: [],
    source: 'fallback',
    rateLimited: false,
  };
  let loadedRepoSet = new Set<string>();
  let allCommits: readonly LiveGitCommit[] = snapshot.commits;
  let activeAbort: AbortController | null = null;

  const getFilteredRepos = (): readonly LiveGitRepo[] =>
    orgFilter === 'ALL' ? snapshot.repos : snapshot.repos.filter((r) => r.org === orgFilter);

  const renderSummaryAndRepos = (): void => {
    const syncBar = root.querySelector('[data-git-sync-bar="1"]');
    const repoSelect = root.querySelector('#yv-git-repo-select');
    const dirSummary = root.querySelector('[data-repo-dir-summary="1"]');
    const dirBody = root.querySelector('[data-repo-dir-body="1"]');
    const noticeEl = root.querySelector('[data-git-notice="1"]');

    const nowMs = Date.now();
    const latestCommit = allCommits[0];
    const latestTimeStr = latestCommit
      ? `${formatExactGitTimestamp(latestCommit.timestampIso)} (${formatRelativeGitTime(latestCommit.timestampIso, nowMs)})`
      : 'Syncing…';

    const syncStateText = loading
      ? 'Syncing GitHub…'
      : snapshot.source === 'github-live'
        ? 'Live GitHub API'
        : snapshot.source === 'snapshot'
          ? 'Synced Snapshot (CI)'
          : snapshot.source === 'cached'
            ? 'Live Cache (5m)'
            : 'Baseline Fallback';

    const totalRepos = snapshot.repos.length;

    if (syncBar instanceof HTMLElement) {
      syncBar.innerHTML = `
        <div class="yv-git-sync-bar">
          <div class="yv-git-sync-meta">
            <span class="yv-git-sync-state notranslate" translate="no">${escapeHtml(syncStateText)}</span>
            <span class="yv-sep" aria-hidden="true">·</span>
            <span>${
              totalRepos > 0
                ? `${totalRepos} repos across Yasvara &amp; Yasvara-Devices`
                : 'Connecting to Yasvara &amp; Yasvara-Devices'
            }</span>
            ${
              snapshot.fetchedAt > 0
                ? `<span class="yv-sep" aria-hidden="true">·</span><span class="notranslate" translate="no">Synced ${escapeHtml(formatRelativeGitTime(new Date(snapshot.fetchedAt).toISOString(), nowMs))}</span>`
                : ''
            }
          </div>
          <div class="yv-git-sync-actions">
            <button type="button" class="yv-btn-secondary yv-btn-compact" data-git-refresh="1" ${loading ? 'disabled' : ''}>${loading ? 'Syncing…' : 'Refresh'}</button>
          </div>
        </div>
        <div class="yv-spec-strip" aria-label="Live GitHub synchronization summary">
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Yasvara Org</div>
            <div class="yv-spec-val notranslate" translate="no">${loading && totalRepos === 0 ? 'Loading…' : `${snapshot.orgRepoCounts.Yasvara} repos`}</div>
          </div>
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Yasvara-Devices</div>
            <div class="yv-spec-val notranslate" translate="no">${loading && totalRepos === 0 ? 'Loading…' : `${snapshot.orgRepoCounts['Yasvara-Devices']} repos`}</div>
          </div>
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Latest Git Push</div>
            <div class="yv-spec-val notranslate" translate="no">${escapeHtml(latestTimeStr)}</div>
          </div>
          <div class="yv-spec-cell">
            <div class="yv-spec-label">Commits Indexed</div>
            <div class="yv-spec-val notranslate" translate="no">${loading && totalRepos === 0 ? 'Loading…' : `${allCommits.length} commits`}</div>
          </div>
        </div>
      `;
    }

    const visibleRepos = getFilteredRepos();

    if (repoSelect instanceof HTMLSelectElement) {
      const optionsHtml = [
        `<option value="ALL">${orgFilter === 'ALL' ? `All repositories (${visibleRepos.length})` : `All ${orgFilter} repositories (${visibleRepos.length})`}</option>`,
        ...visibleRepos.map((repo) => {
          const age = formatRelativeGitTime(repo.pushedAt, nowMs);
          const label = `${repo.fullName} (@${repo.activeBranch}) · ${age}`;
          return `<option value="${escapeHtml(repo.fullName)}"${repoFilter === repo.fullName ? ' selected' : ''}>${escapeHtml(label)}</option>`;
        }),
      ].join('');
      repoSelect.innerHTML = optionsHtml;
      repoSelect.value =
        repoFilter !== 'ALL' && visibleRepos.some((r) => r.fullName === repoFilter) ? repoFilter : 'ALL';
    }

    if (dirSummary instanceof HTMLElement) {
      dirSummary.innerHTML = `
        <span>Repository Activity Index (${visibleRepos.length} repositories sorted by latest git push)</span>
        <span class="yv-repo-dir-hint">Click any repository to inspect its real commit log</span>
      `;
    }

    if (dirBody instanceof HTMLElement) {
      if (visibleRepos.length === 0) {
        dirBody.innerHTML = `<div class="yv-portal-empty">${loading ? 'Fetching repositories from Yasvara and Yasvara-Devices…' : 'Repository directory unavailable offline.'}</div>`;
      } else {
        const rowsHtml = visibleRepos
          .map((repo) => {
            const isSelected = repoFilter === repo.fullName;
            const exactPush = formatExactGitTimestamp(repo.pushedAt);
            const relPush = formatRelativeGitTime(repo.pushedAt, nowMs);
            return `<tr class="${isSelected ? 'is-selected' : ''}">
  <td class="notranslate" translate="no">
    <button type="button" class="yv-repo-pick-btn" data-pick-repo="${escapeHtml(repo.fullName)}" aria-pressed="${isSelected ? 'true' : 'false'}">${escapeHtml(repo.fullName)}</button>
  </td>
  <td class="notranslate" translate="no"><span class="yv-changelog-branch">@${escapeHtml(repo.activeBranch)}</span></td>
  <td class="notranslate" translate="no">${escapeHtml(exactPush)} <span class="yv-changelog-age">(${escapeHtml(relPush)})</span></td>
  <td><a class="yv-inline-action" href="${escapeHtml(repo.htmlUrl)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a></td>
</tr>`;
          })
          .join('');
        dirBody.innerHTML = `<table class="yv-doc-table yv-repo-dir-table">
  <thead>
    <tr>
      <th scope="col">Repository</th>
      <th scope="col">Active Branch</th>
      <th scope="col">Last Git Push</th>
      <th scope="col">Source</th>
    </tr>
  </thead>
  <tbody>${rowsHtml}</tbody>
</table>`;
      }
    }

    if (noticeEl instanceof HTMLElement) {
      const msg = noticeMessage || snapshot.errorMessage || '';
      if (msg) {
        noticeEl.hidden = false;
        noticeEl.textContent = msg;
      } else {
        noticeEl.hidden = true;
        noticeEl.textContent = '';
      }
    }
  };

  const renderFeed = (): void => {
    const listEl = root.querySelector('.yv-changelog-list');
    const countEl = root.querySelector('.yv-changelog-count');
    if (!(listEl instanceof HTMLElement)) return;

    const nowMs = Date.now();
    const items = filterLiveGitCommits(allCommits, {
      org: orgFilter,
      repoFullName: repoFilter,
      subsystem,
      query,
    });

    if (countEl instanceof HTMLElement) {
      const scopeLabel =
        repoFilter !== 'ALL'
          ? repoFilter
          : orgFilter !== 'ALL'
            ? `${orgFilter} org`
            : 'Yasvara + Yasvara-Devices';
      countEl.innerHTML = `
        <span>${items.length} commits shown · ${escapeHtml(scopeLabel)}${repoLoadingName ? ` · Loading ${escapeHtml(repoLoadingName)}…` : ''}</span>
        ${repoFilter !== 'ALL' ? `<button type="button" class="yv-inline-action-btn" data-clear-repo="1">Show all repositories</button>` : ''}
      `;
    }

    if (loading && snapshot.source === 'fallback' && allCommits.every((c) => c.source === 'baseline')) {
      listEl.innerHTML = `<div class="yv-portal-empty">Fetching real-time git commits from Yasvara and Yasvara-Devices…</div>`;
      return;
    }

    if (repoLoadingName && items.length === 0) {
      listEl.innerHTML = `<div class="yv-portal-empty">Fetching commit log for ${escapeHtml(repoLoadingName)}…</div>`;
      return;
    }

    if (items.length === 0) {
      listEl.innerHTML = `<div class="yv-portal-empty">No git commits match the current organization, repository, subsystem, or search filter.</div>`;
      return;
    }

    listEl.innerHTML = items
      .map((entry) => {
        const exactTime = formatExactGitTimestamp(entry.timestampIso);
        const relTime = formatRelativeGitTime(entry.timestampIso, nowMs);
        return `<article class="yv-changelog-row">
  <div class="yv-changelog-meta">
    <button type="button" class="yv-commit-hash notranslate" translate="no" data-copy-commit="${escapeHtml(entry.sha)}" aria-label="Copy commit hash ${escapeHtml(entry.shortSha)}">${escapeHtml(entry.shortSha)}</button>
    <span class="yv-sep" aria-hidden="true">·</span>
    <time class="yv-changelog-time notranslate" translate="no" datetime="${escapeHtml(entry.timestampIso)}">${escapeHtml(exactTime)}</time>
    <span class="yv-changelog-age notranslate" translate="no">(${escapeHtml(relTime)})</span>
    <span class="yv-sep" aria-hidden="true">·</span>
    <a class="yv-changelog-repo notranslate" translate="no" href="${escapeHtml(entry.repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.repoFullName)}</a>
    <span class="yv-changelog-branch notranslate" translate="no">@${escapeHtml(entry.branch)}</span>
    ${entry.verified ? `<span class="yv-sep" aria-hidden="true">·</span><span class="yv-changelog-verified" title="GPG commit signature verified by GitHub">Signed</span>` : ''}
  </div>
  <h3 class="yv-changelog-title"><a href="${escapeHtml(entry.commitUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.title)}</a></h3>
  ${entry.detail ? `<p class="yv-changelog-detail">${escapeHtml(entry.detail)}</p>` : ''}
  <div class="yv-changelog-foot">
    <span class="yv-changelog-subsys">${escapeHtml(entry.subsystemLabel)}</span>
    <span class="yv-sep" aria-hidden="true">·</span>
    <span class="notranslate" translate="no">${escapeHtml(entry.authorLogin ? `@${entry.authorLogin}` : entry.author)}</span>
    <span class="yv-sep" aria-hidden="true">·</span>
    <a class="yv-inline-action" href="${escapeHtml(entry.commitUrl)}" target="_blank" rel="noopener noreferrer">View Diff ↗</a>
  </div>
</article>`;
      })
      .join('');
  };

  const selectRepository = async (fullName: string | 'ALL'): Promise<void> => {
    repoFilter = fullName;
    noticeMessage = '';
    if (fullName === 'ALL') {
      renderSummaryAndRepos();
      renderFeed();
      return;
    }

    const repo = snapshot.repos.find((r) => r.fullName === fullName);
    if (!repo) {
      renderSummaryAndRepos();
      renderFeed();
      return;
    }

    if (orgFilter !== 'ALL' && repo.org !== orgFilter) {
      orgFilter = repo.org;
      root.querySelectorAll('[data-git-org]').forEach((el) => {
        if (el instanceof HTMLElement) {
          el.setAttribute('aria-pressed', el.dataset.gitOrg === orgFilter ? 'true' : 'false');
        }
      });
    }

    if (loadedRepoSet.has(repo.fullName)) {
      renderSummaryAndRepos();
      renderFeed();
      return;
    }

    repoLoadingName = repo.fullName;
    renderSummaryAndRepos();
    renderFeed();

    const result = await fetchRepoCommitsOnDemand(repo, { perPage: 20 });
    if (!root.isConnected) return;

    repoLoadingName = null;
    if (result.errorMessage) {
      noticeMessage = result.errorMessage;
    }
    if (result.commits.length > 0) {
      loadedRepoSet.add(repo.fullName);
      allCommits = mergeAndSortGitCommits([
        allCommits.filter((c) => c.source === 'github-live'),
        result.commits,
      ]);
    }
    renderSummaryAndRepos();
    renderFeed();
  };

  const loadFeed = async (forceRefresh: boolean): Promise<void> => {
    activeAbort?.abort();
    activeAbort = new AbortController();
    loading = true;
    noticeMessage = '';
    renderSummaryAndRepos();
    renderFeed();

    const next = await fetchLiveYasvaraGitFeed({
      forceRefresh,
      signal: activeAbort.signal,
    });
    if (!root.isConnected) return;

    snapshot = next;
    allCommits = next.commits;
    loadedRepoSet = new Set(next.loadedRepoFullNames);
    loading = false;

    if (repoFilter !== 'ALL') {
      const stillExists = snapshot.repos.find((r) => r.fullName === repoFilter);
      if (stillExists && !loadedRepoSet.has(stillExists.fullName)) {
        await selectRepository(stillExists.fullName);
        return;
      }
    }

    renderSummaryAndRepos();
    renderFeed();
  };

  const orgButtonsHtml = (
    [
      { id: 'ALL', label: 'All Orgs' },
      { id: 'Yasvara', label: 'Yasvara' },
      { id: 'Yasvara-Devices', label: 'Yasvara-Devices' },
    ] as const
  )
    .map(
      (o) =>
        `<button type="button" class="yv-seg-btn" data-git-org="${o.id}" aria-pressed="${orgFilter === o.id ? 'true' : 'false'}">${escapeHtml(o.label)}</button>`,
    )
    .join('');

  const filterButtonsHtml = SUBSYSTEM_FILTERS.map(
    (f) =>
      `<button type="button" class="yv-seg-btn" data-subsys="${f.id}" aria-pressed="${subsystem === f.id ? 'true' : 'false'}">${escapeHtml(f.label)}</button>`,
  ).join('');

  root.innerHTML = `
    <div class="yv-portal-stack">
      <div data-git-sync-bar="1"></div>
      <div class="yv-git-notice" data-git-notice="1" role="status" hidden></div>

      <div class="yv-git-filter-row" role="region" aria-label="Filter by GitHub organization and repository">
        <div class="yv-seg-group" role="group" aria-label="Filter by GitHub organization">${orgButtonsHtml}</div>
        <label class="yv-sr-only" for="yv-git-repo-select">Select repository</label>
        <select id="yv-git-repo-select" class="yv-portal-select notranslate" translate="no" aria-label="Select a Yasvara or Yasvara-Devices repository">
          <option value="ALL">Loading repositories…</option>
        </select>
      </div>

      <details class="yv-repo-dir-details">
        <summary class="yv-repo-dir-summary" data-repo-dir-summary="1">Repository Activity Index</summary>
        <div class="yv-repo-dir-body" data-repo-dir-body="1"></div>
      </details>

      <div class="yv-portal-toolbar" role="region" aria-label="Filter commits by subsystem or search">
        <div class="yv-seg-group" role="group" aria-label="Filter by subsystem">${filterButtonsHtml}</div>
        <div class="yv-changelog-search-wrap">
          <label class="yv-sr-only" for="yv-changelog-search">Filter git commits</label>
          <input
            id="yv-changelog-search"
            type="search"
            class="yv-portal-input"
            placeholder="Filter commits, repos, branches, or authors…"
            autocomplete="off"
          />
        </div>
      </div>

      <div class="yv-changelog-count" aria-live="polite"></div>
      <div class="yv-changelog-list"></div>
    </div>
  `;

  const searchInput = root.querySelector('#yv-changelog-search');
  if (searchInput instanceof HTMLInputElement) {
    searchInput.addEventListener('input', () => {
      query = searchInput.value;
      renderFeed();
    });
  }

  const repoSelectEl = root.querySelector('#yv-git-repo-select');
  if (repoSelectEl instanceof HTMLSelectElement) {
    repoSelectEl.addEventListener('change', () => {
      void selectRepository(repoSelectEl.value || 'ALL');
    });
  }

  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    const refreshBtn = target.closest('[data-git-refresh="1"]');
    if (refreshBtn instanceof HTMLButtonElement) {
      void loadFeed(true);
      return;
    }

    const orgBtn = target.closest('[data-git-org]');
    if (orgBtn instanceof HTMLElement) {
      orgFilter = (orgBtn.dataset.gitOrg as YasvaraGitOrg | 'ALL') ?? 'ALL';
      repoFilter = 'ALL';
      root.querySelectorAll('[data-git-org]').forEach((el) => {
        if (el instanceof HTMLElement) {
          el.setAttribute('aria-pressed', el.dataset.gitOrg === orgFilter ? 'true' : 'false');
        }
      });
      renderSummaryAndRepos();
      renderFeed();
      return;
    }

    const pickRepoBtn = target.closest('[data-pick-repo]');
    if (pickRepoBtn instanceof HTMLElement) {
      const fullName = pickRepoBtn.dataset.pickRepo;
      if (fullName) {
        void selectRepository(fullName);
      }
      return;
    }

    const clearRepoBtn = target.closest('[data-clear-repo="1"]');
    if (clearRepoBtn instanceof HTMLElement) {
      void selectRepository('ALL');
      return;
    }

    const subBtn = target.closest('[data-subsys]');
    if (subBtn instanceof HTMLElement) {
      subsystem = (subBtn.dataset.subsys as AospChangelogSubsystem) ?? 'all';
      root.querySelectorAll('[data-subsys]').forEach((el) => {
        if (el instanceof HTMLElement) {
          el.setAttribute('aria-pressed', el.dataset.subsys === subsystem ? 'true' : 'false');
        }
      });
      renderFeed();
      return;
    }

    const commitBtn = target.closest('[data-copy-commit]');
    if (commitBtn instanceof HTMLButtonElement) {
      const hash = commitBtn.dataset.copyCommit ?? '';
      if (hash) {
        options.onCopyText(hash);
        const orig = commitBtn.textContent ?? hash.slice(0, 7);
        commitBtn.textContent = 'Copied';
        window.setTimeout(() => {
          if (commitBtn.isConnected) commitBtn.textContent = orig;
        }, 1200);
      }
    }
  });

  renderSummaryAndRepos();
  renderFeed();
  void loadFeed(false);
}
