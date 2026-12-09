/**
 * Universal Kotlin / Android Networking, org.json, File VFS & StateFlow Proxy Handler
 * ---------------------------------------------------------------------------------
 * Executes member reads and method invocations on standard JDK/Android/Coroutines
 * classes (`URL`, `HttpURLConnection`, `InputStream`, `BufferedReader`, `File`,
 * `JSONObject`, `JSONArray`, `Html`, `Mutex`, `OkHttpClient`, `MutableStateFlow`).
 */

import {
  htmlToPlainText,
  resolveOrFetchHttpSync,
  safeParseJsonArray,
  safeParseJsonObject,
  vfsDelete,
  vfsExists,
  vfsLastModified,
  vfsRead,
  vfsWrite,
} from './kotlinStdlibNetwork';
import {
  boolVal,
  isCallable,
  isTagged,
  type KCallableVal,
  type KClosureVal,
  type KProxyVal,
  type KStateSlot,
  numVal,
  strVal,
} from './runtimeTypes';

export interface NetworkProxyCallbacks {
  invokeCallable: (fn: KCallableVal, args: unknown[], receiver?: unknown) => unknown;
  onWake?: () => void;
}

export function createUrlProxy(rawUrl: string, baseContext?: unknown): KProxyVal {
  let resolved = rawUrl;
  if (baseContext !== undefined && baseContext !== null) {
    const baseStr = isTagged(baseContext, 'proxy') ? strVal((baseContext as KProxyVal).data.spec) : strVal(baseContext);
    try {
      resolved = new URL(rawUrl, baseStr).toString();
    } catch {
      resolved = rawUrl;
    }
  }
  let protocol = 'https';
  let host = '';
  let path = '';
  try {
    const u = new URL(resolved);
    protocol = u.protocol.replace(':', '');
    host = u.host;
    path = u.pathname;
  } catch {
    // keep defaults
  }
  return {
    __k: 'proxy',
    kind: 'JavaURL',
    data: { spec: resolved, protocol, host, path, file: path },
  };
}

export function createHttpConnectionProxy(rawUrl: string): KProxyVal {
  return {
    __k: 'proxy',
    kind: 'HttpURLConnection',
    data: {
      url: rawUrl,
      requestMethod: 'GET',
      connectTimeout: 8000,
      readTimeout: 10000,
      instanceFollowRedirects: true,
      headers: {} as Record<string, string>,
      responseCode: undefined as number | undefined,
      responseBody: undefined as string | undefined,
      responseHeaders: undefined as Record<string, string> | undefined,
    },
  };
}

export function createFileProxy(parentOrPath: unknown, child?: unknown): KProxyVal {
  let fullPath = '';
  if (child !== undefined && child !== null) {
    const p = isTagged(parentOrPath, 'proxy')
      ? strVal((parentOrPath as KProxyVal).data.path)
      : strVal(parentOrPath);
    const c = strVal(child);
    fullPath = p ? `${p.replace(/\/+$/, '')}/${c.replace(/^\/+/, '')}` : c;
  } else {
    fullPath = isTagged(parentOrPath, 'proxy')
      ? strVal((parentOrPath as KProxyVal).data.path)
      : strVal(parentOrPath);
  }
  const name = fullPath.split('/').pop() ?? fullPath;
  return {
    __k: 'proxy',
    kind: 'JavaFile',
    data: { path: fullPath, absolutePath: fullPath, name },
  };
}

export function createJsonObjectProxy(raw?: unknown): KProxyVal {
  return {
    __k: 'proxy',
    kind: 'JSONObject',
    data: { obj: safeParseJsonObject(raw) },
  };
}

export function createJsonArrayProxy(raw?: unknown): KProxyVal {
  return {
    __k: 'proxy',
    kind: 'JSONArray',
    data: { arr: safeParseJsonArray(raw) },
  };
}

export function createStateFlowProxy(initialValue: unknown, key: string): KProxyVal {
  const slot: KStateSlot = { __k: 'state', key, value: initialValue };
  return {
    __k: 'proxy',
    kind: 'MutableStateFlow',
    data: { slot },
  };
}

function ensureHttpFetched(pr: KProxyVal): { code: number; body: string; headers: Record<string, string> } {
  if (typeof pr.data.responseCode === 'number' && typeof pr.data.responseBody === 'string') {
    return {
      code: pr.data.responseCode,
      body: pr.data.responseBody,
      headers: (pr.data.responseHeaders as Record<string, string>) ?? {},
    };
  }
  const url = strVal(pr.data.url);
  const method = strVal(pr.data.requestMethod || 'GET');
  const headers = (pr.data.headers as Record<string, string>) ?? {};
  const entry = resolveOrFetchHttpSync(url, method, headers);
  pr.data.responseCode = entry.code;
  pr.data.responseBody = entry.body;
  pr.data.responseHeaders = entry.headers;
  return { code: entry.code, body: entry.body, headers: entry.headers };
}

export function resolveNetworkProxyMember(pr: KProxyVal, prop: string): { handled: boolean; value: unknown } {
  switch (pr.kind) {
    case 'JavaURL':
      if (prop === 'protocol' || prop === 'host' || prop === 'path' || prop === 'file') {
        return { handled: true, value: pr.data[prop] ?? '' };
      }
      return { handled: false, value: undefined };

    case 'HttpURLConnectionCompanion':
      if (prop === 'HTTP_OK') return { handled: true, value: 200 };
      if (prop === 'HTTP_NOT_MODIFIED') return { handled: true, value: 304 };
      if (prop === 'HTTP_MOVED_PERM') return { handled: true, value: 301 };
      if (prop === 'HTTP_MOVED_TEMP') return { handled: true, value: 302 };
      if (prop === 'HTTP_NOT_FOUND') return { handled: true, value: 404 };
      return { handled: true, value: 200 };

    case 'HttpURLConnection': {
      if (prop === 'responseCode') {
        return { handled: true, value: ensureHttpFetched(pr).code };
      }
      if (prop === 'inputStream' || prop === 'errorStream') {
        const res = ensureHttpFetched(pr);
        return {
          handled: true,
          value: { __k: 'proxy', kind: 'InputStream', data: { text: res.body } } satisfies KProxyVal,
        };
      }
      if (prop === 'contentEncoding') {
        // Browser fetch transparently decompresses gzip
        return { handled: true, value: '' };
      }
      return { handled: true, value: pr.data[prop] ?? null };
    }

    case 'JavaFile': {
      const path = strVal(pr.data.path);
      if (prop === 'isFile' || prop === 'exists') return { handled: true, value: vfsExists(path) };
      if (prop === 'path' || prop === 'absolutePath' || prop === 'name') {
        return { handled: true, value: pr.data[prop] ?? '' };
      }
      return { handled: false, value: undefined };
    }

    case 'MutableStateFlow': {
      const slot = pr.data.slot as KStateSlot | undefined;
      if (prop === 'value') return { handled: true, value: slot ? slot.value : null };
      return { handled: false, value: undefined };
    }

    case 'HtmlCompanion':
      if (prop === 'FROM_HTML_MODE_LEGACY' || prop === 'FROM_HTML_MODE_COMPACT') {
        return { handled: true, value: 0 };
      }
      return { handled: false, value: undefined };

    default:
      return { handled: false, value: undefined };
  }
}

export function invokeNetworkProxyMethod(
  pr: KProxyVal,
  method: string,
  pos: unknown[],
  named: Record<string, unknown>,
  lambda: KClosureVal | undefined,
  cb: NetworkProxyCallbacks,
): { handled: boolean; value: unknown } {
  switch (pr.kind) {
    case 'JavaURL': {
      const spec = strVal(pr.data.spec);
      if (method === 'openConnection') {
        return { handled: true, value: createHttpConnectionProxy(spec) };
      }
      if (method === 'readText') {
        const entry = resolveOrFetchHttpSync(spec, 'GET');
        return { handled: true, value: entry.body };
      }
      if (method === 'toString') return { handled: true, value: spec };
      return { handled: true, value: null };
    }

    case 'HttpURLConnection': {
      if (method === 'setRequestProperty' || method === 'addRequestProperty') {
        const hdrs = (pr.data.headers as Record<string, string>) ?? {};
        hdrs[strVal(pos[0])] = strVal(pos[1]);
        pr.data.headers = hdrs;
        return { handled: true, value: null };
      }
      if (method === 'getHeaderField') {
        const res = ensureHttpFetched(pr);
        const k = strVal(pos[0]).toLowerCase();
        return { handled: true, value: res.headers[k] ?? null };
      }
      if (method === 'connect') {
        ensureHttpFetched(pr);
        return { handled: true, value: null };
      }
      if (method === 'disconnect') return { handled: true, value: null };
      return { handled: true, value: null };
    }

    case 'InputStream':
    case 'BufferedReader': {
      const text = strVal(pr.data.text);
      if (method === 'bufferedReader' || method === 'reader') {
        return { handled: true, value: { __k: 'proxy', kind: 'BufferedReader', data: { text } } satisfies KProxyVal };
      }
      if (method === 'readText') return { handled: true, value: text };
      if (method === 'readBytes') return { handled: true, value: text };
      if (method === 'readLines') return { handled: true, value: text.split(/\r?\n/) };
      if (method === 'use') {
        const fn = isCallable(pos[0]) ? pos[0] : lambda;
        return { handled: true, value: fn ? cb.invokeCallable(fn, [pr]) : text };
      }
      if (method === 'close') return { handled: true, value: null };
      return { handled: true, value: null };
    }

    case 'JavaFile': {
      const path = strVal(pr.data.path);
      if (method === 'exists' || method === 'isFile') return { handled: true, value: vfsExists(path) };
      if (method === 'lastModified') return { handled: true, value: vfsLastModified(path) };
      if (method === 'readText') return { handled: true, value: vfsRead(path) ?? '' };
      if (method === 'writeText') {
        vfsWrite(path, strVal(pos[0]));
        return { handled: true, value: null };
      }
      if (method === 'delete') return { handled: true, value: vfsDelete(path) };
      if (method === 'mkdirs' || method === 'mkdir') return { handled: true, value: true };
      if (method === 'toString') return { handled: true, value: path };
      return { handled: true, value: null };
    }

    case 'JSONObject': {
      const obj = (pr.data.obj as Record<string, unknown>) ?? {};
      const key = strVal(pos[0]);
      if (method === 'optString') {
        const v = obj[key];
        return { handled: true, value: v !== undefined && v !== null ? String(v) : strVal(pos[1] ?? '') };
      }
      if (method === 'getString') {
        const v = obj[key];
        return { handled: true, value: v !== undefined && v !== null ? String(v) : '' };
      }
      if (method === 'optInt' || method === 'getInt') {
        const v = obj[key];
        const n = typeof v === 'number' ? Math.trunc(v) : parseInt(String(v ?? ''), 10);
        return { handled: true, value: Number.isFinite(n) ? n : Math.trunc(numVal(pos[1], 0)) };
      }
      if (method === 'optLong' || method === 'getLong') {
        const v = obj[key];
        const n = typeof v === 'number' ? Math.trunc(v) : parseInt(String(v ?? ''), 10);
        return { handled: true, value: Number.isFinite(n) ? n : Math.trunc(numVal(pos[1], 0)) };
      }
      if (method === 'optDouble' || method === 'getDouble') {
        const v = obj[key];
        const n = Number(v);
        return { handled: true, value: Number.isFinite(n) ? n : numVal(pos[1], 0) };
      }
      if (method === 'optBoolean' || method === 'getBoolean') {
        const v = obj[key];
        return { handled: true, value: v !== undefined && v !== null ? boolVal(v) : boolVal(pos[1]) };
      }
      if (method === 'optJSONObject' || method === 'getJSONObject') {
        const v = obj[key];
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          return { handled: true, value: createJsonObjectProxy(v) };
        }
        return { handled: true, value: null };
      }
      if (method === 'optJSONArray' || method === 'getJSONArray') {
        const v = obj[key];
        if (Array.isArray(v)) {
          return { handled: true, value: createJsonArrayProxy(v) };
        }
        return { handled: true, value: null };
      }
      if (method === 'has') return { handled: true, value: key in obj };
      if (method === 'isNull') return { handled: true, value: obj[key] === null || obj[key] === undefined };
      if (method === 'keys') return { handled: true, value: Object.keys(obj) };
      if (method === 'length') return { handled: true, value: Object.keys(obj).length };
      if (method === 'opt' || method === 'get') return { handled: true, value: obj[key] ?? null };
      if (method === 'put') {
        obj[key] = pos[1];
        return { handled: true, value: pr };
      }
      if (method === 'toString') return { handled: true, value: JSON.stringify(obj) };
      return { handled: true, value: null };
    }

    case 'JSONArray': {
      const arr = (pr.data.arr as unknown[]) ?? [];
      const idx = Math.trunc(numVal(pos[0], 0));
      if (method === 'length') return { handled: true, value: arr.length };
      if (method === 'optJSONObject' || method === 'getJSONObject') {
        const v = arr[idx];
        return { handled: true, value: v && typeof v === 'object' && !Array.isArray(v) ? createJsonObjectProxy(v) : null };
      }
      if (method === 'optJSONArray' || method === 'getJSONArray') {
        const v = arr[idx];
        return { handled: true, value: Array.isArray(v) ? createJsonArrayProxy(v) : null };
      }
      if (method === 'optString' || method === 'getString') {
        const v = arr[idx];
        return { handled: true, value: v !== undefined && v !== null ? String(v) : strVal(pos[1] ?? '') };
      }
      if (method === 'optInt' || method === 'getInt') {
        const v = arr[idx];
        const n = typeof v === 'number' ? Math.trunc(v) : parseInt(String(v ?? ''), 10);
        return { handled: true, value: Number.isFinite(n) ? n : Math.trunc(numVal(pos[1], 0)) };
      }
      if (method === 'opt' || method === 'get') return { handled: true, value: arr[idx] ?? null };
      if (method === 'put') {
        arr.push(pos[0]);
        return { handled: true, value: pr };
      }
      if (method === 'toString') return { handled: true, value: JSON.stringify(arr) };
      return { handled: true, value: null };
    }

    case 'HtmlCompanion': {
      if (method === 'fromHtml') {
        return { handled: true, value: htmlToPlainText(strVal(pos[0])) };
      }
      return { handled: true, value: '' };
    }

    case 'Mutex': {
      if (method === 'lock' || method === 'unlock') return { handled: true, value: null };
      if (method === 'withLock') {
        const fn = isCallable(pos[0]) ? pos[0] : lambda;
        return { handled: true, value: fn ? cb.invokeCallable(fn, []) : null };
      }
      return { handled: true, value: null };
    }

    case 'MutableStateFlow': {
      const slot = pr.data.slot as KStateSlot | undefined;
      if (method === 'asStateFlow') return { handled: true, value: pr };
      if (method === 'emit' || method === 'tryEmit') {
        if (slot) slot.value = pos[0];
        cb.onWake?.();
        return { handled: true, value: true };
      }
      if (method === 'update' || method === 'updateAndGet' || method === 'getAndUpdate') {
        const fn = isCallable(named.function ?? pos[0]) ? ((named.function ?? pos[0]) as KCallableVal) : lambda;
        if (slot && fn) {
          const prev = slot.value;
          const next = cb.invokeCallable(fn, [prev]);
          slot.value = next;
          cb.onWake?.();
          return { handled: true, value: method === 'getAndUpdate' ? prev : next };
        }
        return { handled: true, value: slot?.value ?? null };
      }
      if (method === 'collect') {
        // Flow.collect is a long-lived suspend loop — do not block synchronous init
        return { handled: true, value: null };
      }
      return { handled: false, value: undefined };
    }

    case 'OkHttpClient': {
      if (method === 'newCall') {
        const req = pos[0];
        const reqUrl = isTagged(req, 'proxy') ? strVal((req as KProxyVal).data.url) : strVal(req);
        const reqHeaders = isTagged(req, 'proxy') ? ((req as KProxyVal).data.headers as Record<string, string>) : {};
        return {
          handled: true,
          value: { __k: 'proxy', kind: 'OkHttpCall', data: { url: reqUrl, headers: reqHeaders } } satisfies KProxyVal,
        };
      }
      return { handled: true, value: pr };
    }

    case 'OkHttpRequestBuilder': {
      if (method === 'url') {
        pr.data.url = strVal(pos[0]);
        return { handled: true, value: pr };
      }
      if (method === 'header' || method === 'addHeader') {
        const hdrs = (pr.data.headers as Record<string, string>) ?? {};
        hdrs[strVal(pos[0])] = strVal(pos[1]);
        pr.data.headers = hdrs;
        return { handled: true, value: pr };
      }
      if (method === 'build') return { handled: true, value: pr };
      return { handled: true, value: pr };
    }

    case 'OkHttpCall': {
      if (method === 'execute') {
        const url = strVal(pr.data.url);
        const hdrs = (pr.data.headers as Record<string, string>) ?? {};
        const entry = resolveOrFetchHttpSync(url, 'GET', hdrs);
        return {
          handled: true,
          value: {
            __k: 'proxy',
            kind: 'OkHttpResponse',
            data: {
              code: entry.code,
              isSuccessful: entry.code >= 200 && entry.code < 300,
              body: { __k: 'proxy', kind: 'OkHttpResponseBody', data: { text: entry.body } } satisfies KProxyVal,
            },
          } satisfies KProxyVal,
        };
      }
      return { handled: true, value: null };
    }

    case 'OkHttpResponse': {
      if (method === 'use') {
        const fn = isCallable(pos[0]) ? pos[0] : lambda;
        return { handled: true, value: fn ? cb.invokeCallable(fn, [pr]) : null };
      }
      if (method === 'close') return { handled: true, value: null };
      return { handled: true, value: pr.data[method] ?? null };
    }

    case 'OkHttpResponseBody': {
      if (method === 'string') return { handled: true, value: strVal(pr.data.text) };
      return { handled: true, value: null };
    }

    default:
      return { handled: false, value: undefined };
  }
}
