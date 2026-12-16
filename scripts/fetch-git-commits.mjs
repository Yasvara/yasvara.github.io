#!/usr/bin/env node
/**
 * Fetches recent live commits across github.com/Yasvara and github.com/Yasvara-Devices
 * and writes a static zero-rate-limit snapshot to public/data/git-commits.json.
 *
 * Uses GITHUB_TOKEN when available (GitHub Actions: 5,000 req/hr) and falls back cleanly
 * without overwriting an existing snapshot if the API is unreachable.
 */
import fs from 'node:fs';
import path from 'node:path';

const ORGS = ['Yasvara', 'Yasvara-Devices'];
const REPOS_PER_ORG = { Yasvara: 12, 'Yasvara-Devices': 8 };
const COMMITS_PER_REPO = 8;
const MAX_TOTAL_COMMITS = 96;
const OUT_FILE = path.resolve(process.cwd(), 'public/data/git-commits.json');

const SUBSYSTEM_LABELS = {
  security: 'Security',
  platform: 'Platform',
  framefx: 'framefx',
  'rust-core': 'Rust Core',
  device: 'Device Tree',
};

function inferSubsystem(org, repoName, commitTitle = '') {
  const r = String(repoName || '').toLowerCase();
  const t = String(commitTitle || '').toLowerCase();
  if (org === 'Yasvara-Devices' || r.includes('onyx') || r.includes('device_') || r.includes('kernel_')) {
    return { subsystem: 'device', label: SUBSYSTEM_LABELS.device };
  }
  if (r.includes('framefx') || r.includes('pentas') || t.includes('framefx') || t.includes('lepas') || t.includes('luwes')) {
    return { subsystem: 'framefx', label: SUBSYSTEM_LABELS.framefx };
  }
  if (r.includes('security') || t.includes('asb') || t.includes('avb') || t.includes('ed25519') || t.includes('sepolicy')) {
    return { subsystem: 'security', label: SUBSYSTEM_LABELS.security };
  }
  if (
    r.includes('vendor_yasvara') ||
    r.includes('thermal') ||
    r.includes('akar') ||
    r.includes('saring') ||
    r.includes('rust') ||
    t.includes('rust') ||
    t.includes('sdm-ext')
  ) {
    return { subsystem: 'rust-core', label: SUBSYSTEM_LABELS['rust-core'] };
  }
  return { subsystem: 'platform', label: SUBSYSTEM_LABELS.platform };
}

function parseCommitMessage(raw) {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.trim());
  const title = lines.find((l) => l.length > 0) || 'Commit update';
  const rest = lines
    .slice(1)
    .filter(
      (l) =>
        l.length > 0 &&
        !/^(Signed-off-by|Change-Id|Co-authored-by|Reviewed-by|Tested-by|Acked-by):/i.test(l),
    );
  const detail = rest.join(' ').slice(0, 220);
  return { title: title.slice(0, 140), detail };
}

function extractLatestBranchByRepo(events) {
  const map = new Map();
  if (!Array.isArray(events)) return map;
  for (const ev of events) {
    const repoName = ev?.repo?.name;
    if (!repoName || map.has(repoName)) continue;
    if (ev.type === 'PushEvent' && typeof ev.payload?.ref === 'string') {
      const ref = ev.payload.ref;
      if (ref.startsWith('refs/heads/')) {
        map.set(repoName, ref.slice('refs/heads/'.length));
      }
    } else if (ev.type === 'CreateEvent' && ev.payload?.ref_type === 'branch' && typeof ev.payload?.ref === 'string') {
      map.set(repoName, ev.payload.ref);
    }
  }
  return map;
}

async function fetchJson(url) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'yasvara-aosp-snapshot-bot',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    return { ok: false, status: res.status, data: null };
  }
  return { ok: true, status: res.status, data: await res.json() };
}

function normalizeRepo(org, raw, branchMap) {
  if (!raw || !raw.name || raw.archived) return null;
  const fullName = raw.full_name || `${org}/${raw.name}`;
  const defaultBranch = raw.default_branch || 'main';
  const activeBranch = branchMap.get(fullName) || defaultBranch;
  const pushedAt = raw.pushed_at || raw.updated_at || new Date().toISOString();
  const pushedAtMs = Date.parse(pushedAt) || 0;
  const sub = inferSubsystem(org, raw.name, raw.description || '');
  return {
    org,
    name: raw.name,
    fullName,
    defaultBranch,
    activeBranch,
    pushedAt,
    pushedAtMs,
    htmlUrl: raw.html_url || `https://github.com/${fullName}`,
    description: raw.description || '',
    subsystem: sub.subsystem,
    subsystemLabel: sub.label,
    isEmpty: Number(raw.size || 0) === 0,
  };
}

function normalizeCommit(repo, raw) {
  const sha = raw?.sha;
  if (!sha || typeof sha !== 'string') return null;
  const shortSha = sha.slice(0, 7);
  const { title, detail } = parseCommitMessage(raw.commit?.message || '');
  const author =
    raw.author?.login ||
    raw.commit?.author?.name ||
    raw.committer?.login ||
    raw.commit?.committer?.name ||
    'IRedDragonICY';
  if (
    author === 'github-actions[bot]' ||
    /^chore\(data\):\s*refresh live yasvara git commits snapshot/i.test(title)
  ) {
    return null;
  }
  const timestampIso =
    raw.commit?.committer?.date || raw.commit?.author?.date || repo.pushedAt || new Date().toISOString();
  const timestampMs = Date.parse(timestampIso) || 0;
  const dateLabel = timestampIso.slice(0, 10);
  const sub = inferSubsystem(repo.org, repo.name, title);
  return {
    id: `${repo.fullName}@${shortSha}`,
    sha,
    shortSha,
    org: repo.org,
    repoName: repo.name,
    repoFullName: repo.fullName,
    branch: repo.activeBranch,
    author,
    authorLogin: raw.author?.login || undefined,
    timestampIso,
    timestampMs,
    dateLabel,
    title,
    detail,
    verified: Boolean(raw.commit?.verification?.verified),
    commitUrl: raw.html_url || `https://github.com/${repo.fullName}/commit/${sha}`,
    repoUrl: repo.htmlUrl,
    subsystem: sub.subsystem,
    subsystemLabel: sub.label,
    source: 'github-live',
  };
}

async function main() {
  const [yReposRes, dReposRes, yEventsRes, dEventsRes] = await Promise.all([
    fetchJson('https://api.github.com/orgs/Yasvara/repos?sort=pushed&direction=desc&per_page=100'),
    fetchJson('https://api.github.com/orgs/Yasvara-Devices/repos?sort=pushed&direction=desc&per_page=100'),
    fetchJson('https://api.github.com/orgs/Yasvara/events?per_page=100'),
    fetchJson('https://api.github.com/orgs/Yasvara-Devices/events?per_page=100'),
  ]);

  const branchByRepo = new Map([
    ...extractLatestBranchByRepo(yEventsRes.data),
    ...extractLatestBranchByRepo(dEventsRes.data),
  ]);

  const yRepos = (Array.isArray(yReposRes.data) ? yReposRes.data : [])
    .map((r) => normalizeRepo('Yasvara', r, branchByRepo))
    .filter(Boolean);
  const dRepos = (Array.isArray(dReposRes.data) ? dReposRes.data : [])
    .map((r) => normalizeRepo('Yasvara-Devices', r, branchByRepo))
    .filter(Boolean);

  const allRepos = [...yRepos, ...dRepos].sort((a, b) => b.pushedAtMs - a.pushedAtMs);
  if (allRepos.length === 0) {
    console.warn(
      `[fetch-git-commits] GitHub API returned 0 repos (statuses: Yasvara=${yReposRes.status}, Yasvara-Devices=${dReposRes.status}). Keeping existing snapshot.`,
    );
    process.exitCode = 0;
    return;
  }

  const targetRepos = [
    ...yRepos.filter((r) => !r.isEmpty).slice(0, REPOS_PER_ORG.Yasvara),
    ...dRepos.filter((r) => !r.isEmpty).slice(0, REPOS_PER_ORG['Yasvara-Devices']),
  ];

  const batches = await Promise.all(
    targetRepos.map(async (repo) => {
      const url = `https://api.github.com/repos/${repo.fullName}/commits?sha=${encodeURIComponent(repo.activeBranch)}&per_page=${COMMITS_PER_REPO}`;
      const res = await fetchJson(url);
      if (!res.ok || !Array.isArray(res.data)) return { repo, commits: [] };
      const commits = res.data.map((c) => normalizeCommit(repo, c)).filter(Boolean);
      return { repo, commits };
    }),
  );

  const dedup = new Map();
  for (const batch of batches) {
    for (const c of batch.commits) {
      const key = `${c.repoFullName}:${c.sha}`;
      if (!dedup.has(key)) dedup.set(key, c);
    }
  }

  const commits = Array.from(dedup.values())
    .sort((a, b) => b.timestampMs - a.timestampMs)
    .slice(0, MAX_TOTAL_COMMITS);

  if (commits.length === 0) {
    console.warn('[fetch-git-commits] No commits fetched. Keeping existing snapshot.');
    return;
  }

  const snapshot = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    fetchedAt: Date.now(),
    orgs: ORGS,
    orgRepoCounts: {
      Yasvara: yRepos.length,
      'Yasvara-Devices': dRepos.length,
    },
    loadedRepoFullNames: batches.filter((b) => b.commits.length > 0).map((b) => b.repo.fullName),
    repos: allRepos,
    commits,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
  console.log(
    `[fetch-git-commits] Wrote ${commits.length} real commits across ${snapshot.loadedRepoFullNames.length} repos (${allRepos.length} total repos) -> ${path.relative(process.cwd(), OUT_FILE)}`,
  );
}

main().catch((err) => {
  console.error('[fetch-git-commits] Failed:', err instanceof Error ? err.message : String(err));
  process.exitCode = 0;
});
