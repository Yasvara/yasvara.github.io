import { defineConfig, Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { DOC_PAGES, DocPage } from './src/data/docsContent';
import { buildDocSeoJsonLd, renderDocArticleInnerHtml } from './src/data/docsEngine';

interface StaticRouteMeta {
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly description: string;
}

const STATIC_ROUTES: readonly StaticRouteMeta[] = [
  {
    slug: 'features',
    path: '/features/',
    title: 'Features — Yasvara AOSP (framefx, Rust Core & Subsystems)',
    description:
      'Explore Yasvara AOSP features: Akar Rust capability broker, Saring DNS sinkhole, Laras Material 3 studio, Nada FastMixer DSP, Hentak CDSP haptics, Pentas HUD, MiThermalEngine, and Rule 0 security.',
  },
  {
    slug: 'devices',
    path: '/devices/',
    title: 'Devices & 120 FPS Games — Yasvara AOSP for POCO F7 (onyx)',
    description:
      'POCO F7 (onyx) yasvara-17.0 source manifest and Lepas 120 FPS supported games: All Unreal Engine Games, Delta Force, Roblox, Genshin Impact, Honkai: Star Rail, ZZZ, and Wuthering Waves.',
  },
  {
    slug: 'wallpapers',
    path: '/wallpapers/',
    title: 'Wallpapers Studio — Yasvara AOSP Algorithmic WebGL2 Generator',
    description:
      'Pure algorithmic WebGL2 wallpaper studio for Yasvara AOSP: 3D Blown Glass, Material 3 Expressive Nusantara, and Liquid Caustic silk with deterministic seeds and custom device export.',
  },
  {
    slug: 'team',
    path: '/team/',
    title: 'Team & Credits — Yasvara AOSP (@IRedDragonICY)',
    description:
      'Independent maintainer Mohammad Farid Hendianto (@IRedDragonICY), sponsorship links, and upstream open-source credits.',
  },
];

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function patchRouteHtml(baseHtml: string, route: StaticRouteMeta): string {
  const titleEsc = escapeHtmlAttr(route.title);
  const descEsc = escapeHtmlAttr(route.description);
  const url = `https://yasvara.github.io${route.path}`;
  return baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`)
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*(")/i,
      `$1${descEsc}$2`,
    )
    .replace(
      /(<link\s+rel="canonical"\s+href=")[^"]*(")/i,
      `$1${url}$2`,
    )
    .replace(
      /(<meta\s+property="og:url"\s+content=")[^"]*(")/i,
      `$1${url}$2`,
    )
    .replace(
      /(<meta\s+property="og:title"\s+content=")[^"]*(")/i,
      `$1${titleEsc}$2`,
    )
    .replace(
      /(<meta\s+property="og:description"\s+content=")[^"]*(")/i,
      `$1${descEsc}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i,
      `$1${titleEsc}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i,
      `$1${descEsc}$2`,
    );
}

function patchDocRouteHtml(baseHtml: string, page: DocPage, canonicalPath: string): string {
  let html = patchRouteHtml(baseHtml, {
    slug: `docs/${page.slug}`,
    path: canonicalPath,
    title: page.seoTitle,
    description: page.description,
  });

  const keywordsAttr = escapeHtmlAttr(page.keywords.join(', '));
  html = html.replace(
    /(<meta\s+name="keywords"\s+content=")[^"]*(")/i,
    `$1${keywordsAttr}$2`,
  );

  const jsonLd = JSON.stringify(buildDocSeoJsonLd(page));
  const jsonLdTag = `<script id="yasvara-doc-jsonld" type="application/ld+json">${jsonLd}</script>`;
  html = html.replace('</head>', `    ${jsonLdTag}\n  </head>`);

  const articleHtml = renderDocArticleInnerHtml(page);
  const ssrMarkup = `<div id="yasvara-docs" data-open="1" data-ssr="1"><div class="yv-docs-shell"><main class="yv-docs-main">${articleHtml}</main></div></div>`;
  if (html.includes('<!-- DOCS_SSR_SLOT -->')) {
    html = html.replace('<!-- DOCS_SSR_SLOT -->', ssrMarkup);
  } else {
    html = html.replace('</body>', `${ssrMarkup}\n  </body>`);
  }
  return html;
}

function buildSitemapXml(): string {
  const today = '2026-12-13';
  const entries: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: 'https://yasvara.github.io/', changefreq: 'weekly', priority: '1.0' },
    { loc: 'https://yasvara.github.io/features/', changefreq: 'weekly', priority: '0.9' },
    { loc: 'https://yasvara.github.io/devices/', changefreq: 'weekly', priority: '0.9' },
    { loc: 'https://yasvara.github.io/wallpapers/', changefreq: 'weekly', priority: '0.8' },
    { loc: 'https://yasvara.github.io/docs/', changefreq: 'weekly', priority: '0.95' },
    ...DOC_PAGES.map((page) => ({
      loc: `https://yasvara.github.io/docs/${page.slug}/`,
      changefreq: 'weekly',
      priority: '0.9',
    })),
    { loc: 'https://yasvara.github.io/team/', changefreq: 'monthly', priority: '0.7' },
  ];

  const urls = entries
    .map(
      (e) => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function yasvaraStaticRoutes(): Plugin {
  let outDir = 'dist';
  return {
    name: 'yasvara-static-routes',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          const clean = req.url.split('?')[0].replace(/\/+$/, '').toLowerCase();
          if (
            clean === '/features' ||
            clean === '/devices' ||
            clean === '/wallpapers' ||
            clean === '/team' ||
            clean === '/docs' ||
            clean.startsWith('/docs/')
          ) {
            const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
            req.url = `/index.html${qs}`;
          }
        }
        next();
      });
    },
    closeBundle() {
      const distRoot = path.resolve(process.cwd(), outDir);
      const indexFile = path.join(distRoot, 'index.html');
      if (!fs.existsSync(indexFile)) return;
      const baseHtml = fs.readFileSync(indexFile, 'utf8');
      for (const route of STATIC_ROUTES) {
        const dir = path.join(distRoot, route.slug);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'index.html'), patchRouteHtml(baseHtml, route), 'utf8');
      }

      // Static SEO pre-rendered HTML for /docs/ and every /docs/<slug>/
      const docsRootDir = path.join(distRoot, 'docs');
      fs.mkdirSync(docsRootDir, { recursive: true });
      const defaultDoc = DOC_PAGES[0];
      if (defaultDoc) {
        fs.writeFileSync(
          path.join(docsRootDir, 'index.html'),
          patchDocRouteHtml(baseHtml, defaultDoc, '/docs/'),
          'utf8',
        );
      }
      for (const page of DOC_PAGES) {
        const pageDir = path.join(docsRootDir, page.slug);
        fs.mkdirSync(pageDir, { recursive: true });
        fs.writeFileSync(
          path.join(pageDir, 'index.html'),
          patchDocRouteHtml(baseHtml, page, `/docs/${page.slug}/`),
          'utf8',
        );
      }

      // Emit up-to-date sitemap.xml covering all routes and documentation guides
      fs.writeFileSync(path.join(distRoot, 'sitemap.xml'), buildSitemapXml(), 'utf8');

      // GitHub Pages SPA safety net for any unknown subpath
      fs.writeFileSync(path.join(distRoot, '404.html'), baseHtml, 'utf8');
    },
  };
}

function yasvaraCompressedDataPlugin(): Plugin {
  let outDir = 'dist';
  let devCache: { mtimeMs: number; payload: Buffer } | null = null;
  return {
    name: 'yasvara-compressed-data',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.split('?')[0] === '/data/compiled-apps.bin') {
          const srcJson = path.resolve(process.cwd(), 'public/data/compiled-apps.json');
          if (fs.existsSync(srcJson)) {
            const stat = fs.statSync(srcJson);
            if (!devCache || devCache.mtimeMs !== stat.mtimeMs) {
              devCache = {
                mtimeMs: stat.mtimeMs,
                payload: gzipSync(fs.readFileSync(srcJson), { level: 6 }),
              };
            }
            res.setHeader('Content-Type', 'application/octet-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(devCache.payload);
            return;
          }
        }
        next();
      });
    },
    closeBundle() {
      const distRoot = path.resolve(process.cwd(), outDir);
      const distJson = path.join(distRoot, 'data/compiled-apps.json');
      const distBin = path.join(distRoot, 'data/compiled-apps.bin');
      if (fs.existsSync(distJson)) {
        const raw = fs.readFileSync(distJson);
        const compressed = gzipSync(raw, { level: 9 });
        fs.writeFileSync(distBin, compressed);
        fs.unlinkSync(distJson);
      }
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [yasvaraStaticRoutes(), yasvaraCompressedDataPlugin()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    minify: 'esbuild',
    sourcemap: false,
    modulePreload: false,
  },
});
