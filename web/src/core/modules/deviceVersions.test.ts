import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { getDeviceContext } from '@/core/db/device';
import { formatHlc } from '@/core/db/hlc';
import { setNow } from '@/core/time/now';
import { createTestDb } from '@/test-utils';
import {
  deviceRowId,
  loadDeviceVersions,
  MAX_VERSION_ENTRIES,
  nextHistory,
  readHistory,
  recordDeviceVersions,
  writerVersion,
  type VersionHistory,
} from './deviceVersions';

const h = (wall: number, device = 'dev1') => formatHlc(wall, 0, device);

describe('writerVersion', () => {
  const history: VersionHistory = {
    notes: [
      [1, h(1000)],
      [2, h(2000)],
    ],
  };
  it('takes the last entry at or before the stamp', () => {
    expect(writerVersion(history, 'notes', h(1500))).toBe(1);
    expect(writerVersion(history, 'notes', h(2000))).toBe(2);
    expect(writerVersion(history, 'notes', h(9000))).toBe(2);
  });
  it('is unknown before the first entry and for a module without entries', () => {
    expect(writerVersion(history, 'notes', h(999))).toBeUndefined();
    expect(writerVersion(history, 'vault', h(5000))).toBeUndefined();
  });
});

describe('nextHistory', () => {
  let n = 0;
  const tick = () => h(10_000 + n++);
  beforeEach(() => {
    n = 0;
  });

  it('adds an entry only for a changed version (also a downgrade)', () => {
    const start = nextHistory({}, [{ id: 'notes', version: 1 }], tick)!;
    expect(start).toEqual({ notes: [[1, h(10_000)]] });
    expect(nextHistory(start, [{ id: 'notes', version: 1 }], tick)).toBeUndefined();
    const up = nextHistory(start, [{ id: 'notes', version: 2 }], tick)!;
    expect(up.notes!.map((e) => e[0])).toEqual([1, 2]);
    const down = nextHistory(up, [{ id: 'notes', version: 1 }], tick)!;
    expect(down.notes!.map((e) => e[0])).toEqual([1, 2, 1]);
  });

  it('keeps the newest entries only', () => {
    let hist: VersionHistory = {};
    for (let v = 1; v <= MAX_VERSION_ENTRIES + 3; v++)
      hist = nextHistory(hist, [{ id: 'notes', version: v }], tick)!;
    expect(hist.notes).toHaveLength(MAX_VERSION_ENTRIES);
    expect(hist.notes!.at(-1)![0]).toBe(MAX_VERSION_ENTRIES + 3);
    expect(hist.notes![0]![0]).toBe(4);
  });

  it('leaves the entries of modules this app does not run', () => {
    const next = nextHistory({ gone: [[3, h(5)]] }, [{ id: 'notes', version: 1 }], tick)!;
    expect(next.gone).toEqual([[3, h(5)]]);
  });
});

describe('readHistory', () => {
  it('drops entries that do not fit and sorts by stamp', () => {
    const row = {
      modules: {
        notes: [[2, h(2000)], ['x', h(1)], [1, h(1000)], [1, 'bad'], 7],
        vault: 'nope',
        clock: [],
      },
    };
    expect(readHistory(row)).toEqual({
      notes: [
        [1, h(1000)],
        [2, h(2000)],
      ],
    });
    expect(readHistory(undefined)).toEqual({});
    const hostile = JSON.parse(
      `{"modules":{"__proto__":[[1,"${h(1)}"]],"constructor":[[1,"${h(1)}"]]}}`,
    );
    const read = readHistory(hostile);
    expect(Object.getPrototypeOf(read)).toBe(Object.prototype);
    expect(Object.keys(read)).not.toContain('__proto__');
    expect(writerVersion(read, 'toString', h(5))).toBeUndefined();
    expect(readHistory({ modules: [1, 2] })).toEqual({});
  });
});

describe('recordDeviceVersions', () => {
  let db: TaschenmesserDB;
  let clock = 1_800_000_000_000;
  beforeEach(() => {
    db = createTestDb();
    setNow(() => (clock += 10));
  });
  afterEach(async () => {
    setNow();
    db.close();
    await db.delete();
  });

  it('writes the synced device row once, again only after a version change', async () => {
    const { deviceId } = await getDeviceContext(db);
    expect(await recordDeviceVersions([{ id: 'notes', version: 2 }], db)).toBe(true);
    expect(await recordDeviceVersions([{ id: 'notes', version: 2 }], db)).toBe(false);
    expect(await recordDeviceVersions([{ id: 'notes', version: 3 }], db)).toBe(true);

    const row = await db.table('_settings').get(deviceRowId(deviceId));
    expect(row.modules.notes.map((e: [number, string]) => e[0])).toEqual([2, 3]);
    // A synced row: queued for upload like any settings write.
    expect(await db.table('_outbox').get(['_settings', deviceRowId(deviceId)])).toBeDefined();
    // Each entry is stamped before the row write, so the row's own stamp sorts after it.
    const since = row.modules.notes[1][1] as string;
    expect(since < row._f.modules).toBe(true);

    const all = await loadDeviceVersions(db);
    expect(writerVersion(all.get(deviceId)!, 'notes', row._f.modules)).toBe(3);
  });

  it('a new entry sorts after the stored ones even when the wall clock went back', async () => {
    const { deviceId } = await getDeviceContext(db);
    await recordDeviceVersions([{ id: 'notes', version: 2 }], db);
    clock -= 60_000; // the device clock was set back
    await recordDeviceVersions([{ id: 'notes', version: 3 }], db);
    const row = await db.table('_settings').get(deviceRowId(deviceId));
    expect(readHistory(row).notes!.map((e) => e[0])).toEqual([2, 3]);
    // ...so the next start sees version 3 as the last entry and writes nothing.
    expect(await recordDeviceVersions([{ id: 'notes', version: 3 }], db)).toBe(false);
  });

  it('a row found deleted comes back with its history', async () => {
    const { deviceId } = await getDeviceContext(db);
    const id = deviceRowId(deviceId);
    await recordDeviceVersions([{ id: 'notes', version: 2 }], db);
    await db.table('_settings').update(id, { deletedAt: 1 });
    expect(await recordDeviceVersions([{ id: 'notes', version: 2 }], db)).toBe(true);
    expect((await db.table('_settings').get(id)).deletedAt).toBeNull();
    expect((await loadDeviceVersions(db)).get(deviceId)!.notes).toHaveLength(1);
    expect(await recordDeviceVersions([{ id: 'notes', version: 2 }], db)).toBe(false);
    await db.table('_settings').update(id, { deletedAt: 1 });
    expect(await recordDeviceVersions([{ id: 'notes', version: 3 }], db)).toBe(true);
    expect((await loadDeviceVersions(db)).get(deviceId)!.notes!.map((e) => e[0])).toEqual([2, 3]);
  });
});
