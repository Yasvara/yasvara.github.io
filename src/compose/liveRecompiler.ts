import type {
  CompiledComposeBundle,
  CompiledVectorDrawable,
  UniversalComposeAppIR,
} from './composeIR';
import { compileUniversalComposeApp, KotlinSourceFile } from './kotlinCompiler';

export interface LiveRecompileSummary {
  readonly appsCompiled: number;
  readonly filesFetched: number;
  readonly totalComposables: number;
  readonly totalAstNodes: number;
  readonly vectorsCompiled: number;
  readonly elapsedMs: number;
}

interface GitHubTreeEntry {
  readonly path: string;
  readonly type: string;
  readonly size?: number;
}

interface GitHubTreeResponse {
  readonly tree?: readonly GitHubTreeEntry[];
}

function parseStringsXmlBrowser(xmlText: string, out: Record<string, string>): void {
  const re = /<string\b[^>]*\bname="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xmlText)) !== null) {
    out[m[1]] = m[2]
      .replace(/<\/?xliff:g\b[^>]*>/g, '')
      .replace(/\\'/g, "'")
      .replace(/\\"/g, '"')
      .replace(/\\n/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }
}

function parseVectorDrawableBrowser(xml: string): CompiledVectorDrawable | null {
  if (!xml.includes('<vector')) return null;
  const vwM = /android:viewportWidth="([\d.]+)"/.exec(xml);
  const vhM = /android:viewportHeight="([\d.]+)"/.exec(xml);
  const viewportW = vwM ? Number(vwM[1]) : 24;
  const viewportH = vhM ? Number(vhM[1]) : 24;
  const paths: {
    d: string;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    alpha?: number;
  }[] = [];
  const pathRe = /<path\b([\s\S]*?)\/>/g;
  let pm: RegExpExecArray | null;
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

/**
 * 100% Universal GitHub Repo Live Recompiler:
 * Discovers `AndroidManifest.xml`, `res/values/strings*.xml`, `res/drawable/*.xml`
 * VectorDrawables, and UI `.kt` files automatically from ANY GitHub repository via
 * the Git Trees API (zero hardcoded file lists, app names, or strings!) and compiles
 * them into a `UniversalComposeAppIR` directly inside the browser.
 */
export async function recompileUniversalGitHubRepo(
  appId: string,
  repo: string,
  branch: string,
  fallbackStrings?: Readonly<Record<string, string>>,
): Promise<{
  ir: UniversalComposeAppIR;
  vectors: Record<string, CompiledVectorDrawable>;
  filesFetched: number;
}> {
  const treeRes = await fetch(
    `https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { cache: 'no-store' },
  );
  if (!treeRes.ok) {
    throw new Error(`GitHub Tree API HTTP ${treeRes.status} for ${repo}`);
  }
  const treeJson = (await treeRes.json()) as GitHubTreeResponse;
  const blobs = (treeJson.tree ?? []).filter((e) => e.type === 'blob');

  const rawBase = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/`;

  // Auto-discover AndroidManifest.xml + res/values/*.xml string resources
  const manifestPath = blobs.find((b) => b.path.endsWith('AndroidManifest.xml'))?.path;
  const stringPaths = blobs
    .filter((b) => /res\/values\/[^/]+\.xml$/.test(b.path))
    .map((b) => b.path)
    .slice(0, 12);

  // Auto-discover UI / Activity / Screen / Theme `.kt` files (zero hardcoded paths!)
  const ktPaths = blobs
    .filter((b) => b.path.endsWith('.kt') && !/\/(test|androidTest)\//.test(b.path))
    .filter((b) => !/\/(service|receiver|provider|worker|jni|overlay)\//i.test(b.path))
    .sort((a, b) => {
      const rank = (p: string) =>
        (p.includes('Activity.kt') ? 100 : 0) +
        (p.includes('App.kt') || p.includes('Screen.kt') ? 60 : 0) +
        (p.includes('/ui/') || p.includes('/app/') ? 40 : 0) +
        (p.includes('/theme/') || p.includes('/kit/') || p.includes('/catalog/') ? 25 : 0);
      return rank(b.path) - rank(a.path) || a.path.localeCompare(b.path);
    })
    .slice(0, 32)
    .map((b) => b.path);

  const [manifestXml, stringXmls, ktFiles] = await Promise.all([
    manifestPath
      ? fetch(`${rawBase}${manifestPath}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''))
      : Promise.resolve(''),
    Promise.all(
      stringPaths.map((sp) => fetch(`${rawBase}${sp}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''))),
    ),
    Promise.all(
      ktPaths.map(async (kp): Promise<KotlinSourceFile> => {
        const res = await fetch(`${rawBase}${kp}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${kp}`);
        return { path: kp, content: await res.text() };
      }),
    ),
  ]);

  // Auto-discover referenced R.drawable.* VectorDrawables
  const wantedDrawables = new Set<string>();
  const drawRe = /R\.drawable\.([A-Za-z0-9_]+)/g;
  for (const kf of ktFiles) {
    let m: RegExpExecArray | null;
    while ((m = drawRe.exec(kf.content)) !== null) wantedDrawables.add(m[1]);
  }
  const drawablePaths = blobs
    .filter((b) => /res\/drawable\/[^/]+\.xml$/.test(b.path))
    .filter((b) => {
      const name = b.path.slice(b.path.lastIndexOf('/') + 1, -4);
      return wantedDrawables.has(name);
    })
    .slice(0, 24)
    .map((b) => b.path);

  const vectors: Record<string, CompiledVectorDrawable> = {};
  await Promise.all(
    drawablePaths.map(async (dp) => {
      const res = await fetch(`${rawBase}${dp}`, { cache: 'no-store' });
      if (!res.ok) return;
      const parsed = parseVectorDrawableBrowser(await res.text());
      if (parsed) {
        const name = dp.slice(dp.lastIndexOf('/') + 1, -4);
        vectors[name] = parsed;
      }
    }),
  );

  const strings: Record<string, string> = { ...(fallbackStrings ?? {}) };
  for (const xml of stringXmls) parseStringsXmlBrowser(xml, strings);

  const ir = compileUniversalComposeApp(ktFiles, {
    appId,
    repo,
    branch,
    commit: 'live',
    manifestXml,
    strings,
  });

  return {
    ir,
    vectors,
    filesFetched: ktFiles.length + stringPaths.length + drawablePaths.length + (manifestPath ? 1 : 0),
  };
}

/**
 * Recompiles ALL currently registered repositories in ANY `CompiledComposeBundle`
 * live in the browser via automatic GitHub Git Trees discovery.
 */
export async function recompileLiveFromGitHub(
  current: CompiledComposeBundle,
): Promise<{ bundle: CompiledComposeBundle; summary: LiveRecompileSummary }> {
  const t0 = performance.now();
  const outputs = await Promise.all(
    current.apps.map((app) =>
      recompileUniversalGitHubRepo(app.appId, app.repo, app.branch, app.strings),
    ),
  );

  const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
  const apps = outputs.map((o) => o.ir);
  const vectors: Record<string, CompiledVectorDrawable> = { ...current.vectors };
  let filesFetched = 0;
  let totalComposables = 0;
  let totalAstNodes = 0;
  let totalStrings = 0;

  for (const o of outputs) {
    Object.assign(vectors, o.vectors);
    filesFetched += o.filesFetched;
    totalComposables += Object.keys(o.ir.composables).length;
    totalAstNodes += o.ir.totalAstNodes;
    totalStrings += Object.keys(o.ir.strings).length;
  }

  const bundle: CompiledComposeBundle = {
    schemaVersion: current.schemaVersion,
    compiledAt: new Date().toISOString(),
    engine: 'Universal Live In-Browser Kotlin + Compose Compiler',
    ktFilesScanned: filesFetched,
    totalComposables,
    totalAstNodes,
    totalStrings,
    totalVectors: Object.keys(vectors).length,
    apps,
    vectors,
  };

  return {
    bundle,
    summary: {
      appsCompiled: apps.length,
      filesFetched,
      totalComposables,
      totalAstNodes,
      vectorsCompiled: Object.keys(vectors).length,
      elapsedMs,
    },
  };
}
