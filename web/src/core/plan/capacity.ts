import type { CalendarItem } from '@/core/modules/types';
import { addDays } from './dates';
import type { PlanBlocker, PlanDay, PlanSettings } from './types';

/** Minutes an appointment with a start but no end blocks (the calendar's `DEFAULT_BLOCK_MINUTES`). */
export const DEFAULT_APPOINTMENT_MIN = 60;
/** Minutes an all-day appointment blocks when `allDayBlocks` is on. */
export const ALL_DAY_BLOCK_MIN = 240;

const toMinutes = (hhmm: string): number =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toTime = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const HHMM = /^\d{2}:\d{2}$/;
const DAY_MIN = 24 * 60;
const DAY_END_MIN = DAY_MIN - 1;

/** The minutes of the day a blocker with both times covers, `[from, to)`; `undefined` without them. */
function blockerSpan(b: Pick<PlanBlocker, 'from' | 'to'>): [number, number] | undefined {
  return b.from && b.to && HHMM.test(b.from) && HHMM.test(b.to) && b.from < b.to
    ? [toMinutes(b.from), toMinutes(b.to)]
    : undefined;
}

/**
 * Rule 1: which calendar items block time. Only items of kind `event` or `external` with a start
 * time count (minutes = end − start, else 60); reminders, ToDos, plan chips and done items never
 * block; all-day items block nothing unless `allDayBlocks`. An end before the start without an end date blocks up to
 * 24:00 (as the calendar draws it). One with a later end date blocks its first day up to 24:00, the days in between whole and its last day from 00:00 to its
 * end, each part on its own date; its `continued` items add nothing. Pure; a timed blocker has its `from`/`to` (the
 * minutes reach 24:00, also when `to` is cut at 23:59).
 */
/** The calendar thing behind a blocker: the entity a link points to and the item (occurrence) its panel opens. */
export interface BlockerRef {
  module: string;
  /** The entity (`CalendarItem.entityId`). */
  id: string;
  /** The item itself (`CalendarItem.id`, an occurrence key). */
  item: string;
  /** The item's route in its module (`CalendarItem.to`): „Ganz öffnen“. */
  to?: string;
  /** One occurrence of a series (`CalendarItem.series`). */
  series?: true;
}

export function calendarBlockers(
  items: readonly CalendarItem[],
  opts: { allDayBlocks?: boolean } = {},
): (PlanBlocker & { date: string; ref?: BlockerRef })[] {
  const out: (PlanBlocker & { date: string; ref?: BlockerRef })[] = [];
  // Days a timed appointment that runs past midnight already blocks (from its first day): their `continued` items
  // (the calendar's „bis 06:30“ and middle days) must not block a second time.
  const covered = new Set<string>();
  const entity = (i: CalendarItem): string =>
    `${i.source}|${i.entityId ?? i.id.replace(/:\d{4}-\d{2}-\d{2}$/, '')}`;
  const refOf = (i: CalendarItem): { ref?: BlockerRef } =>
    // A timed appointment that is a link target (package 9): its row opens, „Vorbereiten …“ links to it.
    i.entityId && i.kind === 'event'
      ? {
          ref: {
            module: i.source,
            id: i.entityId,
            item: i.id,
            ...(i.to ? { to: i.to } : {}),
            ...(i.series ? { series: true as const } : {}),
          },
        }
      : {};
  const timedPart = (
    i: CalendarItem,
    date: string,
    start: number,
    end: number,
    own: boolean,
  ): void => {
    // The stretch it takes (package 5: kept free in a day's window); `to` never past 23:59, the minutes up to 24:00.
    const to = Math.min(end, DAY_END_MIN);
    out.push({
      id: own ? `cal:${i.source}:${i.id}` : `cal:${i.source}:${i.id}@${date}`,
      label: i.title,
      min: end - start,
      date,
      from: toTime(start),
      ...(to > start ? { to: toTime(to) } : {}),
      ...refOf(i),
    });
  };
  const timed = items.filter(
    (i) => !i.done && (i.kind === 'event' || i.kind === 'external') && !i.allDay && i.time,
  );
  for (const i of timed) {
    const start = toMinutes(i.time!);
    const endMin = i.endTime ? toMinutes(i.endTime) : undefined;
    const lastDay = i.endDate && i.endDate > i.date ? i.endDate : undefined;
    if (!lastDay) {
      // An end before the start without an end date runs to midnight, as the calendar draws it (`splitDay`).
      const end =
        endMin === undefined || endMin === start
          ? start + DEFAULT_APPOINTMENT_MIN
          : endMin > start
            ? endMin
            : DAY_MIN;
      timedPart(i, i.date, start, Math.min(end, DAY_MIN), true);
      continue;
    }
    // Rule 1 across midnight: the first day up to 24:00, whole days in between, the last day from 00:00 to its end.
    timedPart(i, i.date, start, DAY_MIN, true);
    const key = entity(i);
    for (let d = addDays(i.date, 1); d <= lastDay; d = addDays(d, 1)) {
      covered.add(`${key}|${d}`);
      const end = d === lastDay ? (endMin ?? DAY_MIN) : DAY_MIN;
      if (end > 0) timedPart(i, d, 0, end, false);
    }
  }
  for (const i of items) {
    if (i.done) continue;
    if (i.kind !== 'event' && i.kind !== 'external') continue;
    if (!i.allDay && i.time) continue;
    if (i.continued && covered.has(`${entity(i)}|${i.date}`)) continue;
    // The last day of a night appointment whose first day lies before the range: 00:00 up to its end.
    if (i.continued && i.endTime) {
      const end = toMinutes(i.endTime);
      if (end > 0) timedPart(i, i.date, 0, end, true);
      continue;
    }
    // A middle day of a timed appointment whose first day lies before the range: the whole day.
    if (i.continued && i.timedSpan) {
      timedPart(i, i.date, 0, DAY_MIN, true);
      continue;
    }
    if (opts.allDayBlocks && i.allDay)
      out.push({
        id: `cal:${i.source}:${i.id}`,
        label: i.title,
        min: ALL_DAY_BLOCK_MIN,
        date: i.date,
      });
  }
  return out;
}

export interface Capacity {
  raw: number;
  usable: number;
  blocked: number;
}

/**
 * `raw = available − blocked`, `usable = raw × (1 − buffer)`. Blocked = Σ blockers, less the minutes a timed blocker
 * shares with an earlier one (a minute map): two overlapping appointments count their common time once.
 */
export function capacity(day: PlanDay, settings: Pick<PlanSettings, 'bufferShare'>): Capacity {
  const busy = new Uint8Array(DAY_MIN);
  let blocked = 0;
  for (const b of day.blockers) {
    const s = blockerSpan(b);
    let shared = 0;
    if (s) {
      for (let m = s[0]; m < s[1]; m++) if (busy[m]) shared++;
      busy.fill(1, s[0], s[1]);
    }
    blocked += b.min - Math.min(shared, b.min);
  }
  const raw = Math.max(0, day.availableMin - blocked);
  return { raw, usable: Math.floor(raw * (1 - settings.bufferShare)), blocked };
}

/**
 * The stretch of a fixed item (planner hub S4): its own `to`, else `from` + its minutes, never past the end of the
 * day. `undefined` when `from` is no 'HH:mm'.
 */
export function fixedSpan(
  fixed: { from: string; to?: string },
  minutes: number,
): { from: string; to: string } | undefined {
  if (!HHMM.test(fixed.from)) return undefined;
  const start = toMinutes(fixed.from);
  const own = fixed.to && HHMM.test(fixed.to) ? toMinutes(fixed.to) : undefined;
  const end = Math.min(own !== undefined && own > start ? own : start + minutes, DAY_END_MIN);
  return end > start ? { from: fixed.from, to: toTime(end) } : undefined;
}

/**
 * What each fixed item of a day takes from its time (planner hub S4): its stretch minus what a timed blocker of the
 * day or an earlier fixed item of the list already covers – a training that overlaps an appointment is never
 * counted twice. An item without a stretch takes its whole minutes. Same list in, same numbers out.
 */
export function fixedCharges(
  fixed: readonly { minutes: number; from?: string; to?: string }[],
  blockers: readonly Pick<PlanBlocker, 'from' | 'to'>[],
): number[] {
  const busy = new Uint8Array(24 * 60);
  const span = (from?: string, to?: string): [number, number] | undefined =>
    from && to && HHMM.test(from) && HHMM.test(to) && from < to
      ? [toMinutes(from), toMinutes(to)]
      : undefined;
  for (const b of blockers) {
    const s = span(b.from, b.to);
    if (s) busy.fill(1, s[0], s[1]);
  }
  return fixed.map((f) => {
    const s = span(f.from, f.to);
    if (!s) return f.minutes;
    let free = 0;
    for (let m = s[0]; m < s[1]; m++) if (!busy[m]) free++;
    busy.fill(1, s[0], s[1]);
    return free;
  });
}
