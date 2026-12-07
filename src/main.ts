import { YasvaraApp } from './app/YasvaraApp';

function boot(): void {
  const canvas = document.getElementById('yasvara');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing #yasvara WebGL2 canvas element.');
  }
  const app = new YasvaraApp(canvas);
  window.addEventListener('beforeunload', () => app.dispose());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
