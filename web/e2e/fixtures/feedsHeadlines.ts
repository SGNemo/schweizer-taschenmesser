import type { Page, Route } from '@playwright/test';

/**
 * Invented feeds for the headlines tests and the PR pictures (package `feat/feeds-headlines`): RSS with Media RSS
 * pictures and a podcast with audio enclosures, every host on `example.org`, answered by a mocked sync server's
 * `/v1/proxy` – nothing reaches the network.
 */

/** Fixed "now" of the tests: Tuesday 2026-12-08, 09:30 UTC. */
export const NOW = new Date('2026-12-08T09:30:00Z');

const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toUTCString();

const NEWS: { title: string; teaser: string; minutes: number; picture: boolean }[] = [
  {
    title: 'Neue Brücke über den Fluss: Musterstadt baut ab Frühjahr',
    teaser:
      'Der Stadtrat hat den Bau beschlossen. Die alte Brücke bleibt für Fußgänger offen, bis die neue fertig ist.',
    minutes: 12,
    picture: true,
  },
  {
    title: 'Wochenmarkt zieht für den Winter in die Markthalle',
    teaser: 'Ab Samstag stehen die Stände unter Dach.',
    minutes: 95,
    picture: true,
  },
  {
    title: 'Bibliothek verlängert die Öffnungszeiten am Abend',
    teaser: 'Dienstags und donnerstags bis 21 Uhr.',
    minutes: 260,
    picture: false,
  },
  {
    title: 'Erster Schnee in den Bergen: Wanderwege teilweise gesperrt',
    teaser: 'Die Wege über 1500 Meter sind bis auf Weiteres zu.',
    minutes: 60 * 20,
    picture: true,
  },
  {
    title: 'Schwimmbad öffnet nach der Sanierung wieder',
    teaser: 'Neue Rutsche, längere Bahnen und ein Becken für Kinder.',
    minutes: 60 * 30,
    picture: true,
  },
  {
    title: 'Radweg am Kanal ist fertig',
    teaser: 'Vier Kilometer ohne Autos zwischen Altstadt und Hafen.',
    minutes: 60 * 50,
    picture: false,
  },
  {
    title: 'Stadtorchester sucht Bläserinnen und Bläser',
    teaser: 'Proben sind mittwochs im Gemeindehaus.',
    minutes: 60 * 75,
    picture: true,
  },
];

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The news feed of the seeded „Tagesbericht“ (`tagesbericht.example.org/feed.xml`). */
export const NEWS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
<title>Tagesbericht</title>
<link>https://tagesbericht.example.org/</link>
<image><url>https://tagesbericht.example.org/logo.png</url><title>Tagesbericht</title></image>
${NEWS.map(
  (n, i) => `<item>
<title>${escape(n.title)}</title>
<link>https://tagesbericht.example.org/artikel/${i + 1}</link>
<guid>tagesbericht-${i + 1}</guid>
<pubDate>${ago(n.minutes)}</pubDate>
<description>${escape(n.teaser)}</description>
${n.picture ? `<media:thumbnail url="https://tagesbericht.example.org/bild/${i + 1}.png"/>` : ''}
</item>`,
).join('\n')}
</channel>
</rss>`;

/** The podcast of the seeded „Der Werkstatt-Podcast“ (`werkstatt.example.org/podcast.rss`): audio enclosures. */
export const PODCAST_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
<channel>
<title>Der Werkstatt-Podcast</title>
<itunes:image href="https://werkstatt.example.org/cover.png"/>
${[
  ['Folge 42: Holz richtig trocknen', 30],
  ['Folge 41: Die erste eigene Werkbank', 60 * 24 * 7],
  ['Folge 40: Schärfen ohne Stress', 60 * 24 * 14],
]
  .map(
    ([title, minutes], i) => `<item>
<title>${title}</title>
<link>https://werkstatt.example.org/folge/${42 - i}</link>
<guid>werkstatt-${42 - i}</guid>
<pubDate>${ago(minutes as number)}</pubDate>
<enclosure url="https://werkstatt.example.org/folge-${42 - i}.mp3" type="audio/mpeg" length="1000"/>
<itunes:image href="https://werkstatt.example.org/folge-${42 - i}.png"/>
</item>`,
  )
  .join('\n')}
</channel>
</rss>`;

const FEEDS: Record<string, string> = {
  'https://tagesbericht.example.org/feed.xml': NEWS_XML,
  'https://werkstatt.example.org/podcast.rss': PODCAST_XML,
};

/** A 2 × 2 PNG, enough for the tests (the PR pictures pass their own). */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGNwaDgARAwQCgAoDgYBQzpj2gAAAABJRU5ErkJggg==',
  'base64',
);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, if-none-match, if-modified-since',
  'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
};

export const SYNC = 'https://sync.example.org';

/** Stores a self-hosted sync server in the app's secrets, so the browser build may fetch through its proxy. */
export async function mockSyncServer(
  page: Page,
  {
    picture = () => TINY_PNG,
    proxied = [],
  }: {
    /** The PNG for a picture address. */
    picture?: (url: string) => Buffer;
    /** Collects every address the app asked the proxy for. */
    proxied?: string[];
  } = {},
): Promise<void> {
  await page.evaluate(
    (url) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('_secrets', 'readwrite');
          tx.objectStore('_secrets').put({
            key: 'syncConfig',
            value: {
              kind: 'selfHosted',
              url,
              token: 'tok-feeds-0123456789', // gitleaks:allow (invented test value)
            },
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
    SYNC,
  );
  await page.route(`${SYNC}/**`, async (route: Route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(request.url());
    if (url.pathname !== '/v1/proxy')
      return route.fulfill({ status: 503, headers: CORS, body: '{}' });
    const target = url.searchParams.get('url') ?? '';
    proxied.push(target);
    if (url.searchParams.get('kind') === 'image')
      return route.fulfill({
        status: 200,
        headers: { ...CORS, 'content-type': 'image/png' },
        body: picture(target),
      });
    const xml = FEEDS[target];
    return xml
      ? route.fulfill({
          status: 200,
          headers: { ...CORS, 'content-type': 'application/rss+xml; charset=utf-8' },
          body: xml,
        })
      : route.fulfill({ status: 404, headers: CORS, body: '{"error":"not-found"}' });
  });
}
