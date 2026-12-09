#!/usr/bin/env node
/**
 * Universal Zero-Hardcoded Android Jetpack Compose -> Browser IR Compiler
 * -----------------------------------------------------------------------
 * Compiles ANY Android Jetpack Compose repository into an executable
 * `CompiledComposeBundle` (`UniversalComposeAppIR[]` + Android VectorDrawables):
 *   - Auto-discovers `AndroidManifest.xml` (launcher Activity, all Activities, app label)
 *   - Auto-discovers ALL `res/values/strings*.xml`
 *   - Auto-discovers UI-reachable `.kt` files via universal import-graph BFS from Launcher
 *   - Auto-discovers ALL `res/drawable/*.xml` VectorDrawables referenced in compiled `.kt`
 *   - ZERO hardcoded app names, screens, routes, icons, or string variables!
 *
 * Output:
 *   - /public/data/compiled-apps.json
 *   - /src/data/compiledApps.ts
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { compileUniversalComposeApp, parseLauncherActivityFromManifest } from '../src/compose/kotlinCompiler.ts';

const execFileAsync = promisify(execFile);

const ROOT = process.cwd();
const OUT_JSON = path.join(ROOT, 'public/data/compiled-apps.json');
const OUT_TS = path.join(ROOT, 'src/data/compiledApps.ts');
const REPO_CACHE = '/tmp/yasvara-repos';

/**
 * Default repositories to compile (can be replaced/extended with ANY Android Compose repo!).
 * Nothing below this list knows anything specific about these repos.
 */
const TARGET_REPOS = [
  { id: 'laras', repo: 'Yasvara/android_packages_apps_Laras', branch: 'yasvara-17.0' },
  { id: 'pentas', repo: 'Yasvara/android_packages_apps_Pentas', branch: 'yasvara-17.0' },
];

// ---------------------------------------------------------------------------
// 1. Generic Git Sync & Filesystem Discovery
// ---------------------------------------------------------------------------

async function syncGitRepo(ownerRepo, branch, cacheName) {
  const targetDir = path.join(REPO_CACHE, cacheName);
  const url = `https://github.com/${ownerRepo}.git`;
  await mkdir(REPO_CACHE, { recursive: true });

  if (existsSync(path.join(targetDir, '.git'))) {
    try {
      await execFileAsync('git', ['-C', targetDir, 'fetch', '--depth', '1', 'origin', branch], { timeout: 15000 });
      await execFileAsync('git', ['-C', targetDir, 'reset', '--hard', 'FETCH_HEAD'], { timeout: 10000 });
    } catch {
      // Offline / cached clone remains valid
    }
  } else {
    await execFileAsync('git', ['clone', '--depth', '1', '--branch', branch, url, targetDir], { timeout: 30000 });
  }

  const { stdout: shaOut } = await execFileAsync('git', ['-C', targetDir, 'rev-parse', '--short=7', 'HEAD']);
  return { dir: targetDir, commit: shaOut.trim() };
}

async function listFilesRecursive(dir, predicate, out = []) {
  if (!existsSync(dir)) return out;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.name === '.git' || e.name === 'build' || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      await listFilesRecursive(full, predicate, out);
    } else if (predicate(full, e.name)) {
      out.push(full);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Generic Android XML Resource Parsers (strings*.xml & VectorDrawables)
// ---------------------------------------------------------------------------

function unescapeAndroidXml(s) {
  return s
    .replace(/<\/?xliff:g\b[^>]*>/g, '')
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseStringsXml(xmlText, out) {
  const re = /<string\b[^>]*\bname="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
  let m;
  while ((m = re.exec(xmlText)) !== null) {
    out[m[1]] = unescapeAndroidXml(m[2]);
  }
}

function parseVectorDrawableXml(xml) {
  if (!xml.includes('<vector')) return null;
  const vwM = /android:viewportWidth="([\d.]+)"/.exec(xml);
  const vhM = /android:viewportHeight="([\d.]+)"/.exec(xml);
  const viewportW = vwM ? Number(vwM[1]) : 24;
  const viewportH = vhM ? Number(vhM[1]) : 24;
  const paths = [];
  const pathRe = /<path\b([\s\S]*?)\/>/g;
  let pm;
  while ((pm = pathRe.exec(xml)) !== null) {
    const attrs = pm[1];
    const dM = /android:pathData="([^"]+)"/.exec(attrs);
    if (!dM) continue;
    const fillM = /android:fillColor="([^"]+)"/.exec(attrs);
    const strokeM = /android:strokeColor="([^"]+)"/.exec(attrs);
    const swM = /android:strokeWidth="([\d.]+)"/.exec(attrs);
    const alphaM = /android:fillAlpha="([\d.]+)"/.exec(attrs);
    paths.push({
      d: dM[1].replace(/\s+/g, ' ').trim(),
      ...(fillM ? { fill: fillM[1] } : {}),
      ...(strokeM ? { stroke: strokeM[1] } : {}),
      ...(swM ? { strokeWidth: Number(swM[1]) } : {}),
      ...(alphaM ? { alpha: Number(alphaM[1]) } : {}),
    });
  }
  return paths.length > 0 ? { viewportW, viewportH, paths } : null;
}

// ---------------------------------------------------------------------------
// 3. Universal BFS UI-Reachability Collector (Works on ANY Android Compose Repo)
// ---------------------------------------------------------------------------

async function discoverUiKotlinFiles(repoDir, allKtPaths, manifestXml) {
  const launcherActivity = parseLauncherActivityFromManifest(manifestXml);

  const loaded = await Promise.all(
    allKtPaths.map(async (fullPath) => {
      const content = await readFile(fullPath, 'utf8');
      const relPath = path.relative(repoDir, fullPath).replace(/\\/g, '/');
      const pkgM = /^package\s+([A-Za-z0-9_.]+)/m.exec(content);
      const pkg = pkgM ? pkgM[1] : '';
      const decls = new Set();
      const declRe =
        /(?:^|\n)\s*(?:(?:public|private|protected|internal|open|sealed|data|enum|abstract|inline|suspend|const|override)\s+)*(?:class|interface|object|fun|val)\s+(?:<[^>]+>\s*)?(?:[A-Za-z0-9_<>]+\.)?([A-Za-z0-9_]+)/g;
      let dm;
      while ((dm = declRe.exec(content)) !== null) {
        decls.add(dm[1]);
      }
      return { relPath, content, pkg, decls };
    }),
  );

  const byFqn = new Map();
  const byPkg = new Map();
  const byShort = new Map();
  for (const f of loaded) {
    if (!byPkg.has(f.pkg)) byPkg.set(f.pkg, []);
    byPkg.get(f.pkg).push(f);
    for (const sym of f.decls) {
      const fqn = f.pkg ? `${f.pkg}.${sym}` : sym;
      if (!byFqn.has(fqn)) byFqn.set(fqn, []);
      byFqn.get(fqn).push(f);
      if (!byShort.has(sym)) byShort.set(sym, []);
      byShort.get(sym).push(f);
    }
  }

  const queue = [];
  const dist = new Map();
  const enqueue = (f, d) => {
    if (!f || dist.has(f.relPath)) return;
    dist.set(f.relPath, d);
    queue.push(f);
  };

  const isUiRelevant = (f) => {
    if (/\/(service|receiver|provider|worker|jni|overlay|debug|test|androidTest)\//i.test(f.relPath)) return false;
    if (f.content.includes('@Composable')) return true;
    if (/\/(data|repo|repository|network|db|database|ml|onnx|gl|audio|ipc|bridge)\//i.test(f.relPath)) return false;
    if (/(ViewModel|Repository|Service|Receiver|Client|Bridge|Jni|Renderer|SurfaceView|Provider|Manager)\.kt$/i.test(f.relPath)) {
      return false;
    }
    return /(?:enum\s+class|sealed\s+|object\s+|data\s+class)/.test(f.content);
  };

  const importRe = /^import\s+([A-Za-z0-9_.]+)(?:\.\*)?\s*$/gm;
  const expandNode = (cur, d, maxPerNode) => {
    const lastImportIdx = cur.content.lastIndexOf('\nimport ');
    const bodyStart = lastImportIdx >= 0 ? cur.content.indexOf('\n', lastImportIdx + 1) : 0;
    const bodyText = cur.content.slice(Math.max(0, bodyStart));

    const scored = new Map();
    const consider = (t, symName) => {
      if (dist.has(t.relPath) || !isUiRelevant(t)) return;
      const idx = symName ? bodyText.indexOf(symName) : -1;
      const pos = idx >= 0 ? idx : bodyText.length + 1000;
      const prev = scored.get(t.relPath);
      if (!prev || pos < prev.pos) scored.set(t.relPath, { file: t, pos });
    };

    importRe.lastIndex = 0;
    let im;
    while ((im = importRe.exec(cur.content)) !== null) {
      const imp = im[1];
      const symName = imp.includes('.') ? imp.slice(imp.lastIndexOf('.') + 1) : imp;
      const targets = byFqn.get(imp) ?? byPkg.get(imp) ?? [];
      for (const t of targets) consider(t, symName);
    }
    for (const sib of byPkg.get(cur.pkg) ?? []) {
      if (dist.has(sib.relPath) || !isUiRelevant(sib)) continue;
      for (const sym of sib.decls) {
        if (sym.length >= 4 && bodyText.includes(sym)) consider(sib, sym);
      }
    }

    const ordered = [...scored.values()].sort((a, b) => {
      const ac = a.file.content.includes('@Composable') ? 0 : 1;
      const bc = b.file.content.includes('@Composable') ? 0 : 1;
      return ac - bc || a.pos - b.pos;
    });
    let added = 0;
    for (const { file } of ordered) {
      if (dist.has(file.relPath)) continue;
      enqueue(file, d + 1);
      added++;
      if (added >= maxPerNode) break;
    }
  };

  // Phase 1: Launcher Activity + its full UI widget/screen dependency closure (up to depth 4)
  if (launcherActivity && byShort.has(launcherActivity)) {
    for (const f of byShort.get(launcherActivity)) enqueue(f, 0);
  }
  let head = 0;
  while (head < queue.length && dist.size < 120) {
    const cur = queue[head++];
    const d = dist.get(cur.relPath);
    if (d >= 4) continue;
    expandNode(cur, d, 24);
  }

  // Phase 2: Secondary Manifest Activities + their direct UI components
  const phase2Start = queue.length;
  const manifestActs = [...manifestXml.matchAll(/<activity\b[^>]*android:name="([^"]+)"/g)].map((m) => {
    const raw = m[1];
    return raw.includes('.') ? raw.slice(raw.lastIndexOf('.') + 1) : raw;
  });
  for (const act of manifestActs) {
    if (byShort.has(act)) {
      for (const f of byShort.get(act)) {
        if (f.content.includes('setContent')) enqueue(f, 0);
      }
    }
  }
  head = phase2Start;
  const MAX_FILES = 145;
  while (head < queue.length && dist.size < MAX_FILES) {
    const cur = queue[head++];
    const d = dist.get(cur.relPath);
    if (d >= 2) continue;
    expandNode(cur, d, 12);
  }

  // Fallback for repos without AndroidManifest Activities (pure Compose libraries)
  if (queue.length === 0) {
    for (const f of loaded) {
      if (isUiRelevant(f)) enqueue(f, 0);
      if (queue.length >= 24) break;
    }
  }

  return queue.slice(0, MAX_FILES).map((f) => ({ path: f.relPath, content: f.content }));
}

// ---------------------------------------------------------------------------
// 4. Universal Repo Compilation Pipeline
// ---------------------------------------------------------------------------

async function compileUniversalAndroidRepo(cfg) {
  const { dir, commit } = await syncGitRepo(cfg.repo, cfg.branch, cfg.id);

  // 1. Discover AndroidManifest.xml
  const manifests = await listFilesRecursive(dir, (_full, name) => name === 'AndroidManifest.xml');
  const manifestXml = manifests.length > 0 ? await readFile(manifests[0], 'utf8') : '';

  // 2. Discover ALL res/values/*.xml string resources (default locale)
  const stringFiles = await listFilesRecursive(
    dir,
    (full, name) => /[\\/]res[\\/]values[\\/][^\\/]+\.xml$/.test(full) && name.endsWith('.xml'),
  );
  const strings = {};
  for (const sf of stringFiles.sort()) {
    parseStringsXml(await readFile(sf, 'utf8'), strings);
  }

  // 3. Discover ALL non-test .kt files and select UI-reachable closure via BFS
  const allKtPaths = await listFilesRecursive(
    dir,
    (full, name) => name.endsWith('.kt') && !/[\\/](test|androidTest)[\\/]/.test(full),
  );
  const uiSources = await discoverUiKotlinFiles(dir, allKtPaths, manifestXml);

  // 4. Auto-discover ALL referenced R.drawable.* VectorDrawables from compiled .kt sources!
  const referencedDrawables = new Set();
  const drawRe = /R\.drawable\.([A-Za-z0-9_]+)/g;
  for (const s of uiSources) {
    let m;
    while ((m = drawRe.exec(s.content)) !== null) {
      referencedDrawables.add(m[1]);
    }
  }
  const drawableXmls = await listFilesRecursive(
    dir,
    (full, name) => /[\\/]res[\\/]drawable[\\/][^\\/]+\.xml$/.test(full) && name.endsWith('.xml'),
  );
  const vectors = {};
  for (const df of drawableXmls) {
    const resName = path.basename(df, '.xml');
    if (referencedDrawables.size > 0 && !referencedDrawables.has(resName)) continue;
    const parsed = parseVectorDrawableXml(await readFile(df, 'utf8'));
    if (parsed) vectors[resName] = parsed;
  }

  // 5. Compile to UniversalComposeAppIR
  const ir = compileUniversalComposeApp(uiSources, {
    appId: cfg.id,
    repo: cfg.repo,
    branch: cfg.branch,
    commit,
    manifestXml,
    strings,
  });

  return { ir, vectors, totalKtFiles: allKtPaths.length };
}

async function main() {
  console.log('[universal-kotlin-compiler] Auto-discovering & compiling Android Jetpack Compose repositories...');
  const results = await Promise.all(TARGET_REPOS.map((cfg) => compileUniversalAndroidRepo(cfg)));

  const apps = [];
  const vectors = {};
  let ktFilesScanned = 0;
  let totalComposables = 0;
  let totalAstNodes = 0;
  let totalStrings = 0;

  for (const r of results) {
    apps.push(r.ir);
    Object.assign(vectors, r.vectors);
    ktFilesScanned += r.totalKtFiles;
    totalComposables += Object.keys(r.ir.composables).length;
    totalAstNodes += r.ir.totalAstNodes;
    totalStrings += Object.keys(r.ir.strings).length;
  }

  const bundle = {
    schemaVersion: 6,
    compiledAt: new Date().toISOString(),
    engine: 'Universal Zero-Hardcoded Kotlin + Jetpack Compose Browser Compiler v6',
    ktFilesScanned,
    totalComposables,
    totalAstNodes,
    totalStrings,
    totalVectors: Object.keys(vectors).length,
    apps,
    vectors,
  };

  await mkdir(path.dirname(OUT_JSON), { recursive: true });
  await mkdir(path.dirname(OUT_TS), { recursive: true });
  await writeFile(OUT_JSON, JSON.stringify(bundle), 'utf8');

  const tsContent = `/* eslint-disable */
// AUTO-GENERATED BY scripts/compile-yasvara-apps.mjs — DO NOT EDIT MANUALLY.
// 100% Universal Android Jetpack Compose IR Bundle.

import type { CompiledComposeBundle } from '../compose/composeIR';

export const COMPILED_COMPOSE_BUNDLE: CompiledComposeBundle = ${JSON.stringify(bundle)} as unknown as CompiledComposeBundle;
`;

  await writeFile(OUT_TS, tsContent, 'utf8');

  console.log(
    `[universal-kotlin-compiler] OK: ${apps.length} apps, ${ktFilesScanned} .kt scanned, ` +
      `${totalComposables} @Composables, ${totalAstNodes} AST nodes, ` +
      `${totalStrings} strings.xml, ${bundle.totalVectors} XML VectorDrawables`,
  );
  for (const a of apps) {
    console.log(
      `  • ${a.displayName} (${a.repo}@${a.commit}): entry=${a.entryScreenId}, ${a.screens.length} screens, ` +
        `${Object.keys(a.composables).length} @Composables, ${Object.keys(a.enums).length} enums, ${a.totalAstNodes} AST nodes`,
    );
  }
}

main().catch((err) => {
  console.error('[universal-kotlin-compiler] FAILED:', err);
  process.exit(1);
});
