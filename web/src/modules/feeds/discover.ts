import { FeedFormatError, parseFeed, type FeedItem } from '@/core/io/feed';
import { safeHttpUrl } from '@/core/net/safeUrl';
import { fetchPublic, PublicFetchError } from '@/core/net/fetchPublic';
import { now } from '@/core/time/now';

/** A feed a page names in its head. */
export interface FeedLink {
  url: string;
  title: string;
}

const FEED_TYPES = new Set([
  'application/rss+xml',
  'application/atom+xml',
  'application/rdf+xml',
  'application/xml',
  'text/xml',
]);

/** At most this many feeds of one page are offered (a news site lists one per section). */
export const MAX_LINKS = 12;
/** Articles the preview shows. */
export const PREVIEW_ITEMS = 5;

/**
 * The feeds a web page announces with `<link rel="alternate" type="application/rss+xml" href="…">`
 * (also Atom and RDF). The page is parsed in an inert document; only http(s) addresses survive,
 * relative ones are resolved against the page, doubles and comment feeds are dropped.
 */
export function discoverFeedLinks(html: string, pageUrl: string): FeedLink[] {
  const doc = new DOMParser().parseFromString(html.slice(0, 1024 * 1024), 'text/html');
  const base = safeHttpUrl(doc.querySelector('base[href]')?.getAttribute('href'), pageUrl);
  const out: FeedLink[] = [];
  const seen = new Set<string>();
  for (const el of Array.from(doc.querySelectorAll('link[rel][href]'))) {
    const rel = (el.getAttribute('rel') ?? '').toLowerCase().split(/\s+/);
    const type = (el.getAttribute('type') ?? '').toLowerCase().split(';')[0]!.trim();
    if (!rel.includes('alternate') || !FEED_TYPES.has(type)) continue;
    const url = safeHttpUrl(el.getAttribute('href'), base ?? pageUrl);
    if (!url || seen.has(url)) continue;
    const title = (el.getAttribute('title') ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    // WordPress and others list a comment feed next to the posts; nobody subscribes to that.
    if (/comment|kommentar/i.test(`${title} ${new URL(url).pathname}`) && out.length > 0) continue;
    seen.add(url);
    out.push({ url, title });
    if (out.length >= MAX_LINKS) break;
  }
  return out;
}

export interface FeedPreview {
  /** The feed address that was read (may differ from what was typed). */
  url: string;
  title: string;
  items: FeedItem[];
  /** Address of the feed's own picture, when it names one (not loaded here). */
  image?: string;
  /** The host's validators of this answer, for the next conditional request (memory only). */
  etag?: string;
  lastModified?: string;
}

export type LookUpResult =
  | { kind: 'feed'; feed: FeedPreview }
  | { kind: 'choices'; links: FeedLink[] }
  | { kind: 'none' }
  | { kind: 'error'; reason: 'no-proxy' | 'network' };

type Fetcher = typeof fetchPublic;

/**
 * The answers that say "this is not that kind of document" (wrong type, too large, not there). Every
 * other failure – the proxy's 502/504 for a host that is down, 401/429 from the own server – is a
 * network problem and is said as one.
 */
const NOT_THIS_KIND = new Set([404, 410, 413, 415]);

class Unreachable extends Error {}

/** `http:` addresses are read as `https:` (the native path and the proxy only fetch https). */
export const https = (url: string): string => url.replace(/^http:\/\//i, 'https://');

/** One feed, read on a click: its newest `limit` entries, or `'not-feed'`; a host that does not answer throws. */
const validators = (res: Response): { etag?: string; lastModified?: string } => {
  const etag = res.headers.get('etag');
  const lastModified = res.headers.get('last-modified');
  return { ...(etag ? { etag } : {}), ...(lastModified ? { lastModified } : {}) };
};

export async function readFeed(
  url: string,
  fetcher: Fetcher = fetchPublic,
  limit = PREVIEW_ITEMS,
  init?: RequestInit,
): Promise<FeedPreview | 'not-feed' | 'not-modified'> {
  const res = await fetcher(url, init, undefined, 'feed');
  // Only a conditional request (`init` with the last answer's validators) can get this.
  if (res.status === 304) return 'not-modified';
  if (!res.ok) {
    if (NOT_THIS_KIND.has(res.status)) return 'not-feed';
    throw new Unreachable();
  }
  try {
    const parsed = parseFeed(await res.text(), now(), url);
    return {
      url,
      title: parsed.title,
      items: [...parsed.items].sort((a, b) => b.publishedAt - a.publishedAt).slice(0, limit),
      ...(parsed.image ? { image: parsed.image } : {}),
      ...validators(res),
    };
  } catch (e) {
    if (e instanceof FeedFormatError) return 'not-feed';
    throw e;
  }
}

/**
 * What is behind an address, on one click: a feed (with its latest articles), the feeds a website
 * names, or nothing. At most three requests: the address as a feed, the address as a page, and the
 * one feed the page names. Nothing is stored here.
 */
export async function lookUp(typed: string, fetcher: Fetcher = fetchPublic): Promise<LookUpResult> {
  const url = https(typed);
  try {
    const direct = await readFeed(url, fetcher);
    if (typeof direct === 'object') return { kind: 'feed', feed: direct };
    const page = await fetcher(url, undefined, undefined, 'page');
    if (!page.ok) {
      if (NOT_THIS_KIND.has(page.status)) return { kind: 'none' };
      throw new Unreachable();
    }
    // Relative links resolve against the typed address; a redirect to another path can miss them.
    const links = discoverFeedLinks(await page.text(), url).map((l) => ({
      ...l,
      url: https(l.url),
    }));
    if (links.length === 0) return { kind: 'none' };
    if (links.length > 1) return { kind: 'choices', links };
    const only = await readFeed(links[0]!.url, fetcher);
    return typeof only === 'object' ? { kind: 'feed', feed: only } : { kind: 'none' };
  } catch (e) {
    return {
      kind: 'error',
      reason: e instanceof PublicFetchError && e.code === 'no-proxy' ? 'no-proxy' : 'network',
    };
  }
}
