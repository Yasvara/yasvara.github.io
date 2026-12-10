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
const urlResumeCallbacks = new Map<string, Array<() => void>>();
const vfsStore = new Map<string, VfsEntry>();

const CORS_SAFELISTED_HEADERS = new Set([
  'accept',
  'accept-language',
  'content-language',
]);

function sanitizeBrowserFetchHeaders(
  method: string,
  headers?: Record<string, string>,
): Record<string, string> | undefined {
  if (!headers) return undefined;
  const out: Record<string, string> = {};
  const isSimple = method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD';
  for (const [k, v] of Object.entries(headers)) {
    const lk = k.trim().toLowerCase();
    // Never forward browser-forbidden headers (`User-Agent`, `Accept-Encoding`, `Host`, etc.)
    if (
      lk === 'user-agent' ||
      lk === 'accept-encoding' ||
      lk === 'host' ||
      lk === 'connection' ||
      lk === 'content-length' ||
      lk === 'origin' ||
      lk === 'referer' ||
      lk.startsWith('sec-') ||
      lk.startsWith('proxy-')
    ) {
      continue;
    }
    if (isSimple && !CORS_SAFELISTED_HEADERS.has(lk)) continue;
    out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function registerNetworkWakeListener(cb: () => void): () => void {
  wakeListeners.add(cb);
  return () => {
    wakeListeners.delete(cb);
  };
}

/**
 * Registers a one-shot coroutine resume callback that fires as soon as the
 * in-flight HTTP request for `url` completes (or immediately if already cached).
 */
export function registerUrlNetworkResume(url: string, cb: () => void): void {
  if (httpCache.has(url)) {
    queueMicrotask(cb);
    return;
  }
  const list = urlResumeCallbacks.get(url) ?? [];
  if (list.length < 8) {
    list.push(cb);
    urlResumeCallbacks.set(url, list);
  }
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
  urlResumeCallbacks.clear();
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
    const safeHeaders = sanitizeBrowserFetchHeaders(method, headers);
    const p = (async () => {
      try {
        const res = await fetch(url, {
          method,
          headers: safeHeaders,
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
        const resumed = urlResumeCallbacks.get(url);
        if (resumed) {
          urlResumeCallbacks.delete(url);
          for (const fn of resumed) {
            try {
              fn();
            } catch {
              // ignore coroutine resume errors
            }
          }
        }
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
