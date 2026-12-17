/**
 * "Später": a notification that was answered with a delay. The entries live in the synced table
 * `_snoozes`, so "Am PC" works across devices: the entry fires once on the desktop app and is
 * removed there (and, by sync, everywhere). Pure helpers here, storage at the bottom.
 */
import { z } from 'zod';
import type { DueNotification } from '@/core/modules/types';
import type { PlatformKind } from '@/core/platform/types';
import { hashId } from '@/core/db/hashId';
import { createRepo, type Repo } from '@/core/db/repo';
import { getSettings, updateSettings } from '@/core/settings/settings';
import { now } from '@/core/time/now';
import { baseKey, DAY_TURN_HOUR } from './policy';
import { sourceOf } from './source';

export const REMINDERS_SCOPE = 'reminders';
export const SNOOZE_OPTIONS = ['10min', '15min', '1h', 'evening', 'tomorrow', 'pc'] as const;
export type SnoozeOption = (typeof SNOOZE_OPTIONS)[number];

const MINUTE = 60_000;
/** Hour of day "Heute Abend" and the earliest hour after which it is no longer offered. */
const EVENING_HOUR = 18;
const TOMORROW_HOUR = 9;
const MAX_ENTRIES = 50;

const entrySchema = z.object({
  id: z.string(),
  until: z.number(),
  title: z.string(),
  body: z.string().optional(),
  url: z.string().optional(),
  /** Fire on the desktop app only ("Wenn ich am PC bin"). */
  desktopOnly: z.boolean().optional(),
  /** Module the reminder came from: stays silent while that module is switched off. */
  source: z.string().optional(),
});
export type SnoozeEntry = z.infer<typeof entrySchema>;
/** The frozen array of older apps (settings scope `reminders`), read through until it is empty. */
const legacySchema = z.object({ snoozed: z.array(entrySchema).max(MAX_ENTRIES) });

/** When the option ends, given the current time (local clock). */
export function snoozeUntil(option: SnoozeOption, at: number): number {
  const d = new Date(at);
  switch (option) {
    case '10min':
      return at + 10 * MINUTE;
    case '15min':
      return at + 15 * MINUTE;
    case '1h':
      return at + 60 * MINUTE;
    case 'evening':
      d.setHours(EVENING_HOUR, 0, 0, 0);
      return d.getTime();
    case 'tomorrow':
      if (d.getHours() >= DAY_TURN_HOUR) d.setDate(d.getDate() + 1);
      d.setHours(TOMORROW_HOUR, 0, 0, 0);
      return d.getTime();
    case 'pc':
      return at;
  }
}

/**
 * The options that make sense right now: "Heute Abend" only during the day, "Am PC" only away from it. A reminder
 * whose source moves its own time (`ownAnswer`, a planner time) offers "+15 Min" instead of "In 10 Min" and no
 * "Am PC" (the time belongs to a day, not to a device); every other reminder keeps the options it had.
 */
export function snoozeOptions(
  at: number,
  platform: PlatformKind,
  ownAnswer = false,
): SnoozeOption[] {
  return SNOOZE_OPTIONS.filter((o) => {
    if (o === '10min') return !ownAnswer;
    if (o === '15min') return ownAnswer;
    // Before 4:00 the night still belongs to yesterday: "Heute Abend" would come after "Morgen früh".
    if (o === 'evening') {
      const h = new Date(at).getHours();
      return h >= DAY_TURN_HOUR && h < EVENING_HOUR - 1;
    }
    if (o === 'pc') return !ownAnswer && platform !== 'desktop';
    return true;
  });
}

/**
 * Entries due in (from, to] on this platform; "Am PC" entries fire at the next check on the desktop
 * app. With `activeModules`, entries of a module not in it stay silent (entries without a source fire).
 */
export function snoozedDue(
  entries: readonly SnoozeEntry[],
  range: { from: number; to: number },
  platform: PlatformKind,
  activeModules?: ReadonlySet<string>,
): DueNotification[] {
  return entries.flatMap((e) => {
    if (e.source && activeModules && !activeModules.has(e.source)) return [];
    if (e.desktopOnly) {
      return platform === 'desktop' && e.until <= range.to
        ? [{ key: `snooze:${e.id}`, at: range.to, title: e.title, body: e.body, url: e.url }]
        : [];
    }
    return e.until > range.from && e.until <= range.to
      ? [{ key: `snooze:${e.id}`, at: e.until, title: e.title, body: e.body, url: e.url }]
      : [];
  });
}

/* --------------------------------- storage (synced) --------------------------------- */

/**
 * One row per entry in the synced system table `_snoozes` (before: one array field `snoozed` in the
 * settings scope `reminders`). Why rows: an array is one last-write-wins field, so two devices that
 * snooze at the same time lose one entry; rows merge. The entry id (`<key>@<until>`, also the
 * notification key `snooze:<id>`) is a value of the row (`ref`); the row id is its hash, because a
 * record id travels in clear.
 *
 * Transition: the old array is frozen for new reads but still written alongside (older apps – a
 * desktop exe that lags behind – keep seeing "Später" entries), and read through: an array entry
 * counts while no row – live or removed – has its id. Removing an entry tombstones the row and strips
 * the array entry, so the removal reaches new and old apps alike.
 */
export const SNOOZES_TABLE = '_snoozes';

const rowSchema = entrySchema.omit({ id: true }).extend({ ref: z.string() });
type SnoozeRow = z.infer<typeof rowSchema>;

const repo = (): Repo<SnoozeRow> => createRepo(SNOOZES_TABLE, rowSchema);

/** The row id of an entry id (`<key>@<until>`). */
export const snoozeRowId = (id: string): Promise<string> => hashId(['snooze', id], 16);

const DAY = 24 * 60 * MINUTE;
/** Entries of the past day stay (late devices still fire them); "Am PC" waits up to 30 days for the PC. */
const current = (e: { until: number; desktopOnly?: boolean }, at: number): boolean =>
  e.until > at - (e.desktopOnly ? 30 * DAY : DAY);

const toEntry = ({
  ref,
  until,
  title,
  body,
  url,
  desktopOnly,
  source,
}: SnoozeRow): SnoozeEntry => ({
  id: ref,
  until,
  title,
  ...(body !== undefined ? { body } : {}),
  ...(url !== undefined ? { url } : {}),
  ...(desktopOnly !== undefined ? { desktopOnly } : {}),
  ...(source !== undefined ? { source } : {}),
});

const legacyList = async (): Promise<SnoozeEntry[]> =>
  (await getSettings(REMINDERS_SCOPE, legacySchema, { snoozed: [] })).snoozed;

export async function getSnoozed(at: number = now()): Promise<SnoozeEntry[]> {
  const rows = await repo().table.toArray();
  const known = new Set(rows.map((r) => r.id));
  const live = rows.filter((r) => r.deletedAt === null && current(r, at)).map(toEntry);
  const legacy: SnoozeEntry[] = [];
  for (const e of await legacyList())
    if (current(e, at) && !known.has(await snoozeRowId(e.id))) legacy.push(e);
  return [...live, ...legacy];
}

/** Changes the array older apps read, in one queued step; old entries are dropped on the way. */
const changeLegacy = (at: number, fn: (all: SnoozeEntry[]) => SnoozeEntry[]): Promise<void> =>
  updateSettings(REMINDERS_SCOPE, (values) => {
    const parsed = legacySchema.safeParse({ snoozed: [], ...values });
    // An array this app cannot read is left alone for the older app that wrote it.
    if (!parsed.success) return undefined;
    const all = parsed.data.snoozed;
    const next = fn(all.filter((e) => current(e, at))).slice(-MAX_ENTRIES);
    const same = next.length === all.length && next.every((e, i) => e === all[i]);
    return same ? undefined : { snoozed: next };
  });

export async function snoozeNotification(
  n: { key: string; title: string; body?: string; url?: string },
  option: SnoozeOption,
  at: number = now(),
): Promise<SnoozeEntry> {
  const until = snoozeUntil(option, at);
  const source = sourceOf(n.key) ?? sourceOf(baseKey(n.key));
  const entry: SnoozeEntry = {
    id: `${n.key}@${until}`,
    until,
    title: n.title,
    ...(n.body ? { body: n.body } : {}),
    ...(n.url ? { url: n.url } : {}),
    ...(option === 'pc' ? { desktopOnly: true } : {}),
    ...(source ? { source } : {}),
  };
  const { id: ref, ...data } = entry;
  const id = await snoozeRowId(ref);
  const r = repo();
  // The same "Später" twice is one row; a removed one comes back (restored first, then filled).
  const existing = await r.table.get(id);
  if (existing && existing.deletedAt !== null) await r.restore(id);
  await r.upsert(id, { ...data, ref });
  // Old entries are dropped on every write; the table stays small.
  const old = await r
    .active()
    .filter((e) => !current(e, at))
    .primaryKeys();
  if (old.length > 0) await r.removeMany(old);
  await changeLegacy(at, (all) => [...all.filter((e) => e.id !== ref), entry]);
  return entry;
}

/** Removes an entry once it was shown (`snooze:<id>` keys are accepted too). */
export async function removeSnoozed(idOrKey: string, at: number = now()): Promise<void> {
  const ref = idOrKey.replace(/^snooze:/, '');
  const id = await snoozeRowId(ref);
  const r = repo();
  const row = await r.table.get(id);
  if (row?.deletedAt === null) await r.remove(id);
  else if (!row) {
    // An entry only in the old array: the tombstone row makes the removal a fact that syncs.
    const legacy = (await legacyList()).find((e) => e.id === ref);
    if (legacy) {
      const { id: _id, ...data } = legacy;
      await r.create({ ...data, ref }, { id });
      await r.remove(id);
    }
  }
  await changeLegacy(at, (all) => all.filter((e) => e.id !== ref));
}
