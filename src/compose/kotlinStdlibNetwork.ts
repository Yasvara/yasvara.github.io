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
  readonly headers?: Record<string, string>;
  readonly error?: string;
}

interface VfsEntry {
  content: string;
  lastModified: number;
}

const httpCache = new Map<string, HttpCacheEntry>();
const inFlightFetches = new Map<string, Promise<void>>();
const wakeListeners = new Set<() => void>();
const vfsStore = new Map<string, VfsEntry>();

export function registerNetworkWakeListener(cb: () => void): void {
  wakeListeners.add(cb);
}

export function seedUniversalHttpCache(
  url: string,
  body: string,
  status = 200,
  headers: Record<string, string> = {},
): void {
  httpCache.set(url, { status, body, headers });
}

export function resetUniversalNetworkState(): void {
  httpCache.clear();
  inFlightFetches.clear();
  wakeListeners.clear();
  vfsStore.clear();
}

export function getOrFetchUniversalHttp(
  url: string,
  onReady?: () => void,
  method = 'GET',
  headers?: Record<string, string>,
): HttpCacheEntry | null {
  const existing = httpCache.get(url);
  if (existing) return existing;

  if (onReady) wakeListeners.add(onReady);

  if (!inFlightFetches.has(url) && typeof fetch === 'function') {
    const p = (async () => {
      try {
        const res = await fetch(url, {
          method,
          headers: headers && Object.keys(headers).length > 0 ? headers : undefined,
          mode: 'cors',
        });
        const body = await res.text();
        const resHeaders: Record<string, string> = {};
        res.headers?.forEach?.((val, key) => {
          resHeaders[key.toLowerCase()] = val;
        });
        httpCache.set(url, { status: res.status, body, headers: resHeaders });
      } catch (err) {
        httpCache.set(url, {
          status: 0,
          body: '',
          headers: {},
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

export function resolveOrFetchHttpSync(
  url: string,
  method = 'GET',
  headers?: Record<string, string>,
): { code: number; body: string; headers: Record<string, string> } {
  const entry = getOrFetchUniversalHttp(url, undefined, method, headers);
  if (!entry) {
    throw new AsyncNetworkPendingSignal(url);
  }
  return {
    code: entry.status,
    body: entry.body,
    headers: entry.headers ?? {},
  };
}

export function safeParseJsonObject(raw?: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return {};
}

export function safeParseJsonArray(raw?: unknown): unknown[] {
  if (Array.isArray(raw)) return [...raw];
  if (typeof raw === 'string' && raw.trim().length > 0) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // ignore malformed JSON
    }
  }
  return [];
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

export function vfsExists(path: string): boolean {
  return vfsStore.has(path);
}

export function vfsLastModified(path: string): number {
  return vfsStore.get(path)?.lastModified ?? 0;
}

export function vfsRead(path: string): string | undefined {
  return vfsStore.get(path)?.content;
}

export function vfsWrite(path: string, content: string): void {
  vfsStore.set(path, { content, lastModified: Date.now() });
}

export function vfsDelete(path: string): boolean {
  return vfsStore.delete(path);
}
