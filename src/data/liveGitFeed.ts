import { AOSP_CHANGELOGS, AospChangelogSubsystem } from './aospPortalData';

export type YasvaraGitOrg = 'Yasvara' | 'Yasvara-Devices';

export const YASVARA_GIT_ORGS: readonly YasvaraGitOrg[] = ['Yasvara', 'Yasvara-Devices'] as const;

export interface LiveGitRepo {
  readonly org: YasvaraGitOrg;
  readonly name: string;
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly activeBranch: string;
  readonly pushedAt: string;
  readonly pushedAtMs: number;
  readonly htmlUrl: string;
  readonly description: string;
  readonly subsystem: Exclude<AospChangelogSubsystem, 'all'>;
  readonly subsystemLabel: string;
  readonly isEmpty: boolean;
}

export interface LiveGitCommit {
  readonly id: string;
  readonly sha: string;
  readonly shortSha: string;
  readonly org: YasvaraGitOrg;
  readonly repoName: string;
  readonly repoFullName: string;
  readonly branch: string;
  readonly author: string;
  readonly authorLogin?: string;
  readonly timestampIso: string;
  readonly timestampMs: number;
  readonly dateLabel: string;
  readonly title: string;
  readonly detail: string;
  readonly verified: boolean;
  readonly commitUrl: string;
  readonly repoUrl: string;
  readonly subsystem: Exclude<AospChangelogSubsystem, 'all'>;
  readonly subsystemLabel: string;
  readonly source: 'github-live' | 'baseline';
}

export interface LiveGitFeedSnapshot {
  readonly fetchedAt: number;
  readonly repos: readonly LiveGitRepo[];
  readonly commits: readonly LiveGitCommit[];
  readonly orgRepoCounts: Readonly<Record<YasvaraGitOrg, number>>;
  readonly loadedRepoFullNames: readonly string[];
  readonly source: 'github-live' | 'snapshot' | 'cached' | 'fallback';
  readonly rateLimited: boolean;
  readonly errorMessage?: string;
}

export interface LiveGitFilterOptions {
  readonly org: YasvaraGitOrg | 'ALL';
  readonly repoFullName: string | 'ALL';
  readonly subsystem: AospChangelogSubsystem;
  readonly query: string;
}

interface RawGitHubRepo {
  readonly name?: string;
  readonly full_name?: string;
  readonly default_branch?: string;
  readonly pushed_at?: string;
  readonly updated_at?: string;
  readonly html_url?: string;
  readonly description?: string | null;
  readonly size?: number;
  readonly archived?: boolean;
}

interface RawGitHubEvent {
  readonly type?: string;
  readonly repo?: { readonly name?: string };
  readonly payload?: {
    readonly ref?: string;
    readonly ref_type?: string;
  };
  readonly created_at?: string;
}

interface RawGitHubCommit {
  readonly sha?: string;
  readonly html_url?: string;
  readonly author?: { readonly login?: string } | null;
  readonly committer?: { readonly login?: string } | null;
  readonly commit?: {
    readonly message?: string;
    readonly author?: { readonly name?: string; readonly date?: string };
    readonly committer?: { readonly name?: string; readonly date?: string };
    readonly verification?: { readonly verified?: boolean };
  };
}

const CACHE_STORAGE_KEY = 'yasvara:live-git-feed:v1';
const CACHE_TTL_MS = 5 * 60 * 1000;
const INITIAL_REPOS_PER_ORG: Readonly<Record<YasvaraGitOrg, number>> = {
  Yasvara: 8,
  'Yasvara-Devices': 6,
};
const INITIAL_COMMITS_PER_REPO = 6;

const SUBSYSTEM_LABELS: Readonly<Record<Exclude<AospChangelogSubsystem, 'all'>, string>> = {
  security: 'Security',
  platform: 'Platform',
  framefx: 'framefx',
  'rust-core': 'Rust Core',
  device: 'Device Tree',
};

export function inferGitSubsystem(
  org: YasvaraGitOrg,
  repoName: string,
  commitTitle = '',
): { readonly subsystem: Exclude<AospChangelogSubsystem, 'all'>; readonly label: string } {
  const r = repoName.toLowerCase();
  const t = commitTitle.toLowerCase();

  if (
    org === 'Yasvara-Devices' ||
    r.includes('device_') ||
    r.includes('kernel_') ||
    r.includes('vendor_xiaomi') ||
    r.includes('hardware_xiaomi')
  ) {
    return { subsystem: 'device', label: SUBSYSTEM_LABELS.device };
  }
  if (r.includes('framefx') || r.includes('pentas') || t.includes('framefx') || t.includes('luwes') || t.includes('lepas')) {
    return { subsystem: 'framefx', label: SUBSYSTEM_LABELS.framefx };
  }
  if (
    r.includes('security') ||
    r.includes('permission') ||
    r.includes('sepolicy') ||
    r.includes('bionic') ||
    /\b(asb|cve|selinux|avb|keystore|attest)\b/i.test(t)
  ) {
    return { subsystem: 'security', label: SUBSYSTEM_LABELS.security };
  }
  if (
    r.includes('vendor_yasvara') ||
    r.includes('rust') ||
    r === 'yv' ||
    r === 'kawal' ||
    t.includes('rust') ||
    t.includes('sdm-ext') ||
    t.includes('pasang') ||
    t.includes('saring') ||
    t.includes('akar')
  ) {
    return { subsystem: 'rust-core', label: SUBSYSTEM_LABELS['rust-core'] };
  }
  return { subsystem: 'platform', label: SUBSYSTEM_LABELS.platform };
}

export function extractLatestBranchByRepo(events: readonly RawGitHubEvent[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const ev of events) {
    const repoName = ev.repo?.name;
    const rawRef = ev.payload?.ref;
    if (!repoName || !rawRef || map.has(repoName)) continue;
    if (ev.type === 'PushEvent') {
      const branch = rawRef.replace(/^refs\/heads\//, '').trim();
      if (branch) map.set(repoName, branch);
    } else if (ev.type === 'CreateEvent' && ev.payload?.ref_type === 'branch') {
      const branch = rawRef.replace(/^refs\/heads\//, '').trim();
      if (branch) map.set(repoName, branch);
    }
  }
  return map;
}

export function normalizeGitHubRepo(
  org: YasvaraGitOrg,
  raw: RawGitHubRepo,
  branchByRepo: ReadonlyMap<string, string>,
): LiveGitRepo | null {
  const name = raw.name?.trim();
  const fullName = raw.full_name?.trim() || (name ? `${org}/${name}` : '');
  if (!name || !fullName) return null;

  const defaultBranch = raw.default_branch?.trim() || 'main';
  const activeBranch = branchByRepo.get(fullName) || defaultBranch;
  const pushedAt = raw.pushed_at || raw.updated_at || new Date(0).toISOString();
  const pushedAtMs = Date.parse(pushedAt) || 0;
  const inferred = inferGitSubsystem(org, name);

  return {
    org,
    name,
    fullName,
    defaultBranch,
    activeBranch,
    pushedAt,
    pushedAtMs,
    htmlUrl: raw.html_url || `https://github.com/${fullName}`,
    description: (raw.description ?? '').trim(),
    subsystem: inferred.subsystem,
    subsystemLabel: inferred.label,
    isEmpty: (raw.size ?? 1) === 0,
  };
}

export function parseCommitMessage(rawMessage: string): { readonly title: string; readonly detail: string } {
  const lines = rawMessage
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd());

  const title = (lines[0] ?? '').trim() || 'Repository update';
  const bodyLines = lines
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^(signed-off-by|change-id|co-authored-by):/i.test(line));

  const joined = bodyLines.join(' ').replace(/\s+/g, ' ').trim();
  const detail = joined.length > 260 ? `${joined.slice(0, 257).trimEnd()}…` : joined;
  return { title, detail };
}

export function normalizeGitHubCommit(repo: LiveGitRepo, raw: RawGitHubCommit): LiveGitCommit | null {
  const sha = raw.sha?.trim();
  if (!sha || sha.length < 7) return null;

  const timestampIso =
    raw.commit?.committer?.date || raw.commit?.author?.date || repo.pushedAt || new Date(0).toISOString();
  const timestampMs = Date.parse(timestampIso) || 0;
  const dateLabel = timestampIso.slice(0, 10);
  const { title, detail } = parseCommitMessage(raw.commit?.message ?? '');
  const inferred = inferGitSubsystem(repo.org, repo.name, title);
  const author =
    raw.commit?.author?.name?.trim() ||
    raw.author?.login?.trim() ||
    raw.commit?.committer?.name?.trim() ||
    'Yasvara Contributor';

  return {
    id: `${repo.fullName}@${sha}`,
    sha,
    shortSha: sha.slice(0, 7),
    org: repo.org,
    repoName: repo.name,
    repoFullName: repo.fullName,
    branch: repo.activeBranch,
    author,
    authorLogin: raw.author?.login?.trim() || undefined,
    timestampIso,
    timestampMs,
    dateLabel,
    title,
    detail,
    verified: Boolean(raw.commit?.verification?.verified),
    commitUrl: raw.html_url || `https://github.com/${repo.fullName}/commit/${sha}`,
    repoUrl: repo.htmlUrl,
    subsystem: inferred.subsystem,
    subsystemLabel: inferred.label,
    source: 'github-live',
  };
}

export function mergeAndSortGitCommits(
  lists: readonly (readonly LiveGitCommit[])[],
): readonly LiveGitCommit[] {
  const byId = new Map<string, LiveGitCommit>();
  for (const list of lists) {
    for (const commit of list) {
      if (!byId.has(commit.id)) {
        byId.set(commit.id, commit);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.timestampMs - a.timestampMs);
}

export function formatExactGitTimestamp(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return iso;
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

export function formatRelativeGitTime(iso: string, nowMs = Date.now()): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || ms <= 0) return iso;
  const diffSec = Math.round((nowMs - ms) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo ago`;
  const diffYr = Math.floor(diffDay / 365);
  return `${diffYr}y ago`;
}

export function filterLiveGitCommits(
  commits: readonly LiveGitCommit[],
  options: LiveGitFilterOptions,
): readonly LiveGitCommit[] {
  const q = options.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  return commits.filter((c) => {
    if (options.org !== 'ALL' && c.org !== options.org) return false;
    if (options.repoFullName !== 'ALL' && c.repoFullName !== options.repoFullName) return false;
    if (options.subsystem !== 'all' && c.subsystem !== options.subsystem) return false;
    if (tokens.length === 0) return true;
    const haystack = `${c.shortSha} ${c.sha} ${c.org} ${c.repoFullName} ${c.branch} ${c.author} ${c.authorLogin ?? ''} ${c.subsystemLabel} ${c.title} ${c.detail}`.toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function buildBaselineGitCommits(): readonly LiveGitCommit[] {
  return AOSP_CHANGELOGS.map((entry) => {
    const isDevice = entry.subsystem === 'device';
    const org: YasvaraGitOrg = isDevice ? 'Yasvara-Devices' : 'Yasvara';
    const repoName = entry.repo.replace(/\//g, '_').replace(/\s+·.*$/, '');
    const fullName = `${org}/${repoName}`;
    const iso = `${entry.date}T12:00:00Z`;
    return {
      id: `baseline:${entry.id}`,
      sha: entry.commit,
      shortSha: entry.commit.slice(0, 7),
      org,
      repoName: entry.repo,
      repoFullName: fullName,
      branch: 'yasvara-17.0',
      author: 'IRedDragonICY',
      authorLogin: 'IRedDragonICY',
      timestampIso: iso,
      timestampMs: Date.parse(iso) || 0,
      dateLabel: entry.date,
      title: entry.title,
      detail: entry.detail,
      verified: true,
      commitUrl: `https://github.com/${org}`,
      repoUrl: `https://github.com/${org}`,
      subsystem: entry.subsystem,
      subsystemLabel: entry.subsystemLabel,
      source: 'baseline',
    };
  });
}

let memorySnapshot: LiveGitFeedSnapshot | null = null;
const repoCommitCache = new Map<string, readonly LiveGitCommit[]>();

function readCachedSnapshot(): LiveGitFeedSnapshot | null {
  if (memorySnapshot && Date.now() - memorySnapshot.fetchedAt < CACHE_TTL_MS) {
    return memorySnapshot;
  }
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveGitFeedSnapshot;
    if (!parsed || !Array.isArray(parsed.repos) || !Array.isArray(parsed.commits)) return null;
    if (Date.now() - parsed.fetchedAt < CACHE_TTL_MS) {
      memorySnapshot = { ...parsed, source: 'cached' };
      return memorySnapshot;
    }
  } catch {
    return null;
  }
  return null;
}

function writeCachedSnapshot(snapshot: LiveGitFeedSnapshot): void {
  memorySnapshot = snapshot;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

async function fetchGitHubJson<T>(
  url: string,
  signal?: AbortSignal,
): Promise<{ readonly ok: boolean; readonly status: number; readonly data: T | null }> {
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
    signal,
  });
  if (!res.ok) {
    return { ok: false, status: res.status, data: null };
  }
  const data = (await res.json()) as T;
  return { ok: true, status: res.status, data };
}

let staticSnapshotCache: LiveGitFeedSnapshot | null = null;
let staticSnapshotPromise: Promise<LiveGitFeedSnapshot | null> | null = null;

export function parseStaticGitSnapshot(raw: unknown): LiveGitFeedSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.commits) || obj.commits.length === 0) return null;

  const repos: LiveGitRepo[] = Array.isArray(obj.repos)
    ? (obj.repos as LiveGitRepo[]).filter(
        (r) =>
          Boolean(r) &&
          typeof r.fullName === 'string' &&
          typeof r.activeBranch === 'string' &&
          (r.org === 'Yasvara' || r.org === 'Yasvara-Devices'),
      )
    : [];

  const commits: LiveGitCommit[] = (obj.commits as LiveGitCommit[]).filter(
    (c) =>
      Boolean(c) &&
      typeof c.sha === 'string' &&
      typeof c.shortSha === 'string' &&
      typeof c.repoFullName === 'string' &&
      typeof c.title === 'string' &&
      typeof c.commitUrl === 'string' &&
      (c.org === 'Yasvara' || c.org === 'Yasvara-Devices'),
  );

  if (commits.length === 0) return null;

  const sortedCommits = mergeAndSortGitCommits([commits]);
  const countsObj = (obj.orgRepoCounts ?? {}) as Record<string, unknown>;
  const yasvaraCount =
    typeof countsObj.Yasvara === 'number'
      ? countsObj.Yasvara
      : repos.filter((r) => r.org === 'Yasvara').length;
  const devicesCount =
    typeof countsObj['Yasvara-Devices'] === 'number'
      ? countsObj['Yasvara-Devices']
      : repos.filter((r) => r.org === 'Yasvara-Devices').length;

  const loadedRepoFullNames = Array.isArray(obj.loadedRepoFullNames)
    ? (obj.loadedRepoFullNames as unknown[]).filter((x): x is string => typeof x === 'string')
    : Array.from(new Set(sortedCommits.map((c) => c.repoFullName)));

  const fetchedAt =
    typeof obj.fetchedAt === 'number' && obj.fetchedAt > 0
      ? obj.fetchedAt
      : typeof obj.generatedAt === 'string' && Number.isFinite(Date.parse(obj.generatedAt))
        ? Date.parse(obj.generatedAt)
        : sortedCommits[0]?.timestampMs || Date.now();

  return {
    fetchedAt,
    repos: [...repos].sort((a, b) => b.pushedAtMs - a.pushedAtMs),
    commits: sortedCommits,
    orgRepoCounts: {
      Yasvara: yasvaraCount,
      'Yasvara-Devices': devicesCount,
    },
    loadedRepoFullNames,
    source: 'snapshot',
    rateLimited: false,
  };
}

export function mergeGitFeedSnapshots(
  primary: LiveGitFeedSnapshot,
  secondary: LiveGitFeedSnapshot | null,
): LiveGitFeedSnapshot {
  if (!secondary) return primary;
  const repoMap = new Map<string, LiveGitRepo>();
  for (const r of secondary.repos) repoMap.set(r.fullName, r);
  for (const r of primary.repos) repoMap.set(r.fullName, r);
  const repos = Array.from(repoMap.values()).sort((a, b) => b.pushedAtMs - a.pushedAtMs);

  const commits = mergeAndSortGitCommits([primary.commits, secondary.commits]);
  const loadedSet = new Set<string>([...secondary.loadedRepoFullNames, ...primary.loadedRepoFullNames]);

  return {
    fetchedAt: Math.max(primary.fetchedAt, secondary.fetchedAt),
    repos,
    commits,
    orgRepoCounts: {
      Yasvara: Math.max(primary.orgRepoCounts.Yasvara, secondary.orgRepoCounts.Yasvara),
      'Yasvara-Devices': Math.max(
        primary.orgRepoCounts['Yasvara-Devices'],
        secondary.orgRepoCounts['Yasvara-Devices'],
      ),
    },
    loadedRepoFullNames: Array.from(loadedSet),
    source: primary.source,
    rateLimited: primary.rateLimited,
    errorMessage: primary.errorMessage,
  };
}

export function selectRecentCommitsForShowcase(
  commits: readonly LiveGitCommit[],
  maxCount: number,
): readonly LiveGitCommit[] {
  if (maxCount <= 0 || commits.length === 0) return [];
  const clean = commits
    .filter(
      (c) =>
        c.author !== 'github-actions[bot]' &&
        !/^chore\(data\):\s*refresh live yasvara git commits snapshot/i.test(c.title),
    )
    .sort((a, b) => b.timestampMs - a.timestampMs);

  const picked: LiveGitCommit[] = [];
  const usedIds = new Set<string>();
  const seenRepos = new Set<string>();

  // Pass 1: maximize repository diversity so visitors see activity across core ROM & device trees
  for (const commit of clean) {
    if (picked.length >= maxCount) break;
    if (seenRepos.has(commit.repoFullName)) continue;
    seenRepos.add(commit.repoFullName);
    usedIds.add(commit.id);
    picked.push(commit);
  }

  // Pass 2: fill any remaining slots chronologically if fewer distinct repos are available
  if (picked.length < maxCount) {
    for (const commit of clean) {
      if (picked.length >= maxCount) break;
      if (usedIds.has(commit.id)) continue;
      usedIds.add(commit.id);
      picked.push(commit);
    }
  }

  return picked;
}

export async function fetchStaticGitSnapshot(
  signal?: AbortSignal,
): Promise<LiveGitFeedSnapshot | null> {
  if (staticSnapshotCache) return staticSnapshotCache;
  if (staticSnapshotPromise) return staticSnapshotPromise;

  staticSnapshotPromise = (async () => {
    try {
      const res = await fetch('/data/git-commits.json', {
        headers: { Accept: 'application/json' },
        signal,
      });
      if (!res.ok) return null;
      const raw = (await res.json()) as unknown;
      const parsed = parseStaticGitSnapshot(raw);
      if (parsed) {
        staticSnapshotCache = parsed;
      }
      return parsed;
    } catch {
      return null;
    } finally {
      staticSnapshotPromise = null;
    }
  })();

  return staticSnapshotPromise;
}

export async function fetchInstantYasvaraGitSnapshot(
  signal?: AbortSignal,
): Promise<LiveGitFeedSnapshot> {
  const cached = readCachedSnapshot();
  if (cached && cached.commits.length > 0) return cached;
  const staticSnap = await fetchStaticGitSnapshot(signal);
  if (staticSnap && staticSnap.commits.length > 0) return staticSnap;
  return {
    fetchedAt: Date.now(),
    repos: [],
    commits: buildBaselineGitCommits(),
    orgRepoCounts: { Yasvara: 0, 'Yasvara-Devices': 0 },
    loadedRepoFullNames: [],
    source: 'fallback',
    rateLimited: false,
  };
}

const STATIC_SNAPSHOT_FRESH_MS = 6 * 60 * 60 * 1000;

export async function fetchLiveYasvaraGitFeed(opts?: {
  readonly forceRefresh?: boolean;
  readonly signal?: AbortSignal;
}): Promise<LiveGitFeedSnapshot> {
  if (!opts?.forceRefresh) {
    const cached = readCachedSnapshot();
    if (cached) return cached;
  }

  const staticSnap = await fetchStaticGitSnapshot(opts?.signal);
  if (
    !opts?.forceRefresh &&
    staticSnap &&
    staticSnap.commits.length > 0 &&
    Date.now() - staticSnap.fetchedAt < STATIC_SNAPSHOT_FRESH_MS
  ) {
    return staticSnap;
  }

  let rateLimited = false;

  try {
    // 4 lightweight requests discover all repositories & active pushed branches across both GitHub orgs
    const [yasvaraReposRes, devicesReposRes, yasvaraEventsRes, devicesEventsRes] = await Promise.all([
      fetchGitHubJson<RawGitHubRepo[]>(
        'https://api.github.com/orgs/Yasvara/repos?sort=pushed&direction=desc&per_page=100',
        opts?.signal,
      ),
      fetchGitHubJson<RawGitHubRepo[]>(
        'https://api.github.com/orgs/Yasvara-Devices/repos?sort=pushed&direction=desc&per_page=100',
        opts?.signal,
      ),
      fetchGitHubJson<RawGitHubEvent[]>(
        'https://api.github.com/orgs/Yasvara/events?per_page=100',
        opts?.signal,
      ),
      fetchGitHubJson<RawGitHubEvent[]>(
        'https://api.github.com/orgs/Yasvara-Devices/events?per_page=100',
        opts?.signal,
      ),
    ]);

    if (
      yasvaraReposRes.status === 403 ||
      yasvaraReposRes.status === 429 ||
      devicesReposRes.status === 403 ||
      devicesReposRes.status === 429
    ) {
      rateLimited = true;
    }

    const branchByRepo = new Map<string, string>([
      ...extractLatestBranchByRepo(yasvaraEventsRes.data ?? []),
      ...extractLatestBranchByRepo(devicesEventsRes.data ?? []),
    ]);

    const yasvaraRepos = (yasvaraReposRes.data ?? [])
      .map((r) => normalizeGitHubRepo('Yasvara', r, branchByRepo))
      .filter((r): r is LiveGitRepo => r !== null);

    const deviceRepos = (devicesReposRes.data ?? [])
      .map((r) => normalizeGitHubRepo('Yasvara-Devices', r, branchByRepo))
      .filter((r): r is LiveGitRepo => r !== null);

    const allRepos = [...yasvaraRepos, ...deviceRepos].sort((a, b) => b.pushedAtMs - a.pushedAtMs);

    if (allRepos.length === 0) {
      if (staticSnap) {
        return {
          ...staticSnap,
          rateLimited,
          errorMessage: rateLimited
            ? 'GitHub public API rate limit reached (60 req/hr). Showing synced CI snapshot.'
            : undefined,
        };
      }
      throw new Error(
        rateLimited
          ? 'GitHub public API rate limit reached (60 req/hr). Showing verified baseline changelog.'
          : 'Unable to reach GitHub API right now. Showing verified baseline changelog.',
      );
    }

    // Fetch real commits from the most recently pushed repos in BOTH Yasvara and Yasvara-Devices
    const targetRepos: LiveGitRepo[] = [
      ...yasvaraRepos.filter((r) => !r.isEmpty).slice(0, INITIAL_REPOS_PER_ORG.Yasvara),
      ...deviceRepos.filter((r) => !r.isEmpty).slice(0, INITIAL_REPOS_PER_ORG['Yasvara-Devices']),
    ];

    const commitBatches = await Promise.all(
      targetRepos.map(async (repo) => {
        const cacheKey = `${repo.fullName}@${repo.activeBranch}`;
        if (!opts?.forceRefresh && repoCommitCache.has(cacheKey)) {
          return { repo, commits: repoCommitCache.get(cacheKey) ?? [] };
        }
        const url = `https://api.github.com/repos/${repo.fullName}/commits?sha=${encodeURIComponent(repo.activeBranch)}&per_page=${INITIAL_COMMITS_PER_REPO}`;
        const res = await fetchGitHubJson<RawGitHubCommit[]>(url, opts?.signal);
        if (res.status === 403 || res.status === 429) {
          rateLimited = true;
          return { repo, commits: [] as readonly LiveGitCommit[] };
        }
        const parsed = (res.data ?? [])
          .map((c) => normalizeGitHubCommit(repo, c))
          .filter((c): c is LiveGitCommit => c !== null);
        if (parsed.length > 0) {
          repoCommitCache.set(cacheKey, parsed);
        }
        return { repo, commits: parsed };
      }),
    );

    const mergedCommits = mergeAndSortGitCommits(commitBatches.map((b) => b.commits));
    const loadedRepoFullNames = commitBatches
      .filter((b) => b.commits.length > 0)
      .map((b) => b.repo.fullName);

    const liveSnapshot: LiveGitFeedSnapshot = {
      fetchedAt: Date.now(),
      repos: allRepos,
      commits: mergedCommits.length > 0 ? mergedCommits : staticSnap?.commits ?? buildBaselineGitCommits(),
      orgRepoCounts: {
        Yasvara: yasvaraRepos.length,
        'Yasvara-Devices': deviceRepos.length,
      },
      loadedRepoFullNames,
      source: mergedCommits.length > 0 ? 'github-live' : staticSnap ? 'snapshot' : 'fallback',
      rateLimited,
      errorMessage: rateLimited
        ? 'GitHub API rate limit partially reached — merged with synced CI snapshot.'
        : undefined,
    };

    const finalSnapshot = mergeGitFeedSnapshots(liveSnapshot, staticSnap);

    if (finalSnapshot.commits.length > 0 && finalSnapshot.source === 'github-live') {
      writeCachedSnapshot(finalSnapshot);
    }
    return finalSnapshot;
  } catch (err) {
    if (memorySnapshot && memorySnapshot.commits.length > 0) {
      return {
        ...memorySnapshot,
        source: 'cached',
        rateLimited,
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Network unavailable — showing last synced GitHub commit snapshot.',
      };
    }

    if (staticSnap && staticSnap.commits.length > 0) {
      return {
        ...staticSnap,
        source: 'snapshot',
        rateLimited,
      };
    }

    return {
      fetchedAt: Date.now(),
      repos: [],
      commits: buildBaselineGitCommits(),
      orgRepoCounts: { Yasvara: 0, 'Yasvara-Devices': 0 },
      loadedRepoFullNames: [],
      source: 'fallback',
      rateLimited,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Unable to sync live GitHub commits — showing baseline changelog.',
    };
  }
}

export async function fetchRepoCommitsOnDemand(
  repo: LiveGitRepo,
  opts?: { readonly perPage?: number; readonly forceRefresh?: boolean; readonly signal?: AbortSignal },
): Promise<{
  readonly commits: readonly LiveGitCommit[];
  readonly rateLimited: boolean;
  readonly errorMessage?: string;
}> {
  const perPage = opts?.perPage ?? 20;
  const cacheKey = `${repo.fullName}@${repo.activeBranch}:${perPage}`;
  if (!opts?.forceRefresh && repoCommitCache.has(cacheKey)) {
    return { commits: repoCommitCache.get(cacheKey) ?? [], rateLimited: false };
  }

  try {
    const url = `https://api.github.com/repos/${repo.fullName}/commits?sha=${encodeURIComponent(repo.activeBranch)}&per_page=${perPage}`;
    const res = await fetchGitHubJson<RawGitHubCommit[]>(url, opts?.signal);
    if (res.status === 403 || res.status === 429) {
      return {
        commits: [],
        rateLimited: true,
        errorMessage: 'GitHub API rate limit reached (60 req/hr). Try again shortly.',
      };
    }
    if (!res.ok || !Array.isArray(res.data)) {
      return {
        commits: [],
        rateLimited: false,
        errorMessage: `No commits available for ${repo.fullName}@${repo.activeBranch}.`,
      };
    }
    const parsed = res.data
      .map((c) => normalizeGitHubCommit(repo, c))
      .filter((c): c is LiveGitCommit => c !== null);
    repoCommitCache.set(cacheKey, parsed);
    return { commits: parsed, rateLimited: false };
  } catch {
    return {
      commits: [],
      rateLimited: false,
      errorMessage: `Failed to fetch commits for ${repo.fullName}.`,
    };
  }
}
