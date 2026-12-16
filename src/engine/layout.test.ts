import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHitTargets,
  computePageLayout,
  computeWallpaperExploreStickyState,
  hitTestLayout,
} from './layout';
import { computeScrollChoreography, ScrollController } from './scroll';
import { FALLBACK_REPOS, PageTab, parseTabFromPathname, TEAM_CREDITS, TEAM_DONATE_LINKS } from '../data/content';

test('parseTabFromPathname resolves Home, Features, Devices, Wallpapers, Docs, and Team routes cleanly', () => {
  assert.equal(parseTabFromPathname('/'), 'home');
  assert.equal(parseTabFromPathname('/features'), 'features');
  assert.equal(parseTabFromPathname('/features/'), 'features');
  assert.equal(parseTabFromPathname('/devices/'), 'devices');
  assert.equal(parseTabFromPathname('/wallpapers/'), 'wallpapers');
  assert.equal(parseTabFromPathname('/docs'), 'docs');
  assert.equal(parseTabFromPathname('/docs/'), 'docs');
  assert.equal(parseTabFromPathname('/docs/pentas-gamespace/'), 'docs');
  assert.equal(parseTabFromPathname('/team/'), 'team');
  assert.equal(parseTabFromPathname('/unknown'), 'home');
});

test('computePageLayout produces strictly ordered non-overlapping layouts across all tabs and viewports', () => {
  const viewports: readonly [number, number][] = [
    [1440, 900],
    [834, 1194],
    [390, 844],
  ];
  const tabs: readonly PageTab[] = ['home', 'features', 'devices', 'docs', 'team'];

  for (const [w, h] of viewports) {
    for (const tab of tabs) {
      const layout = computePageLayout(w, h, FALLBACK_REPOS.length, tab);
      const b = layout.bounds;

      assert.equal(layout.activeTab, tab);
      if (tab === 'home' || tab === 'docs') {
        assert.equal(b.totalHeight, h, `${w}x${h} ${tab} fits cleanly in 1 full page`);
        assert.ok(b.heroEnd === h, `${w}x${h} ${tab} viewport span`);
      } else if (tab === 'features') {
        assert.ok(layout.featureSearch.searchBar.y > layout.pageHeader.endY, `${w}x${h} search after header`);
        assert.ok(b.archEnd > b.archStart, `${w}x${h} framefx stage range on features`);
        assert.ok(b.privacyStart > b.archEnd, `${w}x${h} privacy after framefx`);
        assert.ok(b.bentoStart > b.privacyEnd, `${w}x${h} bento after privacy`);
        assert.ok(b.securityStart > b.bentoEnd, `${w}x${h} security after bento`);
        assert.ok(b.footerStart >= b.securityEnd, `${w}x${h} features footer after security`);
      } else if (tab === 'devices') {
        assert.equal(layout.lepasGames.rows.length, 0, `${w}x${h} Lepas 120 FPS table lives in Docs, not Devices`);
        assert.ok(layout.releases.releaseCard.y > layout.pageHeader.endY, `${w}x${h} manifest card after header`);
        assert.ok(layout.releases.deviceCard.y > layout.releases.releaseCard.y + layout.releases.releaseCard.h, `${w}x${h} device cards after manifest`);
        assert.ok(b.footerStart >= layout.releases.deviceCard.y + layout.releases.deviceCard.h, `${w}x${h} devices footer after supported devices`);
      } else if (tab === 'team') {
        assert.ok(layout.team.headerY > layout.pageHeader.endY, `${w}x${h} team after header`);
        assert.equal(layout.team.donateCards.length, TEAM_DONATE_LINKS.length, `${w}x${h} all 4 donate cards rendered`);
        assert.ok(layout.team.donateHeaderY > layout.team.card.y + layout.team.card.h, `${w}x${h} donate after maintainer`);
        assert.ok(layout.team.creditsHeaderY > layout.team.donateEndY, `${w}x${h} credits after donate`);
        assert.equal(layout.team.creditRows.length, TEAM_CREDITS.length, `${w}x${h} all credits rendered`);
        assert.equal(layout.releases.repoRows.length, 0, `${w}x${h} repositories list excluded from team`);
        assert.ok(b.footerStart >= layout.team.creditsEndY, `${w}x${h} team footer after credits`);
        const teamTargets = buildHitTargets(layout, FALLBACK_REPOS, false);
        assert.equal(
          teamTargets.filter((t) => t.kind === 'repo-row').length,
          0,
          `${w}x${h} no repo-row hit targets on team`,
        );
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

  const checkDonateHit = (donateId: string, expectedUrl: string) => {
    const idx = TEAM_DONATE_LINKS.findIndex((d) => d.id === donateId);
    assert.ok(idx >= 0, `donate link ${donateId} should exist`);
    const card = teamLayout.team.donateCards[idx];
    const hit = hitTestLayout(
      card.x + 36,
      card.y + 36,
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
    assert.equal(hit?.kind, 'donate-card');
    assert.equal(hit?.url, expectedUrl);
  };

  checkDonateHit('saweria', 'https://saweria.co/IRedDragonICY');
  checkDonateHit('github-sponsors', 'https://github.com/sponsors/IRedDragonICY');
  checkDonateHit('kofi', 'https://ko-fi.com/ireddragonicy');
  checkDonateHit('paypal', 'https://paypal.me/IRedDragonICY');

  assert.deepEqual(
    teamLayout.team.creditGroups.map((g) => g.id),
    ['upstream', 'root-hooking', 'integrity', 'keybox'],
  );
  assert.deepEqual(
    TEAM_CREDITS.map((c) => c.id),
    [
      'aosp',
      'clo',
      'lineageos',
      'kernelsu',
      'magisk',
      'lsposed',
      'vector',
      'trickystore',
      'teesimulator',
      'duck-toolbox',
      'duck-detector',
      'evoker',
      'kowx712',
    ],
  );
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'lineageos')?.role, 'Device Bringup');
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'magisk')?.url, 'https://github.com/topjohnwu/Magisk');
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'vector')?.url, 'https://github.com/JingMatrix/Vector');
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'trickystore')?.url, 'https://github.com/5ec1cff/TrickyStore');
  assert.equal(TEAM_CREDITS.find((c) => c.id === 'teesimulator')?.url, 'https://github.com/JingMatrix/TEESimulator');

  // Verify each subsequent group header sits cleanly below the previous group's last row
  for (let g = 1; g < teamLayout.team.creditGroups.length; g++) {
    const prev = teamLayout.team.creditGroups[g - 1];
    const curr = teamLayout.team.creditGroups[g];
    const prevLastRow = teamLayout.team.creditRows[prev.startIndex + prev.count - 1];
    assert.ok(
      curr.headerY >= prevLastRow.y + prevLastRow.h + 16,
      `group ${curr.id} header should sit cleanly below group ${prev.id}`,
    );
  }

  const checkCreditHit = (creditId: string, expectedUrl: string) => {
    const idx = TEAM_CREDITS.findIndex((c) => c.id === creditId);
    assert.ok(idx >= 0, `credit ${creditId} should exist`);
    const row = teamLayout.team.creditRows[idx];
    const hit = hitTestLayout(
      row.x + 40,
      row.y + 24,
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
    assert.equal(hit?.kind, 'credit-row');
    assert.equal(hit?.url, expectedUrl);
  };

  checkCreditHit('magisk', 'https://github.com/topjohnwu/Magisk');
  checkCreditHit('vector', 'https://github.com/JingMatrix/Vector');
  checkCreditHit('trickystore', 'https://github.com/5ec1cff/TrickyStore');
  checkCreditHit('teesimulator', 'https://github.com/JingMatrix/TEESimulator');
  checkCreditHit('duck-toolbox', 'https://github.com/eltavine/Duck-ToolBox');
  checkCreditHit('kowx712', 'https://keybox.kowx712.cc/');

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

test('mobile layout includes 6-tab full-width bottom nav on all tabs, 44px touch targets, single-row Features chips, and stays within 15% sticky cap', () => {
  const layout = computePageLayout(390, 844, FALLBACK_REPOS.length, 'home');
  assert.ok(layout.mobileToolbar !== null, 'mobile toolbar should exist at 390x844');
  const tb = layout.mobileToolbar!;
  assert.equal(tb.tabs.length, 6);
  assert.deepEqual(
    tb.tabs.map((t) => t.label),
    ['Home', 'Core', 'Devices', 'Walls', 'Docs', 'Team'],
  );
  assert.equal(tb.fab, null, 'mobile nav omits colliding Play FAB so all 6 tabs span full width cleanly');
  assert.equal(tb.pill.x, layout.contentX, 'bottom nav aligns to unified mobile left grid');
  assert.equal(tb.pill.w, layout.contentW, 'bottom nav aligns to unified mobile right grid');
  for (const t of tb.tabs) {
    assert.ok(t.rect.w >= 52 && t.rect.h >= 44, `mobile tab ${t.label} meets comfortable touch target (${t.rect.w}x${t.rect.h})`);
  }
  assert.ok(layout.nav.modeToggle.w >= 44 && layout.nav.modeToggle.h >= 44, 'mobile theme toggle >= 44px');
  assert.ok(layout.nav.glassToggle.w >= 44 && layout.nav.glassToggle.h >= 44, 'mobile appearance toggle >= 44px');
  assert.equal(layout.hero.primaryCta.x, layout.contentX, 'Hero CTA aligns to mobile grid');
  assert.equal(layout.hero.sandboxBtn.x, layout.contentX, 'Demo dock aligns to mobile grid');
  assert.equal(
    layout.hero.sandboxPentasBtn.x + layout.hero.sandboxPentasBtn.w,
    layout.contentX + layout.contentW,
    'Demo dock right edge aligns to mobile grid',
  );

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

  // Mobile Nusantara seed swatches live cleanly inside the Appearance popover (only active when popover is open)
  const firstSeed = layout.nav.seedDots[0];
  assert.ok(firstSeed.rect.w >= 36 && firstSeed.rect.h >= 36, 'mobile popover seed swatch has comfortable touch target');
  assert.ok(
    firstSeed.rect.y >= layout.nav.glassMenu.y &&
      firstSeed.rect.y + firstSeed.rect.h <= layout.nav.glassMenu.y + layout.nav.glassMenu.h,
    'mobile seed swatches sit cleanly inside the Appearance popover',
  );
  const openPopoverTargets = buildHitTargets(layout, FALLBACK_REPOS, false, true);
  const seedHit = hitTestLayout(
    firstSeed.rect.x + firstSeed.rect.w * 0.5,
    firstSeed.rect.y + firstSeed.rect.h * 0.5,
    0,
    layout,
    openPopoverTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(seedHit?.kind, 'seed-dot');
  assert.equal(seedHit?.seedId, firstSeed.id);

  // Features mobile: full-width bottom dock (no FAB truncation), single-row category chips, Lapis title visible above dock
  const featuresLayout = computePageLayout(390, 844, FALLBACK_REPOS.length, 'features');
  const ftb = featuresLayout.mobileToolbar!;
  assert.equal(ftb.fab, null, 'Features mobile toolbar spans full width with no colliding FAB');
  assert.equal(ftb.pill.w, featuresLayout.contentW);
  const fChips = featuresLayout.featureSearch.chips;
  assert.equal(
    fChips[0].rect.y,
    fChips[fChips.length - 1].rect.y,
    'all 5 Features filter chips fit on ONE clean row on 390px mobile',
  );
  const archTopY = featuresLayout.bounds.archStart + featuresLayout.archStage.leftPanel.y;
  assert.ok(
    archTopY + 80 < ftb.pill.y,
    `Lapis title & summary (${archTopY}) must sit clearly above bottom nav (${ftb.pill.y})`,
  );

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

test('Wallpapers tab defaults to Explore endless grid (4/3/2 cols, no Load More button, Tone + Colorway rail) and switches cleanly to Studio with 10 families & pagination', () => {
  const expectedCols: readonly [number, number, number][] = [
    [1440, 900, 4],
    [834, 1194, 3],
    [390, 844, 2],
  ];

  for (const [w, h, cols] of expectedCols) {
    // Default Explore state starts with filters collapsed so gallery cards sit high above the fold
    const compactExplore = computePageLayout(w, h, FALLBACK_REPOS.length, 'wallpapers', false, 0, 'batik', 'explore', 12, 0, false);
    const weCompact = compactExplore.wallpaperExplore;
    assert.equal(weCompact.filtersOpen, false, `${w}x${h} filters default collapsed`);
    const compactTargets = buildHitTargets(compactExplore, FALLBACK_REPOS, false, false, false, 'zip', 'themes', 'explore');
    const toggleTopHit = hitTestLayout(
      weCompact.filterToggleBtn.x + 16,
      weCompact.filterToggleBtn.y + 14,
      0,
      compactExplore,
      compactTargets,
      false,
      0,
      false,
      0,
      false,
      0,
      true,
    );
    assert.equal(toggleTopHit?.kind, 'wp-explore-sticky-toggle', `${w}x${h} filter toggle works at scrollY=0`);
    // Verify filterToggleBtn never overlaps savedToggleBtn
    assert.ok(
      weCompact.filterToggleBtn.x + weCompact.filterToggleBtn.w <= weCompact.savedToggleBtn.x,
      `${w}x${h} filter toggle never overlaps Saved button`,
    );

    // Expanded filter drawer reveals all 17 family chips + 13 colorway swatch dots
    const exploreLayout = computePageLayout(w, h, FALLBACK_REPOS.length, 'wallpapers', false, 0, 'batik', 'explore', 12, 0, true);
    const we = exploreLayout.wallpaperExplore;
    assert.equal(we.filtersOpen, true, `${w}x${h} filters open`);
    assert.ok(
      weCompact.cards[0].y + 100 < we.cards[0].y,
      `${w}x${h} collapsed filters reclaim >100px of vertical gallery space (${weCompact.cards[0].y} vs ${we.cards[0].y})`,
    );
    assert.equal(we.columns, cols, `${w}x${h} explore grid column count`);
    assert.equal(we.modeTabs.length, 2, `${w}x${h} Explore | Studio mode tabs`);
    assert.equal(we.toneTabs.length, 3, `${w}x${h} Auto | Dark | Light tone tabs`);
    assert.equal(we.filterChips.length, 17, `${w}x${h} 17 family filter chips`);
    assert.equal(we.paletteDots.length, 13, `${w}x${h} 13 Explore colorway swatch dots`);
    assert.equal(we.cards.length, 12, `${w}x${h} 12 initial endless cards`);
    assert.ok(we.autoScrollHintY > we.cards[11].y + we.cards[11].h, `${w}x${h} seamless footer hint sits below cards`);
    assert.ok(exploreLayout.bounds.footerStart >= we.sectionEnd, `${w}x${h} footer sits below Explore grid`);

    const exploreTargets = buildHitTargets(exploreLayout, FALLBACK_REPOS, false, false, false, 'zip', 'themes', 'explore');
    const card0 = we.cards[0];
    const cardHit = hitTestLayout(card0.x + 24, card0.y + 24, 0, exploreLayout, exploreTargets, false, 0, false, 0, false, 0);
    assert.equal(cardHit?.kind, 'wp-feed-card');
    assert.equal(cardHit?.index, 0);

    const tone1 = we.toneTabs[1];
    const toneHit = hitTestLayout(tone1.x + 12, tone1.y + 10, 0, exploreLayout, exploreTargets, false, 0, false, 0, false, 0);
    assert.equal(toneHit?.kind, 'wp-explore-tone');
    assert.equal(toneHit?.index, 1);

    const palDot2 = we.paletteDots[2];
    const palHit = hitTestLayout(palDot2.x + palDot2.w * 0.5, palDot2.y + palDot2.h * 0.5, 0, exploreLayout, exploreTargets, false, 0, false, 0, false, 0);
    assert.equal(palHit?.kind, 'wp-explore-palette');
    assert.equal(palHit?.index, 2);

    const studioTab = we.modeTabs[1];
    const modeHit = hitTestLayout(studioTab.x + 16, studioTab.y + 12, 0, exploreLayout, exploreTargets, false, 0, false, 0, false, 0);
    assert.equal(modeHit?.kind, 'wp-view-mode');
    assert.equal(modeHit?.index, 1);

    // Studio mode exposes 15 families, 4-page pagination for 22 Batik styles (6 on page 0, 4 on page 3), 12 colorways, and Static/Live loop controls
    const studioPage0 = computePageLayout(w, h, FALLBACK_REPOS.length, 'wallpapers', false, 0, 'batik', 'studio', 12, 0);
    const wp0 = studioPage0.wallpaperStudio;
    assert.equal(wp0.engineTabs.length, 15, `${w}x${h} 15 family tabs`);
    assert.equal(wp0.themePageCount, 4, `${w}x${h} 4 theme pages for 22 Batik styles`);
    assert.equal(wp0.themeCards.length, 6, `${w}x${h} page 0 shows 6 style cards`);
    assert.equal(wp0.paletteChips.length, 12, `${w}x${h} 12 colorway chips`);
    assert.equal(wp0.studioToneTabs.length, 3, `${w}x${h} 3 Studio tone tabs`);
    assert.equal(wp0.motionTabs.length, 2, `${w}x${h} Static | Live motion tabs`);
    assert.equal(wp0.loopDurationTabs.length, 3, `${w}x${h} 4s | 6s | 8s loop durations`);
    assert.ok(
      wp0.sectionTop > studioPage0.wallpaperExplore.modeBar.y + studioPage0.wallpaperExplore.modeBar.h,
      `${w}x${h} Studio starts cleanly below mode bar`,
    );

    const studioPage3 = computePageLayout(w, h, FALLBACK_REPOS.length, 'wallpapers', false, 0, 'batik', 'studio', 12, 3);
    assert.equal(studioPage3.wallpaperStudio.themeCards.length, 4, `${w}x${h} page 3 shows remaining 4 style cards`);

    const studioTargets = buildHitTargets(studioPage0, FALLBACK_REPOS, false, false, false, 'zip', 'themes', 'studio');
    const dlBtn = wp0.downloadBtn;
    const dlHit = hitTestLayout(dlBtn.x + 20, dlBtn.y + 16, 0, studioPage0, studioTargets, false, 0, false, 0, false, 0);
    assert.equal(dlHit?.kind, 'wp-download-png');

    const motLive = wp0.motionTabs[1];
    const motHit = hitTestLayout(motLive.x + 12, motLive.y + 12, 0, studioPage0, studioTargets, false, 0, false, 0, false, 0);
    assert.equal(motHit?.kind, 'wp-motion-mode');
    assert.equal(motHit?.index, 1);

    // Sticky Explore Controls dock cleanly beneath top navbar when scrolled down & beat scrolling cards in hit testing
    const scrollDeep = 1200;
    const stickyExpanded = computeWallpaperExploreStickyState(exploreLayout, scrollDeep, false);
    assert.equal(stickyExpanded.pinned, true, `${w}x${h} sticky bar pins on scroll`);
    assert.ok(
      stickyExpanded.dockRect.y >= exploreLayout.nav.pill.y + exploreLayout.nav.pill.h - 4,
      `${w}x${h} sticky dock sits cleanly below navbar`,
    );
    const stickyCollapsed = computeWallpaperExploreStickyState(compactExplore, scrollDeep, true);
    assert.equal(stickyCollapsed.collapsed, true);
    assert.ok(
      stickyCollapsed.dockRect.h < stickyExpanded.dockRect.h,
      `${w}x${h} collapsed sticky bar is more compact than expanded dock`,
    );

    const toggleHit = hitTestLayout(
      stickyExpanded.toggleBtn.x + 16,
      stickyExpanded.toggleBtn.y + 14,
      scrollDeep,
      exploreLayout,
      exploreTargets,
      false,
      0,
      false,
      0,
      false,
      0,
      false,
    );
    assert.equal(toggleHit?.kind, 'wp-explore-sticky-toggle', `${w}x${h} sticky toggle button resolves when scrolled`);

    if (w >= 834) {
      // Clicking a pinned Colorway dot while scrolled down hits wp-explore-palette (never a scrolled card beneath!)
      const pinnedDot = we.paletteDots[3];
      const pinnedDotHit = hitTestLayout(
        pinnedDot.x + pinnedDot.w * 0.5,
        pinnedDot.y + stickyExpanded.offsetY + pinnedDot.h * 0.5,
        scrollDeep,
        exploreLayout,
        exploreTargets,
        false,
        0,
        false,
        0,
        false,
        0,
        false,
      );
      assert.equal(pinnedDotHit?.kind, 'wp-explore-palette');
      assert.equal(pinnedDotHit?.index, 3);
    } else {
      // Mobile collapsed compact bar resolves quick Tone and Shuffle buttons cleanly
      assert.ok(stickyCollapsed.compactToneBtn !== null && stickyCollapsed.compactShuffleBtn !== null);
      const mobToneHit = hitTestLayout(
        stickyCollapsed.compactToneBtn!.x + 12,
        stickyCollapsed.compactToneBtn!.y + 12,
        scrollDeep,
        compactExplore,
        compactTargets,
        false,
        0,
        false,
        0,
        false,
        0,
        true,
      );
      assert.equal(mobToneHit?.kind, 'wp-explore-compact-tone');
    }
  }
});

test('Home and Devices Recent Commits ledgers fit cleanly without overlap and resolve hit targets', () => {
  const homeDesktop = computePageLayout(1440, 900, FALLBACK_REPOS.length, 'home');
  const hc = homeDesktop.hero.recentCommits;
  assert.ok(hc, 'Desktop Home renders Recent Commits card beneath AOSP widgets');
  assert.equal(hc.rows.length, 3);
  assert.ok(hc.container.y > homeDesktop.hero.aospWidgets!.container.y + homeDesktop.hero.aospWidgets!.container.h);
  assert.ok(hc.container.y + hc.container.h < homeDesktop.bounds.footerStart);
  assert.equal(homeDesktop.bounds.totalHeight, 900, 'Home remains exact single viewport');

  const homeTargets = buildHitTargets(homeDesktop, FALLBACK_REPOS, false);
  const hitHomeRow0 = hitTestLayout(
    hc.rows[0].x + 24,
    hc.rows[0].y + hc.rows[0].h * 0.5,
    0,
    homeDesktop,
    homeTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(hitHomeRow0?.kind, 'home-commit-row');
  assert.equal(hitHomeRow0?.index, 0);

  const hitHomeAll = hitTestLayout(
    hc.allBtn.x + hc.allBtn.w * 0.5,
    hc.allBtn.y + hc.allBtn.h * 0.5,
    0,
    homeDesktop,
    homeTargets,
    false,
    0,
    false,
    0,
    false,
    0,
  );
  assert.equal(hitHomeAll?.kind, 'home-commits-all');

  for (const [w, h] of [
    [1440, 900],
    [834, 1194],
    [390, 844],
  ] as const) {
    const devLayout = computePageLayout(w, h, FALLBACK_REPOS.length, 'devices');
    const dc = devLayout.releases.recentCommits;
    assert.equal(dc.rows.length, 5, `${w}x${h} Devices ledger has 5 rows`);
    assert.ok(dc.headerY > devLayout.releases.deviceCard.y + devLayout.releases.deviceCard.h);
    assert.ok(dc.endY <= devLayout.bounds.footerStart);
    const devTargets = buildHitTargets(devLayout, FALLBACK_REPOS, false);
    assert.equal(devTargets.filter((t) => t.kind === 'devices-commit-row').length, 5);
    assert.ok(devTargets.some((t) => t.kind === 'devices-commits-all'));
  }
});





