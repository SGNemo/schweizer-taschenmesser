// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import type { BrowserEvent } from '@/core/platform/browser';
import { createWebPlatform } from '@/core/platform/web';
import { useUiStore } from '@/stores/ui';
import { setNow } from '@/core/time/now';
import { HISTORY_TOMBSTONE_TTL_MS, newestVisits, tidyHistory } from '../lib/history';
import { historyRepo } from '../repo';
import { flushTabEvents, MAX_HOSTS, useBrowserTabs } from '../tabsStore';
import { tBrowser } from '@/strings.browser';

// B1, B3 (launch review 2026-11): a page requesting from ever new hosts must not grow the tab's
// host list without end, and a tab whose request filter could not be installed says so.
async function openTab(): Promise<{ id: number; send: (e: BrowserEvent) => void }> {
  let send: (e: BrowserEvent) => void = () => undefined;
  const web = createWebPlatform();
  setPlatform({
    ...web,
    browser: {
      ...web.browser,
      supported: true,
      open: (_o, onEvent) => {
        send = onEvent;
        return Promise.resolve();
      },
      close: () => Promise.resolve(),
    },
  });
  const id = useBrowserTabs.getState().newTab();
  await useBrowserTabs.getState().go(id, 'https://page.example/');
  return { id, send: (e) => send(e) };
}

describe('browser tab events', () => {
  beforeEach(() => useBrowserTabs.setState({ tabs: [], activeId: null }));
  afterEach(() => setPlatform(undefined));

  it('lists third-party hosts up to a bound', async () => {
    const { id, send } = await openTab();
    for (let i = 0; i < MAX_HOSTS + 50; i++)
      send({ event: 'seen', tab: id, host: `h${i}.example` });
    // `seen`/`blocked` are applied once per animation frame
    flushTabEvents();
    expect(useBrowserTabs.getState().tabs[0]!.hosts).toHaveLength(MAX_HOSTS);
  });

  it('says when the ad blocker is not running in a tab', async () => {
    const { id, send } = await openTab();
    const seen: string[] = [];
    const stop = useUiStore.subscribe((s) => {
      const text = JSON.stringify(s);
      if (text.includes(tBrowser.unfiltered)) seen.push(text);
    });
    send({ event: 'unfiltered', tab: id });
    stop();
    expect(seen.length).toBeGreaterThan(0);
  });

  it('writes a title to the row of the address it arrived with, not the page before', async () => {
    const { id, send } = await openTab();
    send({ event: 'url', tab: id, url: 'https://a.example/' });
    send({ event: 'url', tab: id, url: 'https://b.example/' });
    send({ event: 'title', tab: id, title: 'Seite B' });
    await vi.waitFor(async () => expect(await newestVisits(10)).toHaveLength(2));
    await vi.waitFor(async () => {
      const rows = await newestVisits(10);
      expect(rows.map((r) => [r.url, r.title])).toEqual(
        expect.arrayContaining([
          ['https://b.example/', 'Seite B'],
          ['https://a.example/', ''],
        ]),
      );
    });
  });

  it('tidies cleared history rows only after the undo window', async () => {
    const t0 = 1_700_000_000_000;
    setNow(() => t0);
    try {
      const rows = await historyRepo.createMany(
        ['https://x.example/', 'https://y.example/'].map((url) => ({ data: { title: '', url } })),
      );
      await historyRepo.removeMany(rows.map((r) => r.id));
      expect(await tidyHistory()).toBe(0);
      setNow(() => t0 + HISTORY_TOMBSTONE_TTL_MS + 1);
      expect(await tidyHistory()).toBeGreaterThanOrEqual(2);
      expect(await historyRepo.table.bulkGet(rows.map((r) => r.id))).toEqual([
        undefined,
        undefined,
      ]);
    } finally {
      setNow();
    }
  });

  it('keeps a download offer per tab and forgets it with the tab', async () => {
    const { id, send } = await openTab();
    const other = useBrowserTabs.getState().newTab();
    await useBrowserTabs.getState().go(other, 'https://other.example/');
    useBrowserTabs.setState({ offers: {} });
    // `id` is in the background now: its offer waits for it instead of being lost
    send({ event: 'download', tab: id, url: 'https://x.example/a.zip' });
    send({ event: 'download', tab: other, url: 'https://x.example/b.zip' });
    expect(useBrowserTabs.getState().offers).toEqual({
      [id]: 'https://x.example/a.zip',
      [other]: 'https://x.example/b.zip',
    });
    await useBrowserTabs.getState().closeTab(id);
    expect(useBrowserTabs.getState().offers).toEqual({ [other]: 'https://x.example/b.zip' });
  });
});
