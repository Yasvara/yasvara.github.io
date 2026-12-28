/**
 * Yasvara SourceForge HTTP Range CORS Proxy
 * Cloudflare Worker target: https://yasvara-sf-proxy.ireddragonicy.workers.dev
 *
 * Strictly allowlists ONLY the Yasvara SourceForge project (/devices/.../*.zip),
 * enforces bounded HTTP Range requests (<= 32 MiB per chunk), validates every
 * redirect hop against *.dl.sourceforge.net / downloads.sourceforge.net,
 * and exposes Range/CORS headers so browsers can dump individual Android OTA
 * payload.bin partitions (init_boot, boot, vendor_boot, dtbo, recovery, vbmeta)
 * without downloading the full multi-gigabyte ROM ZIP.
 */

const SF_PROJECT = 'yasvara';
const MAX_RANGE_BYTES = 32 * 1024 * 1024; // 32 MiB hard cap per Range request
const MAX_REDIRECT_HOPS = 6;
const UPSTREAM_UA = 'Wget/1.21';

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type',
    'Access-Control-Expose-Headers':
      'Accept-Ranges, Content-Length, Content-Range, ETag, Last-Modified, X-Yasvara-SF-Path',
    ...extra,
  };
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    }),
  });
}

function isAllowedSourceForgeHost(hostname) {
  const lower = String(hostname || '').toLowerCase();
  return (
    lower === 'sourceforge.net' ||
    lower === 'downloads.sourceforge.net' ||
    lower.endsWith('.dl.sourceforge.net')
  );
}

function sanitizeSfPath(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  const prefix = `https://sourceforge.net/projects/${SF_PROJECT}/files`;
  if (cleaned.startsWith(`${prefix}/`)) {
    cleaned = cleaned.slice(prefix.length);
    if (cleaned.endsWith('/download')) {
      cleaned = cleaned.slice(0, -'/download'.length);
    }
  }
  if (!cleaned.startsWith('/')) cleaned = `/${cleaned}`;
  if (
    cleaned.length > 260 ||
    cleaned.includes('..') ||
    cleaned.includes('//') ||
    cleaned.includes('\\')
  ) {
    return null;
  }
  if (!/^\/devices\/[a-zA-Z0-9._/-]+\.zip$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function validateRangeHeader(raw) {
  if (!raw) return null;
  const match = /^bytes=(\d+)-(\d+)$/.exec(raw.trim());
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start) {
    return null;
  }
  if (end - start + 1 > MAX_RANGE_BYTES) {
    return null;
  }
  return `bytes=${start}-${end}`;
}

async function fetchSourceForgeSafe(startUrl, method, headers) {
  let currentUrl = startUrl;
  for (let hop = 0; hop < MAX_REDIRECT_HOPS; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedSourceForgeHost(parsed.hostname)) {
      throw new Error(`Blocked non-SourceForge redirect host: ${parsed.hostname}`);
    }
    const resp = await fetch(currentUrl, {
      method,
      headers,
      redirect: 'manual',
    });
    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) return resp;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    return resp;
  }
  throw new Error('Too many SourceForge redirects');
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if (pathname === '/' || pathname === '/health') {
        return jsonResponse({
          ok: true,
          service: 'yasvara-sf-range-proxy',
          project: SF_PROJECT,
          maxRangeBytes: MAX_RANGE_BYTES,
        });
      }

      if (pathname === '/meta') {
        const upstream = await fetchSourceForgeSafe(
          `https://sourceforge.net/projects/${SF_PROJECT}/best_release.json`,
          'GET',
          { 'User-Agent': UPSTREAM_UA, Accept: 'application/json' },
        );
        const text = await upstream.text();
        return new Response(text, {
          status: upstream.status,
          headers: corsHeaders({
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=120',
          }),
        });
      }

      if (pathname === '/range') {
        const sfPath = sanitizeSfPath(url.searchParams.get('path'));
        if (!sfPath) {
          return jsonResponse(
            {
              error:
                'Invalid path. Must be a .zip inside /devices/<codename>/... of the Yasvara SourceForge project.',
            },
            400,
          );
        }

        const rangeHeader = validateRangeHeader(request.headers.get('Range'));
        if (request.method === 'GET' && !rangeHeader) {
          return jsonResponse(
            {
              error: `A valid HTTP Range header (bytes=start-end, max ${MAX_RANGE_BYTES} bytes) is required.`,
            },
            416,
          );
        }

        const upstreamHeaders = { 'User-Agent': UPSTREAM_UA };
        if (rangeHeader) {
          upstreamHeaders.Range = rangeHeader;
        }

        const upstreamUrl = `https://sourceforge.net/projects/${SF_PROJECT}/files${sfPath}/download`;
        const upstream = await fetchSourceForgeSafe(
          upstreamUrl,
          request.method === 'HEAD' ? 'HEAD' : 'GET',
          upstreamHeaders,
        );

        const outHeaders = corsHeaders({
          'X-Yasvara-SF-Path': sfPath,
          'Cache-Control': 'public, max-age=3600',
        });
        for (const h of [
          'content-type',
          'content-length',
          'content-range',
          'accept-ranges',
          'etag',
          'last-modified',
        ]) {
          const val = upstream.headers.get(h);
          if (val) outHeaders[h] = val;
        }

        return new Response(request.method === 'HEAD' ? null : upstream.body, {
          status: upstream.status,
          headers: outHeaders,
        });
      }

      return jsonResponse({ error: 'Not found. Use /health, /meta, or /range?path=...' }, 404);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Upstream SourceForge proxy error' },
        502,
      );
    }
  },
};
