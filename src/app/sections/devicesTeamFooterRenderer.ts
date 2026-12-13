import {
  BrandIconKey,
  DeviceRelease,
  PageTab,
  RepoEntry,
  TEAM_CREDITS,
  TEAM_DONATE_LINKS,
  TeamMemberSpec,
} from '../../data/content';
import { evaluateStaggerReveal } from '../../engine/kacaEngine';
import type { Rect } from '../../engine/layout';
import { RGBA, withAlpha } from '../../engine/m3Color';
import { computeBackgroundFlyAway, transformChildWithFlyAway } from '../../engine/modalMotion';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfIconId } from '../../engine/sdfBatch';
import { lerp } from '../../engine/spring';
import type { TextStyle } from '../../engine/textEngine';
import { drawCenteredIconLabel, YasvaraRenderContext } from '../appContext';
import {
  FONT_BODY,
  FONT_BODY_SM,
  FONT_BTN,
  FONT_CARD_TITLE,
  FONT_MONO_MD,
  FONT_MONO_SM,
} from '../appTypography';

const BRAND_ICON_MAP: Record<BrandIconKey, SdfIconId> = {
  saweria: SdfIconId.Saweria,
  'github-sponsors': SdfIconId.GitHubSponsors,
  kofi: SdfIconId.Kofi,
  paypal: SdfIconId.PayPal,
  android: SdfIconId.Android,
  clo: SdfIconId.Clo,
  lineage: SdfIconId.Lineage,
  kernelsu: SdfIconId.KernelSu,
  magisk: SdfIconId.Magisk,
  lsposed: SdfIconId.Lsposed,
  vector: SdfIconId.Vector,
  trickystore: SdfIconId.TrickyStore,
  teesimulator: SdfIconId.TeeSimulator,
  duck: SdfIconId.Duck,
  keybox: SdfIconId.Keybox,
};

const BRAND_ACCENTS: Record<BrandIconKey, { readonly light: RGBA; readonly dark: RGBA }> = {
  saweria: { light: [0.76, 0.45, 0.03, 1], dark: [0.97, 0.74, 0.28, 1] },
  'github-sponsors': { light: [0.75, 0.16, 0.44, 1], dark: [0.96, 0.49, 0.72, 1] },
  kofi: { light: [0.78, 0.2, 0.22, 1], dark: [0.98, 0.48, 0.48, 1] },
  paypal: { light: [0.08, 0.34, 0.72, 1], dark: [0.42, 0.68, 1.0, 1] },
  android: { light: [0.13, 0.5, 0.25, 1], dark: [0.44, 0.86, 0.56, 1] },
  clo: { light: [0.74, 0.16, 0.22, 1], dark: [0.96, 0.46, 0.5, 1] },
  lineage: { light: [0.07, 0.48, 0.5, 1], dark: [0.38, 0.84, 0.86, 1] },
  kernelsu: { light: [0.38, 0.26, 0.76, 1], dark: [0.68, 0.58, 1.0, 1] },
  magisk: { light: [0.04, 0.5, 0.44, 1], dark: [0.34, 0.86, 0.78, 1] },
  lsposed: { light: [0.58, 0.22, 0.64, 1], dark: [0.86, 0.54, 0.94, 1] },
  vector: { light: [0.16, 0.38, 0.78, 1], dark: [0.5, 0.72, 1.0, 1] },
  trickystore: { light: [0.72, 0.36, 0.08, 1], dark: [0.96, 0.66, 0.36, 1] },
  teesimulator: { light: [0.12, 0.46, 0.68, 1], dark: [0.44, 0.78, 0.98, 1] },
  duck: { light: [0.74, 0.48, 0.04, 1], dark: [0.97, 0.76, 0.3, 1] },
  keybox: { light: [0.22, 0.46, 0.3, 1], dark: [0.54, 0.84, 0.62, 1] },
};

function getBrandAccent(key: BrandIconKey, mode: 'light' | 'dark'): RGBA {
  return mode === 'dark' ? BRAND_ACCENTS[key].dark : BRAND_ACCENTS[key].light;
}

export function renderPageHeader(ctx: YasvaraRenderContext): void {
  const tab = ctx.activeTab;
  if (tab === 'home' || tab === 'docs') return;
  const sy = ctx.scrollY;
  const h = ctx.viewportH;
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;
  const hdrReveal = evaluateStaggerReveal(ctx.tabRevealProgress, 0);
  const ph = ctx.layout.pageHeader;
  const titleY = ph.titleY - sy + hdrReveal.translateY;
  if (ph.endY - sy <= -40 || titleY >= h + 40) return;

  const pageMeta: Record<Exclude<PageTab, 'home' | 'docs'>, { title: string; subtitle: string }> = {
    features: {
      title: 'Features',
      subtitle: 'framefx Vulkan pipeline & Rust Android core.',
    },
    devices: {
      title: 'Devices',
      subtitle: 'Official yasvara-17.0 builds & source manifest.',
    },
    wallpapers: {
      title: 'Wallpapers',
      subtitle: 'Endless procedural wallpapers, or tune any seed in Studio.',
    },
    team: {
      title: 'Team',
      subtitle: 'Maintainer, community sponsorship, and ecosystem credits.',
    },
  };
  const meta = pageMeta[tab];
  const headStyle: TextStyle = {
    family: 'sans',
    weight: 700,
    size: bp === 'desktop' ? 42 : bp === 'tablet' ? 36 : 30,
    letterSpacing: bp === 'mobile' ? -0.8 : -1.2,
  };
  ctx.text.drawText(meta.title, ctx.layout.contentX, titleY, headStyle, withAlpha(p.onSurface, hdrReveal.alpha));
  ctx.text.drawWrappedText(
    meta.subtitle,
    ctx.layout.contentX,
    ph.subtitleY - sy + hdrReveal.translateY,
    Math.min(720, ctx.layout.contentW),
    bp === 'mobile' ? FONT_BODY_SM : FONT_BODY,
    withAlpha(p.onSurfaceVariant, hdrReveal.alpha),
    1.45,
    2,
  );
}

export interface DevicesRenderState {
  readonly devices: readonly DeviceRelease[];
  readonly maintainer: TeamMemberSpec;
  readonly deviceDownloadOpen: boolean;
  readonly deviceModalT: number;
}

export function renderDevicesSection(ctx: YasvaraRenderContext, state: DevicesRenderState): Rect | null {
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;
  const sy = ctx.scrollY;
  const w = ctx.viewportW;
  const h = ctx.viewportH;
  const deviceModalT = state.deviceModalT;

  let deviceMockupScreenRect: Rect | null = null;
  const relTopScreen = ctx.layout.releases.headerY - sy;
  const devicesGridBotScreen =
    Math.max(
      ctx.layout.releases.deviceCard.y + ctx.layout.releases.deviceCard.h,
      ctx.layout.releases.communityCard.y + ctx.layout.releases.communityCard.h,
    ) - sy;

  if (devicesGridBotScreen <= -60 || relTopScreen >= h + 60) return null;

  const dev = state.devices[0];
  const manRev = evaluateStaggerReveal(ctx.tabRevealProgress, 1);
  const rc = ctx.layout.releases.releaseCard;
  const rcy = rc.y - sy + manRev.translateY;
  const manOrigRect: Rect = { x: rc.x, y: rcy, w: rc.w, h: rc.h };
  const manFly = computeBackgroundFlyAway(manOrigRect, w, h, deviceModalT, 1.0);

  if (manFly.visible) {
    const ma = manFly.alpha;
    ctx.text.drawText('Source Manifest', ctx.layout.contentX + manFly.dx, relTopScreen + manFly.dy, FONT_CARD_TITLE, withAlpha(p.onSurface, ma));
    ctx.text.drawText(
      `${dev.branch} · ${dev.androidVersion}`,
      ctx.layout.contentX + ctx.layout.contentW + manFly.dx,
      relTopScreen + 4 + manFly.dy,
      FONT_MONO_SM,
      withAlpha(p.primary, ma),
      'right',
    );

    if (rcy + rc.h > -40 && rcy < h + 40) {
      const fRc = manFly.rect;
      const rcFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.94) : p.surfaceContainer;
      ctx.sdf.push({
        x: fRc.x,
        y: fRc.y,
        w: fRc.w,
        h: fRc.h,
        radius: 24 * manFly.scale,
        borderWidth: 1.0,
        fill: withAlpha(rcFill, rcFill[3] * ma),
        stroke: withAlpha(p.outlineVariant, 0.55 * ma),
        glass: 1.0 * ma,
      });

      const pad = bp === 'mobile' ? 18 : 26;
      const codeWellY = rcy + 20;
      const codeWellH = bp === 'mobile' ? 68 : 44;
      const fWell = transformChildWithFlyAway({ x: rc.x + pad, y: codeWellY, w: rc.w - pad * 2, h: codeWellH }, manOrigRect, manFly);
      const wellFill = p.mode === 'light' ? p.surfaceContainerLow : p.surfaceContainerHigh;
      ctx.sdf.push({ x: fWell.x, y: fWell.y, w: fWell.w, h: fWell.h, radius: 14 * manFly.scale, fill: withAlpha(wellFill, wellFill[3] * ma), glass: 0.7 * ma });
      if (bp === 'mobile') {
        ctx.text.drawWrappedText(
          dev.sha256,
          fWell.x + 14 * manFly.scale,
          fWell.y + 12 * manFly.scale,
          Math.max(80, fWell.w - 28 * manFly.scale),
          FONT_MONO_SM,
          withAlpha(p.onSurface, ma),
          1.45,
          3,
        );
      } else {
        ctx.text.drawText(
          dev.sha256,
          fWell.x + 16 * manFly.scale,
          fWell.y + 15 * manFly.scale,
          FONT_MONO_SM,
          withAlpha(p.onSurface, ma),
          'left',
          Math.max(80, fWell.w - 32 * manFly.scale),
        );
      }

      const dl = ctx.layout.releases.downloadBtn;
      const dlHover = ctx.getHover('release-download');
      const dlOuter = lerp(22, 15, dlHover) * manFly.scale;
      const dlInner = lerp(7, 13, dlHover) * manFly.scale;
      const fDl = transformChildWithFlyAway({ x: dl.x, y: dl.y - sy + manRev.translateY, w: dl.w, h: dl.h }, manOrigRect, manFly);
      ctx.pushInteractiveCorners(
        'release-download',
        fDl.x,
        fDl.y,
        fDl.w,
        fDl.h,
        dlOuter,
        bp === 'mobile' ? dlOuter : dlInner,
        dlInner,
        bp === 'mobile' ? dlInner : dlOuter,
        withAlpha(p.primary, p.primary[3] * ma),
        undefined,
        0,
        0,
        1.0 * ma,
      );
      drawCenteredIconLabel(ctx, fDl, 0, SdfIconId.GitHub, 16 * manFly.scale, 'View Manifest', FONT_BTN, withAlpha(p.onPrimary, ma), 'release-download', 8);

      const cp = ctx.layout.releases.copyShaBtn;
      const cpHover = ctx.getHover('release-copy-sha');
      const cpOuter = lerp(22, 15, cpHover) * manFly.scale;
      const cpInner = lerp(7, 13, cpHover) * manFly.scale;
      const fCp = transformChildWithFlyAway({ x: cp.x, y: cp.y - sy + manRev.translateY, w: cp.w, h: cp.h }, manOrigRect, manFly);
      const cpBg = lerpRgba(p.secondaryContainer, p.primaryContainer, cpHover);
      ctx.pushInteractiveCorners(
        'release-copy-sha',
        fCp.x,
        fCp.y,
        fCp.w,
        fCp.h,
        cpInner,
        bp === 'mobile' ? cpInner : cpOuter,
        cpOuter,
        bp === 'mobile' ? cpOuter : cpInner,
        withAlpha(cpBg, cpBg[3] * ma),
        undefined,
        0,
        0.94 * ma,
      );
      const cpCol = withAlpha(lerpRgba(p.onSecondaryContainer, p.onPrimaryContainer, cpHover), ma);
      drawCenteredIconLabel(ctx, fCp, 0, SdfIconId.Copy, 15 * manFly.scale, 'Copy repo init', FONT_BTN, cpCol, 'release-copy-sha', 8);

      if (bp !== 'mobile') {
        ctx.text.drawText(
          dev.installPath,
          fCp.x + fCp.w + 20 * manFly.scale,
          fDl.y + 14 * manFly.scale,
          FONT_BODY_SM,
          withAlpha(p.onSurfaceVariant, ma),
          'left',
          Math.max(100, fRc.x + fRc.w - (fCp.x + fCp.w + 36)),
        );
      }
    }
  }

  // Supported Devices Header
  const devHdrY = ctx.layout.releases.devicesHeaderY - sy;
  const devHdrFly = computeBackgroundFlyAway({ x: ctx.layout.contentX, y: devHdrY, w: ctx.layout.contentW, h: 36 }, w, h, deviceModalT, 0.95);
  if (devHdrFly.visible) {
    ctx.text.drawText('Supported Devices', ctx.layout.contentX + devHdrFly.dx, devHdrY + devHdrFly.dy, FONT_CARD_TITLE, withAlpha(p.onSurface, devHdrFly.alpha));
    ctx.text.drawText(
      'Official roster · Open for maintainers',
      ctx.layout.contentX + ctx.layout.contentW + devHdrFly.dx,
      devHdrY + 4 + devHdrFly.dy,
      FONT_BODY_SM,
      withAlpha(p.onSurfaceVariant, devHdrFly.alpha),
      'right',
    );
  }

  // Card 1: POCO F7 (onyx)
  const devRev1 = evaluateStaggerReveal(ctx.tabRevealProgress, 2);
  const dc = ctx.layout.releases.deviceCard;
  const dcy = dc.y - sy + devRev1.translateY;
  const hideDeviceSourceCard = state.deviceDownloadOpen && deviceModalT > 0.005;
  if (!hideDeviceSourceCard && dcy + dc.h > -40 && dcy < h + 40) {
    ctx.sdf.push({
      x: dc.x,
      y: dcy,
      w: dc.w,
      h: dc.h,
      radius: 26,
      borderWidth: 1.0,
      fill: p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.94) : p.surfaceContainer,
      stroke: withAlpha(p.outlineVariant, 0.55),
      glass: 1.0,
    });

    const dm = ctx.layout.releases.deviceMockupRect;
    const dmy = dm.y - sy + devRev1.translateY;
    ctx.sdf.push({ x: dm.x, y: dmy, w: dm.w, h: dm.h, radius: 18, fill: p.surfaceContainerLow, glass: 0.55 });
    deviceMockupScreenRect = { x: dm.x + 6, y: dmy + 6, w: dm.w - 12, h: dm.h - 12 };

    const infoX = bp === 'mobile' ? dc.x + 18 : dm.x + dm.w + 22;
    const infoY = bp === 'mobile' ? dmy + dm.h + 16 : dcy + 22;
    const infoW = bp === 'mobile' ? dc.w - 36 : dc.x + dc.w - infoX - 22;

    ctx.text.drawText('Official', infoX, infoY, FONT_MONO_SM, p.primary);
    ctx.text.drawText(dev.codename, infoX + infoW, infoY, FONT_MONO_SM, p.onSurfaceVariant, 'right');
    ctx.text.drawText(dev.name, infoX, infoY + 22, { family: 'sans', weight: 700, size: bp === 'mobile' ? 22 : 24, letterSpacing: -0.5 }, p.onSurface);

    const deviceSpecs: readonly [string, string][] = [
      ['Base', dev.androidVersion],
      ['Branch', dev.branch],
      ['Maintainer', `@${state.maintainer.login}`],
      ['Install', 'yv A/B CoW super'],
    ];
    let specY = infoY + 60;
    for (let i = 0; i < deviceSpecs.length; i++) {
      const [k, v] = deviceSpecs[i];
      if (i > 0) {
        ctx.sdf.push({ x: infoX, y: specY - 5, w: infoW, h: 1, fill: withAlpha(p.outlineVariant, 0.42) });
      }
      ctx.text.drawText(k, infoX, specY + 3, FONT_MONO_SM, p.onSurfaceVariant);
      ctx.text.drawText(v, infoX + infoW, specY + 3, FONT_MONO_SM, p.onSurface, 'right', infoW - 92);
      specY += 30;
    }

    const ddBtn = ctx.layout.releases.deviceDownloadBtn;
    const ddHover = ctx.getHover('device-download');
    const ddOffY = -sy + devRev1.translateY;
    ctx.pushInteractiveCorners('device-download', ddBtn.x, ddBtn.y + ddOffY, ddBtn.w, ddBtn.h, lerp(22, 14, ddHover), 7, 7, lerp(22, 14, ddHover), p.primary, undefined, 0, 0, 1.0);
    drawCenteredIconLabel(ctx, ddBtn, ddOffY, SdfIconId.Download, 14, 'Get Build', FONT_BTN, p.onPrimary, 'device-download', 7);

    const dtBtn = ctx.layout.releases.deviceTreeBtn;
    const dtHover = ctx.getHover('device-tree');
    const dtCol = lerpRgba(p.onSecondaryContainer, p.onPrimaryContainer, dtHover);
    ctx.pushInteractiveCorners('device-tree', dtBtn.x, dtBtn.y + ddOffY, dtBtn.w, dtBtn.h, 7, lerp(22, 14, dtHover), lerp(22, 14, dtHover), 7, lerpRgba(p.secondaryContainer, p.primaryContainer, dtHover));
    drawCenteredIconLabel(ctx, dtBtn, ddOffY, SdfIconId.GitHub, 15, 'Device Tree', FONT_BTN, dtCol, 'device-tree', 7);
  }

  // Card 2: Open Maintainership
  const devRev2 = evaluateStaggerReveal(ctx.tabRevealProgress, 3);
  const cc = ctx.layout.releases.communityCard;
  const ccy = cc.y - sy + devRev2.translateY;
  const ccOrigRect: Rect = { x: cc.x, y: ccy, w: cc.w, h: cc.h };
  const ccFly = computeBackgroundFlyAway(ccOrigRect, w, h, deviceModalT, 1.08);
  if (ccFly.visible && ccy + cc.h > -40 && ccy < h + 40) {
    const fCc = ccFly.rect;
    const ca = ccFly.alpha;
    const ccFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLow, 0.92) : p.surfaceContainerLow;
    ctx.sdf.push({
      x: fCc.x,
      y: fCc.y,
      w: fCc.w,
      h: fCc.h,
      radius: 26 * ccFly.scale,
      borderWidth: 1.0,
      fill: withAlpha(ccFill, ccFill[3] * ca),
      stroke: withAlpha(p.outlineVariant, 0.52 * ca),
      glass: 1.0 * ca,
    });

    const cm = ctx.layout.releases.communityMockupRect;
    const cmy = cm.y - sy + devRev2.translateY;
    const fCm = transformChildWithFlyAway({ x: cm.x, y: cmy, w: cm.w, h: cm.h }, ccOrigRect, ccFly);
    ctx.sdf.push({ x: fCm.x, y: fCm.y, w: fCm.w, h: fCm.h, radius: 18 * ccFly.scale, fill: withAlpha(p.surfaceContainer, p.surfaceContainer[3] * ca), glass: 0.55 * ca });
    ctx.pushAnimatedIcon(SdfIconId.PhoneOutline, fCm.x + fCm.w * 0.5, fCm.y + fCm.h * 0.5, (bp === 'mobile' ? 40 : 62) * ccFly.scale, withAlpha(p.onSurfaceVariant, ca), 'device-submit');

    const cInfoX = fCm.x + fCm.w + (bp === 'mobile' ? 14 : 18) * ccFly.scale;
    const cInfoY = fCc.y + 22 * ccFly.scale;
    const cInfoW = Math.max(80, fCc.x + fCc.w - cInfoX - 20 * ccFly.scale);

    ctx.text.drawText('Community', cInfoX, cInfoY, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, ca));
    ctx.text.drawText(
      'Bring Yasvara AOSP',
      cInfoX,
      cInfoY + 22 * ccFly.scale,
      { family: 'sans', weight: 700, size: bp === 'mobile' ? 19 : 21, letterSpacing: -0.4 },
      withAlpha(p.onSurface, ca),
      'left',
      cInfoW,
    );

    const cRowsX = bp === 'mobile' ? fCc.x + 18 * ccFly.scale : cInfoX;
    const cRowsW = bp === 'mobile' ? Math.max(80, fCc.w - 36 * ccFly.scale) : cInfoW;
    const cRowsY = bp === 'mobile' ? fCm.y + fCm.h + 18 * ccFly.scale : cInfoY + 60 * ccFly.scale;
    const openSpecs: readonly [string, string][] = [
      ['Base', 'CodeLinaro QSSI 17.0'],
      ['Arch', 'arm64-v8a · A/B'],
      ['Graphics', 'Vulkan 1.3 · framefx'],
      ['Status', 'Accepting maintainers'],
    ];
    const rowStep = (bp === 'mobile' ? 25 : 30) * ccFly.scale;
    const maxRows = bp === 'tablet' ? 2 : 4;
    for (let i = 0; i < Math.min(openSpecs.length, maxRows); i++) {
      const [k, v] = openSpecs[i];
      const ry = cRowsY + i * rowStep;
      if (i > 0) {
        ctx.sdf.push({ x: cRowsX, y: ry - 5, w: cRowsW, h: 1, fill: withAlpha(p.outlineVariant, 0.38 * ca) });
      }
      ctx.text.drawText(k, cRowsX, ry + 2, FONT_MONO_SM, withAlpha(p.onSurfaceVariant, ca));
      ctx.text.drawText(v, cRowsX + cRowsW, ry + 2, FONT_MONO_SM, withAlpha(p.onSurface, ca), 'right', Math.max(60, cRowsW - 76));
    }

    const subBtn = ctx.layout.releases.communitySubmitBtn;
    const subHover = ctx.getHover('device-submit');
    const subCol = withAlpha(lerpRgba(p.onSecondaryContainer, p.onPrimary, subHover), ca);
    const fSub = transformChildWithFlyAway({ x: subBtn.x, y: subBtn.y - sy + devRev2.translateY, w: subBtn.w, h: subBtn.h }, ccOrigRect, ccFly);
    const subBg = lerpRgba(p.secondaryContainer, p.primary, subHover);
    ctx.pushInteractivePill('device-submit', fSub.x, fSub.y, fSub.w, fSub.h, lerp(22, 14, subHover) * ccFly.scale, withAlpha(subBg, subBg[3] * ca), undefined, 0, 0.94 * ca);
    drawCenteredIconLabel(ctx, fSub, 0, SdfIconId.GitHub, 16 * ccFly.scale, 'Submit Device Tree', FONT_BTN, subCol, 'device-submit', 8);
  }

  return deviceMockupScreenRect;
}

export interface TeamRenderState {
  readonly repos: readonly RepoEntry[];
  readonly maintainer: TeamMemberSpec;
  readonly maintainerAvatarReady: boolean;
}

export function renderTeamSection(ctx: YasvaraRenderContext, state: TeamRenderState): Rect | null {
  const p = ctx.palette;
  const bp = ctx.layout.breakpoint;
  const sy = ctx.scrollY;
  const h = ctx.viewportH;

  // 1. Repositories List
  const reposHdrY = ctx.layout.releases.reposHeaderY - sy;
  const reposBotScreen = ctx.layout.bounds.releasesEnd - sy;
  if (reposBotScreen > -40 && reposHdrY < h + 40) {
    ctx.text.drawText('Repositories', ctx.layout.contentX, reposHdrY, FONT_CARD_TITLE, p.onSurface);
    const repoLen = state.repos.length;
    for (let i = 0; i < repoLen; i++) {
      const repo = state.repos[i];
      const rr = ctx.layout.releases.repoRows[i];
      if (!rr) continue;
      const rry = rr.y - sy;
      if (rry + rr.h < -20 || rry > h + 20) continue;

      const hover = ctx.getHover(`repo-${i}`);
      const topR = i === 0 ? 24 : lerp(6, 16, hover);
      const botR = i === repoLen - 1 ? 24 : lerp(6, 16, hover);
      ctx.pushInteractiveCorners(
        `repo-${i}`,
        rr.x,
        rry,
        rr.w,
        rr.h,
        topR,
        topR,
        botR,
        botR,
        lerpRgba(p.surfaceContainerLow, p.surfaceContainerHigh, hover),
      );

      if (bp === 'mobile') {
        ctx.text.drawText(repo.name.replace('Yasvara/', ''), rr.x + 18, rry + 14, FONT_MONO_MD, lerpRgba(p.onSurface, p.primary, hover), 'left', rr.w - 64);
        ctx.text.drawText(repo.role, rr.x + 18, rry + 40, FONT_BODY_SM, p.onSurfaceVariant, 'left', rr.w - 36);
        ctx.pushAnimatedIcon(SdfIconId.ExternalArrow, rr.x + rr.w - 24, rry + 24, 13, lerpRgba(p.onSurfaceVariant, p.primary, hover), `repo-${i}`);
      } else {
        const nameW = Math.min(260, rr.w * 0.28);
        const midY = rry + (rr.h - 14) * 0.5;
        ctx.text.drawText(repo.name, rr.x + 22, midY, FONT_MONO_MD, lerpRgba(p.onSurface, p.primary, hover), 'left', nameW);
        ctx.text.drawText(repo.role, rr.x + 22 + nameW + 16, midY, FONT_BODY_SM, p.onSurfaceVariant, 'left', rr.w - nameW - 170);
        ctx.text.drawText(repo.branch, rr.x + rr.w - 46, midY + 1, FONT_MONO_SM, p.onSurfaceVariant, 'right');
        ctx.pushAnimatedIcon(SdfIconId.ExternalArrow, rr.x + rr.w - 24, rry + rr.h * 0.5, 13, lerpRgba(p.onSurfaceVariant, p.primary, hover), `repo-${i}`);
      }
    }
  }

  // 2. Solo Maintainer Card
  let teamAvatarScreenRect: Rect | null = null;
  const teamHdrY = ctx.layout.team.headerY - sy;
  const teamCard = ctx.layout.team.card;
  const teamCardY = teamCard.y - sy;
  if (teamCardY + teamCard.h > -60 && teamHdrY < h + 60) {
    ctx.text.drawText('Maintainer', ctx.layout.contentX, teamHdrY, FONT_CARD_TITLE, p.onSurface);
    ctx.text.drawText('Independent project', ctx.layout.contentX + ctx.layout.contentW, teamHdrY + 4, FONT_BODY_SM, p.onSurfaceVariant, 'right');

    const teamHover = ctx.getHover('team-github');
    ctx.pushInteractivePill(
      'team-github',
      teamCard.x,
      teamCardY,
      teamCard.w,
      teamCard.h,
      lerp(28, 22, teamHover),
      lerpRgba(p.surfaceContainerLow, p.surfaceContainerHigh, teamHover),
      withAlpha(p.outlineVariant, 0.5),
    );

    const av = ctx.layout.team.avatarRect;
    const avScreen: Rect = { x: av.x, y: av.y - sy, w: av.w, h: av.h };
    teamAvatarScreenRect = avScreen;

    ctx.sdf.push({
      x: avScreen.x,
      y: avScreen.y,
      w: avScreen.w,
      h: avScreen.h,
      radius: avScreen.w * 0.5,
      fill: p.primaryContainer,
      stroke: withAlpha(lerpRgba(p.outlineVariant, p.primary, teamHover), 0.7),
      borderWidth: 1.5,
    });
    if (!state.maintainerAvatarReady) {
      const initials = state.maintainer.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
      const monoFont: TextStyle = { family: 'sans', weight: 700, size: bp === 'mobile' ? 20 : 22 };
      const iw = ctx.text.measureWidth(initials || 'IR', monoFont);
      ctx.text.drawText(initials || 'IR', avScreen.x + (avScreen.w - iw) * 0.5, avScreen.y + (avScreen.h - monoFont.size) * 0.5, monoFont, p.onPrimaryContainer);
    }

    const tBtn = ctx.layout.team.githubBtn;
    const tBtnY = tBtn.y - sy;
    if (bp === 'mobile') {
      const textX = avScreen.x + avScreen.w + 14;
      const textW = teamCard.x + teamCard.w - 18 - textX;
      const nameEndY = ctx.text.drawWrappedText(state.maintainer.name, textX, avScreen.y + 2, textW, { family: 'sans', weight: 700, size: 16.5 }, p.onSurface, 1.2, 2);
      ctx.text.drawText(`@${state.maintainer.login}`, textX, nameEndY + 4, FONT_MONO_SM, p.primary, 'left', textW);
      ctx.text.drawText(state.maintainer.role, textX, nameEndY + 20, { family: 'sans', weight: 500, size: 12.5 }, p.onSurfaceVariant, 'left', textW);
      ctx.text.drawWrappedText(
        state.maintainer.summary,
        teamCard.x + 20,
        Math.max(avScreen.y + avScreen.h + 14, nameEndY + 42),
        teamCard.w - 40,
        FONT_BODY_SM,
        p.onSurfaceVariant,
        1.38,
        2,
      );
    } else {
      const textX = avScreen.x + avScreen.w + 22;
      const textW = tBtn.x - 20 - textX;
      ctx.text.drawText(state.maintainer.name, textX, teamCardY + 22, FONT_CARD_TITLE, p.onSurface, 'left', textW);
      ctx.text.drawText(`@${state.maintainer.login}  ·  ${state.maintainer.role}`, textX, teamCardY + 49, FONT_MONO_SM, p.primary, 'left', textW);
      ctx.text.drawText(state.maintainer.summary, textX, teamCardY + 74, FONT_BODY_SM, p.onSurfaceVariant, 'left', textW);
    }

    ctx.sdf.push({
      x: tBtn.x,
      y: tBtnY,
      w: tBtn.w,
      h: tBtn.h,
      radius: lerp(21, 14, teamHover),
      fill: lerpRgba(p.secondaryContainer, p.primary, teamHover),
      glass: lerp(0.92, 0, teamHover),
      thickGlass: teamHover > 0.35 ? 0.96 : undefined,
    });
    const col = lerpRgba(p.onSecondaryContainer, p.onPrimary, teamHover);
    drawCenteredIconLabel(ctx, tBtn, -sy, SdfIconId.GitHub, 16, 'GitHub', FONT_BTN, col, 'team-github', 8);
  }

  // 2b. Support Development (Luxury Animated WebGL2 Brand Cards)
  const donateHdrY = ctx.layout.team.donateHeaderY - sy;
  const donateEndScreen = ctx.layout.team.donateEndY - sy;
  if (donateEndScreen > -40 && donateHdrY < h + 40) {
    ctx.text.drawText('Support Development', ctx.layout.contentX, donateHdrY, FONT_CARD_TITLE, p.onSurface);
    if (bp !== 'mobile') {
      ctx.text.drawText(
        'Optional · Build infrastructure & hardware',
        ctx.layout.contentX + ctx.layout.contentW,
        donateHdrY + 4,
        FONT_BODY_SM,
        p.onSurfaceVariant,
        'right',
      );
    }

    const donateCount = TEAM_DONATE_LINKS.length;
    for (let i = 0; i < donateCount; i++) {
      const item = TEAM_DONATE_LINKS[i];
      const dr = ctx.layout.team.donateCards[i];
      if (!item || !dr) continue;
      const dry = dr.y - sy;
      if (dry + dr.h < -20 || dry > h + 20) continue;

      const hoverId = `donate-${item.id}`;
      const hover = ctx.getHover(hoverId);
      const liftY = -hover * 2.4;
      const accent = getBrandAccent(item.iconKey, p.mode);
      const iconId = BRAND_ICON_MAP[item.iconKey];

      const baseFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.92) : p.surfaceContainerLow;
      const hoverFill = lerpRgba(p.surfaceContainerHigh, withAlpha(accent, p.mode === 'dark' ? 0.22 : 0.1), 0.35);
      const cardFill = lerpRgba(baseFill, hoverFill, hover);
      const cardStroke = withAlpha(lerpRgba(p.outlineVariant, accent, hover * 0.85), lerp(0.45, 0.82, hover));

      ctx.pushInteractivePill(hoverId, dr.x, dry + liftY, dr.w, dr.h, lerp(24, 18, hover), cardFill, cardStroke, 1, 0.94);

      const pad = bp === 'mobile' ? 14 : 18;
      const medSize = bp === 'mobile' ? 38 : 44;
      const medX = dr.x + pad;
      const medY = dry + pad + liftY;
      const medFill = withAlpha(accent, p.mode === 'dark' ? lerp(0.16, 0.28, hover) : lerp(0.11, 0.2, hover));
      const medStroke = withAlpha(accent, lerp(0.24, 0.56, hover));
      ctx.sdf.push({
        x: medX,
        y: medY,
        w: medSize,
        h: medSize,
        radius: lerp(14, 18, hover),
        borderWidth: 1,
        fill: medFill,
        stroke: medStroke,
        glass: 0.72,
      });

      ctx.pushAnimatedIcon(iconId, medX + medSize * 0.5, medY + medSize * 0.5, bp === 'mobile' ? 21 : 24, accent, hoverId, { adaptive: false });

      ctx.pushAnimatedIcon(
        SdfIconId.ExternalArrow,
        dr.x + dr.w - pad - 6,
        medY + 12,
        12,
        lerpRgba(withAlpha(p.onSurfaceVariant, 0.65), accent, hover),
        hoverId,
      );

      const nameY = dry + dr.h - (bp === 'mobile' ? 42 : 46) + liftY;
      ctx.text.drawText(
        item.name,
        dr.x + pad,
        nameY,
        { family: 'sans', weight: 600, size: bp === 'mobile' ? 14.5 : 16, letterSpacing: -0.2 },
        lerpRgba(p.onSurface, accent, hover * 0.45),
        'left',
        dr.w - pad * 2,
      );
      ctx.text.drawText(
        bp === 'mobile' ? item.shortTag : item.methods,
        dr.x + pad,
        nameY + (bp === 'mobile' ? 20 : 22),
        FONT_MONO_SM,
        withAlpha(p.onSurfaceVariant, lerp(0.84, 1.0, hover)),
        'left',
        dr.w - pad * 2,
      );
    }
  }

  // 3. Credits & Acknowledgments (Clean Icon-Led Luxury Ecosystem Grid)
  const creditsHdrY = ctx.layout.team.creditsHeaderY - sy;
  const creditsEndScreen = ctx.layout.team.creditsEndY - sy;
  if (creditsEndScreen > -40 && creditsHdrY < h + 40) {
    ctx.text.drawText('Credits & Acknowledgments', ctx.layout.contentX, creditsHdrY, FONT_CARD_TITLE, p.onSurface);
    if (bp !== 'mobile') {
      ctx.text.drawText(
        'Open-source foundations',
        ctx.layout.contentX + ctx.layout.contentW,
        creditsHdrY + 4,
        FONT_BODY_SM,
        p.onSurfaceVariant,
        'right',
      );
    }

    for (const group of ctx.layout.team.creditGroups) {
      const grpHdrY = group.headerY - sy;
      const lastRow = ctx.layout.team.creditRows[group.startIndex + group.count - 1];
      const grpEndY = (lastRow ? lastRow.y + lastRow.h : group.headerY + 30) - sy;
      if (grpEndY < -30 || grpHdrY > h + 30) continue;

      // Clean restrained title-case category header (no decorative status dot, no ALL-CAPS shouting)
      ctx.text.drawText(
        group.title,
        ctx.layout.contentX,
        grpHdrY + 2,
        { family: 'sans', weight: 600, size: 14, letterSpacing: -0.15 },
        p.onSurface,
        'left',
        bp === 'mobile' ? ctx.layout.contentW : Math.min(340, ctx.layout.contentW * 0.5),
      );
      if (bp !== 'mobile') {
        ctx.text.drawText(
          group.subtitle,
          ctx.layout.contentX + ctx.layout.contentW,
          grpHdrY + 4,
          FONT_MONO_SM,
          withAlpha(p.onSurfaceVariant, 0.78),
          'right',
          Math.max(160, ctx.layout.contentW * 0.45),
        );
      }

      for (let localIdx = 0; localIdx < group.count; localIdx++) {
        const globalIdx = group.startIndex + localIdx;
        const credit = TEAM_CREDITS[globalIdx];
        const cr = ctx.layout.team.creditRows[globalIdx];
        if (!credit || !cr) continue;
        const cry = cr.y - sy;
        if (cry + cr.h < -20 || cry > h + 20) continue;

        const hoverId = `credit-${credit.id}`;
        const hover = ctx.getHover(hoverId);
        const liftY = -hover * 2.0;
        const accent = getBrandAccent(credit.iconKey, p.mode);
        const iconId = BRAND_ICON_MAP[credit.iconKey];

        const baseFill = p.mode === 'light' ? withAlpha(p.surfaceContainerLowest, 0.9) : p.surfaceContainerLow;
        const hoverFill = lerpRgba(p.surfaceContainerHigh, withAlpha(accent, p.mode === 'dark' ? 0.2 : 0.09), 0.3);
        const cardFill = lerpRgba(baseFill, hoverFill, hover);
        const cardStroke = withAlpha(lerpRgba(p.outlineVariant, accent, hover * 0.8), lerp(0.42, 0.78, hover));

        ctx.pushInteractivePill(hoverId, cr.x, cry + liftY, cr.w, cr.h, lerp(20, 16, hover), cardFill, cardStroke, 1, 0.92);

        if (bp === 'mobile') {
          const pad = 12;
          const medSize = 34;
          const medX = cr.x + pad;
          const medY = cry + pad + liftY;
          ctx.sdf.push({
            x: medX,
            y: medY,
            w: medSize,
            h: medSize,
            radius: lerp(11, 14, hover),
            borderWidth: 1,
            fill: withAlpha(accent, p.mode === 'dark' ? lerp(0.16, 0.28, hover) : lerp(0.11, 0.2, hover)),
            stroke: withAlpha(accent, lerp(0.22, 0.54, hover)),
            glass: 0.68,
          });
          ctx.pushAnimatedIcon(iconId, medX + medSize * 0.5, medY + medSize * 0.5, 19, accent, hoverId, { adaptive: false });

          ctx.pushAnimatedIcon(
            SdfIconId.ExternalArrow,
            cr.x + cr.w - pad - 5,
            medY + 10,
            10.5,
            lerpRgba(withAlpha(p.onSurfaceVariant, 0.55), accent, hover),
            hoverId,
          );

          ctx.text.drawText(
            credit.name,
            cr.x + pad,
            cry + cr.h - 36 + liftY,
            { family: 'sans', weight: 600, size: 13.5, letterSpacing: -0.15 },
            lerpRgba(p.onSurface, accent, hover * 0.4),
            'left',
            cr.w - pad * 2,
          );
          ctx.text.drawText(
            credit.role,
            cr.x + pad,
            cry + cr.h - 19 + liftY,
            FONT_MONO_SM,
            withAlpha(p.onSurfaceVariant, 0.85),
            'left',
            cr.w - pad * 2,
          );
        } else {
          const pad = 16;
          const medSize = 42;
          const medX = cr.x + pad;
          const medY = cry + Math.round((cr.h - medSize) * 0.5) + liftY;
          ctx.sdf.push({
            x: medX,
            y: medY,
            w: medSize,
            h: medSize,
            radius: lerp(13, 17, hover),
            borderWidth: 1,
            fill: withAlpha(accent, p.mode === 'dark' ? lerp(0.16, 0.28, hover) : lerp(0.11, 0.2, hover)),
            stroke: withAlpha(accent, lerp(0.22, 0.54, hover)),
            glass: 0.72,
          });
          ctx.pushAnimatedIcon(iconId, medX + medSize * 0.5, medY + medSize * 0.5, 22, accent, hoverId, { adaptive: false });

          const textX = medX + medSize + 14;
          const textW = Math.max(60, cr.x + cr.w - textX - 28);
          ctx.text.drawText(
            credit.name,
            textX,
            cry + 19 + liftY,
            { family: 'sans', weight: 600, size: 15, letterSpacing: -0.15 },
            lerpRgba(p.onSurface, accent, hover * 0.42),
            'left',
            textW,
          );
          ctx.text.drawText(
            credit.role,
            textX,
            cry + 41 + liftY,
            FONT_MONO_SM,
            withAlpha(p.onSurfaceVariant, lerp(0.84, 1.0, hover)),
            'left',
            textW,
          );
          ctx.pushAnimatedIcon(
            SdfIconId.ExternalArrow,
            cr.x + cr.w - 18,
            cry + cr.h * 0.5 + liftY,
            11.5,
            lerpRgba(withAlpha(p.onSurfaceVariant, 0.45), accent, hover),
            hoverId,
          );
        }
      }
    }
  }

  return teamAvatarScreenRect;
}

export function renderFooterSection(ctx: YasvaraRenderContext, modalFocusT: number): void {
  const tab = ctx.activeTab;
  if (tab === 'docs') return;
  const bp = ctx.layout.breakpoint;
  const sy = ctx.scrollY;
  const h = ctx.viewportH;
  const p = ctx.palette;
  const footY = ctx.layout.footer.y - sy;
  if ((tab === 'home' && bp === 'mobile') || modalFocusT >= 0.55 || footY >= h + 60) return;

  if (tab === 'home') {
    ctx.sdf.push({ x: ctx.layout.contentX, y: ctx.layout.footer.dividerY - sy, w: ctx.layout.contentW, h: 1, fill: withAlpha(p.outlineVariant, 0.38) });
    ctx.drawYasvaraWordmark(ctx.layout.contentX, footY, FONT_BODY_SM, 'asvara AOSP  ·  Apache-2.0', p.primary, p.onSurfaceVariant);

    const crBtn = ctx.layout.footer.creditsBtn;
    const crHover = ctx.getHover('footer-credits');
    ctx.text.drawText('Credits', crBtn.x + crBtn.w, crBtn.y - sy + (crBtn.h - 12) * 0.5, FONT_MONO_SM, lerpRgba(p.onSurfaceVariant, p.primary, crHover), 'right');

    const ghBtn = ctx.layout.footer.githubBtn;
    const ghHover = ctx.getHover('footer-github');
    const ghCol = lerpRgba(p.onSurfaceVariant, p.primary, ghHover);
    const ghText = 'github.com/Yasvara';
    const ghTw = ctx.text.measureWidth(ghText, FONT_MONO_SM);
    const ghRight = ghBtn.x + ghBtn.w;
    ctx.pushAnimatedIcon(SdfIconId.GitHub, ghRight - ghTw - 16, ghBtn.y - sy + ghBtn.h * 0.5, 15, ghCol, 'footer-github');
    ctx.text.drawText(ghText, ghRight, ghBtn.y - sy + (ghBtn.h - 12) * 0.5, FONT_MONO_SM, ghCol, 'right');
  } else {
    ctx.sdf.push({ x: ctx.layout.contentX, y: ctx.layout.footer.dividerY - sy, w: ctx.layout.contentW, h: 1, fill: withAlpha(p.outlineVariant, 0.55) });
    ctx.drawYasvaraWordmark(ctx.layout.contentX, footY, FONT_BODY_SM, 'asvara AOSP  ·  Apache-2.0', p.primary, p.onSurface, ctx.layout.contentW);

    const ghBtn = ctx.layout.footer.githubBtn;
    const ghHover = ctx.getHover('footer-github');
    const ghCol = lerpRgba(p.onSurfaceVariant, p.primary, ghHover);
    const ghY = ghBtn.y - sy + (bp === 'mobile' ? 10 : 4);
    ctx.pushAnimatedIcon(SdfIconId.GitHub, ghBtn.x + 8, ghY + 6, 14, ghCol, 'footer-github');
    ctx.text.drawText('github.com/Yasvara', ghBtn.x + 22, ghY, FONT_MONO_SM, ghCol);

    const crBtn = ctx.layout.footer.creditsBtn;
    const crHover = ctx.getHover('footer-credits');
    ctx.text.drawText('·  Credits', crBtn.x, crBtn.y - sy + (bp === 'mobile' ? 10 : 4), FONT_MONO_SM, lerpRgba(p.onSurfaceVariant, p.primary, crHover), 'left');

    const tp = ctx.layout.footer.telemetryPill;
    ctx.text.drawText(
      'yasvara-17.0 · QSSI 17.0',
      bp === 'mobile' ? tp.x : tp.x + tp.w,
      tp.y - sy + (tp.h - 12) * 0.5,
      FONT_MONO_SM,
      withAlpha(p.onSurfaceVariant, 0.78),
      bp === 'mobile' ? 'left' : 'right',
      tp.w,
    );
  }
}
