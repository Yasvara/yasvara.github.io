import { defineConfig, Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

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
    title: 'Team & Source — Yasvara AOSP (@IRedDragonICY)',
    description:
      'Independent solo maintainer Mohammad Farid Hendianto (@IRedDragonICY) and official Yasvara AOSP open-source repositories on GitHub.',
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
          if (clean === '/features' || clean === '/devices' || clean === '/wallpapers' || clean === '/team') {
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
      // GitHub Pages SPA safety net for any unknown subpath
      fs.writeFileSync(path.join(distRoot, '404.html'), baseHtml, 'utf8');
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [yasvaraStaticRoutes()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: process.env.DISABLE_HMR !== 'true',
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
