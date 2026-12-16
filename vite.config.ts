import { defineConfig, Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { DOC_PAGES, DocPage } from './src/data/docsContent';
import { buildDocSeoJsonLd, renderDocArticleInnerHtml } from './src/data/docsEngine';
import {
  buildLlmsTxt,
  buildSitemapXmlFromCatalog,
  buildStaticRouteJsonLd,
  SEO_SITE_ORIGIN,
  STATIC_ROUTE_SEO_LIST,
  StaticRouteSeoMeta,
} from './src/data/seoEngine';

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function patchRouteHtml(baseHtml: string, route: StaticRouteSeoMeta): string {
  const titleEsc = escapeHtmlAttr(route.title);
  const descEsc = escapeHtmlAttr(route.description);
  const keywordsEsc = escapeHtmlAttr(route.keywords);
  const url = `${SEO_SITE_ORIGIN}${route.path}`;
  let html = baseHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${descEsc}$2`)
    .replace(/(<meta\s+name="keywords"\s+content=")[^"]*(")/i, `$1${keywordsEsc}$2`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<link\s+rel="alternate"\s+hreflang="en"\s+href=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<link\s+rel="alternate"\s+hreflang="x-default"\s+href=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${titleEsc}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${descEsc}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${titleEsc}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${descEsc}$2`);

  const routeLd = JSON.stringify(buildStaticRouteJsonLd(route));
  html = html.replace(
    '</head>',
    `    <script id="yasvara-route-jsonld" type="application/ld+json">${routeLd}</script>\n  </head>`,
  );
  return html;
}

function patchDocRouteHtml(baseHtml: string, page: DocPage, canonicalPath: string): string {
  const titleEsc = escapeHtmlAttr(page.seoTitle);
  const descEsc = escapeHtmlAttr(page.description);
  const keywordsEsc = escapeHtmlAttr(page.keywords.join(', '));
  const url = `${SEO_SITE_ORIGIN}${canonicalPath}`;

  let html = baseHtml
    .replace(/<html\s+lang="en"\s+translate="yes">/i, '<html lang="en" class="yv-ssr-doc" translate="yes">')
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${descEsc}$2`)
    .replace(/(<meta\s+name="keywords"\s+content=")[^"]*(")/i, `$1${keywordsEsc}$2`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<link\s+rel="alternate"\s+hreflang="en"\s+href=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<link\s+rel="alternate"\s+hreflang="x-default"\s+href=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<meta\s+property="og:type"\s+content=")[^"]*(")/i, '$1article$2')
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${url}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${titleEsc}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${descEsc}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${titleEsc}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${descEsc}$2`);

  const jsonLd = JSON.stringify(buildDocSeoJsonLd(page));
  const jsonLdTag = `<script id="yasvara-doc-jsonld" type="application/ld+json">${jsonLd}</script>`;
  html = html.replace('</head>', `    ${jsonLdTag}\n  </head>`);

  const quickNavLinks = DOC_PAGES.map(
    (p) => `<a href="/docs/${p.slug}/">${escapeHtmlAttr(p.navLabel)}</a>`,
  ).join('');
  const articleHtml = renderDocArticleInnerHtml(page);
  const ssrMarkup = `<div id="yasvara-docs" data-open="1" data-ssr="1"><div class="yv-docs-shell"><nav class="yv-ssr-nav" aria-label="Documentation directory"><a href="/">Home</a><a href="/devices/">Devices</a>${quickNavLinks}</nav><main class="yv-docs-main">${articleHtml}</main></div></div>`;
  if (html.includes('<!-- DOCS_SSR_SLOT -->')) {
    html = html.replace('<!-- DOCS_SSR_SLOT -->', ssrMarkup);
  } else {
    html = html.replace('</body>', `${ssrMarkup}\n  </body>`);
  }
  return html;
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
      for (const route of STATIC_ROUTE_SEO_LIST) {
        const dir = path.join(distRoot, route.slug);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'index.html'), patchRouteHtml(baseHtml, route), 'utf8');
      }

      // Static instant-LCP SEO pre-rendered HTML for /docs/ and every /docs/<slug>/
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

      // Emit complete up-to-date sitemap.xml and llms.txt covering all routes and guides
      const sitemapXml = buildSitemapXmlFromCatalog(DOC_PAGES, STATIC_ROUTE_SEO_LIST);
      fs.writeFileSync(path.join(distRoot, 'sitemap.xml'), sitemapXml, 'utf8');
      fs.writeFileSync(path.join(distRoot, 'llms.txt'), buildLlmsTxt(DOC_PAGES, STATIC_ROUTE_SEO_LIST), 'utf8');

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
