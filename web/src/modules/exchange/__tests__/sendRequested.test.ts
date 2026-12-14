import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import {
  canSendToDevice,
  sendToDevice,
  sendLine,
  sendToDeviceItems,
  setDeviceTargets,
  useDeviceTargets,
} from '@/core/exchange/send';
import { createFakeExchange, FAKE_PEER } from '@/core/platform/fakeExchange';
import { itemRepo } from '../repo';
import { publishTargets, refreshPc, sendRequested } from '../services';
import { useExchangeView } from '../state';
import { tExchange } from '@/strings.exchange';

/** Package 3: other modules send a text or a link through the bus; this module lays the card. */
describe('sending from other modules', () => {
  beforeEach(async () => {
    await db.table('exchange_item').clear();
    useExchangeView.setState({ pc: null, open: false, problem: null, minutes: null, files: [] });
    setDeviceTargets(null, []);
  });
  afterEach(() => setDeviceTargets(null, []));

  it('PC: only granted, unpaused phones are targets while the module is on', async () => {
    const pc = createFakeExchange('pc');
    await refreshPc(pc);
    publishTargets(pc);
    expect(canSendToDevice()).toBe(false);
    await pc.setEnabled(true);
    await pc.setDevice(FAKE_PEER, true, false);
    await refreshPc(pc);
    publishTargets(pc);
    expect(useDeviceTargets.getState()).toMatchObject({
      side: 'pc',
      targets: [{ id: FAKE_PEER, name: 'Pixel 7' }],
    });
    await pc.setDevice(FAKE_PEER, true, true);
    await refreshPc(pc);
    publishTargets(pc);
    expect(canSendToDevice()).toBe(false);
  });

  it('PC: lays an outgoing link card for the named phone and queues it', async () => {
    const pc = createFakeExchange('pc');
    await pc.setEnabled(true);
    await pc.setDevice(FAKE_PEER, true, false);
    await refreshPc(pc);
    expect(await sendRequested(pc, { body: ' https://example.org/a ', peer: FAKE_PEER })).toBe(
      'queued',
    );
    const rows = await itemRepo.active().toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      peer: FAKE_PEER,
      direction: 'out',
      kind: 'link',
      body: 'https://example.org/a',
      state: 'sent',
    });
    expect((await pc.status()).queued).toHaveLength(1);
  });

  it('PC: a device that is not a target gets nothing; too long is said, never cut', async () => {
    const pc = createFakeExchange('pc');
    await pc.setEnabled(true);
    await pc.setDevice(FAKE_PEER, true, false);
    await refreshPc(pc);
    expect(await sendRequested(pc, { body: 'Hallo', peer: 'cd'.repeat(32) })).toBe('failed');
    expect(await sendRequested(pc, { body: 'x'.repeat(17_000) })).toBe('too-long');
    expect(await itemRepo.active().count()).toBe(0);
  });

  it('phone: the card waits for the session with the one PC', async () => {
    const phone = createFakeExchange('phone');
    publishTargets(phone);
    expect(useDeviceTargets.getState().targets).toEqual([{ id: 'pc', name: '' }]);
    expect(await sendRequested(phone, { body: 'Einkauf: Milch' })).toBe('queued');
    expect(await itemRepo.active().first()).toMatchObject({
      peer: 'pc',
      kind: 'text',
      state: 'waiting',
    });
    // what the PC holds back is said after sending, not the usual „sobald du im Heimnetz bist“
    useExchangeView.setState({ problem: 'paused' });
    publishTargets(phone);
    // kept first, then what makes it go
    expect(sendLine('phone', 'queued')).toBe(`${tExchange.send.ready} ${tExchange.phone.paused}`);
    useExchangeView.setState({ problem: null });
    publishTargets(phone);
    expect(sendLine('phone', 'queued')).toBe(tExchange.send.queued('pc'));
    useExchangeView.setState({ problem: 'notPaired' });
    publishTargets(phone);
    expect(canSendToDevice()).toBe(false);
  });

  it('the core side: nothing goes without a target; with one the module answers through the bus', async () => {
    expect(await sendToDevice({ body: 'x' })).toBe('unavailable');
    expect(
      sendToDeviceItems(
        () => 'x',
        () => undefined,
      ),
    ).toEqual([]);
    const { default: start } = await import('../services');
    const { setPlatform } = await import('@/core/platform');
    const { createWebPlatform } = await import('@/core/platform/web');
    const pc = createFakeExchange('pc');
    await pc.setEnabled(true);
    await pc.setDevice(FAKE_PEER, true, false);
    setPlatform({ ...createWebPlatform(), exchange: pc });
    const stop = start();
    try {
      await refreshPc(pc);
      expect(canSendToDevice()).toBe(true);
      const lines: string[] = [];
      const items = sendToDeviceItems(
        () => 'https://example.org/b',
        (l) => lines.push(l),
      );
      // one phone: one entry with its name, no heading
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ label: 'An Pixel 7 senden' });
      expect(items[0]!.group).toBeUndefined();
      items[0]!.onSelect();
      await vi.waitFor(() => expect(lines).toHaveLength(1));
      expect(lines[0]).toMatch(/Liegt für dein Handy bereit/);
      expect(await itemRepo.active().count()).toBe(1);
    } finally {
      stop();
    }
    expect(canSendToDevice()).toBe(false);
  });

  it('several devices stand under „An Gerät senden …“, each by its name', () => {
    setDeviceTargets('pc', [
      { id: 'a', name: 'Pixel 7' },
      { id: 'b', name: '' },
    ]);
    const items = sendToDeviceItems(
      () => null,
      () => undefined,
    );
    expect(items.map((i) => [i.group, i.label])).toEqual([
      ['An Gerät senden …', 'Pixel 7'],
      ['An Gerät senden …', 'Dein Handy'],
    ]);
  });
});
