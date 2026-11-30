import { db } from '@/core/db/db';
import { FOCUS_SESSION_KEY } from '@/core/focus/state';
import { START_KEY } from '../actions';
import { OVERLOAD_WEEK_KEY } from '../overload';
import { DAY_KEY, THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../pageKeys';
import { PASS_DISMISSED_KEY, PASS_DRAFT_KEY, PASS_KNOWN_KEY } from '../pass';
import { ROOM_FOLD_KEY, ROUTINES_FOLD_KEY, ROUTINES_OFFER_KEY } from '../room';
import { LAST_RUN_KEY } from '../run';
import { TOPIC_FILTER_KEY, TOPIC_LAST_KEY } from '../topic';

/**
 * The write spy, per `_meta` key (planner day room, hand-off 00-common „Every package proves“ 2): the planner writes
 * only its own tables, `_links`, its settings and the device-local keys below. Every package adds its keys here.
 */
export const PLANNER_META_KEYS: readonly string[] = [
  LAST_RUN_KEY,
  START_KEY,
  DAY_KEY,
  WEEK_CHECK_KEY,
  THEN_WIDE_KEY,
  THEN_NARROW_KEY,
  OVERLOAD_WEEK_KEY,
  TOPIC_FILTER_KEY,
  TOPIC_LAST_KEY,
  // Package 1a.
  ROOM_FOLD_KEY,
  // Package 2a.
  ROUTINES_FOLD_KEY,
  ROUTINES_OFFER_KEY,
  // Package 3.
  PASS_KNOWN_KEY,
  PASS_DRAFT_KEY,
  PASS_DISMISSED_KEY,
];

/** A round (`core/focus`): core's key, it may hold a title as today. Allowed only where a round starts or ends. */
export const ROUND_META_KEYS: readonly string[] = [FOCUS_SESSION_KEY];

export interface Written {
  /** Tables whose rows changed, `_meta` left out (its keys are in `meta`). */
  tables: string[];
  /** `_meta` keys written, changed or deleted. */
  meta: string[];
}

const snapTables = async () =>
  Object.fromEntries(
    await Promise.all(
      db.tables
        .filter((t) => t.name !== '_meta')
        .map(async (t) => [t.name, JSON.stringify(await t.toArray())] as const),
    ),
  );
const snapMeta = async () =>
  Object.fromEntries(
    (await db.table<{ key: string; value: unknown }>('_meta').toArray()).map((r) => [
      r.key,
      JSON.stringify(r.value),
    ]),
  );

/** What `fn` wrote: the tables (without `_meta`) and the `_meta` keys, each sorted. */
export async function written(fn: () => Promise<unknown>): Promise<Written> {
  const [tables, meta] = [await snapTables(), await snapMeta()];
  await fn();
  const [afterTables, afterMeta] = [await snapTables(), await snapMeta()];
  return {
    tables: Object.keys(afterTables)
      .filter((k) => afterTables[k] !== tables[k])
      .sort(),
    meta: [...new Set([...Object.keys(meta), ...Object.keys(afterMeta)])]
      .filter((k) => meta[k] !== afterMeta[k])
      .sort(),
  };
}

/** The `_meta` keys of `w` that the planner may not write (`allow` adds a package's or a round's keys). */
export const foreignMeta = (w: Written, allow: readonly string[] = []): string[] =>
  w.meta.filter((k) => !PLANNER_META_KEYS.includes(k) && !allow.includes(k));
