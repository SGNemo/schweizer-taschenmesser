// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import type { Table } from 'dexie';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { bookmarkRepo, historyRepo } from '../repo';
import { useBrowserTabs } from '../tabsStore';
import { desktopPlatform, openTab, renderPage, resetTabs, settle, stubDom } from './harness';

const ADDRESS = 'Adresse oder Suchbegriff';
const clear = (t: unknown) => (t as Table).clear();

async function cleanTables() {
  await clear(bookmarkRepo.table);
  await clear(historyRepo.table);
}

afterEach(() => {
  vi.unstubAllGlobals();
  setPlatform(undefined);
});

describe('side panel', () => {
  beforeEach(async () => {
    resetTabs();
    await cleanTables();
  });

  it('opens with the focus on its title, Esc closes it and returns the focus to "⋯"', async () => {
    stubDom();
    desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    const more = screen.getByRole('button', { name: 'Weitere Aktionen' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(more).not.toHaveAttribute('aria-controls');
    await user.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: 'Weitere Aktionen' });
    expect(more).toHaveAttribute('aria-controls', panel.id);
    expect(panel.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(
      within(panel).getByRole('heading', { name: 'Weitere Aktionen' }),
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Weitere Aktionen' })).toBeNull();
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Weitere Aktionen' }));
  });

  it('a sub view moves the focus to its title; Back returns to the menu', async () => {
    stubDom();
    desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await user.click(screen.getByRole('button', { name: /^Verlauf/ }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Verlauf' }));
    await user.click(screen.getByRole('button', { name: 'Zurück zum Menü' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Weitere Aktionen' }));
  });

  it('wide window: the page stays shown while the panel is open', async () => {
    stubDom(false);
    const native = desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    await openTab('https://page.example.org/');
    const before = native.calls.length;
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await settle();
    expect(native.calls.slice(before)).not.toContain('show:null');
  });

  it('phone query: the panel replaces the page, so the native tab is hidden (show null)', async () => {
    stubDom(true);
    const native = desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    const id = await openTab('https://page.example.org/');
    expect(native.calls).toContain(`show:${id}`);
    const before = native.calls.length;
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await settle();
    expect(native.calls.slice(before)).toContain('show:null');
    // Closed again: the page is placed again.
    const mid = native.calls.length;
    await user.keyboard('{Escape}');
    await settle();
    expect(native.calls.slice(mid)).toContain(`show:${id}`);
  });
});

describe('start view', () => {
  beforeEach(async () => {
    resetTabs();
    await cleanTables();
  });

  it('has exactly one field labelled "Adresse oder Suchbegriff" in every state', async () => {
    stubDom();
    desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    const one = () => expect(screen.getAllByLabelText(ADDRESS)).toHaveLength(1);
    one(); // no tab: the hero field
    await openTab('https://page.example.org/');
    one(); // a page: row 2's field
    await act(async () => void useBrowserTabs.getState().newTab());
    await settle();
    one(); // an empty tab: the hero field again
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    one(); // panel open
    await user.click(screen.getByRole('button', { name: 'Alle Tabs anzeigen' }));
    await settle();
    one(); // tab overview: row 2's field, the start view is not shown
    await act(async () => {
      useBrowserTabs.setState({
        tabs: useBrowserTabs.getState().tabs.map((x) => ({ ...x, error: 'native' as const })),
      });
    });
    one();
  });

  it('a bookmark tile opens its address in a tab', async () => {
    stubDom();
    const native = desktopPlatform();
    await bookmarkRepo.create({ title: 'Meine Seite', url: 'https://mark.example.org/' });
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole('button', { name: /Meine Seite/ }));
    await waitFor(() => expect(native.opened).toEqual(['https://mark.example.org/']));
    expect(useBrowserTabs.getState().tabs).toHaveLength(1);
  });

  it('a recent tile (history) opens its address', async () => {
    stubDom();
    const native = desktopPlatform();
    await historyRepo.create({ title: 'Besucht', url: 'https://visited.example.org/' });
    const user = userEvent.setup();
    await renderPage();
    // The newest visit is also the offer; a second one shows as a tile.
    await historyRepo.create({ title: 'Neuer', url: 'https://newer.example.org/' });
    await user.click(await screen.findByRole('button', { name: /Besucht/ }));
    await waitFor(() => expect(native.opened).toEqual(['https://visited.example.org/']));
  });

  it('offers "Tab neu öffnen" for the tab closed last and opens it again', async () => {
    stubDom();
    const native = desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    const id = await openTab('https://closed.example.org/');
    expect(screen.queryByTestId('browser-reopen')).toBeNull();
    await act(async () => void (await useBrowserTabs.getState().closeTab(id)));
    await settle();
    const offer = await screen.findByTestId('browser-reopen');
    expect(offer).toHaveTextContent('closed.example.org');
    native.opened.length = 0;
    await user.click(within(offer).getByRole('button', { name: 'Tab neu öffnen' }));
    await waitFor(() => expect(native.opened).toEqual(['https://closed.example.org/']));
    expect(useBrowserTabs.getState().lastClosed).toBeNull();
  });

  it('no offer in a private tab', async () => {
    stubDom();
    desktopPlatform();
    await renderPage();
    const id = await openTab('https://closed.example.org/');
    await act(async () => void (await useBrowserTabs.getState().closeTab(id)));
    await act(async () => void useBrowserTabs.getState().newTab(true));
    await settle();
    expect(screen.queryByTestId('browser-reopen')).toBeNull();
  });
});

describe('tab strip', () => {
  beforeEach(async () => {
    resetTabs();
    await cleanTables();
  });

  it('keeps "+" and "⋯" outside the scrolling tab list; every tab has a ×', async () => {
    stubDom();
    desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    // No tabs: no tab row at all; "⋯" sits in the hero row.
    expect(screen.queryByTestId('tab-strip')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Neuer Tab' })).toBeNull();
    const a = await openTab('https://a.example.org/');
    await openTab('https://b.example.org/');
    const strip = screen.getByTestId('tab-strip');
    expect(within(strip).queryByRole('button', { name: 'Neuer Tab' })).toBeNull();
    expect(within(strip).queryByRole('button', { name: 'Weitere Aktionen' })).toBeNull();
    const plus = screen.getByRole('button', { name: 'Neuer Tab' });
    const more = screen.getByRole('button', { name: 'Weitere Aktionen' });
    // Same row as the list (the list's sibling), not inside it.
    expect(plus.parentElement).toBe(strip.parentElement);
    expect(more.closest('nav')).toBeNull();
    // × on the active and on the inactive tab (CSS shows the latter on hover/focus only).
    const closers = within(strip).getAllByRole('button', { name: 'Tab schließen' });
    expect(closers).toHaveLength(2);
    // Closing the inactive tab leaves the active one.
    await user.click(closers[0]!);
    await settle();
    expect(useBrowserTabs.getState().tabs.map((x) => x.id)).not.toContain(a);
    expect(within(screen.getByTestId('tab-strip')).getAllByRole('button')).toHaveLength(2);
  });
});

describe('loading line', () => {
  beforeEach(async () => {
    resetTabs();
    await cleanTables();
  });

  it('shows while the active tab loads and is gone afterwards', async () => {
    stubDom();
    const native = desktopPlatform();
    await renderPage();
    const id = await openTab('https://page.example.org/');
    // A fresh navigation counts as loading until the page says it is done.
    expect(screen.getByTestId('browser-loading')).toBeInTheDocument();
    await act(async () => native.send(id, { event: 'loading', tab: id, loading: false }));
    await settle(3);
    expect(screen.queryByTestId('browser-loading')).toBeNull();
    await act(async () => native.send(id, { event: 'loading', tab: id, loading: true }));
    await settle(3);
    expect(screen.getByRole('progressbar', { name: 'Seite wird geladen' })).toBeInTheDocument();
    await act(async () => native.send(id, { event: 'loading', tab: id, loading: false }));
    await settle(3);
    expect(screen.queryByTestId('browser-loading')).toBeNull();
  });
});

describe('Android page (Custom Tabs)', () => {
  beforeEach(async () => {
    resetTabs();
    await cleanTables();
  });

  function androidPlatform() {
    const open = vi.fn(() => Promise.resolve());
    const web = createWebPlatform();
    setPlatform({
      ...web,
      browser: { ...web.browser, supported: false },
      customTabs: { supported: true, open },
    });
    return open;
  }

  it('shows the last opened address with a star that toggles the bookmark', async () => {
    stubDom();
    const open = androidPlatform();
    const user = userEvent.setup();
    await renderPage();
    expect(screen.queryByText(/Zuletzt geöffnet:/)).toBeNull();
    await user.type(screen.getByLabelText(ADDRESS), 'example.org');
    await user.click(screen.getByRole('button', { name: 'Öffnen' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://example.org/'));
    expect(await screen.findByText(/Zuletzt geöffnet: example\.org/)).toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'example.org zu Lesezeichen hinzufügen' });
    expect(add).toHaveAttribute('aria-pressed', 'false');
    await user.click(add);
    const remove = await screen.findByRole('button', {
      name: 'example.org aus Lesezeichen entfernen',
    });
    expect(remove).toHaveAttribute('aria-pressed', 'true');
    expect(await bookmarkRepo.active().count()).toBe(1);
    await user.click(remove);
    await waitFor(async () => expect(await bookmarkRepo.active().count()).toBe(0));
    expect(
      await screen.findByRole('button', { name: 'example.org zu Lesezeichen hinzufügen' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('"Lesezeichen verwalten" lists the bookmarks and "Fertig" returns', async () => {
    stubDom();
    androidPlatform();
    await bookmarkRepo.create({ title: 'Gemerkt', url: 'https://kept.example.org/' });
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole('button', { name: 'Lesezeichen verwalten' }));
    expect(screen.getByRole('heading', { name: 'Lesezeichen verwalten' })).toBeInTheDocument();
    expect(screen.getByText('Gemerkt')).toBeInTheDocument();
    expect(screen.queryByLabelText(ADDRESS)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Fertig' }));
    expect(screen.getByLabelText(ADDRESS)).toBeInTheDocument();
  });
});
