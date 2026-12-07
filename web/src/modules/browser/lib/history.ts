import { notDeleted } from '@/core/db/repo';
import { now } from '@/core/time/now';
import { forgetUndo, undoable, undoEntry } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { historyRepo } from '../repo';

/** Rows the history panel lists (and the start page picks its recent addresses from). */
export const HISTORY_PANEL_ROWS = 100;
/** Distinct addresses the start page offers under "Zuletzt besucht". */
export const RECENT_ADDRESSES = 8;

/**
 * The newest `limit` live history rows, newest first. Walks the `createdAt` index backwards and stops
 * after `limit` hits: the cost no longer grows with the size of the history (only with tombstones in
 * front of the hits, which `tidyHistory` removes).
 */
export function newestVisits(limit: number) {
  return historyRepo.table.orderBy('createdAt').reverse().filter(notDeleted).limit(limit).toArray();
}

/** The first `max` rows with an address not seen before, in the given (newest first) order. */
export function distinctByUrl<T extends { url: string }>(rows: readonly T[], max: number): T[] {
  const seen = new Set<string>();
  return rows.filter((v) => !seen.has(v.url) && !!seen.add(v.url)).slice(0, max);
}

/**
 * How long a deleted history row stays as a tombstone before `tidyHistory` really deletes it. Undo
 * ("Rückgängig" in the toast, Ctrl+Z) restores tombstones; it is offered right after the delete, so
 * this is the undo window plus a generous margin. The history is local only: no sync needs the
 * tombstones.
 */
export const HISTORY_TOMBSTONE_TTL_MS = 10 * 60_000;

/**
 * Really deletes history tombstones older than the TTL. History rows are only deleted all at once
 * ("Verlauf löschen"), so the tombstones are the oldest rows: the walk goes up the `createdAt` index
 * and stops at the first live (or too fresh) row. With no tombstones it reads one row, not the table.
 */
export async function tidyHistory(): Promise<number> {
  const cutoff = now() - HISTORY_TOMBSTONE_TTL_MS;
  const ids: string[] = [];
  await historyRepo.table
    .orderBy('createdAt')
    .until((r) => r.deletedAt === null || r.deletedAt >= cutoff)
    .each((r) => void ids.push(r.id));
  if (ids.length > 0) {
    // What is purged cannot come back: a late "Rückgängig" (toast or Ctrl+Z) must say so instead of
    // claiming success, so the history's undo entries go first.
    forgetUndo(HISTORY_UNDO_SCOPE);
    await historyRepo.purge(ids);
  }
  return ids.length;
}

/** Undo scope of history deletes: `tidyHistory` drops these entries before it purges tombstones. */
export const HISTORY_UNDO_SCOPE = 'browser.history';

/**
 * A history delete with the standard toast and "Rückgängig" (what `deleteWithUndo` does), recorded in
 * the history's own undo scope, so the purge of its tombstones can withdraw the undo honestly.
 */
export async function removeHistoryWithUndo<R>(
  fn: () => Promise<R>,
  message: string = t.ui.deleted,
): Promise<R> {
  const { result, entry } = await undoable(message, fn, HISTORY_UNDO_SCOPE);
  const { toast } = useUiStore.getState();
  toast(
    message,
    entry
      ? {
          label: t.ui.undo,
          run: () => {
            void undoEntry(entry.id).then((ok) => toast(ok ? t.ui.undone : t.ui.undoFailed));
          },
        }
      : undefined,
  );
  return result;
}

type Cancel = () => void;

/** Runs `fn` when the browser is idle (after first paint), else on a timer; returns a cancel. */
function whenIdle(fn: () => void, delayMs: number): Cancel {
  let idle: number | null = null;
  const timer = setTimeout(() => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback;
    if (ric) idle = ric(fn);
    else fn();
  }, delayMs);
  return () => {
    clearTimeout(timer);
    const cic = (globalThis as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (idle !== null && cic) cic(idle);
  };
}

let tidiedThisSession = false;
let afterClear: Cancel | null = null;

const runTidy = () => {
  tidiedThisSession = true;
  void tidyHistory().catch(() => undefined);
};

/**
 * The tidy step on opening the browser page: once per app session, deferred (idle, after first
 * paint), never in the render path. Returns a cancel for the page's cleanup (a cancelled run is
 * tried again on the next open).
 */
export function tidyHistoryOnOpen(): Cancel {
  if (tidiedThisSession) return () => undefined;
  return whenIdle(runTidy, 0);
}

/**
 * After "Verlauf löschen": tidy once the new tombstones have outlived the TTL (so undo keeps working
 * until then). Independent of the page: leaving it does not cancel the run.
 */
export function tidyHistoryAfterClear(): void {
  afterClear?.();
  afterClear = whenIdle(() => {
    afterClear = null;
    runTidy();
  }, HISTORY_TOMBSTONE_TTL_MS + 60_000);
}

/**
 * "Verlauf löschen": one write for all rows (one live-query run instead of one per row), undoable as a
 * whole; the tombstones are tidied once they have outlived the undo window.
 */
export async function clearHistory(message: string): Promise<void> {
  await removeHistoryWithUndo(async () => {
    const ids = await historyRepo.active().primaryKeys();
    await historyRepo.removeMany(ids);
  }, message);
  tidyHistoryAfterClear();
}
