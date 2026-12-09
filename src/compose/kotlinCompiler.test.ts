import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPILED_COMPOSE_BUNDLE } from '../data/compiledApps';
import { generateM3Palette } from '../engine/m3Color';
import { executeUniversalComposeApp, resetComposeVMMemory } from './ComposeIRRuntime';
import type { ComposeRenderContext } from './ComposeSurface';
import { compileUniversalComposeApp, parseLauncherActivityFromManifest } from './kotlinCompiler';

function createMockRenderContext(): {
  rc: ComposeRenderContext;
  drawnTexts: string[];
  circles: number;
  roundRects: number;
  hits: { id: string; action: () => void }[];
} {
  const drawnTexts: string[] = [];
  let circles = 0;
  let roundRects = 0;
  const hits: { id: string; action: () => void }[] = [];

  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'top',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {
      roundRects++;
    },
    bezierCurveTo() {},
    arc() {
      circles++;
    },
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    translate() {},
    rotate() {},
    ellipse() {
      circles++;
    },
    scale() {},
    clearRect() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    measureText(t: string) {
      return { width: t.length * 7 };
    },
    fillText(t: string) {
      drawnTexts.push(t);
    },
  } as unknown as CanvasRenderingContext2D;

  const rc: ComposeRenderContext = {
    ctx,
    widthDp: 392,
    heightDp: 760,
    screenRect: { x: 0, y: 0, w: 392, h: 760 },
    hoveredId: '',
    registerHit(id, _x, _y, _w, _h, action) {
      hits.push({ id, action });
    },
  };

  return {
    rc,
    drawnTexts,
    get circles() {
      return circles;
    },
    get roundRects() {
      return roundRects;
    },
    hits,
  };
}

test('compiles and executes an arbitrary brand-new Kotlin Compose app with zero hardcoding', () => {
  const manifestXml = `
    <manifest package="com.example.synth">
      <application android:label="@string/app_title">
        <activity android:name=".MainHubActivity" android:exported="true">
          <intent-filter>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
          </intent-filter>
        </activity>
      </application>
    </manifest>
  `;

  const ktSource = `
    package com.example.synth

    enum class MetricTile(val title: String, val unit: String) {
      THERMAL("Core Temp", "C"),
      BATTERY("Cell Charge", "%"),
    }

    val MetricTile.badgeLabel: String
      get() = when (this) {
        MetricTile.THERMAL -> "ACTIVE"
        MetricTile.BATTERY -> "NOMINAL"
      }

    sealed interface NavDest {
      data object Overview : NavDest
      data class Detail(val name: String) : NavDest
    }

    class MainHubActivity : ComponentActivity() {
      private var startDest by mutableStateOf<NavDest>(NavDest.Overview)
      override fun onCreate(savedInstanceState: Bundle?) {
        setContent {
          SynthRoot(start = startDest)
        }
      }
    }

    @Composable
    fun SynthRoot(start: NavDest = NavDest.Overview) {
      val backStack = remember { mutableStateListOf(start) }
      NavDisplay(
        backStack = backStack,
        entryProvider = entryProvider {
          entry<NavDest.Overview> {
            OverviewScreen(onOpenDetail = { name -> backStack.add(NavDest.Detail(name)) })
          }
          entry<NavDest.Detail> { dest ->
            DetailScreen(title = dest.name)
          }
        }
      )
    }

    @Composable
    fun OverviewScreen(onOpenDetail: (String) -> Unit) {
      var taps by remember { mutableIntStateOf(0) }
      Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
        Text(text = stringResource(R.string.app_title))
        Text(text = "Taps: $taps")
        Button(onClick = { taps++ }) {
          Text(text = "Increment")
        }
        MetricTile.entries.forEach { tile ->
          Row(modifier = Modifier.fillMaxWidth().clickable { onOpenDetail(tile.title) }) {
            Text(text = "\${tile.title} [\${tile.badgeLabel}]")
          }
        }
        Canvas(modifier = Modifier.size(64.dp)) {
          drawCircle(color = MaterialTheme.colorScheme.primary, radius = 20f)
        }
      }
    }

    @Composable
    fun DetailScreen(title: String) {
      Column {
        Text(text = "Detail: $title")
      }
    }
  `;

  assert.equal(parseLauncherActivityFromManifest(manifestXml), 'MainHubActivity');

  const ir = compileUniversalComposeApp([{ path: 'MainHubActivity.kt', content: ktSource }], {
    appId: 'synth',
    repo: 'example/synth',
    branch: 'main',
    commit: 'abc1234',
    manifestXml,
    strings: { app_title: 'Synth Telemetry' },
  });

  assert.equal(ir.displayName, 'Synth Telemetry');
  assert.equal(ir.entryScreenId, 'main_hub');
  assert.ok(ir.composables.SynthRoot);
  assert.ok(ir.composables.OverviewScreen);
  assert.ok(ir.enums.MetricTile);
  assert.ok(ir.extProperties.MetricTile?.badgeLabel);

  resetComposeVMMemory('synth');
  const palette = generateM3Palette('rimba', 'dark');

  // Frame 1: initial execution via ComponentActivity -> NavDisplay -> OverviewScreen
  const m1 = createMockRenderContext();
  const r1 = executeUniversalComposeApp(m1.rc, ir, ir.entryScreenId, 0, palette, {});
  assert.ok(r1.executedComposables.includes('MainHubActivity'));
  assert.ok(r1.executedComposables.includes('SynthRoot'));
  assert.ok(r1.executedComposables.includes('OverviewScreen'));
  assert.ok(m1.drawnTexts.includes('Synth Telemetry'));
  assert.ok(m1.drawnTexts.includes('Taps: 0'));
  assert.ok(m1.drawnTexts.includes('Core Temp [ACTIVE]'));
  assert.ok(m1.drawnTexts.includes('Cell Charge [NOMINAL]'));
  assert.ok(m1.circles > 0, 'Canvas DrawScope drawCircle should execute');

  // Click Increment button (`taps++`) -> real Kotlin `remember` slot mutates!
  assert.ok(m1.hits.length >= 2);
  m1.hits[0].action();

  const m2 = createMockRenderContext();
  const r2 = executeUniversalComposeApp(m2.rc, ir, ir.entryScreenId, 0, palette, {});
  assert.ok(m2.drawnTexts.includes('Taps: 1'), 'remember mutableIntStateOf should persist across recompositions');
  assert.ok(r2.liveSlots.length > 0);

  // Click first MetricTile row -> NavDisplay navigates to DetailScreen("Core Temp")!
  m2.hits[1].action();
  const m3 = createMockRenderContext();
  const r3 = executeUniversalComposeApp(m3.rc, ir, ir.entryScreenId, 0, palette, {});
  assert.ok(r3.executedComposables.includes('DetailScreen'));
  assert.ok(m3.drawnTexts.includes('Detail: Core Temp'));
});

test('supports universal Animatable, DrawScope implicit receivers, Path/PathMeasure/Matrix, TextField, LargeTopAppBar, bound method refs, and System/format stdlib', () => {
  const ktSource = `
    package com.example.universal

    class ItemTracker {
      fun isModified(id: String): Boolean = id.startsWith("mod_")
    }

    @Composable
    fun UniversalWidgetScreen() {
      val anim = remember { Animatable(0f) }
      LaunchedEffect(Unit) { anim.animateTo(1f) }
      val tracker = remember { ItemTracker() }
      val items = listOf("mod_a", "plain_b", "mod_c")
      val changedCount = items.count(tracker::isModified)
      val kernelVer = System.getProperty("os.version").orEmpty().substringBefore("-")
      val padded = "%02d".format(6)

      Scaffold(
        topBar = {
          LargeTopAppBar(
            title = { Text("Universal App") },
            navigationIcon = {
              IconButton(onClick = {}) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
              }
            },
            actions = {
              Text("Changed: $changedCount")
            }
          )
        }
      ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxWidth()) {
          TextField(
            value = "",
            onValueChange = {},
            placeholder = { Text("Search anything") },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
            colors = TextFieldDefaults.colors(
              focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
              unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
            )
          )
          Text("Kernel $kernelVer | Pad $padded | Anim \${anim.value}")
          Canvas(modifier = Modifier.padding(16.dp).size(80.dp)) {
            val p = Path().apply {
              moveTo(0f, 0f)
              lineTo(size.width, size.height)
            }
            val pm = PathMeasure()
            pm.setPath(p, false)
            val seg = Path()
            pm.getSegment(0f, pm.length * anim.value, seg, true)
            val m = Matrix().apply { scale(0.5f, 0.5f) }
            seg.transform(m)
            drawRoundRect(
              MaterialTheme.colorScheme.primary,
              Offset(4f, 4f),
              Size(20f, 40f),
              CornerRadius(6f)
            )
            drawArc(
              color = MaterialTheme.colorScheme.secondary,
              startAngle = 0f,
              sweepAngle = 270f,
              useCenter = false,
              style = Stroke(width = 4f)
            )
            drawPath(seg, color = MaterialTheme.colorScheme.tertiary, style = Stroke(width = 3f))
          }
        }
      }
    }
  `;

  const ir = compileUniversalComposeApp([{ path: 'UniversalWidgetScreen.kt', content: ktSource }], {
    appId: 'universal-api-test',
  });

  resetComposeVMMemory('universal-api-test');
  const palette = generateM3Palette('senja', 'dark');
  const mock = createMockRenderContext();
  const r0 = executeUniversalComposeApp(mock.rc, ir, ir.entryScreenId, 0, palette, {});

  assert.ok(mock.drawnTexts.includes('Universal App'), 'LargeTopAppBar title should render');
  assert.ok(mock.drawnTexts.includes('Changed: 2'), 'Bound method reference tracker::isModified should work in List.count');
  assert.ok(mock.drawnTexts.includes('Search anything'), 'TextField placeholder should render when value is empty');
  assert.ok((r0.activeAnimCount ?? 0) >= 1, 'Animatable.animateTo should enqueue a live WASM animation');
  assert.ok(
    mock.drawnTexts.some((t) => t.includes('Kernel 6.12.0') && t.includes('Pad 06') && t.includes('Anim 0')),
    `Expected initial frame Anim 0 before WASM step; got: ${mock.drawnTexts.join(' | ')}`,
  );

  // Step WASM spring frames until converged to 1
  let mockFinal = createMockRenderContext();
  for (let i = 0; i < 40; i++) {
    mockFinal = createMockRenderContext();
    executeUniversalComposeApp(mockFinal.rc, ir, ir.entryScreenId, 0, palette, {}, undefined, undefined, 0.05);
  }
  assert.ok(
    mockFinal.drawnTexts.some((t) => t.includes('Kernel 6.12.0') && t.includes('Pad 06') && t.includes('Anim 1')),
    `Expected WASM Animatable.animateTo to converge to 1; got: ${mockFinal.drawnTexts.join(' | ')}`,
  );
  assert.ok(mock.roundRects > 0, 'Unqualified DrawScope drawRoundRect should execute');
  assert.ok(mock.circles > 0, 'Unqualified DrawScope drawArc should execute');
});

test('adapts automatically when an app refactors its strings, composables, and screens', () => {
  const v1 = compileUniversalComposeApp(
    [
      {
        path: 'AlphaScreen.kt',
        content: `@Composable fun AlphaScreen() { Column { Text(stringResource(R.string.headline)) } }`,
      },
    ],
    { appId: 'refactor-test', strings: { headline: 'Version One' } },
  );
  const v2 = compileUniversalComposeApp(
    [
      {
        path: 'BetaRenamedScreen.kt',
        content: `@Composable fun BetaRenamedScreen() { Column { Text(stringResource(R.string.new_headline)) } }`,
      },
    ],
    { appId: 'refactor-test', strings: { new_headline: 'Version Two Refactored' } },
  );

  const palette = generateM3Palette('senja', 'light');
  const m1 = createMockRenderContext();
  executeUniversalComposeApp(m1.rc, v1, v1.entryScreenId, 0, palette, {});
  assert.ok(m1.drawnTexts.includes('Version One'));

  const m2 = createMockRenderContext();
  executeUniversalComposeApp(m2.rc, v2, v2.entryScreenId, 0, palette, {});
  assert.ok(m2.drawnTexts.includes('Version Two Refactored'));
});

test('COMPILED_COMPOSE_BUNDLE contains auto-discovered apps, ASTs, strings, and VectorDrawables', () => {
  assert.ok(COMPILED_COMPOSE_BUNDLE.apps.length >= 2);
  assert.ok(COMPILED_COMPOSE_BUNDLE.totalComposables > 100);
  assert.ok(COMPILED_COMPOSE_BUNDLE.totalAstNodes > 20000);
  assert.ok(COMPILED_COMPOSE_BUNDLE.totalVectors > 20);

  const palette = generateM3Palette('rimba', 'dark');
  for (const app of COMPILED_COMPOSE_BUNDLE.apps) {
    assert.ok(app.displayName.length > 0);
    assert.ok(app.screens.length > 0);
    assert.ok(Object.keys(app.composables).length > 10);
    assert.ok(Object.keys(app.strings).length > 20);

    // Every compiled app's auto-discovered entry screen must execute cleanly with zero errors!
    const mock = createMockRenderContext();
    const res = executeUniversalComposeApp(
      mock.rc,
      app,
      app.entryScreenId,
      0,
      palette,
      COMPILED_COMPOSE_BUNDLE.vectors,
    );
    assert.ok(res.executedComposables.length > 0, `${app.displayName} should execute composables`);
    assert.ok(mock.drawnTexts.length > 0, `${app.displayName} should render real text from compiled Kotlin`);
  }
});

test('supports Kotlin soft-keyword params (open, value), WASM press animations, and dynamic unknown Material You components', () => {
  resetComposeVMMemory();
  const app = compileUniversalComposeApp(
    [
      {
        path: 'DynamicM3Screen.kt',
        content: `
          package com.example.dynamicm3
          import androidx.compose.animation.core.animateFloatAsState
          import androidx.compose.foundation.interaction.MutableInteractionSource
          import androidx.compose.foundation.interaction.collectIsPressedAsState
          import androidx.compose.material3.*
          import androidx.compose.runtime.*
          import androidx.compose.ui.Modifier
          import androidx.compose.ui.graphics.graphicsLayer
          import androidx.compose.ui.unit.dp

          @Composable
          private fun SectionSummary(open: List<Boolean>, value: String) {
            Text("$value: \${open.count { it }}/\${open.size}")
          }

          @Composable
          fun DynamicM3Screen() {
            var count by remember { mutableStateOf(0) }
            val interaction = remember { MutableInteractionSource() }
            val pressed by interaction.collectIsPressedAsState()
            val scale by animateFloatAsState(
              if (pressed) 0.94f else 1f,
              MaterialTheme.motionScheme.fastSpatialSpec(),
            )
            Column(Modifier.fillMaxWidth().padding(16.dp)) {
              SectionSummary(listOf(true, false, true), "Active")
              SplitButtonLayout(
                modifier = Modifier
                  .fillMaxWidth()
                  .graphicsLayer { scaleX = scale; scaleY = scale },
                containerColor = MaterialTheme.colorScheme.primaryContainer,
                interactionSource = interaction,
                onClick = { count += 1 },
              ) {
                Text("Dynamic taps: $count (pressed=$pressed)")
              }
            }
          }
        `,
      },
    ],
    { appId: 'dynamic-m3-test' },
  );

  const palette = generateM3Palette('senja', 'light');
  let pressCallback: ((pressed: boolean) => void) | undefined;
  let clickCallback: (() => void) | undefined;
  let lastScaleX = 1;
  const makeTestRc = () => {
    const texts: string[] = [];
    const base = createMockRenderContext();
    const origCtx = base.rc.ctx as unknown as Record<string, unknown>;
    origCtx.scale = (sx: number) => {
      if (sx > 0.8 && sx < 0.999) lastScaleX = sx;
    };
    const rc: ComposeRenderContext = {
      ...base.rc,
      registerHit(id, x, y, w, h, action, _drag, onPressChange) {
        if (onPressChange) pressCallback = onPressChange;
        clickCallback = action;
        base.rc.registerHit(id, x, y, w, h, action, _drag, onPressChange);
      },
    };
    return { rc, drawnTexts: base.drawnTexts, texts };
  };

  // Frame 1: soft-keyword parameter function + unknown Material You SplitButtonLayout render
  const f1 = makeTestRc();
  executeUniversalComposeApp(f1.rc, app, app.entryScreenId, 0, palette, {});
  assert.ok(f1.drawnTexts.includes('Active: 2/3'), `Expected soft-keyword params to work, got ${JSON.stringify(f1.drawnTexts)}`);
  assert.ok(f1.drawnTexts.includes('Dynamic taps: 0 (pressed=false)'));
  assert.ok(typeof pressCallback === 'function', 'Unknown Material You component must register press animation callback');
  assert.ok(typeof clickCallback === 'function', 'Unknown Material You component must register click callback');

  // Press down -> WASM spring animates scaleX below 1.0!
  pressCallback!(true);
  const f2 = makeTestRc();
  executeUniversalComposeApp(f2.rc, app, app.entryScreenId, 0, palette, {}, undefined, undefined, 0.016);
  assert.ok(f2.drawnTexts.includes('Dynamic taps: 0 (pressed=true)'));
  const f3 = makeTestRc();
  executeUniversalComposeApp(f3.rc, app, app.entryScreenId, 0, palette, {}, undefined, undefined, 0.04);
  assert.ok(lastScaleX < 0.995 && lastScaleX >= 0.93, `Expected WASM press spring scale < 0.995, got ${lastScaleX}`);

  // Release & click -> taps increments dynamically
  pressCallback!(false);
  clickCallback!();
  const f4 = makeTestRc();
  executeUniversalComposeApp(f4.rc, app, app.entryScreenId, 0, palette, {}, undefined, undefined, 0.04);
  assert.ok(f4.drawnTexts.includes('Dynamic taps: 1 (pressed=false)'));
});

