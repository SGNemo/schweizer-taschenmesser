// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import type { Table } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetUndoJournal, undoDepth } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { setNow } from '@/core/time/now';
import {
  distinctByUrl,
  HISTORY_TOMBSTONE_TTL_MS,
  newestVisits,
  removeHistoryWithUndo,
  tidyHistory,
} from '../lib/history';
import { historyRepo } from '../repo';

/** Empties the history table between cases (the repo hands out a read-only view; tests may clear it). */
const clearHistoryTable = () => (historyRepo.table as unknown as Table).clear();

const T0 = 1_700_000_000_000;
const TTL = HISTORY_TOMBSTONE_TTL_MS;

/** Creates a history row at the (fake) time `at`. */
async function visit(at: number, url = `https://example.org/p${at}`) {
  setNow(() => at);
  return historyRepo.create({ title: `T${at}`, url });
}

async function removeAt(at: number, ids: string[]) {
  setNow(() => at);
  await historyRepo.removeMany(ids);
}

const allRows = () => historyRepo.table.toArray();

describe('browser history: newest visits', () => {
  beforeEach(async () => {
    await clearHistoryTable();
    resetUndoJournal();
  });
  afterEach(() => setNow());

  it('returns rows newest first by createdAt, independent of the random ids', async () => {
    // created in a shuffled order so neither insertion order nor id order equals time order
    for (const i of [3, 1, 5, 2, 4]) await visit(T0 + i * 1000);
    const rows = await newestVisits(10);
    expect(rows.map((r) => r.createdAt)).toEqual([5, 4, 3, 2, 1].map((i) => T0 + i * 1000));
  });

  it('with 300 rows and a limit of 100 returns the 100 newest', async () => {
    for (let i = 0; i < 300; i++) await visit(T0 + i);
    const rows = await newestVisits(100);
    expect(rows).toHaveLength(100);
    expect(rows[0]!.createdAt).toBe(T0 + 299);
    expect(rows[99]!.createdAt).toBe(T0 + 200);
  });

  it('skips soft-deleted rows and still returns the full limit of live rows', async () => {
    const made = [];
    for (let i = 0; i < 20; i++) made.push(await visit(T0 + i));
    // tombstones in between: every second row among the newest ones
    const dead = made.filter((_, i) => i >= 10 && i % 2 === 0).map((r) => r.id);
    await removeAt(T0 + 100, dead);
    const rows = await newestVisits(8);
    expect(rows).toHaveLength(8);
    expect(rows.every((r) => r.deletedAt === null)).toBe(true);
    expect(rows.some((r) => dead.includes(r.id))).toBe(false);
    expect(rows.map((r) => r.createdAt)).toEqual([19, 17, 15, 13, 11, 9, 8, 7].map((i) => T0 + i));
  });
});

describe('browser history: distinctByUrl', () => {
  it('keeps the first (newest) row per address and the order', () => {
    const rows = [
      { url: 'https://a.example/', n: 1 },
      { url: 'https://b.example/', n: 2 },
      { url: 'https://a.example/', n: 3 },
      { url: 'https://c.example/', n: 4 },
      { url: 'https://b.example/', n: 5 },
    ];
    expect(distinctByUrl(rows, 10).map((r) => r.n)).toEqual([1, 2, 4]);
  });

  it('stops after max distinct addresses', () => {
    const rows = ['a', 'b', 'a', 'c', 'd'].map((h) => ({ url: `https://${h}.example/` }));
    expect(distinctByUrl(rows, 2).map((r) => r.url)).toEqual([
      'https://a.example/',
      'https://b.example/',
    ]);
  });
});

describe('browser history: tidyHistory', () => {
  beforeEach(async () => {
    await clearHistoryTable();
    resetUndoJournal();
  });
  afterEach(() => setNow());

  it('really deletes tombstones older than the TTL', async () => {
    const a = await visit(T0 + 1);
    const b = await visit(T0 + 2);
    await removeAt(T0 + 10, [a.id, b.id]);
    expect(await allRows()).toHaveLength(2);
    setNow(() => T0 + 10 + TTL + 1);
    expect(await tidyHistory()).toBe(2);
    expect(await allRows()).toHaveLength(0);
  });

  it('keeps tombstones younger than the TTL', async () => {
    const old = await visit(T0 + 1);
    const young = await visit(T0 + 2);
    await removeAt(T0 + 10, [old.id]);
    await removeAt(T0 + TTL, [young.id]);
    setNow(() => T0 + 10 + TTL + 1);
    // `young` was deleted at T0 + TTL: younger than the cutoff of T0 + 11
    expect(await tidyHistory()).toBe(1);
    expect((await allRows()).map((r) => r.id)).toEqual([young.id]);
  });

  it('never deletes live rows, even old ones between tombstones', async () => {
    const a = await visit(T0 + 1);
    const live = await visit(T0 + 2);
    const c = await visit(T0 + 3);
    await removeAt(T0 + 10, [a.id, c.id]);
    setNow(() => T0 + 10 + TTL + 1);
    await tidyHistory();
    const left = await allRows();
    expect(left.some((r) => r.id === live.id && r.deletedAt === null)).toBe(true);
  });

  it('stops at the first live row: older tombstones go, newer ones behind it stay', async () => {
    const t1 = await visit(T0 + 1);
    const live = await visit(T0 + 2);
    const t2 = await visit(T0 + 3);
    await removeAt(T0 + 10, [t1.id, t2.id]);
    setNow(() => T0 + 10 + TTL + 1);
    expect(await tidyHistory()).toBe(1);
    expect((await allRows()).map((r) => r.id).sort()).toEqual([live.id, t2.id].sort());
  });

  it('purges nothing and does not break when the first row is live', async () => {
    const live = await visit(T0 + 1);
    const t = await visit(T0 + 2);
    await removeAt(T0 + 10, [t.id]);
    setNow(() => T0 + 10 + TTL + 1);
    await expect(tidyHistory()).resolves.toBe(0);
    expect(await allRows()).toHaveLength(2);
    expect((await newestVisits(5)).map((r) => r.id)).toEqual([live.id]);
  });

  it('is a no-op on an empty table', async () => {
    await expect(tidyHistory()).resolves.toBe(0);
  });
});

describe('browser history: clearing and undo', () => {
  beforeEach(async () => {
    await clearHistoryTable();
    resetUndoJournal();
    useUiStore.setState({ toasts: [] });
  });
  afterEach(() => setNow());

  /** Clicks "Rückgängig" in the delete toast; resolves with the toast text that reports the outcome. */
  async function clickUndo(): Promise<string> {
    const { toasts } = useUiStore.getState();
    const action = toasts[toasts.length - 1]?.action;
    expect(action?.label).toBe(t.ui.undo);
    action!.run();
    const outcome: string[] = [t.ui.undone, t.ui.undoFailed];
    return vi.waitFor(() => {
      const last = useUiStore.getState().toasts.at(-1)?.message ?? '';
      if (!outcome.includes(last)) throw new Error('no outcome toast yet');
      return last;
    });
  }

  async function clearWithUndo() {
    const rows = [await visit(T0 + 1), await visit(T0 + 2), await visit(T0 + 3)];
    const ids = rows.map((r) => r.id);
    setNow(() => T0 + 10);
    await removeHistoryWithUndo(() => historyRepo.removeMany(ids));
    return ids;
  }

  it('undoing the clear before the purge restores the rows', async () => {
    const ids = await clearWithUndo();
    expect(await newestVisits(10)).toHaveLength(0);
    expect(undoDepth()).toBe(1);
    expect(await clickUndo()).toBe(t.ui.undone);
    const rows = await newestVisits(10);
    expect(rows.map((r) => r.id).sort()).toEqual([...ids].sort());
  });

  it('a tidy before the TTL does not take away what undo needs', async () => {
    const ids = await clearWithUndo();
    setNow(() => T0 + 10 + TTL - 1);
    expect(await tidyHistory()).toBe(0);
    expect(await clickUndo()).toBe(t.ui.undone);
    expect((await newestVisits(10)).map((r) => r.id).sort()).toEqual([...ids].sort());
  });

  it('undo after the purge neither throws nor brings back half a state', async () => {
    await clearWithUndo();
    setNow(() => T0 + 10 + TTL + 1);
    expect(await tidyHistory()).toBe(3);
    await clickUndo();
    expect(await allRows()).toHaveLength(0);
    expect(await newestVisits(10)).toHaveLength(0);
  });

  // Restoring a purged row would be a silent no-op, so the purge withdraws the undo entry first: the
  // toast says that undo failed instead of "Rückgängig gemacht.", and Ctrl+Z skips the entry.
  it('undo after the purge says it failed (undoFailed), not that it worked', async () => {
    await clearWithUndo();
    setNow(() => T0 + 10 + TTL + 1);
    expect(await tidyHistory()).toBe(3);
    expect(undoDepth()).toBe(0);
    expect(await clickUndo()).toBe(t.ui.undoFailed);
    expect(await allRows()).toHaveLength(0);
  });
});
