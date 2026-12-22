/**
 * "Zuletzt gelöscht": lists what was deleted lately (tombstones inside the window), restores it
 * and removes it for good. Only an allow-list of collections takes part; the password vault
 * (`accounts`) never does. Restoring is a normal repo write (a field op that syncs like any edit);
 * removing for good is the same local clean-up `purgeTombstones` does after 90 days.
 */
import { z } from 'zod';
import { deleteBlob } from '@/core/blobs';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createRepo } from '@/core/db/repo';
import { isRestorable } from '@/core/db/trash';
import { formatMoney } from '@/core/money';
import { hasSyncConfig } from '@/core/sync/service';
import { formatDay } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { trashRetentionMs } from './settings';

export type TrashKind =
  | 'document'
  | 'subscription'
  | 'event'
  | 'reminder'
  | 'todo'
  | 'note'
  | 'bookmark'
  | 'list'
  | 'pantry'
  | 'person'
  | 'gift'
  | 'invoice'
  | 'budget'
  | 'goal'
  | 'account'
  | 'booking'
  | 'habit'
  | 'session'
  | 'place'
  | 'route'
  | 'routine'
  | 'training'
  | 'trainingTemplate'
  | 'meal'
  | 'feed';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** First non-empty line of a text, for records without a real title (a note with only a body). */
const firstLine = (v: unknown): string =>
  str(v)
    .split('\n')
    .find((l) => l.trim() !== '')
    ?.trim() ?? '';

interface TrashCollection {
  table: string;
  title: (row: Record<string, unknown>) => string;
  kind: (row: Record<string, unknown>) => TrashKind;
  /** Extra clean-up when the record is removed for good. */
  onPurge?: (id: string) => Promise<void>;
  /**
   * Rows that are deleted together with this record (an account's bookings, a habit's days, a ToDo's
   * subtasks in the same table): restored with it. A child row is listed on its own only while the
   * parent it names is active.
   */
  children?: { table: string; parentKey: string };
  /** Rows that are never offered (imported or automatically booked data). */
  skip?: (row: Record<string, unknown>) => boolean;
  /** Rows sharing a value of this field are one entry (both halves of a transfer): listed once, restored together. */
  group?: string;
}

/** Children deleted up to this long before their parent count as deleted together with it. */
const TOGETHER_MS = 60_000;
/** One bulk delete stamps its rows one after the other, so a child can be a moment later than its parent. */
const AFTER_PARENT_MS = 1000;

/**
 * The collections that show up in "Zuletzt gelöscht": what people create by hand. Passwords
 * (`accounts`) never do; neither do bulk or derived data (imported bank transactions, automatic
 * bookings, list items, caches). Left out on purpose: notebooks (deleting one keeps its pages, so it would come back
 * empty) and chats (the setting "Alte Chats löschen nach" removes them in bulk, and they should stay gone).
 */
export const TRASH_COLLECTIONS: readonly TrashCollection[] = [
  {
    table: 'vault_document',
    title: (r) => String(r.title ?? ''),
    kind: () => 'document',
    onPurge: (id) => deleteBlob(id),
  },
  {
    table: 'subscriptions_subscription',
    title: (r) => String(r.name ?? ''),
    kind: () => 'subscription',
  },
  {
    table: 'todos_list',
    title: (r) => str(r.name),
    kind: () => 'list',
    children: { table: 'todos_task', parentKey: 'listId' },
  },
  {
    table: 'todos_task',
    title: (r) => str(r.title),
    kind: () => 'todo',
    children: { table: 'todos_task', parentKey: 'parentId' },
  },
  {
    table: 'notes_note',
    title: (r) => str(r.title).trim() || firstLine(r.body),
    kind: () => 'note',
  },
  { table: 'bookmarks_item', title: (r) => str(r.title), kind: () => 'bookmark' },
  {
    table: 'lists_list',
    title: (r) => str(r.name),
    kind: () => 'list',
    children: { table: 'lists_item', parentKey: 'listId' },
  },
  { table: 'pantry_item', title: (r) => str(r.name), kind: () => 'pantry' },
  {
    table: 'people_person',
    title: (r) => str(r.name),
    kind: () => 'person',
    children: { table: 'people_gift', parentKey: 'personId' },
  },
  { table: 'people_gift', title: (r) => str(r.title), kind: () => 'gift' },
  { table: 'invoices_invoice', title: (r) => str(r.payee), kind: () => 'invoice' },
  { table: 'budgets_budget', title: (r) => str(r.name), kind: () => 'budget' },
  {
    table: 'budgets_goal',
    title: (r) => str(r.name),
    kind: () => 'goal',
    children: { table: 'budgets_deposit', parentKey: 'goalId' },
  },
  {
    table: 'calendar_event',
    title: (r) => String(r.title ?? ''),
    kind: (r) => (r.kind === 'reminder' ? 'reminder' : 'event'),
  },
  {
    table: 'finance_account',
    title: (r) => str(r.name),
    kind: () => 'account',
    children: { table: 'finance_transaction', parentKey: 'accountId' },
  },
  {
    table: 'finance_transaction',
    title: (r) =>
      str(r.payee).trim() ||
      str(r.note).trim() ||
      formatMoney(typeof r.amountMinor === 'number' ? r.amountMinor : 0),
    kind: () => 'booking',
    // Bank imports (`imp-…` ids) and bookings made by other modules stay out, as before.
    skip: (r) => String(r.id).startsWith('imp-') || r.sourceRef !== undefined,
    group: 'transferId',
  },
  {
    table: 'habits_goal',
    title: (r) => str(r.name),
    kind: () => 'habit',
    children: { table: 'habits_entry', parentKey: 'goalId' },
  },
  {
    table: 'timetrack_session',
    title: (r) =>
      str(r.note).trim() || `${formatDay(str(r.date), 'd. MMM yyyy')} ${str(r.startTime)}`,
    kind: () => 'session',
  },
  { table: 'maps_place', title: (r) => str(r.name), kind: () => 'place' },
  { table: 'maps_route', title: (r) => str(r.name), kind: () => 'route' },
  { table: 'routines_routine', title: (r) => str(r.name), kind: () => 'routine' },
  {
    table: 'fitness_session',
    title: (r) => str(r.title).trim() || formatDay(str(r.date), 'd. MMM yyyy'),
    kind: () => 'training',
  },
  { table: 'fitness_template', title: (r) => str(r.title), kind: () => 'trainingTemplate' },
  { table: 'fitness_meal', title: (r) => str(r.text), kind: () => 'meal' },
  { table: 'feeds_feed', title: (r) => str(r.title), kind: () => 'feed' },
];

export interface TrashEntry {
  table: string;
  id: string;
  title: string;
  kind: TrashKind;
  deletedAt: number;
  /** Whole days left in the window (at least 1 while it can be restored). */
  daysLeft: number;
}

const QUEUE_KEY = 'trash.queued';
const DAY_MS = 24 * 3600_000;

const meta = (database: TaschenmesserDB) =>
  database.table<{ key: string; value: unknown }, string>('_meta');

async function readQueue(database: TaschenmesserDB): Promise<string[]> {
  const row = await meta(database).get(QUEUE_KEY);
  return Array.isArray(row?.value) ? (row.value as string[]) : [];
}
const writeQueue = (database: TaschenmesserDB, value: string[]) =>
  meta(database).put({ key: QUEUE_KEY, value });

const keyOf = (table: string, id: string) => `${table}|${id}`;

/** Deleted records inside the window, newest deletion first; ones waiting to be removed are hidden. */
export async function listTrash(
  database: TaschenmesserDB = defaultDb,
  at: number = now(),
  retentionMs?: number,
): Promise<TrashEntry[]> {
  const window = retentionMs ?? (await trashRetentionMs());
  const queued = new Set(await readQueue(database));
  // Child rows (an account's bookings) are only offered on their own while their parent is active.
  const activeParents = new Map<string, { key: string; ids: Set<string> }[]>();
  for (const c of TRASH_COLLECTIONS) {
    if (!c.children) continue;
    const ids = (await database
      .table<{ id: string; deletedAt: number | null }, string>(c.table)
      .filter((r) => r.deletedAt === null)
      .primaryKeys()) as string[];
    const known = activeParents.get(c.children.table) ?? [];
    activeParents.set(c.children.table, [
      ...known,
      { key: c.children.parentKey, ids: new Set(ids) },
    ]);
  }
  const out: TrashEntry[] = [];
  for (const c of TRASH_COLLECTIONS) {
    const parents = activeParents.get(c.table) ?? [];
    const parentGone = (r: Record<string, unknown>) =>
      parents.some(({ key, ids }) => typeof r[key] === 'string' && !ids.has(r[key]));
    const rows = await database
      .table<Record<string, unknown> & { id: string; deletedAt: number | null }, string>(c.table)
      .filter((r) => isRestorable(r.deletedAt, at, window))
      .toArray();
    const groups = new Set<unknown>();
    for (const r of rows) {
      if (queued.has(keyOf(c.table, r.id))) continue;
      if (c.skip?.(r)) continue;
      if (parentGone(r)) continue;
      const group = c.group ? r[c.group] : undefined;
      if (group !== undefined && group !== null) {
        if (groups.has(group)) continue;
        groups.add(group);
      }
      const deletedAt = r.deletedAt as number;
      out.push({
        table: c.table,
        id: r.id,
        title: c.title(r),
        kind: c.kind(r),
        deletedAt,
        daysLeft: Math.max(1, Math.ceil((deletedAt + window - at) / DAY_MS)),
      });
    }
  }
  return out.sort((a, b) => b.deletedAt - a.deletedAt);
}

/** The other rows of a group (the other half of a transfer) deleted together with `row`. */
async function groupMates(
  database: TaschenmesserDB,
  c: TrashCollection,
  row: Record<string, unknown> | undefined,
): Promise<string[]> {
  const group = c.group ? row?.[c.group] : undefined;
  const deletedAt = row?.deletedAt;
  if (group === undefined || group === null || typeof deletedAt !== 'number') return [];
  return (await database
    .table<Record<string, unknown> & { id: string }, string>(c.table)
    .filter(
      (r) =>
        r.id !== row!.id &&
        r[c.group!] === group &&
        typeof r.deletedAt === 'number' &&
        Math.abs(r.deletedAt - deletedAt) <= TOGETHER_MS,
    )
    .primaryKeys()) as string[];
}

/** Brings a record back (a repo write, so it syncs and can be undone with Ctrl+Z). */
export async function restoreEntry(
  entry: Pick<TrashEntry, 'table' | 'id'>,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  const c = TRASH_COLLECTIONS.find((x) => x.table === entry.table);
  if (!c) throw new Error(`${entry.table} is not part of "Zuletzt gelöscht"`);
  const repo = createRepo(entry.table, z.looseObject({}), database);
  const row = (await repo.table.get(entry.id)) as Record<string, unknown> | undefined;
  const deletedAt = row?.deletedAt;
  const mates = await groupMates(database, c, row);
  await repo.restore(entry.id);
  for (const id of mates) await repo.restore(id); // the other half of a transfer
  if (typeof deletedAt !== 'number' || !c.children) return;
  // The rows deleted together with it (`deleteAccount` removes the bookings first, then the account).
  const { table, parentKey } = c.children;
  const kids = createRepo(table, z.looseObject({}), database);
  const ids = (await kids.table
    .filter(
      (r) =>
        (r as Record<string, unknown>)[parentKey] === entry.id &&
        typeof r.deletedAt === 'number' &&
        r.deletedAt >= deletedAt - TOGETHER_MS &&
        r.deletedAt <= deletedAt + AFTER_PARENT_MS,
    )
    .primaryKeys()) as string[];
  for (const id of ids) await kids.restore(id);
}

/**
 * Removes deleted rows of one table locally. When a sync server is set up and a deletion has not reached it yet, the
 * row must stay until it has (otherwise other devices would never learn of the deletion): it is returned, stays
 * hidden and is removed by the next `flushPurgeQueue`.
 */
async function purgeNow(
  database: TaschenmesserDB,
  table: string,
  ids: readonly string[],
  syncOn: boolean,
): Promise<string[]> {
  const outbox = database.table('_outbox');
  const unsent = syncOn ? await outbox.bulkGet(ids.map((id) => [table, id])) : [];
  const waiting = ids.filter((_, i) => unsent[i]);
  const gone = ids.filter((_, i) => !unsent[i]);
  await database.table(table).bulkDelete(gone);
  await outbox.bulkDelete(gone.map((id) => [table, id]));
  const onPurge = TRASH_COLLECTIONS.find((c) => c.table === table)?.onPurge;
  if (onPurge) for (const id of gone) await onPurge(id);
  return waiting;
}

/** The tables rows may be removed from here: the listed ones and their children. */
const PURGE_TABLES: ReadonlySet<string> = new Set(
  TRASH_COLLECTIONS.flatMap((c) => (c.children ? [c.table, c.children.table] : [c.table])),
);

const byTable = (rows: readonly (readonly [string, string])[]): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  for (const [table, id] of rows) map.set(table, [...(map.get(table) ?? []), id]);
  return map;
};

/** Removes entries that were waiting for the sync server. Returns how many are still waiting. */
export async function flushPurgeQueue(database: TaschenmesserDB = defaultDb): Promise<number> {
  const queue = await readQueue(database);
  if (queue.length === 0) return 0;
  const syncOn = await hasSyncConfig(database);
  const left: string[] = [];
  for (const [table, ids] of byTable(queue.map((k) => k.split('|') as [string, string])))
    left.push(
      ...(PURGE_TABLES.has(table) ? await purgeNow(database, table, ids, syncOn) : ids).map((id) =>
        keyOf(table, id),
      ),
    );
  await writeQueue(database, left);
  return left.length;
}

/** The deleted rows below `ids` (bookings of an account, subtasks of a ToDo, …), at any depth. */
async function deletedBelow(
  database: TaschenmesserDB,
  table: string,
  ids: readonly string[],
): Promise<[string, string][]> {
  const kids = TRASH_COLLECTIONS.find((c) => c.table === table)?.children;
  const out: [string, string][] = [];
  const seen = new Set(ids);
  let level: readonly string[] = kids ? ids : [];
  while (kids && level.length > 0) {
    const parents = new Set(level);
    const found = (
      (await database
        .table<Record<string, unknown> & { id: string }, string>(kids.table)
        .filter((r) => typeof r.deletedAt === 'number' && parents.has(r[kids.parentKey] as string))
        .primaryKeys()) as string[]
    ).filter((id) => kids.table !== table || !seen.has(id));
    for (const id of found) {
      seen.add(id);
      out.push([kids.table, id]);
    }
    // Only a table that is its own child (subtasks) goes on at this level; another one brings its own children.
    if (kids.table !== table) {
      out.push(...(await deletedBelow(database, kids.table, found)));
      break;
    }
    level = found;
  }
  return out;
}

/**
 * "Endgültig löschen": the record and everything that was deleted with it. Returns false when something waits for
 * the next sync.
 */
export async function purgeEntry(
  entry: Pick<TrashEntry, 'table' | 'id'>,
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  const c = TRASH_COLLECTIONS.find((x) => x.table === entry.table);
  if (!c) throw new Error(`${entry.table} is not part of "Zuletzt gelöscht"`);
  const syncOn = await hasSyncConfig(database);
  // The other half of a transfer goes with it, otherwise it would show up as a new entry.
  const mates = await groupMates(database, c, await database.table(c.table).get(entry.id));
  const own = [entry.id, ...mates];
  const rows = [
    ...(await deletedBelow(database, c.table, own)),
    ...own.map((id): [string, string] => [c.table, id]),
  ];
  const waiting: string[] = [];
  // Children first: should it stop halfway, the entry is still listed and can be removed again.
  for (const [table, ids] of byTable(rows))
    for (const id of await purgeNow(database, table, [...new Set(ids)], syncOn))
      waiting.push(keyOf(table, id));
  if (waiting.length === 0) return true;
  await writeQueue(database, [...new Set([...(await readQueue(database)), ...waiting])]);
  return false;
}
