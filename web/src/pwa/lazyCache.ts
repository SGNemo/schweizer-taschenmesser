/**
 * Runtime cache of the service worker for build files that are not precached (tools, chat, password
 * dictionaries; scripts/lib/precacheSplit.ts) and for the PDF.js fonts and decoders (`/pdfjs/…`,
 * scripts/lib/pdfjsAssets.ts). They load online on first use; afterwards this cache serves them, so they
 * keep working offline.
 * - `/assets/…` names are hashed and never change content: cache-first.
 * - `/pdfjs/…` names are fixed across pdfjs-dist versions: stale-while-revalidate (answer from the cache,
 *   refresh it in the background), so an update reaches the cache on the next use.
 * The answer never waits for the cache write: `put` and the trim run in `waitUntil`.
 * Old versions are not tracked: the cache keeps LAZY_MAX files and drops the least recently used ones.
 */
export const LAZY_CACHE = 'nemo-lazy-v1';
export const LAZY_MAX = 80;

const LAZY_PREFIXES = ['/assets/', '/pdfjs/'] as const;

/** Same-origin GET of a lazily cached build file – the only requests this cache answers. */
export function isLazyAsset(url: URL, method: string, origin: string): boolean {
  return (
    method === 'GET' &&
    url.origin === origin &&
    LAZY_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  );
}

/** Fixed (unhashed) names: revalidated in the background after a cache hit. */
export function isRevalidated(url: URL): boolean {
  return url.pathname.startsWith('/pdfjs/');
}

/** The oldest entries beyond `max` (Cache.keys() lists in insertion order). */
export function overflow<T>(keys: readonly T[], max = LAZY_MAX): T[] {
  return keys.slice(0, Math.max(0, keys.length - max));
}

/**
 * Whether a hit at `index` (of `count` keys) should move to the end of the insertion order: only once it
 * sits in the older half, so a hot file is re-written rarely but never becomes the next one dropped.
 */
export function needsTouch(index: number, count: number, max = LAZY_MAX): boolean {
  return index >= 0 && index < count - Math.floor(max / 2);
}

export interface LazyCacheDeps {
  storage?: CacheStorage;
  fetcher?: typeof fetch;
  /** The fetch event's `waitUntil`: keeps the worker alive for the background write. */
  waitUntil?: (work: Promise<unknown>) => void;
}

const keepable = (response: Response): boolean => response.ok && response.type === 'basic';

/** Stores a good answer and drops the least recently used entries beyond LAZY_MAX. */
async function store(cache: Cache, request: Request, response: Response): Promise<void> {
  // `put` re-appends an existing key (spec; Chromium, Firefox), so the order is the recency order. Where an
  // engine updates in place, eviction falls back to oldest-first: harmless.
  await cache.put(request, response);
  for (const old of overflow(await cache.keys())) await cache.delete(old);
}

/** Moves a hit to the end of the order once it is in the older half (LRU). */
async function touch(cache: Cache, request: Request): Promise<void> {
  const keys = await cache.keys();
  const index = keys.findIndex((k) => k.url === request.url);
  if (!needsTouch(index, keys.length)) return;
  // Read again instead of cloning the hit: a clone would buffer a large body that is rarely re-written.
  const again = await cache.match(request, { ignoreVary: true });
  if (again) await cache.put(request, again);
}

/** Swallows background failures (quota, offline revalidation): the answer was already sent. */
function background(waitUntil: LazyCacheDeps['waitUntil'], work: Promise<unknown>): void {
  const safe = work.catch(() => undefined);
  if (waitUntil) waitUntil(safe);
}

/**
 * Answers from the cache (refreshing `/pdfjs/` files in the background), else from the network; a good
 * same-origin answer is kept. The response is returned at once; writes run in `waitUntil`.
 */
export async function cacheFirst(request: Request, deps: LazyCacheDeps = {}): Promise<Response> {
  const { storage = caches, fetcher = fetch, waitUntil } = deps;
  const cache = await storage.open(LAZY_CACHE);
  // Hosts often answer with `Vary: Origin`, and a request kept with an Origin header then misses one without it
  // (a strict match). Build files never vary by origin.
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) {
    if (isRevalidated(new URL(request.url))) {
      background(
        waitUntil,
        fetcher(request).then((fresh) =>
          keepable(fresh) ? store(cache, request, fresh) : undefined,
        ),
      );
    } else {
      background(waitUntil, touch(cache, request));
    }
    return hit;
  }
  const response = await fetcher(request);
  if (keepable(response)) background(waitUntil, store(cache, request, response.clone()));
  return response;
}
