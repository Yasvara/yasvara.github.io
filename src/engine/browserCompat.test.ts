import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTextureDimension,
  detectBrowserFamily,
  resolveBrowserCompat,
} from './browserCompat';

test('detectBrowserFamily accurately identifies Opera, Opera GX, Brave, Safari, Firefox, and Chrome', () => {
  assert.equal(
    detectBrowserFamily('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36 OPR/112.0.0.0'),
    'opera',
  );
  assert.equal(
    detectBrowserFamily('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36', true),
    'brave',
  );
  assert.equal(
    detectBrowserFamily('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15'),
    'safari',
  );
  assert.equal(
    detectBrowserFamily('Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0'),
    'firefox',
  );
  assert.equal(
    detectBrowserFamily('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'),
    'chromium',
  );
});

test('resolveBrowserCompat routes Opera and Brave to crash-safe main-thread WebGL2 and disables eager WebGPU probe', () => {
  const baseCaps = {
    hasWorker: true,
    hasOffscreenCanvas: true,
    hasTransferControl: true,
  };

  const opera = resolveBrowserCompat({
    ...baseCaps,
    userAgent: 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36 OPR/112.0.0.0',
  });
  assert.equal(opera.useRenderWorker, false);
  assert.equal(opera.browserFamily, 'opera');
  assert.equal(opera.allowWebGpuProbe, false);

  const brave = resolveBrowserCompat({
    ...baseCaps,
    userAgent: 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36',
    isBraveApi: true,
  });
  assert.equal(brave.useRenderWorker, false);
  assert.equal(brave.browserFamily, 'brave');
  assert.equal(brave.allowWebGpuProbe, false);

  const androidChrome = resolveBrowserCompat({
    ...baseCaps,
    userAgent:
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile Safari/537.36',
  });
  assert.equal(androidChrome.useRenderWorker, false);
  assert.equal(androidChrome.reason, 'mobile-main-thread-stability');

  const chrome = resolveBrowserCompat({
    ...baseCaps,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
  });
  assert.equal(chrome.useRenderWorker, true);
  assert.equal(chrome.browserFamily, 'chromium');
});

test('clampTextureDimension respects GPU MAX_TEXTURE_SIZE safely', () => {
  assert.equal(clampTextureDimension(2048, 1024), 1024);
  assert.equal(clampTextureDimension(2048, 4096), 2048);
  assert.equal(clampTextureDimension(0, 4096), 1);
  assert.equal(clampTextureDimension(4096, NaN), 2048);
});
