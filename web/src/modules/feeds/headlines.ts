import { create } from 'zustand';
import type { FeedItem } from '@/core/io/feed';
import { fetchPublic, PublicFetchError } from '@/core/net/fetchPublic';
import { now } from '@/core/time/now';
import { https, readFeed } from './discover';

/**
 * Headlines on a click (decision 2026-12-07, package `feat/feeds-headlines`): a subscribed feed is read only when it
 * is opened or „Aktualisieren“ is pressed – never on page load, in the background or ahead of time. What came back
 * lives in this store in memory only: one fetch per feed, replaced by the next, gone with the tab. Nothing reaches
 * the database, no schema changes, and the AI never sees it (still no `aiSchema`).
 */

/** Articles one open feed shows. */
export const HEADLINE_ITEMS = 20;
/** Pictures are asked for the first this many articles only (each one is a request to the feed's host). */
export const PICTURED_ITEMS = 9;
/** Pictures fetched at once. */
const PICTURES_AT_ONCE = 3;

/** An article of the last fetch; `picture` is an object URL of its downloaded picture (CSP: `blob:` only). */
export interface Headline extends FeedItem {
  picture?: string;
}

export interface Fetched {
  status: 'ok';
  /** Epoch ms of the fetch. */
  fetchedAt: number;
  /** The feed's own name in the fetch (may differ from the stored one). */
  title: string;
  items: Headline[];
  /** Object URL of the feed's own picture (`<image>`, `itunes:image`, Atom `logo`). */
  picture?: string;
  /** Address of the feed's own picture: a refresh answered „not modified“ fetches it again if it is missing. */
  image?: string;
  /** What the enclosures say the feed brings, when most entries agree. */
  media?: 'audio' | 'video';
  /** The address read and the host's validators: the next „Aktualisieren“ asks „changed since?“. */
  url?: string;
  etag?: string;
  lastModified?: string;
}

export type ErrorReason = 'no-proxy' | 'network' | 'not-feed' | 'offline';

export type HeadlinesState =
  | { status: 'loading'; previous?: Fetched }
  | Fetched
  | { status: 'error'; reason: ErrorReason; previous?: Fetched };

type Fetcher = typeof fetchPublic;

interface Store {
  byFeed: Readonly<Record<string, HeadlinesState>>;
}

export const useHeadlines = create<Store>(() => ({ byFeed: {} }));

/** The last successful fetch of a feed, also while a new one runs or after it failed. */
export function lastFetch(state: HeadlinesState | undefined): Fetched | undefined {
  if (!state) return undefined;
  return state.status === 'ok' ? state : state.previous;
}

/** The picture of a feed from its last fetch, for its tile (memory only). */
export const useFeedPicture = (feedId: string): string | undefined =>
  useHeadlines((s) => lastFetch(s.byFeed[feedId])?.picture);

/** The newest fetch per feed: an older one that still loads pictures is stale once a newer one starts. */
const newest = new Map<string, symbol>();
/** Feeds whose text is being read: a second click meanwhile does nothing. */
const reading = new Set<string>();
/** The requests of a feed's newest fetch: a newer fetch or a removed feed ends them. */
const controllers = new Map<string, AbortController>();

function revoke(fetched: Fetched | undefined): void {
  if (!fetched || typeof URL.revokeObjectURL !== 'function') return;
  if (fetched.picture) URL.revokeObjectURL(fetched.picture);
  for (const item of fetched.items) if (item.picture) URL.revokeObjectURL(item.picture);
}

function put(feedId: string, next: HeadlinesState | undefined): void {
  useHeadlines.setState((s) => {
    const byFeed = { ...s.byFeed };
    if (next) byFeed[feedId] = next;
    else delete byFeed[feedId];
    return { byFeed };
  });
}

/** What most of the entries carry: episodes to listen to or videos; `undefined` for written articles. */
export function mediaOf(items: readonly FeedItem[]): 'audio' | 'video' | undefined {
  if (items.length === 0) return undefined;
  const count = (m: 'audio' | 'video') => items.filter((i) => i.media === m).length;
  const audio = count('audio');
  const video = count('video');
  if (Math.max(audio, video) * 2 < items.length) return undefined;
  return video > audio ? 'video' : 'audio';
}

async function loadPicture(
  url: string,
  fetcher: Fetcher,
  signal: AbortSignal,
): Promise<string | undefined> {
  if (typeof URL.createObjectURL !== 'function') return undefined;
  try {
    const res = await fetcher(https(url), { signal }, undefined, 'image');
    if (!res.ok) return undefined;
    const blob = await res.blob();
    // Ended meanwhile: no object URL that nobody would revoke.
    if (signal.aborted) return undefined;
    return /^image\//.test(blob.type) ? URL.createObjectURL(blob) : undefined;
  } catch {
    return undefined; // no picture is fine: the card shows its text
  }
}

/**
 * Reads one subscribed feed now – only ever called from a click (open, „Aktualisieren“). The articles show as soon
 * as the feed is read; with `pictures` the feed's picture and those of the first articles follow one by one, each
 * fetched through the same public path (`fetchPublic` kind `image`). Under „Bilder: Aufgeräumt“ (`pictures:
 * false`) no picture is asked for at all.
 */
export async function fetchHeadlines(
  feedId: string,
  url: string,
  { pictures }: { pictures: boolean },
  fetcher: Fetcher = fetchPublic,
): Promise<void> {
  if (reading.has(feedId)) return;
  reading.add(feedId);
  const token = Symbol(feedId);
  newest.set(feedId, token);
  const current = () => newest.get(feedId) === token;
  controllers.get(feedId)?.abort();
  const controller = new AbortController();
  controllers.set(feedId, controller);
  const { signal } = controller;
  const previous = lastFetch(useHeadlines.getState().byFeed[feedId]);
  put(feedId, { status: 'loading', previous });
  const address = https(url);
  // „Changed since the last fetch?“ – only with articles to keep showing when the host says no.
  const headers: Record<string, string> = {};
  if (previous?.url === address) {
    if (previous.etag) headers['if-none-match'] = previous.etag;
    if (previous.lastModified) headers['if-modified-since'] = previous.lastModified;
  }
  try {
    const read = await readFeed(address, fetcher, HEADLINE_ITEMS, { headers, signal }).finally(() =>
      reading.delete(feedId),
    );
    if (!current()) return;
    if (read === 'not-feed') {
      put(feedId, { status: 'error', reason: 'not-feed', previous });
      return;
    }
    if (read === 'not-modified') {
      // Nothing new: the same articles and pictures, fetched now. Pictures an ended fetch left out follow.
      if (!previous) return;
      put(feedId, { ...previous, fetchedAt: now() });
      if (pictures) await loadPictures(previous);
      return;
    }
    const fetched: Fetched = {
      status: 'ok',
      fetchedAt: now(),
      title: read.title,
      items: read.items,
      media: mediaOf(read.items),
      url: address,
      ...(read.image ? { image: read.image } : {}),
      ...(read.etag ? { etag: read.etag } : {}),
      ...(read.lastModified ? { lastModified: read.lastModified } : {}),
    };
    revoke(previous);
    put(feedId, fetched);
    if (pictures) await loadPictures(fetched);
  } catch (e) {
    if (!current()) return;
    // Offline is said as such: nothing is wrong with the feed.
    const reason: ErrorReason =
      e instanceof PublicFetchError && e.code === 'no-proxy'
        ? 'no-proxy'
        : typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'offline'
          : 'network';
    put(feedId, { status: 'error', reason, previous });
  } finally {
    if (controllers.get(feedId) === controller) controllers.delete(feedId);
  }

  /** Pictures after the text: the feed's own first, then the articles' in order, a few at a time; only missing ones. */
  async function loadPictures(shown: Fetched): Promise<void> {
    const jobs: { guid?: string; url: string }[] = [
      ...(shown.image && !shown.picture ? [{ url: shown.image }] : []),
      ...shown.items
        .slice(0, PICTURED_ITEMS)
        .flatMap((i) => (i.image && !i.picture ? [{ guid: i.guid, url: i.image }] : [])),
    ];
    const queue = [...jobs];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const picture = await loadPicture(job.url, fetcher, signal);
        if (!picture) continue;
        const state = useHeadlines.getState().byFeed[feedId];
        if (!current() || state?.status !== 'ok') {
          URL.revokeObjectURL(picture);
          return;
        }
        const target = job.guid;
        put(
          feedId,
          target === undefined
            ? { ...state, picture }
            : {
                ...state,
                items: state.items.map((i) => (i.guid === target ? { ...i, picture } : i)),
              },
        );
      }
    };
    await Promise.all(Array.from({ length: PICTURES_AT_ONCE }, worker));
  }
}

/** A removed feed takes its last fetch with it. */
export function forgetHeadlines(feedId: string): void {
  controllers.get(feedId)?.abort();
  controllers.delete(feedId);
  newest.delete(feedId);
  reading.delete(feedId);
  revoke(lastFetch(useHeadlines.getState().byFeed[feedId]));
  put(feedId, undefined);
}
