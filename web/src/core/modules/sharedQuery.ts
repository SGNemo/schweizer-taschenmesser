import { Dexie } from 'dexie';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/**
 * One live query per key for any number of hook instances (`useLiveQuery` runs one per instance).
 *
 * The home screen mounts the same contribution hooks several times (calendar items, "Jetzt wichtig",
 * headlines); each instance used to run every module source and re-run it on every write. Here the
 * instances with the same key share one `liveQuery`: it starts with the first subscriber and stops
 * a while (`LINGER_MS`) after the last one has left. Behaviour matches `useLiveQuery`: `undefined` until the first
 * result, the previous result is kept while another key loads, a failing query throws into the
 * nearest error boundary.
 *
 * The key must contain every input of the query (the querier of the first subscriber runs for all).
 */

interface Snapshot<T> {
  has: boolean;
  value?: T;
  error?: unknown;
}

interface Entry<T> {
  snapshot: Snapshot<T>;
  listeners: Set<() => void>;
  refs: number;
  stop?: { unsubscribe(): void };
  /** Pending teardown after the last subscriber left (cancelled when someone subscribes again). */
  timer?: ReturnType<typeof setTimeout>;
  /** Stops the running query until the bulk write ends (`bulkWrite`); nothing while it has no result yet. */
  hold?: () => void;
}

const EMPTY: Snapshot<never> = { has: false };
const registry = new Map<string, Entry<unknown>>();

/**
 * How long an unused query keeps running. Long enough for a look into a module and back: the overview's shared
 * queries (calendar items, "Jetzt wichtig", settings, module states) are then still warm, and the way back draws
 * from them instead of reading everything again (docs/perf/FEEL-2026-12.md: 1.9 s → 1.1 s). A write to its tables
 * ends the lingering at once (`dropStale`): the query re-runs that one time and stops, instead of re-running on
 * every write for two minutes (loading the test data or an import write thousands of times: 13 s → 45 s).
 */
const LINGER_MS = 120_000;

/** Bulk writes running now (`bulkWrite`). */
let bulk = 0;
/** Queries stopped by a bulk write → how each runs again (or ends) once the last one is done. */
const held = new Map<Entry<unknown>, () => void>();

/**
 * Runs `write` (loading the test data, an import: thousands of rows in many transactions) without re-running the shared
 * queries after each of its writes: a query with a result stops at the start and runs once at the end (QA 8, Z8: the
 * overview's queries ran again per table write, which doubled the test-data load at 4×). Its last result stays in view
 * meanwhile. Nested calls end with the outermost one.
 */
export async function bulkWrite<T>(write: () => Promise<T>): Promise<T> {
  if (bulk++ === 0) for (const entry of registry.values()) entry.hold?.();
  try {
    return await write();
  } finally {
    bulk = Math.max(0, bulk - 1);
    if (bulk === 0) {
      const resume = [...held.values()];
      held.clear();
      for (const run of resume) run();
    }
  }
}

/** Keys held by `pinSharedQueries` (key → number of holds): they do not stop while held, however long. */
const pinned = new Map<string, number>();

function lingerThenStop(key: string, entry: Entry<unknown>): void {
  entry.timer = setTimeout(() => {
    if (entry.refs > 0) return;
    entry.stop?.unsubscribe();
    registry.delete(key);
  }, LINGER_MS);
}

/**
 * Holds every shared query that has a subscriber right now: when its subscribers leave, it keeps running until the
 * returned function is called, and lingers from then on. The kept overview (`layout/KeptOverview.tsx`) pins its
 * queries while it is hidden, so the way back draws from them however long the module was open. A write to its tables
 * still ends a held query that has no subscriber (`dropStale`): the way back then reads that one again.
 */
export function pinSharedQueries(): () => void {
  const keys = [...registry].filter(([, entry]) => entry.refs > 0).map(([key]) => key);
  for (const key of keys) pinned.set(key, (pinned.get(key) ?? 0) + 1);
  return () => {
    for (const key of keys) {
      const holds = (pinned.get(key) ?? 1) - 1;
      if (holds > 0) {
        pinned.set(key, holds);
        continue;
      }
      pinned.delete(key);
      const entry = registry.get(key);
      if (entry && entry.refs === 0 && entry.timer === undefined) lingerThenStop(key, entry);
    }
  };
}

function acquire<T>(
  key: string,
  querier: () => Promise<T> | T,
  prepare?: () => Promise<unknown>,
): Entry<T> {
  let entry = registry.get(key) as Entry<T> | undefined;
  if (!entry) {
    const created: Entry<T> = { snapshot: EMPTY, listeners: new Set(), refs: 0 };
    entry = created;
    registry.set(key, created as Entry<unknown>);
    const notify = () => created.listeners.forEach((l) => l());
    // `prepare` runs before the query starts (see `useSharedLiveQuery`); a failure there is not fatal,
    // the query itself reports what is missing.
    let real: { unsubscribe(): void } | undefined;
    let stopped = false;
    // the running query has given a result since it started (a fresh start still owes its first one)
    let delivered = false;
    // During a bulk write (`bulkWrite`) a query with a result does not run again on every write: it waits and runs once
    // at the end. One that has none yet still gives its first result, then waits too.
    const hold = () => {
      real?.unsubscribe();
      real = undefined;
      held.set(created as Entry<unknown>, () => {
        if (stopped || registry.get(key) !== created) return;
        // nobody listens: its kept result is old now (as `dropStale` does on a write); a pinned one too, so the way back
        // to the kept overview reads it again after a bulk write
        if (created.refs === 0) dropStale(key, created);
        else start();
      });
    };
    const start = () => {
      if (stopped || real) return;
      if (bulk > 0 && created.snapshot.has) return hold();
      delivered = false;
      real = Dexie.liveQuery(querier).subscribe(
        (value) => {
          if (dropStale(key, created)) return;
          created.snapshot = { has: true, value };
          delivered = true;
          notify();
          if (bulk > 0) hold();
        },
        (error) => {
          if (dropStale(key, created)) return;
          created.snapshot = { has: false, error };
          notify();
        },
      );
    };
    if (prepare) void prepare().then(start, start);
    else start();
    created.stop = {
      unsubscribe: () => {
        stopped = true;
        held.delete(created as Entry<unknown>);
        real?.unsubscribe();
      },
    };
    created.hold = () => {
      // one still owing its result (restarted by a bulk write that just ended) gives it first, then holds itself
      if (real && delivered) hold();
    };
  }
  if (entry.timer !== undefined) {
    clearTimeout(entry.timer);
    entry.timer = undefined;
  }
  entry.refs++;
  return entry;
}

/**
 * A lingering query (no subscriber, a result already given) that runs again was re-run by a write to its tables:
 * its kept result is old now. Stop it and forget it; the next subscriber starts it afresh. A first result that
 * arrives while nobody listens (a mount and unmount before it) is kept: it is current.
 */
function dropStale(key: string, entry: Entry<unknown>): boolean {
  if (entry.refs > 0 || (!entry.snapshot.has && entry.snapshot.error === undefined)) return false;
  if (entry.timer !== undefined) clearTimeout(entry.timer);
  entry.stop?.unsubscribe();
  if (registry.get(key) === entry) registry.delete(key);
  return true;
}

function release(key: string): void {
  const entry = registry.get(key);
  if (!entry) return;
  entry.refs--;
  if (entry.refs > 0) return;
  // A failed query does not linger: the next subscriber starts it again instead of being thrown the old error.
  if (entry.snapshot.error !== undefined) {
    entry.stop?.unsubscribe();
    registry.delete(key);
    return;
  }
  if (pinned.has(key)) return;
  lingerThenStop(key, entry);
}

/** Number of running shared queries (tests). */
export const sharedQueryCount = (): number => registry.size;

/**
 * Stops every shared query (tests: `vitest.setup.ts` after each test). A query lingering from the last test would
 * hand the next one its value for a moment, while that test already cleared the tables.
 */
export function resetSharedQueries(): void {
  for (const entry of registry.values()) {
    if (entry.timer !== undefined) clearTimeout(entry.timer);
    entry.stop?.unsubscribe();
  }
  registry.clear();
  pinned.clear();
  held.clear();
  bulk = 0;
}

/**
 * `prepare` (optional) finishes before the query first runs. Use it for the lazy `import()`s the
 * querier awaits: a live query whose first run awaits a module that is still being fetched does not
 * track the table reads after that await (the zone is lost on a native await of a pending import), so
 * it would never re-run when the data changes. With the modules loaded first, the first run only
 * awaits cached ones.
 */
export function useSharedLiveQuery<T>(
  key: string,
  querier: () => Promise<T> | T,
  prepare?: () => Promise<unknown>,
): T | undefined {
  // The last result is kept while a new key is loading, like `useLiveQuery` does for new deps.
  const [kept, setKept] = useState<{ has: boolean; value?: T }>({ has: false });
  // The querier of the latest render runs when this subscriber is the one that starts the query.
  const querierRef = useRef(querier);
  const prepareRef = useRef(prepare);
  useEffect(() => {
    querierRef.current = querier;
    prepareRef.current = prepare;
  });

  const subscribe = useCallback(
    (onChange: () => void) => {
      // Must be an `async` function: Dexie only keeps its read tracking across the `await`s inside the
      // query when `liveQuery` is given a native async function; a plain wrapper silently loses it and
      // the query never re-runs when the data changes.
      const entry = acquire<T>(
        key,
        async () => querierRef.current(),
        prepareRef.current ? () => prepareRef.current!() : undefined,
      );
      entry.listeners.add(onChange);
      // The query may have produced its first result before this subscriber was attached.
      if (entry.snapshot !== EMPTY) onChange();
      return () => {
        entry.listeners.delete(onChange);
        release(key);
      };
    },
    [key],
  );
  const getSnapshot = useCallback(
    () => (registry.get(key)?.snapshot ?? EMPTY) as Snapshot<T>,
    [key],
  );

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (snapshot.error !== undefined) throw snapshot.error;
  if (snapshot.has && (!kept.has || kept.value !== snapshot.value))
    setKept({ has: true, value: snapshot.value });
  if (snapshot.has) return snapshot.value;
  return kept.has ? kept.value : undefined;
}

/** One part of `useSharedLiveQueries`: its own shared query (same rules as `useSharedLiveQuery`). */
export interface SharedPart<T> {
  key: string;
  querier: () => Promise<T> | T;
  prepare?: () => Promise<unknown>;
}

const SEP = '\u0000';

/**
 * Several shared queries as one value: the parts' results in order, `undefined` until every part has one (the last
 * complete value is kept meanwhile, like `useSharedLiveQuery`). Each part runs and re-runs on its own: a write re-runs
 * only the parts that read what changed, not all of them ("Jetzt wichtig": a source that notes something in `_meta`
 * used to re-run every module's source, QA 8 Z1). A part shared with another hook (same key) runs once for both.
 */
export function useSharedLiveQueries<T>(
  /** `undefined`: nothing runs and the value is `undefined` (its inputs are not known yet). */
  parts: readonly SharedPart<T>[] | undefined,
): T[] | undefined {
  // `null`: no parts at all (not the same as none: that is an empty result at once)
  const keys = parts ? parts.map((p) => p.key).join(SEP) : null;
  // The latest parts by key: a query started by this hook runs its key's latest querier. Set before the subscription
  // below runs (effects run in order).
  const latest = useRef(new Map<string, SharedPart<T>>());
  useEffect(() => {
    latest.current = new Map((parts ?? []).map((p) => [p.key, p]));
  });
  const [kept, setKept] = useState<{ has: boolean; value?: T[] }>({ has: false });

  const subscribe = useCallback(
    (onChange: () => void) => {
      if (keys === null) return () => {};
      const list = keys ? keys.split(SEP) : [];
      const entries = list.map((key) => {
        const part = latest.current.get(key)!;
        const current = () => latest.current.get(key) ?? part;
        const entry = acquire<T>(
          key,
          async () => current().querier(),
          part.prepare ? () => current().prepare!() : undefined,
        );
        entry.listeners.add(onChange);
        return entry;
      });
      if (entries.some((e) => e.snapshot !== EMPTY)) onChange();
      return () => {
        entries.forEach((entry, i) => {
          entry.listeners.delete(onChange);
          release(list[i]!);
        });
      };
    },
    [keys],
  );
  // The combined snapshot changes only when a part's does (`useSyncExternalStore` needs a stable value).
  const memo = useRef<{ keys: string; parts: Snapshot<T>[]; out: Snapshot<T[]> }>(undefined);
  const getSnapshot = useCallback((): Snapshot<T[]> => {
    if (keys === null) return EMPTY;
    const snaps = (keys ? keys.split(SEP) : []).map(
      (key) => (registry.get(key)?.snapshot ?? EMPTY) as Snapshot<T>,
    );
    const m = memo.current;
    if (m && m.keys === keys && m.parts.every((s, i) => s === snaps[i])) return m.out;
    const failed = snaps.find((s) => s.error !== undefined);
    const out: Snapshot<T[]> = failed
      ? { has: false, error: failed.error }
      : snaps.every((s) => s.has)
        ? { has: true, value: snaps.map((s) => s.value as T) }
        : EMPTY;
    memo.current = { keys, parts: snaps, out };
    return out;
  }, [keys]);

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (snapshot.error !== undefined) throw snapshot.error;
  if (snapshot.has && (!kept.has || kept.value !== snapshot.value))
    setKept({ has: true, value: snapshot.value });
  if (snapshot.has) return snapshot.value;
  return kept.has ? kept.value : undefined;
}
