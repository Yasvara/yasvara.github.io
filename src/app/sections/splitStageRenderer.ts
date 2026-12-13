import { ChapterSpec, LEPAS_SUPPORTED_GAMES } from '../../data/content';
import type { Rect } from '../../engine/layout';
import { withAlpha } from '../../engine/m3Color';
import { lerpRgba } from '../../engine/motionPrimitives';
import { SdfShapeType } from '../../engine/sdfBatch';
import { lerp } from '../../engine/spring';
import type { TextStyle } from '../../engine/textEngine';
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
      undefined,
      0,
      0.94,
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

  // Clean Material 3 Data Table (slides & fades smoothly with active chapter)
  const isLepasChapter = tabPrefix === 'arch-tab' && activeIndex === 3;
  const tableY = afterSum + (bp === 'mobile' ? 14 : 18);

  if (isLepasChapter) {
    const hdrH = 30;
    const rowH = bp === 'mobile' ? 28 : 31;
    const totalH = hdrH + LEPAS_SUPPORTED_GAMES.length * rowH;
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
    ctx.sdf.push({
      x: lx,
      y: tableY,
      w: lp.w,
      h: hdrH,
      shapeType: SdfShapeType.PerCornerRect,
      extra0: 18,
      extra1: 18,
      extra2: 0,
      extra3: 0,
      fill: withAlpha(p.surfaceContainer, p.surfaceContainer[3] * sa),
      glass: 0.55 * sa,
    });
    const hdrF: TextStyle = { family: 'sans', weight: 700, size: 11 };
    ctx.text.drawText('SUPPORTED GAME', lx + 14, tableY + 9, hdrF, withAlpha(p.onSurfaceVariant, sa));
    if (bp !== 'mobile') {
      ctx.text.drawText('ENGINE', lx + Math.round(lp.w * 0.56), tableY + 9, hdrF, withAlpha(p.onSurfaceVariant, sa));
    }
    ctx.text.drawText('CAP', lx + lp.w - 14, tableY + 9, hdrF, withAlpha(p.onSurfaceVariant, sa), 'right');

    for (let i = 0; i < LEPAS_SUPPORTED_GAMES.length; i++) {
      const g = LEPAS_SUPPORTED_GAMES[i];
      const ry = tableY + hdrH + i * rowH;
      if (g.universal) {
        ctx.sdf.push({
          x: lx + 1,
          y: ry,
          w: lp.w - 2,
          h: rowH,
          fill: withAlpha(p.primaryContainer, 0.42 * sa),
        });
      }
      ctx.sdf.push({
        x: lx + 1,
        y: ry,
        w: lp.w - 2,
        h: 1,
        fill: withAlpha(p.outlineVariant, 0.45 * sa),
      });
      const ty = ry + Math.round((rowH - 12) * 0.5);
      ctx.text.drawText(
        g.title,
        lx + 14,
        ty,
        { family: 'sans', weight: g.universal ? 700 : 500, size: bp === 'mobile' ? 12.5 : 13 },
        withAlpha(p.onSurface, sa),
        'left',
        bp === 'mobile' ? lp.w - 92 : Math.round(lp.w * 0.5),
      );
      if (bp !== 'mobile') {
        ctx.text.drawText(
          g.engine,
          lx + Math.round(lp.w * 0.56),
          ty + 0.5,
          { family: 'mono', weight: 400, size: 11.5 },
          withAlpha(p.onSurfaceVariant, sa),
          'left',
          Math.round(lp.w * 0.26),
        );
      }
      ctx.text.drawText(
        g.fps,
        lx + lp.w - 14,
        ty + 0.5,
        { family: 'mono', weight: 700, size: 11.5 },
        withAlpha(p.primary, sa),
        'right',
      );
    }
  } else {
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
}
