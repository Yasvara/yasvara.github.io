import { bootYasvara } from './engine/workerBridge';

function boot(): void {
  const canvas = document.getElementById('yasvara');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing #yasvara WebGL2 canvas element.');
  }
  try {
    const app = bootYasvara(canvas);
    window.addEventListener('beforeunload', () => app.dispose());
  } catch (err) {
    const root = document.getElementById('yasvara-loader');
    const st = document.getElementById('yasvara-loader-status');
    const pct = document.getElementById('yasvara-loader-pct');
    if (root) root.dataset.error = '1';
    if (st) st.textContent = err instanceof Error ? err.message : 'Unable to start WebGL2 engine';
    if (pct) pct.textContent = 'Retry';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
