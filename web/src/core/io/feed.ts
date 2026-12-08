/**
 * RSS 2.0, RSS 1.0 (RDF) and Atom feeds as plain, safe data: every text is reduced to plain text (no
 * markup survives), only http(s) links are kept, sizes are capped. Pure; uses `DOMParser`.
 */

export interface FeedItem {
  /** Stable id of the entry inside the feed. */
  guid: string;
  title: string;
  /** Plain-text teaser, ≤ 300 characters. */
  teaser: string;
  /** http(s) link to the full article. */
  url?: string;
  /** Epoch ms; never in the future. */
  publishedAt: number;
  /**
   * http(s) address of the entry's own picture (Media RSS, an image enclosure, `itunes:image`, else the first
   * real `<img>` of its text). Only an address: nothing here loads it.
   */
  image?: string;
  /** What the entry's enclosure carries, when it says so (`audio/*`, `video/*`). */
  media?: 'audio' | 'video';
}

export interface ParsedFeed {
  title: string;
  items: FeedItem[];
  /** http(s) address of the feed's own picture (RSS `<image>`, `itunes:image`, Atom `logo`/`icon`). */
  image?: string;
}

export class FeedFormatError extends Error {
  constructor() {
    super('not-a-feed');
  }
}

export const MAX_ITEMS = 200;
const TEASER_LENGTH = 300;
const TITLE_LENGTH = 200;

/** Markup → text without ever executing or loading anything (inert document, no scripts run). */
export function plainText(html: string, limit: number): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // The text of these elements is code or hidden content, not something to show.
  doc
    .querySelectorAll('script, style, noscript, template, iframe, object')
    .forEach((e) => e.remove());
  const text = doc.body.textContent.replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit * 0.6 ? cut.slice(0, space) : cut).trimEnd()} …`;
}

export function safeHttpUrl(value: string | null | undefined, base?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim(), base);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (url.username || url.password) return undefined;
    return url.toString().length <= 2048 ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

const kids = (el: Element, name: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === name);
/** Children of one namespace (Media RSS, iTunes, content) – `itunes:image` is not the RSS `<image>`. */
const nsKids = (el: Element, ns: string, name: string): Element[] =>
  Array.from(el.children).filter((c) => c.localName === name && c.namespaceURI === ns);

const MEDIA_NS = 'http://search.yahoo.com/mrss/';
const ITUNES_NS = 'http://www.itunes.com/dtds/podcast-1.0.dtd';
const CONTENT_NS = 'http://purl.org/rss/1.0/modules/content/';

const first = (el: Element, name: string): Element | undefined => kids(el, name)[0];
const textOf = (el: Element | undefined): string => el?.textContent?.trim() ?? '';

function when(value: string, now: number): number {
  const t = Date.parse(value);
  return Number.isFinite(t) ? Math.min(t, now) : now;
}

/** Cheap 32-bit hash for entries without any id. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

interface RawItem {
  guid: string;
  title: string;
  summary: string;
  link?: string;
  date: string;
  image?: string;
  media?: 'audio' | 'video';
}

const mediaOf = (type: string | null): 'audio' | 'video' | undefined => {
  const kind = (type ?? '').trim().toLowerCase().split('/')[0];
  return kind === 'audio' || kind === 'video' ? kind : undefined;
};
const isImageType = (type: string | null) => /^image\//i.test((type ?? '').trim());

/** The value of one attribute inside a single tag's text (`<img src="…" width=1>`), quotes optional. */
function attrOf(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? '').trim() : undefined;
}

/**
 * The address of the first `<img>` of an entry's markup that looks like a picture, not a counting pixel (a stated
 * width or height under 40). Only the address is read from the tag's text – the markup is never parsed into a
 * document or rendered, and the address still has to pass `safeHttpUrl`.
 */
function firstImageIn(html: string): string | undefined {
  for (const [tag] of Array.from(html.matchAll(/<img\b[^>]*>/gi)).slice(0, 5)) {
    const small = ['width', 'height'].some((a) => {
      const n = Number.parseInt(attrOf(tag, a) ?? '', 10);
      return Number.isFinite(n) && n < 40;
    });
    const src = (attrOf(tag, 'src') ?? '').replace(/&amp;/gi, '&');
    // A `data:` or other non-web address could never be fetched: try the next picture.
    const otherScheme = /^[a-z][a-z0-9+.-]*:/i.test(src) && !/^https?:/i.test(src);
    if (!small && src && !otherScheme) return src;
  }
  return undefined;
}

/**
 * Picture and media kind of one RSS item or Atom entry: Media RSS (`media:thumbnail`, `media:content`, also inside
 * `media:group`), enclosures (RSS `<enclosure>`, Atom `link rel="enclosure"`), `itunes:image`, else the first
 * picture of its markup.
 */
function mediaOfEntry(el: Element, markup: string): { image?: string; media?: 'audio' | 'video' } {
  const scopes = [el, ...nsKids(el, MEDIA_NS, 'group')];
  let image: string | undefined;
  let media: 'audio' | 'video' | undefined;
  for (const scope of scopes) {
    for (const thumb of nsKids(scope, MEDIA_NS, 'thumbnail'))
      image ??= thumb.getAttribute('url') ?? undefined;
    for (const content of nsKids(scope, MEDIA_NS, 'content')) {
      const type = content.getAttribute('type');
      const medium = (content.getAttribute('medium') ?? '').toLowerCase();
      // Without type and medium, a picture's file name says it (`<media:content url="….jpg" width="140">`).
      const pictureFile =
        !type &&
        !medium &&
        /\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(content.getAttribute('url') ?? '');
      if (medium === 'image' || isImageType(type) || pictureFile)
        image ??= content.getAttribute('url') ?? undefined;
      else
        media ??= mediaOf(type) ?? (medium === 'audio' || medium === 'video' ? medium : undefined);
    }
  }
  const enclosures = [
    ...kids(el, 'enclosure').map((e) => ({
      type: e.getAttribute('type'),
      url: e.getAttribute('url'),
    })),
    ...kids(el, 'link')
      .filter((l) => l.getAttribute('rel') === 'enclosure')
      .map((l) => ({ type: l.getAttribute('type'), url: l.getAttribute('href') })),
  ];
  for (const enc of enclosures) {
    if (isImageType(enc.type)) image ??= enc.url ?? undefined;
    else media ??= mediaOf(enc.type);
  }
  image ??= nsKids(el, ITUNES_NS, 'image')[0]?.getAttribute('href') ?? undefined;
  image ??= firstImageIn(markup);
  return { image, media };
}

function finish(
  title: string,
  raw: RawItem[],
  now: number,
  base?: string,
  feedImage?: string,
): ParsedFeed {
  const seen = new Set<string>();
  const items: FeedItem[] = [];
  for (const r of raw) {
    const itemTitle = plainText(r.title, TITLE_LENGTH);
    if (!itemTitle) continue;
    const url = safeHttpUrl(r.link, base);
    const publishedAt = when(r.date, now);
    const guid = (r.guid || url || `${hash(itemTitle)}-${publishedAt}`).slice(0, 512);
    if (seen.has(guid)) continue;
    seen.add(guid);
    const image = safeHttpUrl(r.image, url ?? base);
    items.push({
      guid,
      title: itemTitle,
      teaser: plainText(r.summary, TEASER_LENGTH),
      url,
      publishedAt,
      ...(image ? { image } : {}),
      ...(r.media ? { media: r.media } : {}),
    });
    if (items.length >= MAX_ITEMS) break;
  }
  const image = safeHttpUrl(feedImage, base);
  return { title: plainText(title, TITLE_LENGTH), items, ...(image ? { image } : {}) };
}

export function parseFeed(xml: string, now: number, feedUrl?: string): ParsedFeed {
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, ''), 'application/xml');
  const root = doc.documentElement;
  if (!root || doc.getElementsByTagName('parsererror').length > 0) throw new FeedFormatError();

  if (root.localName === 'rss') {
    const channel = first(root, 'channel');
    if (!channel) throw new FeedFormatError();
    const rssImage = kids(channel, 'image').find((i) => !i.namespaceURI);
    return finish(
      textOf(first(channel, 'title')),
      kids(channel, 'item').map((item) => {
        const summary = textOf(first(item, 'description'));
        const encoded = textOf(nsKids(item, CONTENT_NS, 'encoded')[0]);
        return {
          guid: textOf(first(item, 'guid')),
          title: textOf(first(item, 'title')),
          summary,
          link: textOf(first(item, 'link')),
          date: textOf(first(item, 'pubDate')) || textOf(first(item, 'date')),
          ...mediaOfEntry(item, `${summary} ${encoded}`),
        };
      }),
      now,
      feedUrl,
      textOf(rssImage && first(rssImage, 'url')) ||
        (nsKids(channel, ITUNES_NS, 'image')[0]?.getAttribute('href') ?? undefined),
    );
  }

  if (root.localName === 'RDF') {
    const channel = first(root, 'channel');
    return finish(
      textOf(channel && first(channel, 'title')),
      kids(root, 'item').map((item) => ({
        guid:
          item.getAttribute('rdf:about') ??
          item.getAttributeNS('http://www.w3.org/1999/02/22-rdf-syntax-ns#', 'about') ??
          '',
        title: textOf(first(item, 'title')),
        summary: textOf(first(item, 'description')),
        link: textOf(first(item, 'link')),
        date: textOf(first(item, 'date')),
      })),
      now,
      feedUrl,
    );
  }

  if (root.localName === 'feed') {
    return finish(
      textOf(first(root, 'title')),
      kids(root, 'entry').map((entry) => {
        const links = kids(entry, 'link');
        const alternate = links.find(
          (l) => !l.getAttribute('rel') || l.getAttribute('rel') === 'alternate',
        );
        const content = textOf(first(entry, 'content'));
        const summary = textOf(first(entry, 'summary')) || content;
        return {
          guid: textOf(first(entry, 'id')),
          title: textOf(first(entry, 'title')),
          summary,
          link: alternate?.getAttribute('href') ?? '',
          date: textOf(first(entry, 'published')) || textOf(first(entry, 'updated')),
          ...mediaOfEntry(entry, `${summary} ${content}`),
        };
      }),
      now,
      feedUrl,
      textOf(first(root, 'logo')) || textOf(first(root, 'icon')),
    );
  }
  throw new FeedFormatError();
}
