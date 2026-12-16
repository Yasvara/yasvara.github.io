import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLatestBranchByRepo,
  filterLiveGitCommits,
  formatExactGitTimestamp,
  formatRelativeGitTime,
  inferGitSubsystem,
  LiveGitCommit,
  mergeAndSortGitCommits,
  mergeGitFeedSnapshots,
  normalizeGitHubCommit,
  normalizeGitHubRepo,
  parseCommitMessage,
  parseStaticGitSnapshot,
  selectRecentCommitsForShowcase,
} from './liveGitFeed';

test('inferGitSubsystem classifies Yasvara and Yasvara-Devices repositories accurately', () => {
  assert.equal(inferGitSubsystem('Yasvara-Devices', 'android_device_xiaomi_onyx').subsystem, 'device');
  assert.equal(inferGitSubsystem('Yasvara-Devices', 'android_kernel_xiaomi_sm8735').subsystem, 'device');
  assert.equal(inferGitSubsystem('Yasvara', 'android_frameworks_libs_framefx').subsystem, 'framefx');
  assert.equal(inferGitSubsystem('Yasvara', 'android_vendor_yasvara').subsystem, 'rust-core');
  assert.equal(inferGitSubsystem('Yasvara', 'android_system_security').subsystem, 'security');
  assert.equal(inferGitSubsystem('Yasvara', 'android_packages_apps_Laras').subsystem, 'platform');
});

test('extractLatestBranchByRepo resolves active pushed branch over default_branch', () => {
  const map = extractLatestBranchByRepo([
    {
      type: 'PushEvent',
      repo: { name: 'Yasvara-Devices/android_vendor_xiaomi_onyx' },
      payload: { ref: 'refs/heads/yasvara-17.2' },
    },
    {
      type: 'PushEvent',
      repo: { name: 'Yasvara-Devices/android_vendor_xiaomi_onyx' },
      payload: { ref: 'refs/heads/oss-kernel' },
    },
    {
      type: 'CreateEvent',
      repo: { name: 'Yasvara/android_vendor_yasvara' },
      payload: { ref: 'yasvara-17.2', ref_type: 'branch' },
    },
  ]);

  assert.equal(map.get('Yasvara-Devices/android_vendor_xiaomi_onyx'), 'yasvara-17.2');
  assert.equal(map.get('Yasvara/android_vendor_yasvara'), 'yasvara-17.2');
});

test('normalizeGitHubRepo, normalizeGitHubCommit, and mergeAndSortGitCommits sort chronologically descending', () => {
  const branches = new Map([['Yasvara/android_vendor_yasvara', 'yasvara-17.0']]);
  const repoA = normalizeGitHubRepo(
    'Yasvara',
    {
      name: 'android_vendor_yasvara',
      full_name: 'Yasvara/android_vendor_yasvara',
      default_branch: 'yasvara-17.0',
      pushed_at: '2026-12-14T12:09:33Z',
      html_url: 'https://github.com/Yasvara/android_vendor_yasvara',
      size: 1200,
    },
    branches,
  );
  const repoB = normalizeGitHubRepo(
    'Yasvara-Devices',
    {
      name: 'android_device_xiaomi_onyx',
      full_name: 'Yasvara-Devices/android_device_xiaomi_onyx',
      default_branch: 'clo-6.12',
      pushed_at: '2026-12-14T14:45:35Z',
      html_url: 'https://github.com/Yasvara-Devices/android_device_xiaomi_onyx',
      size: 800,
    },
    branches,
  );

  assert.ok(repoA && repoB);

  const c1 = normalizeGitHubCommit(repoA, {
    sha: 'b0c6b1fbf1b686d05905d65ffa73b5eb843c371d',
    html_url: 'https://github.com/Yasvara/android_vendor_yasvara/commit/b0c6b1f',
    author: { login: 'IRedDragonICY' },
    commit: {
      message: 'fix(sdm-ext): harden release-fence speculation\n\nDetailed note.\nSigned-off-by: Dev <dev@example.com>',
      author: { name: 'IRedDragonICY', date: '2026-12-13T07:34:12Z' },
      committer: { name: 'IRedDragonICY', date: '2026-12-13T07:34:12Z' },
      verification: { verified: true },
    },
  });
  const c2 = normalizeGitHubCommit(repoB, {
    sha: 'fd3b327000000000000000000000000000000001',
    html_url: 'https://github.com/Yasvara-Devices/android_device_xiaomi_onyx/commit/fd3b327',
    author: { login: 'IRedDragonICY' },
    commit: {
      message: 'onyx: switch kernel branch to clo-6.12',
      author: { name: 'IRedDragonICY', date: '2026-12-14T14:45:35Z' },
      committer: { name: 'IRedDragonICY', date: '2026-12-14T14:45:35Z' },
      verification: { verified: false },
    },
  });

  assert.ok(c1 && c2);
  assert.equal(c1.verified, true);
  assert.equal(c1.detail, 'Detailed note.');

  const merged = mergeAndSortGitCommits([[c1, c1], [c2]]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].shortSha, 'fd3b327');
  assert.equal(merged[1].shortSha, 'b0c6b1f');
});

test('filterLiveGitCommits filters by org, repository, subsystem, and query tokens', () => {
  const sample: LiveGitCommit[] = [
    {
      id: 'Yasvara/android_vendor_yasvara@1111111',
      sha: '1111111000000000000000000000000000000000',
      shortSha: '1111111',
      org: 'Yasvara',
      repoName: 'android_vendor_yasvara',
      repoFullName: 'Yasvara/android_vendor_yasvara',
      branch: 'yasvara-17.0',
      author: 'IRedDragonICY',
      timestampIso: '2026-12-14T12:09:33Z',
      timestampMs: Date.parse('2026-12-14T12:09:33Z'),
      dateLabel: '2026-12-14',
      title: 'fix(sdm-ext): keep static overlays on SDE',
      detail: 'Fence slot bump',
      verified: true,
      commitUrl: 'https://github.com/Yasvara/android_vendor_yasvara/commit/1111111',
      repoUrl: 'https://github.com/Yasvara/android_vendor_yasvara',
      subsystem: 'rust-core',
      subsystemLabel: 'Rust Core',
      source: 'github-live',
    },
    {
      id: 'Yasvara-Devices/android_device_xiaomi_onyx@2222222',
      sha: '2222222000000000000000000000000000000000',
      shortSha: '2222222',
      org: 'Yasvara-Devices',
      repoName: 'android_device_xiaomi_onyx',
      repoFullName: 'Yasvara-Devices/android_device_xiaomi_onyx',
      branch: 'clo-6.12',
      author: 'IRedDragonICY',
      timestampIso: '2026-12-14T14:45:35Z',
      timestampMs: Date.parse('2026-12-14T14:45:35Z'),
      dateLabel: '2026-12-14',
      title: 'onyx: update thermal blobs',
      detail: 'SM8735 tuning',
      verified: false,
      commitUrl: 'https://github.com/Yasvara-Devices/android_device_xiaomi_onyx/commit/2222222',
      repoUrl: 'https://github.com/Yasvara-Devices/android_device_xiaomi_onyx',
      subsystem: 'device',
      subsystemLabel: 'Device Tree',
      source: 'github-live',
    },
  ];

  assert.equal(
    filterLiveGitCommits(sample, { org: 'Yasvara-Devices', repoFullName: 'ALL', subsystem: 'all', query: '' }).length,
    1,
  );
  assert.equal(
    filterLiveGitCommits(sample, {
      org: 'ALL',
      repoFullName: 'Yasvara/android_vendor_yasvara',
      subsystem: 'all',
      query: 'sdm-ext fence',
    }).length,
    1,
  );
  assert.equal(
    filterLiveGitCommits(sample, { org: 'ALL', repoFullName: 'ALL', subsystem: 'security', query: '' }).length,
    0,
  );
});

test('formatExactGitTimestamp, formatRelativeGitTime, and parseCommitMessage produce crisp output', () => {
  assert.equal(formatExactGitTimestamp('2026-12-14T14:45:35Z'), '2026-12-14 14:45 UTC');
  const now = Date.parse('2026-12-14T17:45:35Z');
  assert.equal(formatRelativeGitTime('2026-12-14T14:45:35Z', now), '3h ago');
  assert.equal(formatRelativeGitTime('2026-12-14T17:45:10Z', now), 'just now');
  const parsed = parseCommitMessage('feat: add thing\n\nBody line 1\nChange-Id: I12345\nBody line 2');
  assert.equal(parsed.title, 'feat: add thing');
  assert.equal(parsed.detail, 'Body line 1 Body line 2');
});

test('parseStaticGitSnapshot, mergeGitFeedSnapshots, and selectRecentCommitsForShowcase handle snapshots cleanly', () => {
  const mkCommit = (repo: string, sha: string, iso: string, title: string, author = 'IRedDragonICY'): LiveGitCommit => ({
    id: `${repo}@${sha.slice(0, 7)}`,
    sha,
    shortSha: sha.slice(0, 7),
    org: repo.startsWith('Yasvara-Devices/') ? 'Yasvara-Devices' : 'Yasvara',
    repoName: repo.split('/')[1],
    repoFullName: repo,
    branch: 'yasvara-17.2',
    author,
    timestampIso: iso,
    timestampMs: Date.parse(iso),
    dateLabel: iso.slice(0, 10),
    title,
    detail: '',
    verified: true,
    commitUrl: `https://github.com/${repo}/commit/${sha}`,
    repoUrl: `https://github.com/${repo}`,
    subsystem: repo.startsWith('Yasvara-Devices/') ? 'device' : 'rust-core',
    subsystemLabel: repo.startsWith('Yasvara-Devices/') ? 'Device Tree' : 'Rust Core',
    source: 'github-live',
  });

  const c1 = mkCommit('Yasvara/android_vendor_yasvara', 'aaaaaaa000', '2026-12-16T10:00:00Z', 'fix(rust): latest commit');
  const c2 = mkCommit('Yasvara/android_vendor_yasvara', 'bbbbbbb000', '2026-12-16T09:00:00Z', 'fix(rust): second in same repo');
  const c3 = mkCommit('Yasvara-Devices/android_device_xiaomi_onyx', 'ccccccc000', '2026-12-16T08:00:00Z', 'onyx: tune camera HAL');
  const cBot = mkCommit(
    'Yasvara/yasvara.github.io',
    'ddddddd000',
    '2026-12-16T11:00:00Z',
    'chore(data): refresh live Yasvara git commits snapshot',
    'github-actions[bot]',
  );

  const parsed = parseStaticGitSnapshot({
    generatedAt: '2026-12-16T11:05:00Z',
    orgRepoCounts: { Yasvara: 90, 'Yasvara-Devices': 12 },
    repos: [],
    commits: [c2, c1],
  });
  assert.ok(parsed);
  assert.equal(parsed.source, 'snapshot');
  assert.equal(parsed.orgRepoCounts.Yasvara, 90);
  assert.equal(parsed.commits[0].shortSha, 'aaaaaaa');

  const merged = mergeGitFeedSnapshots(
    {
      ...parsed,
      source: 'github-live',
      commits: [c3],
    },
    parsed,
  );
  assert.equal(merged.commits.length, 3);
  assert.equal(merged.commits[0].shortSha, 'aaaaaaa');

  // Showcase filters out bot commits and prefers repo diversity before taking second commit from same repo
  const showcase = selectRecentCommitsForShowcase([cBot, c1, c2, c3], 2);
  assert.equal(showcase.length, 2);
  assert.equal(showcase[0].shortSha, 'aaaaaaa');
  assert.equal(showcase[1].shortSha, 'ccccccc');
});
