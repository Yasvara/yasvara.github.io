/**
 * Zero-dependency browser & Web Worker on-the-fly gzip decompressor built on
 * the native Web Streams `DecompressionStream('gzip')` API.
 *
 * Detects the gzip magic header (`0x1f 0x8b`) so payloads work seamlessly
 * whether stored as `.bin` (raw gzipped binary on GitHub Pages) or served as
 * plain uncompressed UTF-8 JSON.
 */

export function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

export async function decompressGzipBytes(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream is not available in this runtime.');
  }
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>);

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      totalLength += value.byteLength;
    }
  }

  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function decodePossiblyGzippedJson<T>(bytes: Uint8Array): Promise<T> {
  const payload = isGzipBytes(bytes) ? await decompressGzipBytes(bytes) : bytes;
  const text = new TextDecoder('utf-8').decode(payload);
  return JSON.parse(text) as T;
}

export async function fetchCompressedJson<T>(
  compressedUrl: string,
  fallbackJsonUrl?: string,
): Promise<T | null> {
  try {
    const res = await fetch(compressedUrl);
    if (res.ok) {
      const buf = new Uint8Array(await res.arrayBuffer());
      return await decodePossiblyGzippedJson<T>(buf);
    }
  } catch {
    // Fall through to optional uncompressed fallback URL
  }

  if (fallbackJsonUrl) {
    try {
      const res = await fetch(fallbackJsonUrl);
      if (res.ok) {
        return (await res.json()) as T;
      }
    } catch {
      return null;
    }
  }
  return null;
}
