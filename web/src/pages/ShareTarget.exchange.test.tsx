// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { setDeviceTargets } from '@/core/exchange/send';
import { setPlatform } from '@/core/platform';
import { createFakeExchange, type FakeExchangeHooks } from '@/core/platform/fakeExchange';
import { createWebPlatform } from '@/core/platform/web';
import { t } from '@/strings';
import { ShareTarget } from './ShareTarget';
import { sharedFilesLines } from '@/core/exchange/lines';

vi.setConfig({ testTimeout: 20_000 });
const hooks = () => (globalThis as { __exchangeFake?: FakeExchangeHooks }).__exchangeFake!;

const open = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ShareTarget />
    </MemoryRouter>,
  );

beforeEach(async () => {
  localStorage.clear();
  await clearAll();
  setDeviceTargets(null, []);
});
afterEach(() => {
  setDeviceTargets(null, []);
  setPlatform(createWebPlatform());
});

describe('share target → device exchange (package 3)', () => {
  it('shared files: „An deinen PC senden“ alone, then calm lines and nothing sent twice', async () => {
    const phone = createFakeExchange('phone');
    setPlatform({ ...createWebPlatform(), exchange: phone });
    setDeviceTargets('phone', [{ id: 'pc', name: '' }]);
    hooks().shareFiles(3);
    const user = userEvent.setup();
    open('/share?files=3&left=0');
    expect(await screen.findByTestId('shared-files')).toHaveTextContent('3 Dateien');
    // no capture form, no module list: one share, one thing
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(await screen.findByRole('button', { name: t.exchange.send.toPc }));
    await waitFor(() =>
      expect(screen.getByTestId('share-files-note')).toHaveTextContent(
        t.exchange.files.group.going(3, 'pc'),
      ),
    );
    expect(screen.getByTestId('share-files-note')).toHaveTextContent(t.exchange.files.queued('pc'));
    expect(screen.queryByRole('button', { name: t.exchange.send.toPc })).toBeNull();
    expect((await phone.files()).filter((f) => f.direction === 'out')).toHaveLength(3);
  });

  it('a PC that unpaired meanwhile: the files line says so', async () => {
    const phone = createFakeExchange('phone');
    setPlatform({
      ...createWebPlatform(),
      exchange: { ...phone, sendShared: () => Promise.reject(new Error('not-paired')) },
    });
    setDeviceTargets('phone', [{ id: 'pc', name: '' }]);
    const user = userEvent.setup();
    open('/share?files=1&left=0');
    await user.click(await screen.findByRole('button', { name: t.exchange.send.toPc }));
    await waitFor(() =>
      expect(screen.getByTestId('share-files-note')).toHaveTextContent(t.exchange.send.notPaired),
    );
  });

  it('without the exchange it says what makes it go, and sends nothing', async () => {
    open('/share?files=2&left=1');
    expect(await screen.findByText(t.exchange.send.filesNeedExchange)).toBeTruthy();
    expect(screen.getByText(t.exchange.send.left(1))).toBeTruthy();
    expect(screen.queryByTestId('share-files-send')).toBeNull();
  });

  it('a shared page goes as a link card first of the ways', async () => {
    setDeviceTargets('phone', [{ id: 'pc', name: '' }]);
    const seen: string[] = [];
    const off = bus.on('exchange.sendRequested', (r) => {
      seen.push(r.body);
      r.reply('queued');
    });
    try {
      const user = userEvent.setup();
      open('/share?title=Rezept&text=https%3A%2F%2Fexample.org%2Fr');
      await user.click(await screen.findByRole('button', { name: t.exchange.send.toPc }));
      // the address alone: the module lays it as a link card
      await waitFor(() => expect(seen).toEqual(['https://example.org/r']));
      expect(screen.getByTestId('share-device-note')).toHaveTextContent(
        t.exchange.send.queued('pc'),
      );
      expect(await db.table('exchange_item').count()).toBe(0);
    } finally {
      off();
    }
  });

  it('a PC that holds back is named after sending, not the usual line', () => {
    expect(
      sharedFilesLines({ tokens: ['a'], tooLarge: 0, unreadable: 0 }, t.exchange.phone.paused),
    ).toEqual([t.exchange.files.group.going(1, 'pc'), t.exchange.phone.paused]);
  });

  it('words what could not go', () => {
    expect(sharedFilesLines({ tokens: [], tooLarge: 0, unreadable: 0 })).toEqual([
      t.exchange.send.nothingHeld,
    ]);
    // package 4: one group line, then one line that sums up what did not go
    expect(sharedFilesLines({ tokens: ['a'], tooLarge: 1, unreadable: 2 })).toEqual([
      t.exchange.files.group.going(1, 'pc'),
      t.exchange.files.queued('pc'),
      t.exchange.files.group.notAll(3, 1, 2, 'pc'),
    ]);
    expect(sharedFilesLines({ tokens: ['a', 'b'], tooLarge: 1, unreadable: 0 })).toEqual([
      t.exchange.files.group.going(2, 'pc'),
      t.exchange.files.queued('pc'),
      t.exchange.send.tooLarge(1),
    ]);
    // nothing went: no group line, only what did not
    expect(sharedFilesLines({ tokens: [], tooLarge: 0, unreadable: 1 })).toEqual([
      t.exchange.send.unreadable(1),
    ]);
  });
});
