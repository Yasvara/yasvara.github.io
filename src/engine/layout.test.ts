import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHitTargets, computePageLayout, hitTestLayout } from './layout';
import { computeScrollChoreography, ScrollController } from './scroll';
import { FALLBACK_REPOS, PageTab, parseTabFromPathname, TEAM_CREDITS } from '../data/content';

test('parseTabFromPathname resolves Home, Features, Devices, and Team routes cleanly', () => {
  assert.equal(parseTabFromPathname('/'), 'home');
  assert.equal(parseTabFromPathname('/features'), 'features');
  assert.equal(parseTabFromPathname('/features/'), 'features');
  assert.equal(parseTabFromPathname('/devices/'), 'devices');
  assert.equal(parseTabFromPathname('/team/'), 'team');
  assert.equal(parseTabFromPathname('/unknown'), 'home');
});

test('computePageLayout produces strictly ordered non-overlapping layouts across all 4 tabs and viewports', () => {
  const viewports: readonly [number, number][] = [
    [1440, 900],
    [834, 1194],
    [390, 844],
  ];
  const tabs: readonly PageTab[] = ['home', 'features', 'devices', 'team'];

  for (const [w, h] of viewports) {
    for (const tab of tabs) {
      const layout = computePageLayout(w, h, FALLBACK_REPOS.length, tab);
      const b = layout.bounds;

      assert.equal(layout.activeTab, tab);
      if (tab === 'home') {
        assert.equal(b.totalHeight, h, `${w}x${h} home fits cleanly in 1 full page`);
        assert.ok(b.heroEnd === h, `${w}x${h} hero fills single viewport`);
      } else if (tab === 'features') {
        assert.ok(layout.featureSearch.searchBar.y > layout.pageHeader.endY, `${w}x${h} search after header`);
        assert.ok(b.archEnd > b.archStart, `${w}x${h} framefx stage range on features`);
        assert.ok(b.privacyStart > b.archEnd, `${w}x${h} privacy after framefx`);
        assert.ok(b.bentoStart > b.privacyEnd, `${w}x${h} bento after privacy`);
        assert.ok(b.securityStart > b.bentoEnd, `${w}x${h} security after bento`);
        assert.ok(b.footerStart >= b.securityEnd, `${w}x${h} features footer after security`);
      } else if (tab === 'devices') {
        assert.equal(layout.lepasGames.rows.length, 7, `${w}x${h} all 7 Lepas 120 FPS table rows`);
        assert.ok(layout.releases.releaseCard.y > layout.pageHeader.endY, `${w}x${h} manifest card after header`);
        assert.ok(layout.releases.deviceCard.y > layout.releases.releaseCard.y + layout.releases.releaseCard.h, `${w}x${h} device cards after manifest`);
        assert.ok(layout.lepasGames.headerY > layout.releases.deviceCard.y + layout.releases.deviceCard.h);
        assert.ok(b.footerStart >= layout.lepasGames.endY, `${w}x${h} devices footer after lepas table`);
      } else if (tab === 'team') {
        assert.ok(layout.team.headerY > layout.pageHeader.endY, `${w}x${h} team after header`);
        assert.equal(layout.team.creditRows.length, TEAM_CREDITS.length, `${w}x${h} all credits rendered`);
        assert.ok(layout.team.creditsHeaderY > layout.team.card.y + layout.team.card.h, `${w}x${h} credits after maintainer`);
        assert.ok(layout.releases.reposHeaderY > layout.team.creditsEndY, `${w}x${h} repos after credits`);
        assert.ok(b.footerStart >= b.releasesEnd, `${w}x${h} team footer after repos`);
      }

      assert.ok(b.totalHeight >= h && b.totalHeight >= b.footerStart, `${w}x${h} ${tab} totalHeight covers footer`);
      assert.ok(layout.nav.pill.x >= 0 && layout.nav.pill.x + layout.nav.pill.w <= w);
      assert.ok((layout.nav.pill.y + layout.nav.pill.h) / h < 0.14);
    }
  }
});

test('computeScrollChoreography tracks Features framefx chapters and Home hero accurately without zero-travel snap', () => {
  const homeLayout = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'home');
  const start = computeScrollChoreography(0, 900, homeLayout.bounds);
  assert.equal(start.activeAct, 1);
  assert.equal(start.heroProgress, 0);

  // Even a tiny positive scroll value on single-viewport Home must never snap heroProgress 0 -> 1
  const nudged = computeScrollChoreography(2, 900, homeLayout.bounds);
  assert.equal(nudged.heroProgress, 0);
  const nudgedLarge = computeScrollChoreography(48, 900, homeLayout.bounds);
  assert.equal(nudgedLarge.heroProgress, 0);

  const featuresLayout = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'features');
  const archMidY = (featuresLayout.bounds.archStart + featuresLayout.bounds.archEnd - 900) * 0.5;
  const archMid = computeScrollChoreography(archMidY, 900, featuresLayout.bounds);
  assert.equal(archMid.activeAct, 2);
  assert.ok(archMid.archChapterFloat > 1.2 && archMid.archChapterFloat < 1.8);
});

test('ScrollController stays rock-solid on single-viewport pages and smoothly clamps directional overshoot on tall pages', () => {
  const sc = new ScrollController();
  sc.setBounds(900, 900);
  assert.equal(sc.maxScroll, 0);

  sc.addWheelDelta(120);
  assert.equal(sc.y, 0);
  assert.equal(sc.targetY, 0);
  assert.equal(sc.overshoot, 0);
  assert.equal(sc.renderY, 0);

  sc.addWheelDelta(-120);
  assert.equal(sc.renderY, 0);

  sc.beginTouchDrag();
  sc.moveTouchDrag(60);
  sc.moveTouchDrag(-60);
  sc.endTouchDrag();
  assert.equal(sc.renderY, 0);

  // Scrollable page: top overshoot stays <= 0, normal scroll clears overshoot, bottom overshoot stays >= 0
  sc.setBounds(2400, 900);
  assert.equal(sc.maxScroll, 1500);
  sc.addWheelDelta(-120);
  assert.ok(sc.overshoot <= 0 && sc.overshoot >= -28);
  sc.addWheelDelta(120);
  assert.equal(sc.targetY, 120);
  assert.equal(sc.overshoot, 0);

  sc.scrollTo(1500, true);
  sc.addWheelDelta(120);
  assert.ok(sc.overshoot >= 0 && sc.overshoot <= 28);
});

test('hitTestLayout resolves nav tabs, feature search/chips, seed dots, and tab-scoped Bento/Team targets accurately', () => {
  const featuresLayout = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'features');
  const featuresTargets = buildHitTargets(featuresLayout, FALLBACK_REPOS, false);

  const sb = featuresLayout.featureSearch.searchBar;
  const searchHit = hitTestLayout(
    sb.x + 40,
    sb.y + sb.h * 0.5,
    0,
    featuresLayout,
    featuresTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(searchHit?.kind, 'feature-search');

  const batu = featuresLayout.nav.seedDots.find((d) => d.id === 'batu')!;
  const seedHit = hitTestLayout(
    batu.rect.x + batu.rect.w * 0.5,
    batu.rect.y + batu.rect.h * 0.5,
    0,
    featuresLayout,
    featuresTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(seedHit?.kind, 'seed-dot');
  assert.equal(seedHit?.seedId, 'batu');

  const bento0 = featuresLayout.bento.cards[0];
  const scrollToBento = bento0.rect.y - 200;
  const bentoHit = hitTestLayout(
    bento0.rect.x + 40,
    200 + 40,
    scrollToBento,
    featuresLayout,
    featuresTargets,
    false,
    -1000,
    false,
    0,
    false,
    0,
  );
  assert.equal(bentoHit?.kind, 'bento-card');
  assert.equal(bentoHit?.index, 0);

  // Filtered Features layout produces crisp result card targets
  const filteredLayout = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'features', true, 3);
  assert.equal(filteredLayout.featureSearch.resultCards.length, 3);
  const filteredTargets = buildHitTargets(filteredLayout, FALLBACK_REPOS, false);
  const r0 = filteredLayout.featureSearch.resultCards[0];
  const resHit = hitTestLayout(
    r0.x + 30,
    r0.y + 30,
    0,
    filteredLayout,
    filteredTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(resHit?.kind, 'feature-result');
  assert.equal(resHit?.index, 0);

  // Team tab resolves maintainer card and all 4 credits (LineageOS, Duck-Detector-Refactoring, Evoker, KOWX712)
  const teamLayout = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'team');
  const teamTargets = buildHitTargets(teamLayout, FALLBACK_REPOS, false);
  const teamHit = hitTestLayout(
    teamLayout.team.card.x + 40,
    teamLayout.team.card.y + 40,
    0,
    teamLayout,
    teamTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(teamHit?.kind, 'team-github');

  assert.deepEqual(
    TEAM_CREDITS.map((c) => c.id),
    ['aosp', 'clo', 'lineageos', 'kernelsu', 'duck-toolbox', 'duck-detector', 'evoker', 'kowx712'],
  );
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'lineageos')?.role, 'Device Bringup');
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'kernelsu')?.url, 'https://github.com/tiann/KernelSU');
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'duck-toolbox')?.url, 'https://github.com/eltavine/Duck-ToolBox');

  const ksuRow = teamLayout.team.creditRows[3];
  const ksuHit = hitTestLayout(
    ksuRow.x + 40,
    ksuRow.y + 24,
    0,
    teamLayout,
    teamTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(ksuHit?.kind, 'credit-row');
  assert.equal(ksuHit?.url, 'https://github.com/tiann/KernelSU');

  const rkpRow = teamLayout.team.creditRows[4];
  const rkpHit = hitTestLayout(
    rkpRow.x + 40,
    rkpRow.y + 24,
    0,
    teamLayout,
    teamTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(rkpHit?.kind, 'credit-row');
  assert.equal(rkpHit?.url, 'https://github.com/eltavine/Duck-ToolBox');

  const kowxRow = teamLayout.team.creditRows[7];
  const kowxHit = hitTestLayout(
    kowxRow.x + 40,
    kowxRow.y + 24,
    0,
    teamLayout,
    teamTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(kowxHit?.kind, 'credit-row');
  assert.equal(kowxHit?.url, 'https://keybox.kowx712.cc/');

  // Footer Credits link resolves cleanly on Home
  const homeLayout = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'home');
  const homeTargets = buildHitTargets(homeLayout, FALLBACK_REPOS, false);
  const crBtn = homeLayout.footer.creditsBtn;
  const footerCreditHit = hitTestLayout(
    crBtn.x + crBtn.w * 0.5,
    crBtn.y + crBtn.h * 0.5,
    0,
    homeLayout,
    homeTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(footerCreditHit?.kind, 'footer-credits');
});

test('mobile layout includes 5-tab floating bottom toolbar + squircle FAB within 15% sticky viewport cap', () => {
  const layout = computePageLayout(390, 844, FALLBACK_REPOS.length, 'home');
  assert.ok(layout.mobileToolbar !== null, 'mobile toolbar should exist at 390x844');
  const tb = layout.mobileToolbar!;
  assert.equal(tb.tabs.length, 5);
  assert.deepEqual(
    tb.tabs.map((t) => t.label),
    ['Home', 'Core', 'Devices', 'Walls', 'Team'],
  );
  assert.ok(tb.fab.w >= 48 && tb.fab.h >= 48, 'FAB meets >= 48px touch target');
  assert.ok(tb.pill.x >= 0 && tb.fab.x + tb.fab.w <= 390, 'toolbar + FAB stay inside viewport');

  const combinedStickyRatio = (layout.nav.pill.h + tb.pill.h) / 844;
  assert.ok(
    combinedStickyRatio < 0.15,
    `combined sticky ratio ${combinedStickyRatio.toFixed(3)} exceeds 15% cap`,
  );

  const targets = buildHitTargets(layout, FALLBACK_REPOS, false);
  const featuresTab = tb.tabs[1];
  const tabHit = hitTestLayout(
    featuresTab.rect.x + featuresTab.rect.w * 0.5,
    featuresTab.rect.y + featuresTab.rect.h * 0.5,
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

  const desktop = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'home');
  assert.equal(desktop.mobileToolbar, null);
});

test('Home desktop and tablet compute non-overlapping AOSP widget cluster with interactive hit targets', () => {
  const desktop = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'home');
  const aw = desktop.hero.aospWidgets;
  assert.ok(aw !== null, 'desktop home should render AOSP widget cluster');
  assert.ok(aw!.rustTile.y > desktop.hero.primaryCta.y + desktop.hero.primaryCta.h, 'widgets sit below CTAs');
  assert.ok(aw!.framefxTile.x > aw!.rustTile.x + aw!.rustTile.w, 'QS tiles do not overlap horizontally');
  assert.ok(aw!.qssiWidget.y > aw!.rustTile.y + aw!.rustTile.h, 'QSSI widget sits cleanly below QS row');
  assert.ok(
    aw!.qssiWidget.y + aw!.qssiWidget.h < desktop.footer.y,
    'AOSP widget cluster stays well above footer',
  );
  assert.ok(
    aw!.container.x + aw!.container.w < desktop.hero.phoneStage.x,
    'AOSP widget cluster does not collide with 3D phone stage',
  );

  const targets = buildHitTargets(desktop, FALLBACK_REPOS, false);
  const rustHit = hitTestLayout(
    aw!.rustTile.x + 24,
    aw!.rustTile.y + 24,
    0,
    desktop,
    targets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(rustHit?.kind, 'aosp-widget-rust');

  const framefxHit = hitTestLayout(
    aw!.framefxTile.x + 24,
    aw!.framefxTile.y + 24,
    0,
    desktop,
    targets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(framefxHit?.kind, 'aosp-widget-framefx');

  const qssiHit = hitTestLayout(
    aw!.qssiWidget.x + 24,
    aw!.qssiWidget.y + 24,
    0,
    desktop,
    targets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(qssiHit?.kind, 'aosp-widget-qssi');

  const mobile = computePageLayout(390, 844, FALLBACK_REPOS.length, 'home');
  assert.equal(mobile.hero.aospWidgets, null);
});

test('Devices tab and DeviceDownloadModal compute non-overlapping ZIP and 8-image picker layouts and hit targets', () => {
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    const devLayout = computePageLayout(w, h, FALLBACK_REPOS.length, 'devices');
    const dm = devLayout.deviceDownloadModal;
    assert.ok(dm.sheet.x >= 0 && dm.sheet.x + dm.sheet.w <= w, `${w}x${h} sheet fits horizontally`);
    assert.ok(dm.sheet.y >= 0 && dm.sheet.y + dm.sheet.h <= h, `${w}x${h} sheet fits vertically`);
    assert.equal(dm.presetChips.length, 4, `${w}x${h} 4 preset chips`);
    assert.equal(dm.imageCards.length, 8, `${w}x${h} 8 partition image cards`);
    assert.ok(
      dm.imageCards[7].y + dm.imageCards[7].h < dm.imagesDownloadBtn.y,
      `${w}x${h} image grid stays cleanly above bottom download dock`,
    );
    assert.ok(
      dm.imagesDownloadBtn.y + dm.imagesDownloadBtn.h <= dm.sheet.y + dm.sheet.h - 10,
      `${w}x${h} bottom download dock stays inside modal sheet`,
    );

    // Clicking Get Build opens the device download modal
    const pageTargets = buildHitTargets(devLayout, FALLBACK_REPOS, false, false, false, 'zip');
    const getBuildBtn = devLayout.releases.deviceDownloadBtn;
    const openHit = hitTestLayout(
      getBuildBtn.x + 24,
      getBuildBtn.y + 20,
      0,
      devLayout,
      pageTargets,
      false,
      0,
      false,
      0,
      false,
      0,
    );
    assert.equal(openHit?.kind, 'device-modal-open');

    // Inside Images tab, clicking card 1 (init_boot.img) resolves device-img-toggle with index 1
    const imgTargets = buildHitTargets(devLayout, FALLBACK_REPOS, false, false, true, 'images');
    const card1 = dm.imageCards[1];
    const imgHit = hitTestLayout(
      card1.x + 16,
      card1.y + 16,
      0,
      devLayout,
      imgTargets,
      true,
      0,
      false,
      0,
      false,
      0,
    );
    assert.equal(imgHit?.kind, 'device-img-toggle');
    assert.equal(imgHit?.index, 1);

    // Clicking outside the sheet resolves device-modal-backdrop
    const outsideHit = hitTestLayout(2, 2, 0, devLayout, imgTargets, true, 0, false, 0, false, 0);
    assert.equal(outsideHit?.kind, 'device-modal-backdrop');
  }
});



