// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicFetchError } from '@/core/net/fetchPublic';
import type { FeedItem } from '@/core/io/feed';
import {
  fetchHeadlines,
  forgetHeadlines,
  HEADLINE_ITEMS,
  mediaOf,
  PICTURED_ITEMS,
  useHeadlines,
} from '../headlines';

const FEED_URL = 'https://feed.example.org/rss.xml';

/** `n` articles, newest first, each with a picture and an audio enclosure. */
function rss(n: number, { audio = false }: { audio?: boolean } = {}): string {
  const items = Array.from({ length: n }, (_, i) => {
    const day = String(28 - (i % 28)).padStart(2, '0');
    return `<item><title>Artikel ${i}</title><link>https://example.org/a${i}</link><guid>g${i}</guid>
<pubDate>Mon, ${day} Sep 2026 10:00:00 GMT</pubDate>
<media:thumbnail url="https://img.example.org/${i}.jpg"/>${
      audio ? '<enclosure type="audio/mpeg" url="https://example.org/f.mp3"/>' : ''
    }</item>`;
  }).join('');
  return `<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Beispiel</title>
<image><url>https://img.example.org/feed.png</url></image>${items}</channel></rss>`;
}

type Call = { url: string; kind: string };

function fetcherFor(body: string) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string, _i?: unknown, _t?: unknown, kind?: string) => {
    calls.push({ url, kind: kind ?? '' });
    if (kind === 'feed') return new Response(body);
    return new Response('x', { headers: { 'content-type': 'image/png' } });
  });
  return { fn: fn as never, calls, spy: fn };
}

const state = () => useHeadlines.getState().byFeed['f1'];

describe('fetchHeadlines', () => {
  beforeEach(() => {
    useHeadlines.setState({ byFeed: {} });
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:test/${n++}`);
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    forgetHeadlines('f1');
  });

  it('keeps at most HEADLINE_ITEMS articles and refines the media kind', async () => {
    const { fn } = fetcherFor(rss(HEADLINE_ITEMS + 5, { audio: true }));
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, fn);
    const s = state();
    expect(s?.status).toBe('ok');
    if (s?.status !== 'ok') return;
    expect(s.items).toHaveLength(HEADLINE_ITEMS);
    expect(s.title).toBe('Beispiel');
    expect(s.media).toBe('audio');
  });

  it('mediaOf needs most entries to agree', () => {
    const item = (media?: 'audio' | 'video') => ({ media }) as FeedItem;
    expect(mediaOf([])).toBeUndefined();
    expect(mediaOf([item('audio'), item(), item()])).toBeUndefined();
    expect(mediaOf([item('video'), item('video'), item('audio')])).toBe('video');
  });

  it('asks for no picture at all with pictures: false', async () => {
    const { fn, spy, calls } = fetcherFor(rss(5));
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, fn);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(calls[0]!.kind).toBe('feed');
  });

  it('asks for the feed picture and the first PICTURED_ITEMS article pictures only', async () => {
    const { fn, calls } = fetcherFor(rss(HEADLINE_ITEMS));
    await fetchHeadlines('f1', FEED_URL, { pictures: true }, fn);
    const images = calls.filter((c) => c.kind === 'image').map((c) => c.url);
    expect(calls[0]!.kind).toBe('feed');
    expect(images).toHaveLength(1 + PICTURED_ITEMS);
    expect(images).toContain('https://img.example.org/feed.png');
    for (let i = 0; i < PICTURED_ITEMS; i++)
      expect(images).toContain(`https://img.example.org/${i}.jpg`);
    const s = state();
    if (s?.status !== 'ok') throw new Error('not ok');
    expect(s.picture).toMatch(/^blob:/);
    expect(s.items.filter((i) => i.picture)).toHaveLength(PICTURED_ITEMS);
  });

  it('says no-proxy and keeps the previous fetch', async () => {
    const ok = fetcherFor(rss(3));
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, ok.fn);
    const previous = state();
    const failing = vi.fn(async () => {
      throw new PublicFetchError('no-proxy');
    });
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, failing as never);
    const s = state();
    expect(s).toMatchObject({ status: 'error', reason: 'no-proxy' });
    expect(s?.status === 'error' ? s.previous : undefined).toBe(previous);
  });

  it('says not-feed for a 404', async () => {
    const fn = vi.fn(async () => new Response('', { status: 404 }));
    await fetchHeadlines('f1', FEED_URL, { pictures: true }, fn as never);
    expect(state()).toMatchObject({ status: 'error', reason: 'not-feed' });
  });

  it('does nothing on a second call while the text is read', async () => {
    let release: (r: Response) => void = () => undefined;
    const fn = vi.fn(() => new Promise<Response>((r) => (release = r)));
    const first = fetchHeadlines('f1', FEED_URL, { pictures: false }, fn as never);
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, fn as never);
    expect(fn).toHaveBeenCalledTimes(1);
    release(new Response(rss(2)));
    await first;
    expect(state()?.status).toBe('ok');
  });

  it('forgetHeadlines removes the state and frees the pictures', async () => {
    const { fn } = fetcherFor(rss(3));
    await fetchHeadlines('f1', FEED_URL, { pictures: true }, fn);
    forgetHeadlines('f1');
    expect(state()).toBeUndefined();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('asks „changed since?“ with the last validators and keeps the articles on a 304', async () => {
    const seen: Headers[] = [];
    let unchanged = false;
    const fn = vi.fn(async (_url: string, init?: RequestInit, _t?: unknown, kind?: string) => {
      if (kind !== 'feed') return new Response('x', { headers: { 'content-type': 'image/png' } });
      seen.push(new Headers(init?.headers));
      return unchanged
        ? new Response(null, { status: 304 })
        : new Response(rss(3), { headers: { etag: '"v1"', 'last-modified': 'Mon, 28 Sep 2026' } });
    });
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, fn as never);
    expect(seen[0]!.get('if-none-match')).toBeNull(); // nothing to keep yet: a plain request
    unchanged = true;
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, fn as never);
    expect(seen[1]!.get('if-none-match')).toBe('"v1"');
    expect(seen[1]!.get('if-modified-since')).toBe('Mon, 28 Sep 2026');
    const s = state();
    expect(s?.status).toBe('ok');
    if (s?.status === 'ok') expect(s.items).toHaveLength(3);
  });

  it('says offline when the device has no network', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const fn = vi.fn(async () => {
      throw new PublicFetchError('network', 'failed to fetch');
    });
    await fetchHeadlines('f1', FEED_URL, { pictures: false }, fn as never);
    expect(state()).toMatchObject({ status: 'error', reason: 'offline' });
    online.mockRestore();
  });

  it('ends the picture requests of a fetch once the feed is removed', async () => {
    const signals: AbortSignal[] = [];
    const fn = vi.fn(async (_url: string, init?: RequestInit, _t?: unknown, kind?: string) => {
      if (kind === 'feed') return new Response(rss(3));
      signals.push(init!.signal!);
      return new Promise<Response>(() => undefined); // a picture that never arrives
    });
    void fetchHeadlines('f1', FEED_URL, { pictures: true }, fn as never);
    await vi.waitFor(() => expect(signals.length).toBeGreaterThan(0));
    forgetHeadlines('f1');
    expect(signals.every((sig) => sig.aborted)).toBe(true);
  });

  it('a refresh answered „not modified“ fetches the pictures an ended fetch left out', async () => {
    let round = 1;
    const pictures: string[] = [];
    const fn = vi.fn(async (url: string, _i?: RequestInit, _t?: unknown, kind?: string) => {
      if (kind === 'feed')
        return round === 1
          ? new Response(rss(2), { headers: { etag: '"v1"' } })
          : new Response(null, { status: 304 });
      if (round === 1) return new Promise<Response>(() => undefined); // still loading when the refresh comes
      pictures.push(url);
      return new Response('x', { headers: { 'content-type': 'image/png' } });
    });
    void fetchHeadlines('f1', FEED_URL, { pictures: true }, fn as never);
    await vi.waitFor(() => expect(state()?.status).toBe('ok'));
    round = 2;
    await fetchHeadlines('f1', FEED_URL, { pictures: true }, fn as never);
    expect(pictures).toHaveLength(3); // the feed's own picture and both articles'
    const s = state();
    expect(s?.status).toBe('ok');
    if (s?.status !== 'ok') return;
    expect(s.picture).toBeDefined();
    expect(s.items.every((i) => i.picture)).toBe(true);
  });
});
