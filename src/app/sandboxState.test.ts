import assert from 'node:assert/strict';
import test from 'node:test';
import type { CompiledComposeBundle } from '../compose/composeIR';
import { compileUniversalComposeApp } from '../compose/kotlinCompiler';
import {
  applyCompiledBundle,
  createDefaultSandboxState,
  getActiveApp,
  selectSandboxApp,
  selectSandboxScreen,
} from './sandboxState';

test('default sandbox state initializes dynamically from COMPILED_COMPOSE_BUNDLE', () => {
  const state = createDefaultSandboxState();
  assert.equal(state.open, false);
  assert.ok(state.bundle.apps.length >= 2);
  const active = getActiveApp(state);
  assert.ok(active);
  assert.equal(state.activeAppId, active.appId);
  assert.equal(state.activeScreenId, active.entryScreenId);
});

test('selectSandboxApp and selectSandboxScreen work for arbitrary dynamically compiled bundles', () => {
  const customA = compileUniversalComposeApp(
    [{ path: 'HomeScreen.kt', content: `@Composable fun HomeScreen() { Text("Hello A") }` }],
    { appId: 'alpha_app', strings: { app_name: 'Alpha' } },
  );
  const customB = compileUniversalComposeApp(
    [
      { path: 'FeedScreen.kt', content: `@Composable fun FeedScreen() { Text("Feed B") }` },
      { path: 'ProfileScreen.kt', content: `@Composable fun ProfileScreen() { Text("Profile B") }` },
    ],
    { appId: 'beta_app', strings: { app_name: 'Beta' } },
  );

  const customBundle: CompiledComposeBundle = {
    schemaVersion: 6,
    compiledAt: new Date().toISOString(),
    engine: 'Test',
    ktFilesScanned: 3,
    totalComposables: 3,
    totalAstNodes: customA.totalAstNodes + customB.totalAstNodes,
    totalStrings: 2,
    totalVectors: 0,
    apps: [customA, customB],
    vectors: {},
  };

  const state = createDefaultSandboxState(customBundle);
  assert.equal(state.activeAppId, 'alpha_app');

  selectSandboxApp(state, 'beta_app');
  assert.equal(state.activeAppId, 'beta_app');
  assert.equal(state.activeScreenId, customB.entryScreenId);
  assert.equal(state.scrollY, 0);

  selectSandboxScreen(state, 'profile');
  assert.equal(state.activeScreenId, 'profile');

  // Re-applying a refactored bundle without the old screen falls back cleanly to new entryScreenId
  const refactoredB = compileUniversalComposeApp(
    [{ path: 'DashboardScreen.kt', content: `@Composable fun DashboardScreen() { Text("Dash") }` }],
    { appId: 'beta_app', strings: { app_name: 'Beta v2' } },
  );
  applyCompiledBundle(state, { ...customBundle, apps: [refactoredB] });
  assert.equal(state.activeAppId, 'beta_app');
  assert.equal(state.activeScreenId, refactoredB.entryScreenId);
});
