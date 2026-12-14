// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { createWebPlatform } from '@/core/platform/web';
import { setPlatform } from '@/core/platform';
import { createFakeExchange } from '@/core/platform/fakeExchange';
import { tExchange } from '@/strings.exchange';
import { itemRepo } from '../repo';
import { useExchangeView } from '../state';
import ExchangePage from '../routes/ExchangePage';

let states: Record<string, boolean> = {};
vi.mock('@/core/modules/activation', async (orig) => ({
  ...(await orig<object>()),
  useModuleStates: () => states,
}));

const row = (body: string, kind: 'text' | 'link' = 'text', unseen = false) =>
  itemRepo.create({
    peer: 'pc',
    itemId: Math.random().toString(16).slice(2).padEnd(32, '0').slice(0, 32),
    direction: 'in',
    kind,
    body,
    state: 'received',
    unseen,
  });

const renderPage = () =>
  render(
    <MemoryRouter>
      <ExchangePage />
    </MemoryRouter>,
  );

const bookmarkButton = () =>
  screen.queryByRole('button', { name: new RegExp(`^${tExchange.send.toBookmarks}`) });

describe('ExchangePage (phone)', () => {
  beforeEach(async () => {
    await db.table('exchange_item').clear();
    localStorage.clear();
    states = { bookmarks: true };
    setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('phone') });
    useExchangeView.setState({ pc: null, open: true, problem: null, minutes: null, files: [] });
  });
  afterEach(() => {
    cleanup();
    setPlatform(createWebPlatform());
  });

  it('a received one-line note offers „In die Merkliste“, a two-line note does not, a link does', async () => {
    await row('Milch kaufen');
    renderPage();
    expect(await screen.findByText('Milch kaufen')).toBeInTheDocument();
    expect(bookmarkButton()).not.toBeNull();
    cleanup();

    await db.table('exchange_item').clear();
    await row('Milch kaufen\nund Brot');
    renderPage();
    expect(await screen.findByText(/und Brot/)).toBeInTheDocument();
    expect(bookmarkButton()).toBeNull();
    cleanup();

    await db.table('exchange_item').clear();
    await row('https://example.org/seite', 'link');
    renderPage();
    await waitFor(() => expect(bookmarkButton()).not.toBeNull());
  });

  it('no bookmark offer while the Merkliste module is off', async () => {
    states = {};
    await row('Milch kaufen');
    renderPage();
    expect(await screen.findByText('Milch kaufen')).toBeInTheDocument();
    expect(bookmarkButton()).toBeNull();
  });

  it('not granted and nothing stored: first run; once a card exists: the conversation', async () => {
    useExchangeView.setState({ problem: 'notGranted', open: false });
    renderPage();
    expect(await screen.findByText(tExchange.firstRun.title)).toBeInTheDocument();
    expect(screen.getByText(tExchange.firstRun.state.now)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('log')).toBeNull();

    await row('Hallo');
    expect(await screen.findByRole('log')).toBeInTheDocument();
    expect(screen.queryByText(tExchange.firstRun.title)).toBeNull();
  });

  it('a note hidden by the „Links“ filter stays unseen until „Alle“ shows it', async () => {
    const user = userEvent.setup();
    await row('https://example.org/alt', 'link');
    renderPage();
    await user.click(await screen.findByRole('button', { name: tExchange.filter.links }));
    // arrive while the filter is on: the note is hidden, the link shown
    const note = await row('nur eine Notiz', 'text', true);
    const link = await row('https://example.org/a', 'link', true);
    await waitFor(async () => expect((await itemRepo.get(link.id))?.unseen).toBe(false));
    expect((await itemRepo.get(note.id))?.unseen).toBe(true);
    await user.click(screen.getByRole('button', { name: tExchange.filter.all }));
    await waitFor(async () => expect((await itemRepo.get(note.id))?.unseen).toBe(false));
  });
});
