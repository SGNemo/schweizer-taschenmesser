/**
 * The main income waits for "Ist da" (CONCEPT §1.3): the repeat service no longer books it; its next occurrence is
 * computed (`pendingOccurrence`), and settling books it with the id `rep-<root>-<due>` (booking date today, the next
 * due date follows the id). Settling also stores the period rest device-local (`_meta` `finance.periodRest`).
 */
import { deleteMeta, getMeta, setMeta } from '@/core/db/metaKv';
import type { Repo } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { addDaysStr, today as todayStr } from '@/core/time/dates';
import { mainIncomeOf, periodRestAt } from './free';
import { loadFreeInput } from './freeData';
import { currenciesOf, nextRepeatDate, occurrenceDue, seriesAnchor, seriesAnchors } from './logic';
import { accountRepo, transactionRepo } from './repo';
import type { Account, Transaction } from './schema';

export const PERIOD_REST_KEY = 'finance.periodRest';
export const INCOME_LATER_KEY = 'finance.incomeLater';

export interface StoredPeriodRest {
  /** The settled occurrence's id `rep-<root>-<due>`. */
  incomeId: string;
  minor: number;
  date: string;
}

export const occurrenceId = (root: string, due: string): string => `rep-${root}-${due}`;

/** The series head of `root` (the booking that carries `repeat`), or undefined. */
export function seriesHead(txs: readonly Stored<Transaction>[], root: string) {
  return txs.find((x) => x.repeat && (x.repeatOf ?? x.id) === root);
}

/** The next occurrence of a series that has not arrived: the date after the head's due date. */
export function pendingOccurrence(
  head: Stored<Transaction>,
  txs: readonly Stored<Transaction>[],
): string | undefined {
  if (!head.repeat) return undefined;
  return nextRepeatDate(occurrenceDue(head), head.repeat, seriesAnchor(head, seriesAnchors(txs)));
}

/** Root of the main income's series in the main currency, from all accounts (the repeat service skips it). */
export function mainIncomeRoot(
  accounts: readonly Stored<Account>[],
  txs: readonly Stored<Transaction>[],
  day: string = todayStr(),
): string | undefined {
  // The main currency only, as free.ts: cents of two currencies are never compared.
  return mainIncomeOf(accounts, txs, currenciesOf([...accounts])[0], day)?.root;
}

/** The database `metaKv` writes to (tests run two devices side by side). */
type Database = NonNullable<Parameters<typeof getMeta>[1]>;

interface Deps {
  repo?: Repo<Transaction>;
  database?: Database;
  /** The period rest to store; computed from the current data when absent. */
  restMinor?: number;
}

/**
 * Books the occurrence `due` of the series `root` ("Ist da", and package 4a's import case 3). Idempotent by id: an
 * existing live record changes nothing; a tombstone (an undone settle) is restored with the new amount and date.
 * Returns the booking id, or undefined when the series is gone.
 */
export async function settleIncome(
  root: string,
  due: string,
  p: { amountMinor: number; date?: string; bankRef?: string },
  deps: Deps = {},
): Promise<string | undefined> {
  const repo = deps.repo ?? transactionRepo;
  const id = occurrenceId(root, due);
  const date = p.date ?? todayStr();
  const existing = await repo.table.get(id);
  if (existing && existing.deletedAt === null) return id;
  const all = await repo.active().toArray();
  const head = seriesHead(all, root);
  if (!head && !existing) return undefined;
  // What was left just before the money came: computed by free.ts, kept on this device only.
  const restMinor = deps.restMinor ?? periodRestAt(await loadFreeInput(date));
  if (existing) {
    await repo.restore(id);
    await repo.update(id, {
      amountMinor: p.amountMinor,
      date,
      repeat: head?.repeat ?? existing.repeat,
      ...(p.bankRef ? { bankRef: p.bankRef } : {}),
    });
  } else {
    const {
      id: _id,
      createdAt: _c,
      updatedAt: _u,
      deviceId: _d,
      deletedAt: _x,
      _f: _ff,
      ...base
    } = head!;
    await repo.create(
      {
        ...base,
        amountMinor: p.amountMinor,
        date,
        repeat: head!.repeat,
        repeatOf: root,
        sourceRef: undefined,
        bankRef: p.bankRef,
      } as Transaction,
      { id },
    );
  }
  if (head && head.id !== id) await repo.update(head.id, { repeat: undefined });
  await setMeta(
    PERIOD_REST_KEY,
    { incomeId: id, minor: restMinor, date } satisfies StoredPeriodRest,
    deps.database,
  );
  await deleteMeta(INCOME_LATER_KEY, deps.database);
  return id;
}

/**
 * Takes a settle back ("Rückgängig", and 4a's import undo): the occurrence goes (soft), the previous booking of the
 * series carries `repeat` again, and the stored period rest of this income is dropped. Already deleted by hand: only
 * the series is handed back (when nothing else of it repeats).
 */
export async function unsettleIncome(root: string, due: string, deps: Deps = {}): Promise<void> {
  const repo = deps.repo ?? transactionRepo;
  const id = occurrenceId(root, due);
  // Also a tombstone (the user deleted the settled booking by hand): the series must still wait again.
  const record = await repo.table.get(id);
  if (!record) return;
  const repeat = record.repeat;
  if (record.deletedAt === null) await repo.remove(id);
  const rest = await repo.active().toArray();
  if (rest.some((x) => (x.repeatOf ?? x.id) === root && x.repeat)) return;
  const previous = rest
    .filter((x) => (x.repeatOf ?? x.id) === root)
    .sort((a, b) => occurrenceDue(b).localeCompare(occurrenceDue(a)))[0];
  if (previous && repeat) await repo.update(previous.id, { repeat });
  const stored = await getMeta<StoredPeriodRest>(PERIOD_REST_KEY, deps.database);
  if (stored?.incomeId === id) await deleteMeta(PERIOD_REST_KEY, deps.database);
}

/** "Kommt noch": the two buttons fold away for three days; the sentence stays. */
export interface IncomeLater {
  root: string;
  due: string;
  until: string;
}

export async function setIncomeLater(root: string, due: string, day = todayStr()): Promise<void> {
  await setMeta(INCOME_LATER_KEY, { root, due, until: addDaysStr(day, 3) } satisfies IncomeLater);
}

/** Are the buttons folded away for this occurrence today? */
export const laterActive = (
  later: IncomeLater | undefined,
  root: string,
  due: string,
  day: string,
) => Boolean(later && later.root === root && later.due === due && day < later.until);

/** The main income's last settled occurrence (for Budgets' proposal), or null. */
export async function lastArrivedIncomeOf(): Promise<{ id: string; date: string } | null> {
  const [accounts, txs] = await Promise.all([
    accountRepo.active().toArray(),
    transactionRepo.active().toArray(),
  ]);
  const main = mainIncomeOf(accounts, txs, currenciesOf(accounts)[0]);
  if (!main) return null;
  const head = main.head;
  return { id: head.id, date: head.date };
}
