/**
 * „Erinnern um“ (planner reminders): a row of a day may carry the person's own time (`remindAt`). At that minute one
 * notification comes – one for every thing at the same minute („16:30 · Müll weg · E-Mails und Geld“) – and, while it
 * is unanswered and „Ruhige Erinnerungen“ repeat, it comes back every 15 minutes, at most four times. A thing ticked
 * (here, in its module or by „Erledigt“ on the reminder) reminds of nothing any more. The time is exact: never
 * folded into the hour's summary (`exact`), and the source answers itself (`ownAnswer`): „Erledigt“ ticks the things,
 * „Später“ moves their time (`answerReminder`). Device-local (`local`): the titles never go to the push server.
 */
import type { DueNotification } from '@/core/modules/types';
import { repeatSeries } from '@/core/notifications/policy';
import { toEpoch } from '@/core/time/dates';
import { tPlanner } from '@/strings.planner';

/** The planner's page of today: where a tap on the reminder leads. */
export const REMIND_PATH = '/planner';
/** „Alle 15 Minuten, höchstens 4-mal“ (the person's choice of package A). */
export const REMIND_REPEAT = { everyMin: 15, max: 4 } as const;

const PREFIX = 'planner:at:';

/** `planner:at:2026-12-16T1630` – one key per day and minute, so a moved time is a new reminder with fresh repeats. */
export const remindKey = (date: string, time: string): string =>
  `${PREFIX}${date}T${time.replace(':', '')}`;

/** The day and time of a planner reminder key; undefined for any other key. */
export function parseRemindKey(key: string): { date: string; time: string } | undefined {
  const m = /^planner:at:(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})$/.exec(key);
  return m ? { date: m[1]!, time: `${m[2]}:${m[3]}` } : undefined;
}

/** One minute of a day with its open things (their item keys and titles, in the day's order). */
export interface RemindGroup {
  date: string;
  time: string;
  keys: string[];
  titles: string[];
  /** One of its rows asked for „Deutlicher erinnern“: the minute's notice vibrates. */
  loud?: true;
}

/**
 * The open rows with a time, grouped by day and minute. `open` names the item keys still open (listed by their
 * source and not done) with their titles; every other row is left out. Pure.
 */
export function remindGroups(
  rows: readonly {
    itemKey: string;
    date: string;
    order: number;
    remindAt?: string | undefined;
    remindLoud?: true | undefined;
  }[],
  open: ReadonlyMap<string, string>,
): RemindGroup[] {
  const groups = new Map<string, RemindGroup>();
  for (const r of [...rows].sort((a, b) => a.order - b.order)) {
    if (!r.remindAt) continue;
    const title = open.get(r.itemKey);
    if (title === undefined) continue;
    const key = remindKey(r.date, r.remindAt);
    const g = groups.get(key) ?? { date: r.date, time: r.remindAt, keys: [], titles: [] };
    // A thing in parts on one day reminds once.
    if (g.keys.includes(r.itemKey)) continue;
    g.keys.push(r.itemKey);
    g.titles.push(title);
    if (r.remindLoud) g.loud = true;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) =>
    a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
  );
}

/** The notification title of a group: its things, one line (`·` between them). */
export const groupTitle = (g: Pick<RemindGroup, 'titles'>): string => g.titles.join(' · ');

/**
 * The notifications of the groups in (from, to]: each at its minute, plus its repeats while unanswered (`acked`
 * holds the answered keys) and `repeat` is on. Pure.
 */
export function remindNotices(
  groups: readonly RemindGroup[],
  range: { from: number; to: number },
  acked: ReadonlySet<string>,
  repeat: boolean,
): DueNotification[] {
  const r = tPlanner.remind;
  const out: DueNotification[] = [];
  for (const g of groups) {
    const key = remindKey(g.date, g.time);
    const at = toEpoch(g.date, g.time);
    const title = groupTitle(g);
    const body = g.keys.length > 1 ? r.notifyBodyMany(g.time, g.keys.length) : r.notifyBody(g.time);
    const common = { url: REMIND_PATH, local: true as const, ownAnswer: true as const };
    if (at > range.from && at <= range.to)
      out.push({ key, at, title, body, exact: true, ...(g.loud ? { loud: true } : {}), ...common });
    if (!repeat) continue;
    for (const n of repeatSeries(
      { key, at, url: REMIND_PATH, title },
      REMIND_REPEAT,
      acked.has(key),
      range,
      (_n, last) => ({ title: r.repeatTitle(title), body: last ? r.repeatLast : body }),
    ))
      out.push({ ...n, ...common });
  }
  return out;
}

/**
 * Where „Später“ puts a reminder that was due at `date`/`time`: the day and minute of `until` (local clock). A time
 * past midnight lands on the next day.
 */
export function movedTo(until: number): { date: string; time: string } {
  const d = new Date(until);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}
