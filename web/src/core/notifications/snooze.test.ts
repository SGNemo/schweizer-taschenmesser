import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setSettings } from '@/core/settings/settings';
import { DexieStorageAdapter } from '@/core/storage/dexie';
import {
  getSnoozed,
  REMINDERS_SCOPE,
  SNOOZES_TABLE,
  snoozeRowId,
  removeSnoozed,
  snoozedDue,
  snoozeNotification,
  snoozeOptions,
  snoozeUntil,
} from './snooze';

const at = (h: number, m = 0, day = 2) => new Date(2026, 9, day, h, m).getTime();

beforeEach(async () => {
  await db.table('_settings').clear();
  await db.table(SNOOZES_TABLE).clear();
});

describe('snooze options', () => {
  it('computes the end of each option on the local clock', () => {
    expect(snoozeUntil('10min', at(10))).toBe(at(10, 10));
    expect(snoozeUntil('1h', at(10, 30))).toBe(at(11, 30));
    expect(snoozeUntil('evening', at(10))).toBe(at(18));
    expect(snoozeUntil('tomorrow', at(22))).toBe(at(9, 0, 3));
    // "Morgen" said after midnight (before 4:00) means this morning.
    expect(snoozeUntil('tomorrow', at(0, 30, 3))).toBe(at(9, 0, 3));
    expect(snoozeUntil('tomorrow', at(3, 59, 3))).toBe(at(9, 0, 3));
    expect(snoozeUntil('tomorrow', at(4, 0, 3))).toBe(at(9, 0, 4));
    expect(snoozeUntil('pc', at(10))).toBe(at(10));
  });

  it('offers only what makes sense: no evening late in the day, "Am PC" only away from the desktop', () => {
    expect(snoozeOptions(at(10), 'android')).toEqual(['10min', '1h', 'evening', 'tomorrow', 'pc']);
    expect(snoozeOptions(at(10), 'desktop')).toEqual(['10min', '1h', 'evening', 'tomorrow']);
    expect(snoozeOptions(at(17, 30), 'web')).toEqual(['10min', '1h', 'tomorrow', 'pc']);
  });
});

describe('snoozed notifications', () => {
  it('fire in (from, to]; "Am PC" entries only on the desktop app, at the next check', () => {
    const entries = [
      { id: 'a', until: at(12), title: 'A' },
      { id: 'p', until: at(9), title: 'P', desktopOnly: true },
    ];
    const range = { from: at(11), to: at(13) };
    expect(snoozedDue(entries, range, 'web').map((n) => n.key)).toEqual(['snooze:a']);
    expect(snoozedDue(entries, range, 'desktop').map((n) => [n.key, n.at])).toEqual([
      ['snooze:a', at(12)],
      ['snooze:p', at(13)],
    ]);
    expect(snoozedDue(entries, { from: at(13), to: at(14) }, 'web')).toEqual([]);
  });

  it('are stored as synced rows and removed once shown', async () => {
    const e = await snoozeNotification(
      { key: 'event:1:x', title: 'Paket', url: '/calendar' },
      '1h',
      at(10),
    );
    expect(e).toMatchObject({
      id: await snoozeRowId(`event:1:x@${at(11)}`),
      until: at(11),
      title: 'Paket',
    });
    // a hash: the reminder key does not travel in clear
    expect(e.id).toMatch(/^[0-9a-f]{32}$/);
    expect(await getSnoozed()).toHaveLength(1);
    await snoozeNotification({ key: 'event:1:x', title: 'Paket' }, '1h', at(10)); // same again: one entry
    expect(await getSnoozed()).toHaveLength(1);
    await removeSnoozed(`snooze:${e.id}`);
    expect(await getSnoozed()).toEqual([]);
  });

  it('drops entries that are more than a day old when something new is added', async () => {
    await snoozeNotification({ key: 'old', title: 'Alt' }, '10min', at(10, 0, 1));
    await snoozeNotification({ key: 'new', title: 'Neu' }, '10min', at(10, 0, 3));
    expect((await getSnoozed(at(10, 0, 3))).map((e) => e.title)).toEqual(['Neu']);
  });
});

describe('snooze rows across devices', () => {
  it('keeps an entry another device wrote at the same time (rows, not one array field)', async () => {
    await snoozeNotification({ key: 'a', title: 'Hier' }, '1h', at(10));
    // The other device's row arrives by sync.
    const id = await snoozeRowId(`b@${at(11)}`);
    const hlc = '1790000000000-0000-other';
    await new DexieStorageAdapter(db, [SNOOZES_TABLE]).applyRemote(
      [
        { collection: SNOOZES_TABLE, id, field: 'until', hlc, value: at(11) },
        { collection: SNOOZES_TABLE, id, field: 'title', hlc, value: 'Dort' },
        { collection: SNOOZES_TABLE, id, field: 'deletedAt', hlc, value: null },
      ],
      { markDirty: false },
    );
    expect((await getSnoozed(at(10))).map((e) => e.title).sort()).toEqual(['Dort', 'Hier']);
  });

  it('reads the array of older apps until an entry is removed; the removal syncs as a tombstone', async () => {
    const legacy = { id: `event:9@${at(11)}`, until: at(11), title: 'Alt-App' };
    await setSettings(REMINDERS_SCOPE, { snoozed: [legacy] });
    const [entry] = await getSnoozed(at(10));
    expect(entry).toMatchObject({ id: await snoozeRowId(legacy.id), title: 'Alt-App' });
    // shown → removed by its key (the row id), as the scheduler does
    await removeSnoozed(`snooze:${entry!.id}`, at(11));
    expect(await getSnoozed(at(11))).toEqual([]);
    const row = await db.table(SNOOZES_TABLE).get(entry!.id);
    expect(row.deletedAt).not.toBeNull();
    // older apps stop firing it too
    const stored = await db.table('_settings').get(REMINDERS_SCOPE);
    expect(stored.snoozed).toEqual([]);
    // an older app writing the same entry back is still hidden by the tombstone
    await setSettings(REMINDERS_SCOPE, { snoozed: [legacy] });
    expect(await getSnoozed(at(11))).toEqual([]);
  });

  it('a removed entry comes back when it is snoozed again', async () => {
    const e = await snoozeNotification({ key: 'k', title: 'Wieder' }, '1h', at(10));
    await removeSnoozed(e.id);
    await snoozeNotification({ key: 'k', title: 'Wieder' }, '1h', at(10));
    expect((await getSnoozed(at(10))).map((x) => x.title)).toEqual(['Wieder']);
  });
});
