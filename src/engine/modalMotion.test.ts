import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBackgroundFlyAway,
  computeMorphedSubRect,
  computeSharedElementFrame,
  transformChildWithFlyAway,
} from './modalMotion';

test('computeSharedElementFrame morphs smoothly from source card to centered modal with mid-flight lift', () => {
  const src = { x: 100, y: 120, w: 420, h: 250 };
  const dst = { x: 380, y: 220, w: 680, h: 460 };

  const start = computeSharedElementFrame(src, dst, 0, 30, 34);
  assert.equal(Math.round(start.rect.x), src.x);
  assert.equal(Math.round(start.rect.y), src.y);
  assert.equal(Math.round(start.rect.w), src.w);
  assert.equal(Math.round(start.rect.h), src.h);
  assert.equal(start.contentAlpha, 0);
  assert.equal(start.sourceFadeAlpha, 1);

  const mid = computeSharedElementFrame(src, dst, 0.5, 30, 34);
  assert.ok(mid.arcLiftPx < -10, 'mid-flight should have subtle upward arc lift');
  assert.ok(mid.rect.w > src.w && mid.rect.w < dst.w);

  const end = computeSharedElementFrame(src, dst, 1, 30, 34);
  assert.equal(Math.round(end.rect.x), dst.x);
  assert.equal(Math.round(end.rect.y), dst.y);
  assert.equal(Math.round(end.rect.w), dst.w);
  assert.equal(Math.round(end.rect.h), dst.h);
  assert.equal(Math.round(end.arcLiftPx), 0);
  assert.equal(end.contentAlpha, 1);
  assert.equal(end.sourceFadeAlpha, 0);
  assert.equal(end.radius, 34);
});

test('computeMorphedSubRect continuously morphs inner shader bounds without zero-height collapse', () => {
  const srcSub = { x: 118, y: 138, w: 384, h: 128 };
  const dstSub = { x: 404, y: 292, w: 632, h: 196 };

  const atZero = computeMorphedSubRect(srcSub, dstSub, 0, 0);
  assert.equal(Math.round(atZero.w), srcSub.w);
  assert.equal(Math.round(atZero.h), srcSub.h);

  const atHalf = computeMorphedSubRect(srcSub, dstSub, 0.5, -16);
  assert.ok(atHalf.h > srcSub.h && atHalf.h < dstSub.h);

  const atOne = computeMorphedSubRect(srcSub, dstSub, 1, 0);
  assert.equal(Math.round(atOne.x), dstSub.x);
  assert.equal(Math.round(atOne.y), dstSub.y);
  assert.equal(Math.round(atOne.w), dstSub.w);
  assert.equal(Math.round(atOne.h), dstSub.h);
});

test('computeBackgroundFlyAway pushes sibling cards radially outward, scales down, and fades to invisible', () => {
  const topLeftCard = { x: 80, y: 120, w: 420, h: 240 };
  const bottomRightCard = { x: 940, y: 540, w: 420, h: 240 };

  const idle = computeBackgroundFlyAway(topLeftCard, 1440, 900, 0);
  assert.equal(idle.visible, true);
  assert.equal(idle.alpha, 1);
  assert.equal(idle.dx, 0);
  assert.equal(idle.dy, 0);

  const midTL = computeBackgroundFlyAway(topLeftCard, 1440, 900, 0.4);
  assert.ok(midTL.dx < -20 && midTL.dy < -20, 'top-left card should fly toward top-left');
  assert.ok(midTL.scale < 1 && midTL.scale > 0.85);
  assert.ok(midTL.alpha < 0.7 && midTL.alpha > 0.1);
  assert.equal(midTL.visible, true);

  const midBR = computeBackgroundFlyAway(bottomRightCard, 1440, 900, 0.4);
  assert.ok(midBR.dx > 20 && midBR.dy > 20, 'bottom-right card should fly toward bottom-right');

  const settled = computeBackgroundFlyAway(topLeftCard, 1440, 900, 1);
  assert.equal(settled.alpha, 0);
  assert.equal(settled.visible, false);
});

test('transformChildWithFlyAway scales and translates child rect coherently with parent card', () => {
  const parent = { x: 100, y: 100, w: 400, h: 200 };
  const child = { x: 120, y: 120, w: 360, h: 100 };
  const fly = computeBackgroundFlyAway(parent, 1440, 900, 0.5);
  const transformed = transformChildWithFlyAway(child, parent, fly);

  assert.ok(transformed.w < child.w);
  assert.ok(transformed.x >= fly.rect.x);
  assert.ok(transformed.y >= fly.rect.y);
  assert.ok(transformed.x + transformed.w <= fly.rect.x + fly.rect.w + 0.5);
});
