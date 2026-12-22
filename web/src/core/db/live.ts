import type { Collection } from 'dexie';

type Tombstone = { deletedAt: number | null };

/** Not a tombstone: what every read outside sync, backup and undo wants. */
export const notDeleted = (r: Tombstone): boolean => r.deletedAt === null;

/** Everything that orders or cuts a collection: from then on Dexie has to walk the rows itself. */
const CUTS = ['or', 'limit', 'offset', 'until', 'reverse', 'desc', 'distinct', 'raw'];
const FAST = ['toArray', 'count', 'filter', 'and'];

/**
 * The live (non-deleted) rows of `rows` that pass `keep`: the same as `rows.filter(…)`, only faster to read. Dexie
 * reads a filtered collection with a cursor, one round trip to the database per row; without a filter it asks for all
 * rows at once (`getAll`). So `toArray()`, `count()` and `sortBy()` read the rows together and drop what does not
 * belong afterwards, also after a further `.filter()` (numbers: docs/perf/README.md, 2026-12-22). A collection that is
 * ordered or cut (`.limit(1)`, `.first()`, `.reverse()` …) is an ordinary Dexie collection and stops where it did.
 */
export function live<R extends Tombstone, K>(
  rows: Collection<R, K>,
  keep?: (row: R) => boolean,
): Collection<R, K> {
  const wanted = keep ? (r: R) => notDeleted(r) && keep(r) : notDeleted;
  // The clone gets the filter: a Dexie clone still sees later changes of the collection it came from.
  const filtered = rows.clone().filter(wanted);
  const read = () => rows.toArray((list) => list.filter(wanted));
  const narrow = (more: (row: R) => boolean) => live(rows, keep ? (r) => keep(r) && more(r) : more);
  // Own properties shadow Dexie's methods; `sortBy` goes through `toArray`.
  const own: Record<string, unknown> = {
    toArray: (then?: (list: R[]) => unknown) => (then ? read().then(then) : read()),
    count: (then?: (n: number) => unknown) => {
      const n = read().then((list) => list.length);
      return then ? n.then(then) : n;
    },
    filter: narrow,
    and: narrow,
  };
  for (const name of CUTS)
    own[name] = (...args: unknown[]) => {
      for (const mine of [...CUTS, ...FAST]) Reflect.deleteProperty(filtered, mine);
      return (filtered as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!(...args);
    };
  return Object.assign(filtered, own);
}
