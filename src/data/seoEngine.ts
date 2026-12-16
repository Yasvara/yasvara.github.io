import { DOC_PAGES, DocPage } from './docsContent';
import { getDocCategoryLabel } from './docsEngine';

export const SEO_SITE_ORIGIN = 'https://yasvara.github.io';
export const SEO_SITE_NAME = 'Yasvara AOSP';
export const SEO_OG_IMAGE_URL = `${SEO_SITE_ORIGIN}/assets/framefx/lapis-gbuffer.jpg`;
export const SEO_OG_IMAGE_WIDTH = 1280;
export const SEO_OG_IMAGE_HEIGHT = 576;
export const SEO_OG_IMAGE_ALT =
  'Yasvara AOSP framefx Vulkan render-graph pipeline and POCO F7 Android 17 custom ROM';

export const SEO_SAME_AS_URLS: readonly string[] = [
  'https://github.com/Yasvara',
  'https://github.com/Yasvara-Devices',
  'https://github.com/IRedDragonICY',
  'https://github.com/Yasvara/android',
] as const;

export interface StaticRouteSeoMeta {
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly description: string;
  readonly keywords: string;
  readonly priority: string;
  readonly changefreq: 'daily' | 'weekly' | 'monthly';
  readonly schemaKind: 'CollectionPage' | 'TechArticle' | 'ProfilePage';
  readonly heading: string;
  readonly lead: string;
  readonly highlights: readonly string[];
}

export const STATIC_ROUTE_SEO_LIST: readonly StaticRouteSeoMeta[] = [
  {
    slug: 'features',
    path: '/features/',
    title: 'Features — Yasvara AOSP Rust Core & framefx Vulkan',
    description:
      'Explore Yasvara AOSP subsystems: Akar Rust capability broker, Saring DNS sinkhole, Laras Material 3 studio, framefx Vulkan 120 FPS, and MiThermalEngine.',
    keywords:
      'Yasvara AOSP features, framefx Vulkan, Akar Rust root, Saring DNS, Laras Material 3, Nada FastMixer, Hentak haptics, MiThermalEngine',
    priority: '0.9',
    changefreq: 'weekly',
    schemaKind: 'CollectionPage',
    heading: 'Yasvara AOSP Subsystems & Rust Core',
    lead: 'Zero-dependency Rust native subsystems, in-process Vulkan frame generation (framefx), and Material 3 Expressive visual tooling.',
    highlights: [
      'Akar & Kait: Ed25519 signature-verified Rust root capability broker and native Zygote routing.',
      'framefx (Lapis, Luwes, Kelir, Lepas): Runtime Vulkan render-graph splitting and 120 FPS unlocking.',
      'Saring, Padat, Nada, Hentak & MiThermalEngine: Lock-free DNS sinkhole, F2FS tuning, FastMixer DSP, and Hexagon CDSP haptics.',
    ],
  },
  {
    slug: 'devices',
    path: '/devices/',
    title: 'POCO F7 (onyx) Download — Yasvara AOSP Android 17',
    description:
      'Download Yasvara AOSP 17.0 signed builds for POCO F7 (onyx). Includes Snapdragon 8s Gen 4 bringup, 120 FPS game list, SHA-256 checksums, and WebUSB flasher.',
    keywords:
      'POCO F7 custom ROM, onyx AOSP download, POCO F7 Android 17, Snapdragon 8s Gen 4 custom ROM, POCO F7 120 FPS, Yasvara onyx',
    priority: '0.95',
    changefreq: 'weekly',
    schemaKind: 'TechArticle',
    heading: 'Supported Devices — POCO F7 (onyx)',
    lead: 'Official CodeLinaro QSSI 17.0 builds for POCO F7 (onyx) powered by Snapdragon 8s Gen 4 with signed OTA updates and Lepas 120 FPS.',
    highlights: [
      'Official VANILLA and GMS signed builds with AVB 2.0 & Ed25519 verification.',
      'Full hardware support: 120Hz LTPS AMOLED, MiThermalEngine, Hentak CDSP haptics, NFC, and 5G/Wi-Fi 7.',
      'Browser WebUSB Fastboot Flasher with WebAssembly SIMD128 sparse acceleration.',
    ],
  },
  {
    slug: 'wallpapers',
    path: '/wallpapers/',
    title: 'Wallpapers Studio — Yasvara AOSP WebGL2 Generator',
    description:
      'Generate custom Material 3 Expressive, 3D Blown Glass, and Liquid Caustic wallpapers for Android in real time using pure algorithmic WebGL2 shaders.',
    keywords:
      'Yasvara wallpapers, Material 3 Expressive wallpaper generator, WebGL2 Android wallpaper, POCO F7 4K wallpaper, Liquid Glass wallpaper',
    priority: '0.8',
    changefreq: 'weekly',
    schemaKind: 'CollectionPage',
    heading: 'Yasvara Algorithmic WebGL2 Wallpaper Studio',
    lead: 'Generate deterministic high-resolution wallpapers in real time across 10 algorithmic shader families and Material 3 OKLab palettes.',
    highlights: [
      'Explore endless deterministic wallpaper seeds or customize palettes in Studio mode.',
      'Native export sized for POCO F7 and flagship Android displays with zero server uploads.',
    ],
  },
  {
    slug: 'team',
    path: '/team/',
    title: 'Team & Maintainer — Yasvara AOSP (@IRedDragonICY)',
    description:
      'Meet Yasvara AOSP founder and maintainer Mohammad Farid Hendianto (@IRedDragonICY), open-source repositories, and community sponsorship links.',
    keywords:
      'Yasvara AOSP maintainer, IRedDragonICY, Mohammad Farid Hendianto, Indonesian custom ROM developer, Android 17 AOSP maintainer',
    priority: '0.7',
    changefreq: 'monthly',
    schemaKind: 'ProfilePage',
    heading: 'Yasvara AOSP Maintainer & Open-Source Credits',
    lead: 'Independent Android 17 custom ROM engineered in Indonesia by Mohammad Farid Hendianto (@IRedDragonICY).',
    highlights: [
      'Open-source repositories across github.com/Yasvara and github.com/Yasvara-Devices.',
      'Built on CodeLinaro QSSI 17.0 with upstream open-source Rust and Vulkan tooling.',
    ],
  },
] as const;

export function resolveIsoDate(input?: string, now: Date = new Date()): string {
  const todayIso = now.toISOString().slice(0, 10);
  if (!input || !/^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    return todayIso;
  }
  const clean = input.trim();
  // Never emit a future lastmod date into sitemap.xml (search engines discard future dates)
  return clean > todayIso ? todayIso : clean;
}

export function buildRootSiteJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SEO_SITE_ORIGIN}/#organization`,
        name: SEO_SITE_NAME,
        url: `${SEO_SITE_ORIGIN}/`,
        logo: {
          '@type': 'ImageObject',
          url: SEO_OG_IMAGE_URL,
          width: SEO_OG_IMAGE_WIDTH,
          height: SEO_OG_IMAGE_HEIGHT,
        },
        sameAs: SEO_SAME_AS_URLS,
        founder: {
          '@id': `${SEO_SITE_ORIGIN}/#founder`,
        },
      },
      {
        '@type': 'Person',
        '@id': `${SEO_SITE_ORIGIN}/#founder`,
        name: 'Mohammad Farid Hendianto',
        alternateName: 'IRedDragonICY',
        url: 'https://github.com/IRedDragonICY',
        image: 'https://avatars.githubusercontent.com/IRedDragonICY?size=256',
        sameAs: [
          'https://github.com/IRedDragonICY',
          'https://saweria.co/IRedDragonICY',
          'https://ko-fi.com/ireddragonicy',
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${SEO_SITE_ORIGIN}/#website`,
        url: `${SEO_SITE_ORIGIN}/`,
        name: SEO_SITE_NAME,
        description:
          'Official website and documentation portal for Yasvara AOSP, a Rust-native Android 17 custom ROM for POCO F7 (onyx) with framefx Vulkan 120 FPS and WebUSB Fastboot Flasher.',
        inLanguage: 'en',
        publisher: {
          '@id': `${SEO_SITE_ORIGIN}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${SEO_SITE_ORIGIN}/docs/?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SEO_SITE_ORIGIN}/#software`,
        name: SEO_SITE_NAME,
        alternateName: 'Yasvara AOSP QSSI 17.0',
        applicationCategory: 'OperatingSystem',
        operatingSystem: 'Android 17 (CodeLinaro QSSI 17.0)',
        softwareVersion: 'yasvara-17.0',
        url: `${SEO_SITE_ORIGIN}/`,
        downloadUrl: `${SEO_SITE_ORIGIN}/docs/builds-downloads/`,
        installUrl: `${SEO_SITE_ORIGIN}/docs/webusb-flasher/`,
        codeRepository: 'https://github.com/Yasvara/android',
        image: SEO_OG_IMAGE_URL,
        author: {
          '@id': `${SEO_SITE_ORIGIN}/#founder`,
        },
        publisher: {
          '@id': `${SEO_SITE_ORIGIN}/#organization`,
        },
        description:
          'Rust-native Android 17 custom ROM for POCO F7 (onyx) featuring in-process Vulkan frame generation (Lapis, Luwes, Kelir), Lepas 120 FPS unlocker, and a Wasm SIMD128 WebUSB Fastboot Flasher.',
        featureList: [
          'Zero-dependency Rust native AOSP core subsystems',
          'Lepas engine-agnostic 120 FPS unlocker',
          'Luwes Vulkan frame generation & SGSR upscaling',
          'Lapis runtime Vulkan render-graph splitting',
          'Kelir depth-aware post-processing strictly below HUD',
          'Browser WebUSB Fastboot Flasher accelerated with WebAssembly SIMD128',
          'Signed AVB 2.0 & Ed25519 Pasang CoW OTA updates',
          'Laras Material 3 Expressive OKLab studio',
        ],
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
      {
        '@type': 'ItemList',
        name: 'Yasvara AOSP Lepas 120 FPS Supported Games',
        description:
          'Verified Android games unlocked to native 120 FPS via Yasvara AOSP Lepas structural heap fingerprinting without per-game offset tables.',
        numberOfItems: 7,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'All Unreal Engine Games (UE4 / UE5) — 120 FPS' },
          { '@type': 'ListItem', position: 2, name: 'Delta Force — 120 FPS' },
          { '@type': 'ListItem', position: 3, name: 'Roblox — 120 FPS' },
          { '@type': 'ListItem', position: 4, name: 'Genshin Impact — 120 FPS' },
          { '@type': 'ListItem', position: 5, name: 'Honkai: Star Rail — 120 FPS' },
          { '@type': 'ListItem', position: 6, name: 'Zenless Zone Zero (ZZZ) — 120 FPS' },
          { '@type': 'ListItem', position: 7, name: 'Wuthering Waves — 120 FPS' },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'Which games support 120 FPS on Yasvara AOSP Lepas?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Yasvara AOSP Lepas unlocks native 120 FPS across All Unreal Engine Games (UE4/UE5), Delta Force, Roblox, Genshin Impact, Honkai: Star Rail, Zenless Zone Zero (ZZZ), and Wuthering Waves using engine-agnostic structural heap fingerprinting.',
            },
          },
          {
            '@type': 'Question',
            name: 'What device does Yasvara AOSP support?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Yasvara AOSP officially targets POCO F7 (codename onyx) on CodeLinaro QSSI 17.0 (branch yasvara-17.0) with MiThermalEngine in Rust, Hexagon CDSP haptics (Hentak), signed VANILLA/GMS builds, and Pasang A/B CoW OTA updates.',
            },
          },
          {
            '@type': 'Question',
            name: 'Can I flash Yasvara AOSP from a web browser without installing ADB/Fastboot?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Yes. Open Yasvara Docs -> WebUSB Flasher in Chrome, Edge, or Brave to flash boot, init_boot, vendor_boot, dtbo, and vbmeta directly over W3C WebUSB accelerated by WebAssembly SIMD128 sparse compression, or download generated .sh/.bat scripts.',
            },
          },
          {
            '@type': 'Question',
            name: 'How does framefx work in Yasvara AOSP?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'framefx runs in-process inside the Vulkan pipeline: Lapis separates scene, depth, and UI passes at runtime; Luwes performs Vulkan frame generation strictly on the HUD-less scene; Kelir applies depth-aware shaders below the HUD; and Lepas unlocks native 120 FPS caps.',
            },
          },
        ],
      },
    ],
  };
}

export function buildStaticRouteJsonLd(route: StaticRouteSeoMeta): Record<string, unknown> {
  const url = `${SEO_SITE_ORIGIN}${route.path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': route.schemaKind,
        name: route.title,
        headline: route.heading,
        description: route.description,
        url,
        inLanguage: 'en',
        isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` },
        publisher: { '@id': `${SEO_SITE_ORIGIN}/#organization` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SEO_SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: route.heading, item: url },
        ],
      },
    ],
  };
}

export function buildSitemapXmlFromCatalog(
  pages: readonly DocPage[] = DOC_PAGES,
  staticRoutes: readonly StaticRouteSeoMeta[] = STATIC_ROUTE_SEO_LIST,
  now: Date = new Date(),
): string {
  const defaultDate = resolveIsoDate(undefined, now);
  const entries: Array<{
    loc: string;
    lastmod: string;
    changefreq: string;
    priority: string;
  }> = [
    {
      loc: `${SEO_SITE_ORIGIN}/`,
      lastmod: defaultDate,
      changefreq: 'weekly',
      priority: '1.0',
    },
    ...staticRoutes.map((route) => ({
      loc: `${SEO_SITE_ORIGIN}${route.path}`,
      lastmod: defaultDate,
      changefreq: route.changefreq,
      priority: route.priority,
    })),
    {
      loc: `${SEO_SITE_ORIGIN}/docs/`,
      lastmod: defaultDate,
      changefreq: 'weekly',
      priority: '0.95',
    },
    ...pages.map((page) => ({
      loc: `${SEO_SITE_ORIGIN}/docs/${page.slug}/`,
      lastmod: resolveIsoDate(page.updatedAt, now),
      changefreq: page.slug === 'changelogs' ? 'daily' : 'weekly',
      priority:
        page.slug === 'builds-downloads' ||
        page.slug === 'webusb-flasher' ||
        page.slug === 'device-wiki-onyx' ||
        page.slug === 'flashing-poco-f7'
          ? '0.95'
          : '0.9',
    })),
  ];

  const urls = entries
    .map(
      (e) => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${e.lastmod}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function buildLlmsTxt(
  pages: readonly DocPage[] = DOC_PAGES,
  staticRoutes: readonly StaticRouteSeoMeta[] = STATIC_ROUTE_SEO_LIST,
): string {
  const lines: string[] = [
    '# Yasvara AOSP',
    '',
    '> Rust-native Android 17 (CodeLinaro QSSI 17.0) custom ROM for POCO F7 (onyx) featuring framefx in-process Vulkan frame generation, Lepas 120 FPS unlocking, signed VANILLA/GMS builds, live GitHub changelogs, and a WebAssembly SIMD128 Browser WebUSB Fastboot Flasher.',
    '',
    '## Primary Pages',
    `- [Home](${SEO_SITE_ORIGIN}/): Yasvara AOSP overview, live Material 3 Expressive showcase, and quick links.`,
    ...staticRoutes.map(
      (route) => `- [${route.heading}](${SEO_SITE_ORIGIN}${route.path}): ${route.description}`,
    ),
    '',
    '## Documentation & Tools',
    ...pages.map(
      (page) =>
        `- [${page.title}](${SEO_SITE_ORIGIN}/docs/${page.slug}/) (${getDocCategoryLabel(page.category)}): ${page.description}`,
    ),
    '',
    '## Source Code & Verification',
    '- [Yasvara GitHub Organization](https://github.com/Yasvara)',
    '- [Yasvara-Devices GitHub Organization](https://github.com/Yasvara-Devices)',
    '- [Maintainer @IRedDragonICY](https://github.com/IRedDragonICY)',
    `- [XML Sitemap](${SEO_SITE_ORIGIN}/sitemap.xml)`,
    '',
  ];
  return lines.join('\n');
}

export interface SeoMetaAuditIssue {
  readonly route: string;
  readonly field: 'title' | 'description';
  readonly length: number;
  readonly reason: string;
}

export function auditSeoMetaLengths(
  homeMeta: { readonly title: string; readonly description: string },
  pages: readonly DocPage[] = DOC_PAGES,
  staticRoutes: readonly StaticRouteSeoMeta[] = STATIC_ROUTE_SEO_LIST,
): readonly SeoMetaAuditIssue[] {
  const issues: SeoMetaAuditIssue[] = [];
  const check = (route: string, title: string, description: string): void => {
    if (title.length < 24 || title.length > 68) {
      issues.push({
        route,
        field: 'title',
        length: title.length,
        reason: `Expected title length 24-68 chars, got ${title.length}`,
      });
    }
    if (description.length < 110 || description.length > 170) {
      issues.push({
        route,
        field: 'description',
        length: description.length,
        reason: `Expected description length 110-170 chars, got ${description.length}`,
      });
    }
  };

  check('/', homeMeta.title, homeMeta.description);
  for (const r of staticRoutes) {
    check(r.path, r.title, r.description);
  }
  for (const p of pages) {
    check(`/docs/${p.slug}/`, p.seoTitle, p.description);
  }
  return issues;
}
