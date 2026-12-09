import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPILED_COMPOSE_BUNDLE } from '../data/compiledApps';
import { generateM3Palette } from '../engine/m3Color';
import { compileUniversalComposeApp } from './kotlinCompiler';
import {
  ANIM_MODE_INFINITE_REVERSE,
  ANIM_MODE_SPRING,
  ANIM_MODE_TWEEN,
  type ComposeScrollPhysicsState,
  KotlinWasmRuntime,
} from './kotlinWasmCompiler';
import {
  executeUniversalComposeApp,
  resetComposeVMMemory,
} from './ComposeIRRuntime';
import {
  resetUniversalNetworkState,
  seedUniversalHttpCache,
} from './kotlinStdlibNetwork';
import type { ComposeRenderContext } from './ComposeSurface';

function createMockCanvasCtx(): {
  ctx: CanvasRenderingContext2D;
  drawnTexts: string[];
  arcCount: number;
} {
  const drawnTexts: string[] = [];
  let arcCount = 0;
  const ctx = {
    font: '400 14px sans-serif',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    arc() {
      arcCount++;
    },
    ellipse() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    translate() {},
    scale() {},
    rotate() {},
    setTransform() {},
    setLineDash() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    measureText(s: string) {
      return { width: s.length * 7.2 };
    },
    fillText(s: string) {
      drawnTexts.push(String(s));
    },
  } as unknown as CanvasRenderingContext2D;

  return {
    ctx,
    drawnTexts,
    get arcCount() {
      return arcCount;
    },
  };
}

test('Kotlin-to-WASM compiles real Laras and Pentas IR into validated SIMD64x2/SIMD128 binaries', () => {
  assert.ok(COMPILED_COMPOSE_BUNDLE.apps.length >= 2, 'Expected compiled Laras and Pentas apps');
  for (const app of COMPILED_COMPOSE_BUNDLE.apps) {
    const rt = new KotlinWasmRuntime(app);
    assert.equal(rt.info.validated, true, `${app.appId} WASM must validate`);
    assert.equal(rt.info.simdEnabled, true, `${app.appId} WASM must enable SIMD128/SIMD64x2`);
    assert.ok(rt.info.byteLength > 500, `${app.appId} WASM binary size must be substantial`);
  }

  const laras = COMPILED_COMPOSE_BUNDLE.apps.find((a) => a.appId === 'laras');
  assert.ok(laras, 'Laras app IR should be present');
  const larasWasm = new KotlinWasmRuntime(laras);
  assert.ok(
    larasWasm.info.compiledKotlinFunctions.includes('stage'),
    'Laras numeric function `stage` should compile natively to WASM',
  );
  const stageResult = larasWasm.tryCallKotlinWasm('stage', [0.5, 0.0, 0.5]);
  assert.ok(stageResult !== undefined && Number.isFinite(stageResult), 'Native WASM Kotlin call must return finite number');
});

test('WASM native animations, SIMD128 hit testing, SIMD128 VNode culling, and SIMD64x2 scroll physics', () => {
  const laras = COMPILED_COMPOSE_BUNDLE.apps[0];
  const rt = new KotlinWasmRuntime(laras);

  // 1. Animation slots: spring, tween, infinite reverse
  const sSpring = rt.ensureAnimSlot('test:spring', 0, ANIM_MODE_SPRING, 300, 26);
  rt.setAnimTarget(sSpring, 1, ANIM_MODE_SPRING, 300, 26);

  const sTween = rt.ensureAnimSlot('test:tween', 0, ANIM_MODE_TWEEN, 0.15, 0);
  rt.setAnimTarget(sTween, 100, ANIM_MODE_TWEEN, 0.15, 0);

  const sInf = rt.ensureAnimSlot('test:inf', 0, ANIM_MODE_INFINITE_REVERSE, 1.0, 0);
  rt.setAnimTarget(sInf, 1, ANIM_MODE_INFINITE_REVERSE, 1.0, 0);

  assert.equal(rt.getActiveAnimationCount(), 3);
  assert.equal(rt.getFiniteActiveAnimationCount(), 2, 'Infinite ambient animation must not count as finite');

  for (let i = 0; i < 180; i++) {
    rt.stepAnimations(1 / 120);
  }
  assert.ok(Math.abs(rt.getAnimValue(sSpring) - 1) < 1e-3, 'Spring slot should settle at 1');
  assert.ok(Math.abs(rt.getAnimValue(sTween) - 100) < 1e-3, 'Tween slot should reach 100');
  assert.equal(rt.getFiniteActiveAnimationCount(), 0, 'All finite animations should settle');
  assert.equal(rt.getActiveAnimationCount(), 1, 'Infinite animation remains active');

  // 2. SIMD128 reverse-Z hit testing
  const rects = [
    { x: 0, y: 0, w: 200, h: 200 },
    { x: 40, y: 40, w: 80, h: 80 },
    { x: 50, y: 50, w: 20, h: 20 },
    { x: 300, y: 10, w: 50, h: 50 },
    { x: 52, y: 52, w: 10, h: 10 },
  ];
  assert.equal(rt.hitTestRects(55, 55, rects), 4, 'Top-most rect index 4 must win');
  assert.equal(rt.hitTestRects(100, 100, rects), 1);
  assert.equal(rt.hitTestRects(10, 10, rects), 0);
  assert.equal(rt.hitTestRects(320, 20, rects), 3);
  assert.equal(rt.hitTestRects(999, 999, rects), -1);

  // 3. SIMD128 VNode frustum culling (4-bit masks per group)
  const yMins = [-200, -100, 0, 50, 150, 400, 790, 900, 1200];
  const yMaxs = [-120, -10, 80, 140, 260, 520, 850, 980, 1300];
  const culled = rt.cullVNodesSimd4(yMins, yMaxs, yMins.length, 0, 800);
  assert.ok(culled !== null);
  // Visible indices in [0..800]: 2, 3 (group 0 -> 0b1100 = 12), 4, 5, 6 (group 1 -> 0b0111 = 7), none (group 2 -> 0)
  assert.equal(culled.visibleCount, 5);
  assert.equal(culled.masks[0], 0b1100);
  assert.equal(culled.masks[1], 0b0111);
  assert.equal(culled.masks[2], 0);

  // 4. SIMD64x2 scroll fling + spring-back physics
  const phys: ComposeScrollPhysicsState = {
    scrollY: 100,
    sheetScrollY: 20,
    scrollVel: 1800,
    sheetScrollVel: 600,
    pullOffset: 42,
    sheetDrag: 30,
    pagerDrag: -25,
  };
  let active = true;
  let frames = 0;
  while (active && frames < 360) {
    active = rt.stepScrollPhysicsF64x2(phys, 1 / 120, 2000, 800, false);
    frames++;
  }
  assert.equal(active, false, 'SIMD64x2 scroll physics should settle cleanly');
  assert.ok(phys.scrollY > 300 && phys.scrollY <= 2000, `Expected fling scrollY > 300, got ${phys.scrollY}`);
  assert.equal(phys.scrollVel, 0);
  assert.equal(phys.pullOffset, 0);
  assert.equal(phys.sheetDrag, 0);
  assert.equal(phys.pagerDrag, 0);
});

test('120 FPS Recomposition-Skip Scroll Benchmark on compiled Laras stays under 5ms/frame', () => {
  resetComposeVMMemory();
  const laras = COMPILED_COMPOSE_BUNDLE.apps.find((a) => a.appId === 'laras') ?? COMPILED_COMPOSE_BUNDLE.apps[0];
  const palette = generateM3Palette('rimba', 'dark');
  const mock = createMockCanvasCtx();
  const hitActions: Array<() => void> = [];

  const makeRc = (): ComposeRenderContext => ({
    ctx: mock.ctx,
    widthDp: 392,
    heightDp: 760,
    screenRect: { x: 0, y: 0, w: 392, h: 760 },
    hoveredId: '',
    allowPixelReuse: true,
    registerHit: (_id, _x, _y, _w, _h, action) => {
      hitActions.push(action);
    },
  });

  // Cold frame (full Kotlin AST + Pass-1 Measure + Pass-2 Paint)
  const cold = executeUniversalComposeApp(
    makeRc(),
    laras,
    laras.entryScreenId,
    0,
    palette,
    COMPILED_COMPOSE_BUNDLE.vectors,
    undefined,
    undefined,
    1 / 120,
  );
  assert.equal(cold.reusedCachedTree, false, 'Cold frame must execute full composition');
  assert.ok(cold.maxScrollY > 0, 'Laras default screen should be scrollable');

  // 100 consecutive 120Hz scroll frames
  const N = 100;
  let cacheHits = 0;
  const t0 = performance.now();
  for (let i = 1; i <= N; i++) {
    const scrollY = (cold.maxScrollY * i) / N;
    const res = executeUniversalComposeApp(
      makeRc(),
      laras,
      laras.entryScreenId,
      scrollY,
      palette,
      COMPILED_COMPOSE_BUNDLE.vectors,
      undefined,
      undefined,
      1 / 120,
    );
    if (res.reusedCachedTree) cacheHits++;
  }
  const avgMs = (performance.now() - t0) / N;

  assert.ok(cacheHits >= 95, `Expected >= 95/100 scroll frames to reuse cached tree, got ${cacheHits}`);
  assert.ok(avgMs < 5.0, `Expected 120 FPS scroll frame avg < 5.0ms (8.3ms budget), got ${avgMs.toFixed(2)}ms`);

  // Static frame reuse test (when scrollY doesn't change)
  const staticScroll = cold.maxScrollY;
  const afterStatic = executeUniversalComposeApp(
    makeRc(),
    laras,
    laras.entryScreenId,
    staticScroll,
    palette,
    COMPILED_COMPOSE_BUNDLE.vectors,
    undefined,
    undefined,
    1 / 120,
  );
  assert.equal(afterStatic.reusedCachedTree, true);

  // Triggering a registered click action must invalidate the snapshot cache
  assert.ok(hitActions.length > 0, 'Laras screen should register interactive hit targets');
  hitActions[0]();
  const postClick = executeUniversalComposeApp(
    makeRc(),
    laras,
    laras.entryScreenId,
    staticScroll,
    palette,
    COMPILED_COMPOSE_BUNDLE.vectors,
    undefined,
    undefined,
    1 / 120,
  );
  assert.equal(postClick.reusedCachedTree, false, 'Click state mutation must trigger recomposition');
});

test('Universal zero-hardcoded Kotlin URL/HttpURLConnection/JSONArray, M3 Shapes & WASM animations', () => {
  resetComposeVMMemory();
  resetUniversalNetworkState();

  const syntheticKt = `
package com.example.universal

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import org.json.JSONArray
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : ComponentActivity() {
  override fun onCreate() {
    setContent { UniversalFeedScreen() }
  }
}

@Composable
fun UniversalFeedScreen() {
  val items = remember { mutableStateOf(listOf<String>()) }
  val expanded = remember { mutableStateOf(true) }
  val animScale = animateFloatAsState(targetValue = if (expanded.value) 1.0f else 0.5f)
  val infinite = rememberInfiniteTransition()
  val pulse = infinite.animateFloat(initialValue = 0.2f, targetValue = 1.0f)

  LaunchedEffect(Unit) {
    val conn = URL("https://api.example.invalid/v1/feed").openConnection() as HttpURLConnection
    val reader = BufferedReader(InputStreamReader(conn.inputStream))
    val body = reader.readText()
    val arr = JSONArray(body)
    val parsed = mutableListOf<String>()
    for (i in 0 until arr.length()) {
      val obj = arr.getJSONObject(i)
      parsed.add(obj.optString("title", "Untitled"))
    }
    items.value = parsed
  }

  Column {
    Surface(shape = RoundedCornerShape(percent = 50)) {
      Text("Scale: \${animScale.value} Pulse: \${pulse.value}")
    }
    Card(shape = MaterialTheme.shapes.large) {
      Text("Count: \${items.value.size}")
    }
    items.value.forEach { title ->
      Text(title)
    }
  }
}
`;

  seedUniversalHttpCache(
    'https://api.example.invalid/v1/feed',
    JSON.stringify([
      { title: 'Alpha Build 17.0' },
      { title: 'Beta Kernel SIMD64x2' },
    ]),
  );

  const appIR = compileUniversalComposeApp([{ path: 'MainActivity.kt', content: syntheticKt }], {
    appId: 'synthetic_universal',
    repo: 'example/universal-feed',
    branch: 'main',
    commit: 'abc1234',
    strings: { app_name: 'UniversalFeed' },
  });

  const palette = generateM3Palette('samudra', 'light');
  const mock = createMockCanvasCtx();
  const rc: ComposeRenderContext = {
    ctx: mock.ctx,
    widthDp: 392,
    heightDp: 760,
    screenRect: { x: 0, y: 0, w: 392, h: 760 },
    hoveredId: '',
    registerHit: () => {},
  };

  const res = executeUniversalComposeApp(
    rc,
    appIR,
    appIR.entryScreenId,
    0,
    palette,
    {},
    undefined,
    undefined,
    1 / 60,
  );

  assert.ok(res.wasmInfo?.validated, 'Synthetic app should compile validated WASM runtime');
  assert.ok((res.activeAnimCount ?? 0) >= 1, 'Infinite WASM transition must be active');
  const joined = mock.drawnTexts.join('\n');
  assert.ok(joined.includes('Alpha Build 17.0'), `Expected parsed JSON item 1 in output, got:\n${joined}`);
  assert.ok(joined.includes('Beta Kernel SIMD64x2'), `Expected parsed JSON item 2 in output, got:\n${joined}`);
  assert.ok(joined.includes('Count: 2'), `Expected live count 2 in output, got:\n${joined}`);
});
