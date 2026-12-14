import { describe, expect, it, vi } from 'vitest';
import {
  cacheFirst,
  isLazyAsset,
  isRevalidated,
  LAZY_CACHE,
  LAZY_MAX,
  needsTouch,
  overflow,
} from './lazyCache';

const ORIGIN = 'https://app.example';

/** In-memory Cache/CacheStorage with the insertion order of the real one. */
function fakeStorage() {
  const entries = new Map<string, Response>();
  const origins = new Map<string, string | null>();
  const cache = {
    // Like the real Cache: `Vary: Origin` makes a request with another Origin header miss, unless ignoreVary.
    match: vi.fn(async (r: Request, o?: CacheQueryOptions) => {
      const res = entries.get(r.url);
      const varies = /origin/i.test(res?.headers.get('vary') ?? '');
      if (varies && !o?.ignoreVary && origins.get(r.url) !== r.headers.get('origin')) return;
      return res?.clone();
    }),
    put: vi.fn(async (r: Request, res: Response) => {
      entries.delete(r.url);
      entries.set(r.url, res);
      origins.set(r.url, r.headers.get('origin'));
    }),
    keys: vi.fn(async () => [...entries.keys()].map((u) => new Request(u))),
    delete: vi.fn(async (r: Request) => entries.delete(r.url)),
  };
  const storage = { open: vi.fn(async () => cache) } as unknown as CacheStorage;
  return { storage, cache, entries };
}

/** Collects the background work handed to `waitUntil`, like a fetch event would. */
function bg() {
  const work: Promise<unknown>[] = [];
  return {
    waitUntil: (p: Promise<unknown>) => void work.push(p),
    settle: () => Promise.all(work.splice(0)),
  };
}

const ok = (body: string, headers?: HeadersInit) => {
  const res = new Response(body, { status: 200, headers });
  Object.defineProperty(res, 'type', { value: 'basic' });
  return res;
};

describe('isLazyAsset', () => {
  it('only same-origin GETs of /assets/', () => {
    expect(isLazyAsset(new URL(`${ORIGIN}/assets/View-abc.js`), 'GET', ORIGIN)).toBe(true);
    expect(isLazyAsset(new URL(`${ORIGIN}/assets/View-abc.js`), 'POST', ORIGIN)).toBe(false);
    expect(isLazyAsset(new URL('https://other.example/assets/x.js'), 'GET', ORIGIN)).toBe(false);
    expect(isLazyAsset(new URL(`${ORIGIN}/api/x`), 'GET', ORIGIN)).toBe(false);
    expect(isLazyAsset(new URL(`${ORIGIN}/index.html`), 'GET', ORIGIN)).toBe(false);
  });

  it('also the PDF.js fonts and decoders, which are revalidated (fixed names)', () => {
    const font = new URL(`${ORIGIN}/pdfjs/standard_fonts/FoxitSans.pfb`);
    expect(isLazyAsset(font, 'GET', ORIGIN)).toBe(true);
    expect(isLazyAsset(new URL(`${ORIGIN}/pdfjs/wasm/openjpeg.wasm`), 'GET', ORIGIN)).toBe(true);
    expect(isRevalidated(font)).toBe(true);
    expect(isRevalidated(new URL(`${ORIGIN}/assets/View-abc.js`))).toBe(false);
  });
});

describe('overflow', () => {
  it('the oldest entries beyond the limit', () => {
    expect(overflow([1, 2, 3, 4], 2)).toEqual([1, 2]);
    expect(overflow([1, 2], 2)).toEqual([]);
    expect(overflow([], 2)).toEqual([]);
    expect(LAZY_MAX).toBeGreaterThan(30);
  });

  it('needsTouch: only hits in the older half move to the end', () => {
    expect(needsTouch(0, 80, 80)).toBe(true);
    expect(needsTouch(39, 80, 80)).toBe(true);
    expect(needsTouch(40, 80, 80)).toBe(false);
    expect(needsTouch(5, 10, 80)).toBe(false);
    expect(needsTouch(-1, 80, 80)).toBe(false);
  });
});

describe('cacheFirst', () => {
  it('first use fetches and keeps the file, later uses (offline too) come from the cache', async () => {
    const { storage, entries } = fakeStorage();
    const fetcher = vi.fn(async () => ok('tool code'));
    const req = new Request(`${ORIGIN}/assets/View-abc.js`);
    const { waitUntil, settle } = bg();
    expect(await (await cacheFirst(req, { storage, fetcher, waitUntil })).text()).toBe('tool code');
    await settle();
    expect(entries.has(req.url)).toBe(true);
    const offline = vi.fn(async (): Promise<Response> => {
      throw new TypeError('Failed to fetch');
    });
    expect(await (await cacheFirst(req, { storage, fetcher: offline })).text()).toBe('tool code');
    expect(offline).not.toHaveBeenCalled();
    expect(storage.open).toHaveBeenCalledWith(LAZY_CACHE);
  });

  it('a file kept from a request with an Origin header still answers one without (Vary: Origin)', async () => {
    const { storage } = fakeStorage();
    const { waitUntil, settle } = bg();
    const url = `${ORIGIN}/assets/View-abc.js`;
    const preload = new Request(url, { headers: { origin: ORIGIN } });
    const fetcher = vi.fn(async () => ok('tool code', { vary: 'Origin' }));
    await cacheFirst(preload, { storage, fetcher, waitUntil });
    await settle();
    const offline = vi.fn(async (): Promise<Response> => {
      throw new TypeError('Failed to fetch');
    });
    expect(await (await cacheFirst(new Request(url), { storage, fetcher: offline })).text()).toBe(
      'tool code',
    );
    expect(offline).not.toHaveBeenCalled();
  });

  it('never keeps an error answer', async () => {
    const { storage, entries } = fakeStorage();
    const { waitUntil, settle } = bg();
    const res = await cacheFirst(new Request(`${ORIGIN}/assets/missing.js`), {
      storage,
      fetcher: async () => new Response('', { status: 404 }),
      waitUntil,
    });
    await settle();
    expect(res.status).toBe(404);
    expect(entries.size).toBe(0);
  });

  it('offline and never loaded: the fetch error reaches the page (calm note there)', async () => {
    const { storage } = fakeStorage();
    await expect(
      cacheFirst(new Request(`${ORIGIN}/assets/View-new.js`), {
        storage,
        fetcher: async () => {
          throw new TypeError('Failed to fetch');
        },
      }),
    ).rejects.toThrow('Failed to fetch');
  });

  it('keeps at most LAZY_MAX files, dropping the least recently used', async () => {
    const { storage, entries } = fakeStorage();
    const { waitUntil, settle } = bg();
    const load = async (i: number) => {
      await cacheFirst(new Request(`${ORIGIN}/assets/c${i}.js`), {
        storage,
        fetcher: async () => ok(`${i}`),
        waitUntil,
      });
      await settle();
    };
    for (let i = 0; i < LAZY_MAX; i++) await load(i);
    // c0 is used again (a hit in the older half): it moves to the end and survives the next files.
    await load(0);
    for (let i = LAZY_MAX; i < LAZY_MAX + 3; i++) await load(i);
    expect(entries.size).toBe(LAZY_MAX);
    expect(entries.has(`${ORIGIN}/assets/c0.js`)).toBe(true);
    expect(entries.has(`${ORIGIN}/assets/c1.js`)).toBe(false);
    expect(entries.has(`${ORIGIN}/assets/c${LAZY_MAX + 2}.js`)).toBe(true);
  });

  it('answers before the cache write finishes', async () => {
    const { storage, cache } = fakeStorage();
    let release!: () => void;
    cache.put.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
    const { waitUntil, settle } = bg();
    const res = await cacheFirst(new Request(`${ORIGIN}/assets/big.js`), {
      storage,
      fetcher: async () => ok('big'),
      waitUntil,
    });
    expect(await res.text()).toBe('big');
    expect(cache.put).toHaveBeenCalledTimes(1);
    release();
    await settle();
  });

  it('a failing background write never reaches the answer', async () => {
    const { storage, cache } = fakeStorage();
    cache.put.mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'));
    const { waitUntil, settle } = bg();
    const res = await cacheFirst(new Request(`${ORIGIN}/assets/x.js`), {
      storage,
      fetcher: async () => ok('x'),
      waitUntil,
    });
    expect(await res.text()).toBe('x');
    await expect(settle()).resolves.toBeDefined();
  });

  it('/pdfjs/ hit: answers from the cache and refreshes it in the background', async () => {
    const { storage, entries } = fakeStorage();
    const req = new Request(`${ORIGIN}/pdfjs/wasm/openjpeg.wasm`);
    entries.set(req.url, ok('old'));
    const { waitUntil, settle } = bg();
    const fetcher = vi.fn(async () => ok('new'));
    expect(await (await cacheFirst(req, { storage, fetcher, waitUntil })).text()).toBe('old');
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(await entries.get(req.url)!.text()).toBe('new');
  });

  it('/pdfjs/ hit offline: the cached file still answers', async () => {
    const { storage, entries } = fakeStorage();
    const req = new Request(`${ORIGIN}/pdfjs/standard_fonts/FoxitSans.pfb`);
    entries.set(req.url, ok('font'));
    const { waitUntil, settle } = bg();
    const res = await cacheFirst(req, {
      storage,
      fetcher: async () => {
        throw new TypeError('Failed to fetch');
      },
      waitUntil,
    });
    expect(await res.text()).toBe('font');
    await settle();
    expect(entries.has(req.url)).toBe(true);
  });
});
