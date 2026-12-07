// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import type { Table } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import type { BrowserEvent } from '@/core/platform/browser';
import { createWebPlatform } from '@/core/platform/web';
import { setSettings } from '@/core/settings/settings';
import { historyRepo } from '../repo';

/** Empties the history table between cases (the repo hands out a read-only view; tests may clear it). */
const clearHistoryTable = () => (historyRepo.table as unknown as Table).clear();
import { flushTabEvents, MAX_HOSTS, useBrowserTabs } from '../tabsStore';

// Performance fixes of the tab store: history writes of one tab run in order (a title never lands on
// another page's row), `blocked`/`seen` floods reach the store in one update, equal bounds notify nobody.

type Send = (e: BrowserEvent) => void;

/** A fake native browser; every opened tab reports through its own `send`. */
function fakeBrowser() {
  const senders = new Map<number, Send>();
  const web = createWebPlatform();
  setPlatform({
    ...web,
    browser: {
      ...web.browser,
      supported: true,
      open: (o, onEvent) => {
        senders.set(o.tab, onEvent);
        return Promise.resolve();
      },
      close: () => Promise.resolve(),
    },
  });
  return senders;
}

async function openTab(senders: Map<number, Send>, isPrivate = false) {
  const id = useBrowserTabs.getState().newTab(isPrivate);
  await useBrowserTabs.getState().go(id, 'https://page.example/');
  return { id, send: senders.get(id)! };
}

const url = (tab: number, u: string): BrowserEvent => ({ event: 'url', tab, url: u });
const title = (tab: number, text: string): BrowserEvent => ({ event: 'title', tab, title: text });

const rowsByUrl = async () =>
  Object.fromEntries((await historyRepo.table.toArray()).map((r) => [r.url, r.title]));

/** The queue has no public flush: give the (fake-indexeddb) writes time to finish. */
const settle = () => new Promise<void>((r) => setTimeout(r, 60));

function countNotifications() {
  let n = 0;
  const stop = useBrowserTabs.subscribe(() => void n++);
  return { stop, count: () => n };
}

describe('tab store: history writes in order', () => {
  let senders: Map<number, Send>;
  beforeEach(async () => {
    await clearHistoryTable();
    await setSettings('module.browser', { history: true });
    useBrowserTabs.setState({ tabs: [], activeId: null });
    senders = fakeBrowser();
  });
  afterEach(() => setPlatform(undefined));

  it('address A, address B, title of B: each row keeps its own title', async () => {
    const { id, send } = await openTab(senders);
    send(url(id, 'https://a.example.org/'));
    send(url(id, 'https://b.example.org/'));
    send(title(id, 'Page B'));
    await vi.waitFor(async () =>
      expect(await rowsByUrl()).toEqual({
        'https://a.example.org/': '',
        'https://b.example.org/': 'Page B',
      }),
    );
  });

  it('title right after its address, then the next page: titles stay on their own pages', async () => {
    const { id, send } = await openTab(senders);
    send(url(id, 'https://a.example.org/'));
    send(title(id, 'Page A'));
    send(url(id, 'https://b.example.org/'));
    send(title(id, 'Page B'));
    await vi.waitFor(async () =>
      expect(await rowsByUrl()).toEqual({
        'https://a.example.org/': 'Page A',
        'https://b.example.org/': 'Page B',
      }),
    );
  });

  it('interleaved events of two tabs never mix titles', async () => {
    const one = await openTab(senders);
    const two = await openTab(senders);
    one.send(url(one.id, 'https://one.example.org/'));
    two.send(url(two.id, 'https://two.example.org/'));
    two.send(title(two.id, 'Two'));
    one.send(title(one.id, 'One'));
    one.send(url(one.id, 'https://one.example.org/next'));
    two.send(url(two.id, 'https://two.example.org/next'));
    one.send(title(one.id, 'One next'));
    two.send(title(two.id, 'Two next'));
    await vi.waitFor(async () =>
      expect(await rowsByUrl()).toEqual({
        'https://one.example.org/': 'One',
        'https://two.example.org/': 'Two',
        'https://one.example.org/next': 'One next',
        'https://two.example.org/next': 'Two next',
      }),
    );
  });

  it('a title for an address without a row is not written onto the row before', async () => {
    const { id, send } = await openTab(senders);
    send(url(id, 'https://a.example.org/'));
    send(title(id, 'Page A'));
    // a non-web page gets no row; its title must not overwrite A's
    send(url(id, 'about:blank'));
    send(title(id, 'Blank'));
    await settle();
    expect(await rowsByUrl()).toEqual({ 'https://a.example.org/': 'Page A' });
  });

  it('a private tab writes no history row', async () => {
    const { id, send } = await openTab(senders, true);
    send(url(id, 'https://a.example.org/'));
    send(title(id, 'Secret'));
    await settle();
    expect(await historyRepo.table.count()).toBe(0);
  });

  it('with the history setting off no row is written', async () => {
    await setSettings('module.browser', { history: false });
    const { id, send } = await openTab(senders);
    send(url(id, 'https://a.example.org/'));
    send(title(id, 'Page A'));
    await settle();
    expect(await historyRepo.table.count()).toBe(0);
  });

  it('a non-web address writes no history row', async () => {
    const { id, send } = await openTab(senders);
    send(url(id, 'about:blank'));
    send(url(id, 'file:///tmp/example.txt'));
    await settle();
    expect(await historyRepo.table.count()).toBe(0);
  });
});

describe('tab store: coalesced blocked/seen events', () => {
  let senders: Map<number, Send>;
  beforeEach(async () => {
    await clearHistoryTable();
    useBrowserTabs.setState({ tabs: [], activeId: null });
    senders = fakeBrowser();
  });
  afterEach(() => setPlatform(undefined));

  it('300 blocked and 250 seen events cause only a handful of store notifications', async () => {
    const { id, send } = await openTab(senders);
    const n = countNotifications();
    for (let i = 0; i < 300; i++)
      send({ event: 'blocked', tab: id, host: `b${i % 7}.example.org` });
    for (let i = 0; i < 250; i++) send({ event: 'seen', tab: id, host: `h${i}.example.org` });
    flushTabEvents();
    n.stop();
    expect(n.count()).toBeLessThanOrEqual(3);
    const tab = useBrowserTabs.getState().tabs[0]!;
    expect(tab.blocked).toBe(300);
    expect(tab.hosts).toHaveLength(MAX_HOSTS);
  });

  it('applies the counts on its own after a frame, without an explicit flush', async () => {
    const { id, send } = await openTab(senders);
    send({ event: 'blocked', tab: id, host: 'ads.example.org' });
    send({ event: 'seen', tab: id, host: 'cdn.example.org' });
    await vi.waitFor(() => {
      const tab = useBrowserTabs.getState().tabs[0]!;
      expect(tab.blocked).toBe(1);
      expect(tab.hosts).toEqual(['cdn.example.org']);
    });
  });

  it('keeps the exact count over several flushes and does not list a host twice', async () => {
    const { id, send } = await openTab(senders);
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 10; i++) send({ event: 'blocked', tab: id, host: 'ads.example.org' });
      send({ event: 'seen', tab: id, host: 'cdn.example.org' });
      flushTabEvents();
    }
    const tab = useBrowserTabs.getState().tabs[0]!;
    expect(tab.blocked).toBe(30);
    expect(tab.hosts).toEqual(['cdn.example.org']);
  });

  it('drops pending counts when the tab navigates to another address', async () => {
    const { id, send } = await openTab(senders);
    for (let i = 0; i < 5; i++) send({ event: 'blocked', tab: id, host: 'ads.example.org' });
    send({ event: 'seen', tab: id, host: 'cdn.example.org' });
    send(url(id, 'https://next.example.org/'));
    flushTabEvents();
    const tab = useBrowserTabs.getState().tabs[0]!;
    expect(tab).toMatchObject({ url: 'https://next.example.org/', blocked: 0, hosts: [] });
    // the new page counts from zero
    send({ event: 'blocked', tab: id, host: 'ads.example.org' });
    flushTabEvents();
    expect(useBrowserTabs.getState().tabs[0]!.blocked).toBe(1);
  });

  it('keeps pending counts when the address event repeats the current address', async () => {
    const { id, send } = await openTab(senders);
    send({ event: 'blocked', tab: id, host: 'ads.example.org' });
    send(url(id, 'https://page.example/'));
    flushTabEvents();
    expect(useBrowserTabs.getState().tabs[0]!.blocked).toBe(1);
  });

  it('drops pending counts when the tab is closed: no late patch, no error', async () => {
    const { id, send } = await openTab(senders);
    const other = await openTab(senders);
    send({ event: 'blocked', tab: id, host: 'ads.example.org' });
    send({ event: 'seen', tab: id, host: 'cdn.example.org' });
    other.send({ event: 'blocked', tab: other.id, host: 'ads.example.org' });
    await useBrowserTabs.getState().closeTab(id);
    const n = countNotifications();
    expect(() => flushTabEvents()).not.toThrow();
    // the tab that stays keeps its own count; the closed one is gone
    expect(useBrowserTabs.getState().tabs.map((x) => [x.id, x.blocked])).toEqual([[other.id, 1]]);
    // the scheduled frame must not bring anything back either
    await new Promise<void>((r) => setTimeout(r, 60));
    n.stop();
    expect(useBrowserTabs.getState().tabs.map((x) => x.id)).toEqual([other.id]);
    expect(n.count()).toBeLessThanOrEqual(1);
  });
});

describe('tab store: setBounds', () => {
  beforeEach(() => useBrowserTabs.setState({ bounds: { x: 0, y: 0, width: 800, height: 600 } }));

  it('equal bounds notify nobody', () => {
    const n = countNotifications();
    useBrowserTabs.getState().setBounds({ x: 0, y: 0, width: 800, height: 600 });
    n.stop();
    expect(n.count()).toBe(0);
  });

  it('different bounds notify once and are stored', () => {
    const n = countNotifications();
    useBrowserTabs.getState().setBounds({ x: 0, y: 40, width: 800, height: 560 });
    n.stop();
    expect(n.count()).toBe(1);
    expect(useBrowserTabs.getState().bounds).toEqual({ x: 0, y: 40, width: 800, height: 560 });
  });
});
