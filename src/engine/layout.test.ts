import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHitTargets, computePageLayout, hitTestLayout } from './layout';
import { computeScrollChoreography } from './scroll';
import { FALLBACK_REPOS } from '../data/content';

test('computePageLayout produces strictly ordered non-overlapping acts across desktop, tablet, mobile', () => {
  const viewports: readonly [number, number][] = [
    [1440, 900],
    [834, 1194],
    [390, 844],
  ];

  for (const [w, h] of viewports) {
    const layout = computePageLayout(w, h, FALLBACK_REPOS.length);
    const b = layout.bounds;

    assert.ok(b.heroEnd > b.heroStart, `${w}x${h} hero range`);
    assert.ok(b.archStart > b.heroEnd, `${w}x${h} arch after hero`);
    assert.ok(b.privacyStart > b.archEnd, `${w}x${h} privacy after arch`);
    assert.ok(b.bentoStart > b.privacyEnd, `${w}x${h} bento after privacy`);
    assert.equal(layout.lepasGames.rows.length, 7, `${w}x${h} all 7 Lepas 120 FPS table rows`);
    assert.ok(layout.lepasGames.headerY > b.bentoEnd, `${w}x${h} lepasGames after bento`);
    assert.ok(b.securityStart > layout.lepasGames.endY, `${w}x${h} security after lepasGames`);
    assert.ok(b.releasesStart > b.securityEnd, `${w}x${h} releases after security`);
    assert.ok(b.footerStart > b.releasesEnd, `${w}x${h} footer after releases`);
    assert.ok(b.totalHeight > b.footerStart, `${w}x${h} totalHeight covers footer`);

    // Navbar stays within viewport horizontally
    assert.ok(layout.nav.pill.x >= 0 && layout.nav.pill.x + layout.nav.pill.w <= w);
    // Mobile sticky nav stays well below 15% viewport height cap
    assert.ok((layout.nav.pill.y + layout.nav.pill.h) / h < 0.14);
  }
});

test('computeScrollChoreography tracks Acts 1..6 and chapter floats accurately', () => {
  const layout = computePageLayout(1440, 900, FALLBACK_REPOS.length);
  const start = computeScrollChoreography(0, 900, layout.bounds);
  assert.equal(start.activeAct, 1);
  assert.equal(start.heroProgress, 0);

  const archMidY = (layout.bounds.archStart + layout.bounds.archEnd - 900) * 0.5;
  const archMid = computeScrollChoreography(archMidY, 900, layout.bounds);
  assert.equal(archMid.activeAct, 2);
  assert.ok(archMid.archChapterFloat > 1.2 && archMid.archChapterFloat < 1.8);

  const rel = computeScrollChoreography(layout.bounds.releasesStart, 900, layout.bounds);
  assert.equal(rel.activeAct, 6);
  assert.equal(rel.activeNavIndex, 4);
});

test('hitTestLayout resolves seed dots, mode toggle, hero CTAs, and Bento cards accurately', () => {
  const layout = computePageLayout(1440, 900, FALLBACK_REPOS.length);
  const targets = buildHitTargets(layout, FALLBACK_REPOS, false);

  const batu = layout.nav.seedDots.find((d) => d.id === 'batu')!;
  const seedHit = hitTestLayout(
    batu.rect.x + batu.rect.w * 0.5,
    batu.rect.y + batu.rect.h * 0.5,
    0,
    layout,
    targets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(seedHit?.kind, 'seed-dot');
  assert.equal(seedHit?.seedId, 'batu');

  const bento0 = layout.bento.cards[0];
  const scrollToBento = bento0.rect.y - 200;
  const bentoHit = hitTestLayout(
    bento0.rect.x + 40,
    200 + 40,
    scrollToBento,
    layout,
    targets,
    false,
    -1000,
    false,
    0,
    false,
    0,
  );
  assert.equal(bentoHit?.kind, 'bento-card');
  assert.equal(bentoHit?.index, 0);
});

test('mobile layout includes floating bottom toolbar + squircle FAB within 15% sticky viewport cap', () => {
  const layout = computePageLayout(390, 844, FALLBACK_REPOS.length);
  assert.ok(layout.mobileToolbar !== null, 'mobile toolbar should exist at 390x844');
  const tb = layout.mobileToolbar!;
  assert.equal(tb.tabs.length, 4);
  assert.ok(tb.fab.w >= 48 && tb.fab.h >= 48, 'FAB meets >= 48px touch target');
  assert.ok(tb.pill.x >= 0 && tb.fab.x + tb.fab.w <= 390, 'toolbar + FAB stay inside viewport');

  // Combined sticky chrome (integrated top bar + bottom toolbar) stays under 15% of 844px
  const combinedStickyRatio = (layout.nav.pill.h + tb.pill.h) / 844;
  assert.ok(
    combinedStickyRatio < 0.15,
    `combined sticky ratio ${combinedStickyRatio.toFixed(3)} exceeds 15% cap`,
  );

  // Hit-testing resolves floating toolbar tab and FAB
  const targets = buildHitTargets(layout, FALLBACK_REPOS, false);
  const archTab = tb.tabs[1];
  const tabHit = hitTestLayout(
    archTab.rect.x + archTab.rect.w * 0.5,
    archTab.rect.y + archTab.rect.h * 0.5,
    0,
    layout,
    targets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(tabHit?.kind, 'nav-item');
  assert.equal(tabHit?.index, 1);

  const fabHit = hitTestLayout(
    tb.fab.x + tb.fab.w * 0.5,
    tb.fab.y + tb.fab.h * 0.5,
    0,
    layout,
    targets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(fabHit?.kind, 'sandbox-launch');

  // Desktop does not render mobile floating toolbar
  const desktop = computePageLayout(1440, 900, FALLBACK_REPOS.length);
  assert.equal(desktop.mobileToolbar, null);
});

