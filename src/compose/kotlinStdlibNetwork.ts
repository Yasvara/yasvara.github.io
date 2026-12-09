/**
 * Universal Zero-Hardcoded Kotlin/Java Network & Async Coroutine Bridge
 * ---------------------------------------------------------------------
 * Allows ANY compiled Kotlin/Android app calling `URL(url).openConnection()`,
 * `HttpURLConnection`, `BufferedReader.readText()`, or `URL.readText()` to
 * execute real browser `fetch()` requests asynchronously and automatically
 * resume its Compose coroutine / recompose once the live response arrives.
 *
 * ZERO hardcoded URLs, domains, or fake mock responses.
 */

export class AsyncNetworkPendingSignal {
  public readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
}

interface HttpCacheEntry {
  readonly status: number;
  readonly body: string;
  readonly error?: string;
}

const httpCache = new Map<string, HttpCacheEntry>();
const inFlightFetches = new Map<string, Promise<void>>();
const wakeListeners = new Set<() => void>();

export function registerNetworkWakeListener(cb: () => void): void {
  wakeListeners.add(cb);
}

export function seedUniversalHttpCache(url: string, body: string, status = 200): void {
  httpCache.set(url, { status, body });
}

export function resetUniversalNetworkState(): void {
  httpCache.clear();
  inFlightFetches.clear();
  wakeListeners.clear();
}

export function getOrFetchUniversalHttp(
  url: string,
  onReady?: () => void,
): HttpCacheEntry | null {
  const existing = httpCache.get(url);
  if (existing) return existing;

  if (onReady) wakeListeners.add(onReady);

  if (!inFlightFetches.has(url) && typeof fetch === 'function') {
    const p = (async () => {
      try {
        const res = await fetch(url, { mode: 'cors' });
        const body = await res.text();
        httpCache.set(url, { status: res.status, body });
      } catch (err) {
        httpCache.set(url, {
          status: 0,
          body: '',
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        inFlightFetches.delete(url);
        for (const l of Array.from(wakeListeners)) {
          try {
            l();
          } catch {
            // ignore wake errors
          }
        }
      }
    })();
    inFlightFetches.set(url, p);
  }

  return null;
}
