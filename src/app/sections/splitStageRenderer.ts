import { ChapterSpec } from '../../data/content';
import type { Rect } from '../../engine/layout';
import { withAlpha } from '../../engine/m3Color';
import { lerpRgba } from '../../engine/motionPrimitives';
import { lerp } from '../../engine/spring';
import type { YasvaraRenderContext } from '../appContext';
import {
  FONT_BODY,
  FONT_BODY_SM,
  FONT_MONO_SM,
  FONT_NAV,
  FONT_SECTION_TITLE,
  FONT_SECTION_TITLE_SM,
} from '../appTypography';

export interface SplitStageLayout {
  readonly leftPanel: Rect;
  readonly rightSchematic: Rect;
  readonly chapterTabs: readonly Rect[];
}

export function pushSplitStageUI(
  ctx: YasvaraRenderContext,
  stage: SplitStageLayout,
  offsetY: number,
  chapters: readonly ChapterSpec[],
  activeIndex: number,
  tabPrefix: string,
): void {
  const p = ctx.palette;
  const ch = chapters[activeIndex] ?? chapters[0];
  const bp = ctx.layout.breakpoint;

  // M3 Expressive Connected Segmented Button Group + Sliding Liquid Crystal Active Pill
  const tabCount = stage.chapterTabs.length;
  for (let i = 0; i < tabCount; i++) {
    const r = stage.chapterTabs[i];
    const ry = r.y + offsetY;
    const h = ctx.getHover(`${tabPrefix}-${i}`);
    const fullR = r.h * 0.5;
    const innerR = lerp(6, 13, h);
    const rTL = i === 0 ? fullR : innerR;
    const rBL = i === 0 ? fullR : innerR;
    const rTR = i === tabCount - 1 ? fullR : innerR;
    const rBR = i === tabCount - 1 ? fullR : innerR;
    ctx.pushInteractiveCorners(
      `${tabPrefix}-${i}`,
      r.x,
      ry,
      r.w,
      r.h,
      rTL,
      rTR,
      rBR,
      rBL,
      lerpRgba(p.surfaceContainerHigh, p.surfaceContainerHighest, h),
      withAlpha(p.outlineVariant, p.mode === 'light' ? 0.34 : 0.24),
      0.75,
      0.32 + h * 0.24,
    );
  }
  ctx.pushLiquidBarCapsule(tabPrefix, stage.chapterTabs, offsetY, {
    fill: p.primary,
    thickGlass: 1.0,
    maxStretchPx: 140,
  });
  for (let i = 0; i < tabCount; i++) {
    const r = stage.chapterTabs[i];
    const ry = r.y + offsetY;
    const isAct = i === activeIndex;
    const h = ctx.getHover(`${tabPrefix}-${i}`);
    ctx.text.drawText(
      chapters[i].tab,
      r.x + r.w * 0.5,
      ry + (r.h - 13) * 0.5,
      FONT_NAV,
      isAct ? p.onPrimary : lerpRgba(p.onSurfaceVariant, p.onSurface, h),
      'center',
      r.w - 10,
    );
  }

  const swapT = ctx.getSwap(tabPrefix).getTransform(26, 6);
  const sa = swapT.alpha;
  const lp = stage.leftPanel;
  const lx = lp.x + swapT.offsetX;
  const ly = lp.y + offsetY + swapT.offsetY;
  const titleStyle = bp === 'mobile' ? FONT_SECTION_TITLE_SM : FONT_SECTION_TITLE;
  ctx.text.drawText(ch.title, lx, ly, titleStyle, withAlpha(p.onSurface, sa), 'left', lp.w);

  const afterSum = ctx.text.drawWrappedText(
    ch.summary,
    lx,
    ly + (bp === 'mobile' ? 36 : 48),
    lp.w,
    bp === 'mobile' ? FONT_BODY_SM : FONT_BODY,
    withAlpha(p.onSurfaceVariant, sa),
    1.52,
    3,
  );

  // Clean Material 3 Spec Card (uniform across every chapter; full tables live in Docs)
  const tableY = afterSum + (bp === 'mobile' ? 14 : 18);
  const rowH = bp === 'mobile' ? 36 : 40;
  const totalH = ch.tableRows.length * rowH;
  ctx.sdf.push({
    x: lx,
    y: tableY,
    w: lp.w,
    h: totalH,
    radius: 18,
    borderWidth: 1,
    fill: withAlpha(p.surfaceContainerLow, p.surfaceContainerLow[3] * sa),
    stroke: withAlpha(p.outlineVariant, 0.55 * sa),
    glass: 0.96 * sa,
  });
  for (let i = 0; i < ch.tableRows.length; i++) {
    const row = ch.tableRows[i];
    const ry = tableY + i * rowH;
    if (i > 0) {
      ctx.sdf.push({
        x: lx + 16,
        y: ry,
        w: lp.w - 32,
        h: 1,
        fill: withAlpha(p.outlineVariant, 0.3 * sa),
      });
    }
    const ty = ry + Math.round((rowH - 12) * 0.5);
    const keyW = Math.round(lp.w * 0.3);
    ctx.text.drawText(
      row.key,
      lx + 16,
      ty,
      { family: 'sans', weight: 600, size: 12.5 },
      withAlpha(p.onSurfaceVariant, sa),
      'left',
      keyW,
    );
    ctx.text.drawText(
      row.value,
      lx + 16 + keyW + 8,
      ty,
      FONT_MONO_SM,
      withAlpha(p.onSurface, sa),
      'left',
      lp.w - keyW - 36,
    );
  }
}
