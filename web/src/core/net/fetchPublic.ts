/**
 * Fetches a *public* URL (calendar or news feed). The native app asks the host directly (no CORS);
 * the browser cannot, so it goes through the sync server's `/v1/proxy` – without a sync server there
 * is no way and `PublicFetchError('no-proxy')` says so.
 *
 * The native branch applies the same two limits the server proxy enforces (`server/src/proxy.ts`):
 * at most 2 MB and only feed-like content types. A violation comes back as the proxy would answer
 * it – HTTP 413 / 415 with `{ error }` – so callers see one shape on both paths.
 */
import { getPlatform } from '@/core/platform';
import { isPublicHttpsUrl } from './publicUrl';
import { loadServerConfig } from '@/core/sync/service';

export class PublicFetchError extends Error {
  constructor(
    readonly code: 'no-proxy' | 'network' | 'timeout' | 'aborted',
    message: string = code,
  ) {
    super(message);
    this.name = 'PublicFetchError';
  }
}

/** A feed that does not answer must end in an error, never in an endless "Wird geprüft …". */
export const PUBLIC_FETCH_TIMEOUT_MS = 20_000;

/** Same number as `MAX_PROXY_BYTES` in `server/src/proxy.ts` (not imported: no shared package). */
export const MAX_PUBLIC_BYTES = 2 * 1024 * 1024;

/**
 * What a caller asks for; mirrors `KIND_RULES` of the server proxy. `feed` is the default and the only
 * kind calendars and feeds use. `page` is one HTML document (link preview, reader text) and `image` one
 * small raster picture (never SVG); callers reduce both to plain data and never render them as markup.
 */
export type PublicKind = 'feed' | 'page' | 'image';

interface KindRule {
  types: RegExp;
  maxBytes: number;
}

/** Mirrors `KIND_RULES` of the server proxy; `feed` also takes `application/octet-stream` for `.ics` downloads. */
const KIND_RULES: Record<PublicKind, KindRule> = {
  feed: {
    types:
      /^(text\/(calendar|plain|xml|x-vcalendar|x-ical)|application\/(xml|ics|x-ics|calendar|octet-stream|(rss|atom|rdf)\+xml))$/i,
    maxBytes: MAX_PUBLIC_BYTES,
  },
  page: { types: /^(text\/html|application\/xhtml\+xml)$/i, maxBytes: 1024 * 1024 },
  image: { types: /^image\/(png|jpeg|webp|gif)$/i, maxBytes: 512 * 1024 },
};

const proxyStyleError = (code: 'unsupported-type' | 'too-large'): Response =>
  new Response(JSON.stringify({ error: code }), {
    status: code === 'too-large' ? 413 : 415,
    headers: { 'content-type': 'application/json' },
  });

/** Reads at most `maxBytes`; `undefined` when the body is longer. */
async function readCapped(res: Response, maxBytes: number): Promise<ArrayBuffer | undefined> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return undefined;
  const reader = res.body?.getReader?.();
  if (!reader) {
    const bytes = await res.arrayBuffer();
    return bytes.byteLength > maxBytes ? undefined : bytes;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return undefined;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out.buffer;
}

/** Applies the proxy's type and size limits to a successful native response. */
export async function limitPublicResponse(
  res: Response,
  kind: PublicKind = 'feed',
): Promise<Response> {
  if (!res.ok) return res; // errors, 304 … pass through; callers never read those bodies
  const rule = KIND_RULES[kind];
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
  if (!rule.types.test(type)) return proxyStyleError('unsupported-type');
  const body = await readCapped(res, rule.maxBytes);
  if (!body) return proxyStyleError('too-large');
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers,
  });
}

/** Races a request against the timeout; the abort also stops the body read inside the caller's `res`. */
async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  outer?: AbortSignal | null,
): Promise<T> {
  // Ended before the request started (e.g. while the server address was read).
  if (outer?.aborted) throw new PublicFetchError('aborted', 'aborted');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // The caller's own signal (a newer fetch, a removed feed) ends the request as well.
  const stop = () => controller.abort();
  outer?.addEventListener('abort', stop, { once: true });
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) =>
        controller.signal.addEventListener('abort', () =>
          // The caller ended it (a newer fetch, a removed feed): no timeout, nobody waits for an answer.
          reject(
            outer?.aborted
              ? new PublicFetchError('aborted', 'aborted')
              : new PublicFetchError('timeout', 'timeout'),
          ),
        ),
      ),
    ]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', stop);
  }
}

const asNetworkError = (e: unknown): PublicFetchError =>
  e instanceof PublicFetchError
    ? e
    : new PublicFetchError('network', e instanceof Error ? e.message : String(e));

/** Hops followed on the desktop, each one checked like the first address (the server proxy has its own). */
const MAX_REDIRECTS = 5;

/**
 * What the next hop sends, as a browser would: 303 (and 301/302 after a POST) becomes a GET without
 * body, and credentials never follow to another origin.
 */
export function nextHop(init: RequestInit, status: number, crossOrigin: boolean): RequestInit {
  const method = (init.method ?? 'GET').toUpperCase();
  const toGet =
    status === 303 ? method !== 'HEAD' : (status === 301 || status === 302) && method === 'POST';
  const next: RequestInit = toGet ? { ...init, method: 'GET', body: undefined } : { ...init };
  if ((crossOrigin || toGet) && init.headers) {
    const headers = new Headers(init.headers);
    const drop = [
      ...(crossOrigin ? ['authorization', 'cookie', 'proxy-authorization'] : []),
      ...(toGet ? ['content-type', 'content-length'] : []),
    ];
    for (const h of drop) headers.delete(h);
    next.headers = headers;
  }
  return next;
}

export async function fetchPublic(
  url: string,
  init?: RequestInit,
  timeoutMs = PUBLIC_FETCH_TIMEOUT_MS,
  kind: PublicKind = 'feed',
): Promise<Response> {
  const platform = getPlatform();
  if (platform.isNative) {
    // The desktop app asks the host itself, so the address rules the proxy would apply are checked here.
    // M2: redirects are followed here, not by the native fetch, so every hop is checked as well.
    try {
      return await withTimeout(
        async (signal) => {
          let current = url;
          let hopInit: RequestInit = { ...init };
          for (let hop = 0; ; hop++) {
            if (!isPublicHttpsUrl(current)) {
              throw new PublicFetchError('network', 'not a public https address');
            }
            const res = await platform.fetch(current, { ...hopInit, redirect: 'manual', signal });
            const location = res.headers.get('location');
            if (res.status < 300 || res.status >= 400 || !location) {
              return limitPublicResponse(res, kind);
            }
            void res.body?.cancel().catch(() => undefined);
            if (hop >= MAX_REDIRECTS) throw new PublicFetchError('network', 'too many redirects');
            const next = new URL(location, current);
            hopInit = nextHop(hopInit, res.status, new URL(current).origin !== next.origin);
            current = next.toString();
          }
        },
        timeoutMs,
        init?.signal,
      );
    } catch (e) {
      throw asNetworkError(e);
    }
  }
  const config = await loadServerConfig();
  if (!config) throw new PublicFetchError('no-proxy');
  const kindParam = kind === 'feed' ? '' : `&kind=${kind}`;
  const proxied = `${config.url.replace(/\/+$/, '')}/v1/proxy?url=${encodeURIComponent(url)}${kindParam}`;
  const headers = new Headers(init?.headers);
  headers.set('authorization', `Bearer ${config.token}`);
  try {
    return await withTimeout(
      (signal) => platform.fetch(proxied, { ...init, headers, signal }),
      timeoutMs,
      init?.signal,
    );
  } catch (e) {
    throw asNetworkError(e);
  }
}
