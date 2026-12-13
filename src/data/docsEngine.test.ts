import test from 'node:test';
import assert from 'node:assert/strict';
import { DOC_PAGES, DEFAULT_DOC_SLUG } from './docsContent';
import {
  buildDocSeoJsonLd,
  getDocAdjacentPages,
  getDocCategories,
  getDocPageBySlug,
  parseDocsSlugFromPathname,
  renderDocArticleInnerHtml,
  searchDocs,
} from './docsEngine';

test('docs catalog covers all core Yasvara AOSP, vendor, Laras, and Pentas topics', () => {
  assert.ok(DOC_PAGES.length >= 9);
  const slugs = new Set(DOC_PAGES.map((p) => p.slug));
  for (const required of [
    'overview',
    'flashing-poco-f7',
    'build-from-source',
    'yv-kawal-cli',
    'pentas-gamespace',
    'framefx-pipeline',
    'lepas-120fps',
    'laras-studio',
    'vendor-rust-subsystems',
    'faq-troubleshooting',
  ]) {
    assert.ok(slugs.has(required), `missing required doc slug: ${required}`);
  }
  assert.ok(getDocCategories().length >= 5);
});

test('parseDocsSlugFromPathname resolves /docs and /docs/<slug>/ cleanly', () => {
  assert.equal(parseDocsSlugFromPathname('/docs'), DEFAULT_DOC_SLUG);
  assert.equal(parseDocsSlugFromPathname('/docs/'), DEFAULT_DOC_SLUG);
  assert.equal(parseDocsSlugFromPathname('/docs/pentas-gamespace'), 'pentas-gamespace');
  assert.equal(parseDocsSlugFromPathname('/docs/pentas-gamespace/'), 'pentas-gamespace');
  assert.equal(parseDocsSlugFromPathname('/docs/vendor-rust-subsystems/'), 'vendor-rust-subsystems');
  assert.equal(parseDocsSlugFromPathname('/docs/does-not-exist/'), DEFAULT_DOC_SLUG);
});

test('searchDocs ranks exact subsystem, CLI, and game matches accurately', () => {
  const pentasHits = searchDocs('pentas pantau');
  assert.ok(pentasHits.length >= 1);
  assert.equal(pentasHits[0].slug, 'pentas-gamespace');

  const nfcHits = searchDocs('tempel mifare');
  assert.ok(nfcHits.length >= 1);
  assert.equal(nfcHits[0].slug, 'vendor-rust-subsystems');

  const larasHits = searchDocs('kaca dual-kawase');
  assert.ok(larasHits.length >= 1);
  assert.equal(larasHits[0].slug, 'laras-studio');

  const lepasHits = searchDocs('genshin 120 fps');
  assert.ok(lepasHits.length >= 1);
  assert.equal(lepasHits[0].slug, 'lepas-120fps');

  const emptyHits = searchDocs('');
  assert.ok(emptyHits.length >= 6);

  const noMatch = searchDocs('zxqvbnm12345nonexistent');
  assert.equal(noMatch.length, 0);
});

test('renderDocArticleInnerHtml emits semantic HTML with Google Translate notranslate code blocks', () => {
  const page = getDocPageBySlug('flashing-poco-f7');
  const html = renderDocArticleInnerHtml(page);
  assert.ok(html.includes('<article class="yv-doc-article"'));
  assert.ok(html.includes('<h1 class="yv-doc-h1"'));
  assert.ok(html.includes('translate="no"'));
  assert.ok(html.includes('class="yv-code-pre notranslate"'));
  assert.ok(html.includes('data-copy-code="0"'));
  for (const sec of page.sections) {
    assert.ok(html.includes(`id="${sec.id}"`), `missing section id ${sec.id}`);
  }
});

test('getDocAdjacentPages and buildDocSeoJsonLd produce valid navigation and Schema.org graphs', () => {
  const adj = getDocAdjacentPages('pentas-gamespace');
  assert.ok(adj.prev);
  assert.ok(adj.next);

  const howToLd = buildDocSeoJsonLd(getDocPageBySlug('flashing-poco-f7')) as {
    '@graph': Array<{ '@type': string }>;
  };
  const howToTypes = howToLd['@graph'].map((n) => n['@type']);
  assert.ok(howToTypes.includes('TechArticle'));
  assert.ok(howToTypes.includes('BreadcrumbList'));
  assert.ok(howToTypes.includes('HowTo'));

  const faqLd = buildDocSeoJsonLd(getDocPageBySlug('faq-troubleshooting')) as {
    '@graph': Array<{ '@type': string }>;
  };
  const faqTypes = faqLd['@graph'].map((n) => n['@type']);
  assert.ok(faqTypes.includes('FAQPage'));
});
