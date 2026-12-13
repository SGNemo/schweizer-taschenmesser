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
import type { Stored } from '@/core/db/types';
import { getSettings, updateSettings } from '@/core/settings/settings';
import { now } from '@/core/time/now';
import { baseKey, DAY_TURN_HOUR } from './policy';
import { sourceOf } from './source';

export const REMINDERS_SCOPE = 'reminders';
export const SNOOZE_OPTIONS = ['10min', '1h', 'evening', 'tomorrow', 'pc'] as const;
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

/** The options that make sense right now: "Heute Abend" only before the evening, "Am PC" only away from it. */
export function snoozeOptions(at: number, platform: PlatformKind): SnoozeOption[] {
  return SNOOZE_OPTIONS.filter((o) => {
    if (o === 'evening') return new Date(at).getHours() < EVENING_HOUR - 1;
    if (o === 'pc') return platform !== 'desktop';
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
 * snooze at the same time lose one entry; rows merge. The row id is a hash of the entry id (the
 * reminder key and the time), because a record id travels in clear.
 *
 * The old array is frozen (older apps keep writing it) and read through: an entry in it counts while
 * no row – live or removed – has its id. Removing such an entry writes the row as a tombstone and
 * strips the array entry, so the removal syncs to new and old apps alike.
 */
export const SNOOZES_TABLE = '_snoozes';

const rowSchema = entrySchema.omit({ id: true });
type SnoozeRow = z.infer<typeof rowSchema>;

const repo = (): Repo<SnoozeRow> => createRepo(SNOOZES_TABLE, rowSchema);

const ROW_ID_RE = /^[0-9a-f]{32}$/;
/** The row id of an entry id (`<key>@<until>`); a row id stays as it is. */
export const snoozeRowId = async (id: string): Promise<string> =>
  ROW_ID_RE.test(id) ? id : hashId(['snooze', id], 16);

const DAY = 24 * 60 * MINUTE;
/** Entries of the past day stay (late devices still fire them); older ones are gone. */
const current = (e: { until: number; desktopOnly?: boolean }, at: number): boolean =>
  !!e.desktopOnly || e.until > at - DAY;

const toEntry = ({ id, until, title, body, url, desktopOnly, source }: Stored<SnoozeRow>) => ({
  id,
  until,
  title,
  ...(body !== undefined ? { body } : {}),
  ...(url !== undefined ? { url } : {}),
  ...(desktopOnly !== undefined ? { desktopOnly } : {}),
  ...(source !== undefined ? { source } : {}),
});

/** The legacy array entries (settings scope `reminders`), by row id. */
async function legacyEntries(): Promise<Map<string, SnoozeEntry>> {
  const list = (await getSettings(REMINDERS_SCOPE, legacySchema, { snoozed: [] })).snoozed;
  const out = new Map<string, SnoozeEntry>();
  for (const e of list) out.set(await snoozeRowId(e.id), e);
  return out;
}

export async function getSnoozed(at: number = now()): Promise<SnoozeEntry[]> {
  const rows = await repo().table.toArray();
  const known = new Set(rows.map((r) => r.id));
  const live = rows.filter((r) => r.deletedAt === null).map(toEntry);
  const legacy = [...(await legacyEntries())]
    .filter(([id, e]) => !known.has(id) && current(e, at))
    .map(([id, e]) => ({ ...e, id }));
  return [...live, ...legacy];
}

/** Strips entries from the frozen array, so older apps stop firing them too. */
const stripLegacy = (drop: (e: SnoozeEntry) => boolean): Promise<void> =>
  updateSettings(REMINDERS_SCOPE, (values) => {
    const parsed = legacySchema.safeParse({ snoozed: [], ...values });
    if (!parsed.success || !parsed.data.snoozed.some(drop)) return undefined;
    return { snoozed: parsed.data.snoozed.filter((e) => !drop(e)) };
  });

export async function snoozeNotification(
  n: { key: string; title: string; body?: string; url?: string },
  option: SnoozeOption,
  at: number = now(),
): Promise<SnoozeEntry> {
  const until = snoozeUntil(option, at);
  const source = sourceOf(n.key) ?? sourceOf(baseKey(n.key));
  const row: SnoozeRow = {
    until,
    title: n.title,
    ...(n.body ? { body: n.body } : {}),
    ...(n.url ? { url: n.url } : {}),
    ...(option === 'pc' ? { desktopOnly: true } : {}),
    ...(source ? { source } : {}),
  };
  const id = await snoozeRowId(`${n.key}@${until}`);
  const r = repo();
  // The same "Später" twice is one row; a removed one comes back.
  const existing = await r.table.get(id);
  await r.upsert(id, row);
  if (existing && existing.deletedAt !== null) await r.restore(id);
  // Entries of the past day are dropped on every write; the table stays small.
  const old = await r
    .active()
    .filter((e) => !current(e, at))
    .primaryKeys();
  if (old.length > 0) await r.removeMany(old);
  return { id, ...row };
}

/** Removes an entry once it was shown (`snooze:<id>` keys and old entry ids are accepted too). */
export async function removeSnoozed(idOrKey: string, at: number = now()): Promise<void> {
  const id = await snoozeRowId(idOrKey.replace(/^snooze:/, ''));
  const r = repo();
  const row = await r.table.get(id);
  if (row?.deletedAt === null) await r.remove(id);
  if (row) return;
  // An entry only in the old array: the tombstone row makes the removal a fact that syncs.
  const legacy = (await legacyEntries()).get(id);
  if (!legacy) return;
  const { id: legacyId, ...data } = legacy;
  await r.create(data, { id });
  await r.remove(id);
  await stripLegacy((e) => e.id === legacyId || !current(e, at));
}
