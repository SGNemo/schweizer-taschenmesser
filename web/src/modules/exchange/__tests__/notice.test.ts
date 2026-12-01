// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocal } from '@/core/connectors/state';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import {
  createFakeExchange,
  FAKE_PEER,
  type FakeExchangeHooks,
} from '@/core/platform/fakeExchange';
import { createWebPlatform } from '@/core/platform/web';
import { setSettings } from '@/core/settings/settings';
import { addArrival, BURST_MS, loadBursts, noteArrival } from '../notice';
import source, { burstText } from '../notifications';
import { pull, refreshPc } from '../services';
import { useExchangeView } from '../state';

const T0 = new Date('2026-12-01T10:00:00').getTime();

/** Package 4: one calm notification per burst at the PC, counts only, off by default. */
describe('the PC notification', () => {
  beforeEach(async () => {
    await db.table('exchange_item').clear();
    await setLocal('exchange.notice', undefined);
    await setSettings('module.exchange', { notify: false }, { notify: false });
    useExchangeView.setState({ pc: null, open: false, problem: null, minutes: null, files: [] });
  });
  afterEach(() => setPlatform(createWebPlatform()));

  it('folds arrivals within 30 s into one burst, due when its window closes', () => {
    let b = addArrival([], { items: 1, files: 0, asking: 0 }, T0);
    b = addArrival(b, { items: 0, files: 2, asking: 1 }, T0 + 10_000);
    b = addArrival(b, { items: 1, files: 0, asking: 0 }, T0 + BURST_MS - 1);
    expect(b).toEqual([{ at: T0 + BURST_MS, items: 2, files: 2, asking: 1 }]);
    // after the window: a new burst
    b = addArrival(b, { items: 0, files: 1, asking: 0 }, T0 + BURST_MS + 5);
    expect(b).toHaveLength(2);
    // nothing new: nothing changes
    expect(addArrival(b, { items: 0, files: 0, asking: 0 }, T0 + 60_000)).toEqual(b);
  });

  it('says counts only – never a text, a name or a size', () => {
    expect(burstText({ at: 0, items: 1, files: 3, asking: 2 })).toEqual({
      title: 'Neu vom Handy',
      body: '1 Nachricht · 3 Dateien · 2 Dateien warten aufs Annehmen',
    });
    expect(burstText({ at: 0, items: 0, files: 1, asking: 0 }).body).toBe('1 Datei');
  });

  it('is off by default: nothing is noted, nothing is due; switching off drops what was noted', async () => {
    await noteArrival({ items: 1, files: 0, asking: 0 }, T0);
    expect(await loadBursts()).toEqual([]);
    await setLocal('exchange.notice', [{ at: T0, items: 1, files: 0, asking: 0 }]);
    await noteArrival({ items: 1, files: 0, asking: 0 }, T0 + 1);
    expect(await loadBursts()).toEqual([]);
    setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('pc') });
    await setLocal('exchange.notice', [{ at: T0, items: 1, files: 0, asking: 0 }]);
    expect(await source({ from: T0 - 1, to: T0 + 1 })).toEqual([]);
  });

  it('switched on: one soft, local notification at the PC that opens the page', async () => {
    await setSettings('module.exchange', { notify: true }, { notify: false });
    await noteArrival({ items: 2, files: 0, asking: 0 }, T0);
    await noteArrival({ items: 0, files: 1, asking: 1 }, T0 + 1000);
    setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('pc') });
    const due = await source({ from: T0, to: T0 + BURST_MS });
    expect(due).toEqual([
      {
        key: `exchange-new:${T0 + BURST_MS}`,
        at: T0 + BURST_MS,
        title: 'Neu vom Handy',
        body: '2 Nachrichten · 1 Datei · 1 Datei wartet aufs Annehmen',
        url: '/exchange',
        soft: true,
        local: true,
      },
    ]);
    // the phone never notifies
    setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('phone') });
    expect(await source({ from: T0, to: T0 + BURST_MS })).toEqual([]);
  });

  it('the PC service notes what arrives (texts and new incoming files), not what was there', async () => {
    await setSettings('module.exchange', { notify: true }, { notify: false });
    const pc = createFakeExchange('pc');
    const hooks = (globalThis as { __exchangeFake?: FakeExchangeHooks }).__exchangeFake!;
    await pc.setEnabled(true);
    await pc.setDevice(FAKE_PEER, true, false);
    hooks.fileArrives('alt.pdf', 10);
    // the first list is what was there already
    await refreshPc(pc);
    hooks.arrive('text', 'Hallo');
    await pull(pc);
    hooks.fileArrives('Backup.zip', 200 * 1024 * 1024);
    await refreshPc(pc);
    await vi.waitFor(async () => {
      const bursts = await loadBursts();
      expect(bursts).toHaveLength(1);
      expect(bursts[0]).toMatchObject({ items: 1, files: 1, asking: 1 });
    });
  });
});
