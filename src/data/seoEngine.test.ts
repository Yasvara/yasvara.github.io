import test from 'node:test';
import assert from 'node:assert/strict';
import { DOC_PAGES } from './docsContent';
import { buildDocSeoJsonLd } from './docsEngine';
import {
  auditSeoMetaLengths,
  buildLlmsTxt,
  buildRootSiteJsonLd,
  buildSitemapXmlFromCatalog,
  buildStaticRouteJsonLd,
  resolveIsoDate,
  SEO_SITE_ORIGIN,
  STATIC_ROUTE_SEO_LIST,
} from './seoEngine';

test('resolveIsoDate clamps future dates and preserves valid ISO dates', () => {
  const now = new Date('2026-05-10T12:00:00Z');
  assert.equal(resolveIsoDate('2026-04-20', now), '2026-04-20');
  assert.equal(resolveIsoDate('2026-12-15', now), '2026-05-10');
  assert.equal(resolveIsoDate('invalid', now), '2026-05-10');
});

test('buildSitemapXmlFromCatalog indexes every static route and every documentation slug with valid XML', () => {
  const now = new Date('2026-12-16T08:00:00Z');
  const xml = buildSitemapXmlFromCatalog(DOC_PAGES, STATIC_ROUTE_SEO_LIST, now);

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes(`<loc>${SEO_SITE_ORIGIN}/</loc>`));
  assert.ok(xml.includes(`<loc>${SEO_SITE_ORIGIN}/docs/</loc>`));

  for (const route of STATIC_ROUTE_SEO_LIST) {
    assert.ok(xml.includes(`<loc>${SEO_SITE_ORIGIN}${route.path}</loc>`), `Missing route ${route.path}`);
  }
  for (const page of DOC_PAGES) {
    assert.ok(
      xml.includes(`<loc>${SEO_SITE_ORIGIN}/docs/${page.slug}/</loc>`),
      `Missing doc page /docs/${page.slug}/`,
    );
  }
  assert.ok(xml.includes('/docs/webusb-flasher/'));
  assert.ok(xml.includes('/docs/builds-downloads/'));
  assert.ok(xml.includes('/docs/changelogs/'));
  assert.ok(xml.includes('/docs/device-wiki-onyx/'));
  assert.ok(xml.includes('/docs/architecture-comparison/'));
});

test('buildRootSiteJsonLd and buildStaticRouteJsonLd emit complete Organization, WebSite SearchAction, SoftwareApplication, and FAQPage schemas', () => {
  const root = buildRootSiteJsonLd() as { '@graph': Array<Record<string, unknown>> };
  const types = root['@graph'].map((node) => node['@type']);
  assert.ok(types.includes('Organization'));
  assert.ok(types.includes('Person'));
  assert.ok(types.includes('WebSite'));
  assert.ok(types.includes('SoftwareApplication'));
  assert.ok(types.includes('ItemList'));
  assert.ok(types.includes('FAQPage'));

  const website = root['@graph'].find((n) => n['@type'] === 'WebSite') as Record<string, unknown>;
  const action = website.potentialAction as Record<string, unknown>;
  assert.equal(action['@type'], 'SearchAction');

  const routeLd = buildStaticRouteJsonLd(STATIC_ROUTE_SEO_LIST[0]) as {
    '@graph': Array<Record<string, unknown>>;
  };
  assert.ok(routeLd['@graph'].some((n) => n['@type'] === 'BreadcrumbList'));

  const flasherPage = DOC_PAGES.find((p) => p.slug === 'webusb-flasher');
  assert.ok(flasherPage);
  const flasherLd = buildDocSeoJsonLd(flasherPage) as { '@graph': Array<Record<string, unknown>> };
  assert.ok(flasherLd['@graph'].some((n) => n['@type'] === 'TechArticle'));
  assert.ok(flasherLd['@graph'].some((n) => n['@type'] === 'HowTo'));
});

test('buildLlmsTxt and auditSeoMetaLengths validate titles, descriptions, and crawler directory', () => {
  const llms = buildLlmsTxt(DOC_PAGES, STATIC_ROUTE_SEO_LIST);
  assert.ok(llms.includes('# Yasvara AOSP'));
  assert.ok(llms.includes(`${SEO_SITE_ORIGIN}/docs/webusb-flasher/`));
  assert.ok(llms.includes(`${SEO_SITE_ORIGIN}/sitemap.xml`));

  const issues = auditSeoMetaLengths(
    {
      title: 'Yasvara AOSP — Rust-Native Android 17 ROM for POCO F7',
      description:
        'Yasvara AOSP is a Rust-native Android 17 (QSSI 17.0) custom ROM for POCO F7 with framefx Vulkan 120 FPS unlocking, signed builds, and WebUSB flasher.',
    },
    [],
    STATIC_ROUTE_SEO_LIST,
  );
  assert.deepEqual(issues, []);
});
