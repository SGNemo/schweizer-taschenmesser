/**
 * Meeting planner (package 3): the hours of one day on the device's own clock, and for each hour the wall time at every
 * chosen place and whether it lies inside that place's working hours. Pure: the zones and the day come from the caller.
 */
import { addDaysStr } from '@/core/time/dates';
import { showIn, zonedInstant } from '@/core/time/zones';
import { bandOf, type ClockBand } from './logic';

/** Full hours on a wall clock: `from` 0–23, `to` 1–24; `from` > `to` runs over midnight (a night shift). */
export interface WorkHours {
  from: number;
  to: number;
}

export const DEFAULT_WORK: WorkHours = { from: 9, to: 17 };

/**
 * The working hours of a stored place. A row synced from a device without the fields, or merged field by field into
 * equal hours, gets 9–17 instead of never (or always) fitting.
 */
export function workOf(from: unknown, to: unknown): WorkHours {
  const ok = (h: unknown, min: number, max: number): h is number =>
    Number.isInteger(h) && (h as number) >= min && (h as number) <= max;
  return ok(from, 0, 23) && ok(to, 1, 24) && from !== to ? { from, to } : DEFAULT_WORK;
}

/** At most this many places next to the own row: more would no longer be readable at a glance. */
export const MAX_PLANNED = 4;

export interface PlannerRow {
  label: string;
  zone: string;
  work: WorkHours;
}

export interface PlannerCell {
  /** `HH:mm` on the place's wall clock at the hour's start (13:30 in India when it is 9:00 in Berlin). */
  time: string;
  /** `YYYY-MM-DD` there. */
  date: string;
  /** Days between there and the planned day: 1 = already the next day there. */
  dayDiff: number;
  band: ClockBand;
  /** The whole hour lies inside the place's working hours. */
  inWork: boolean;
}

export interface PlannerSlot {
  /** The instant the hour starts. */
  at: number;
  /** `HH:mm` on the own clock (twice "02:00" on the day summer time ends). */
  time: string;
  /** `YYYY-MM-DD` on the own clock. */
  date: string;
  /** One cell per row, in the rows' order. */
  cells: PlannerCell[];
  /** Every row's cell is inside its working hours. */
  fitsAll: boolean;
}

const HOUR = 3_600_000;

const minutesOf = (time: string): number =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Whether the hour starting at `start` (minutes after midnight on the place's clock) lies inside `work`. */
export function hourInWork(start: number, work: WorkHours): boolean {
  const from = work.from * 60;
  const to = work.to * 60;
  const end = start + 60;
  if (from < to) return start >= from && end <= to;
  // Over midnight: from `from` to the end of the day, and from 0 to `to` of the next.
  return start >= from ? end <= 1440 + to : end <= to;
}

/**
 * The hours of `date` on the clock of `hereZone`, each with a cell per row. A day with a summer time switch has 23 or
 * 25 hours; each hour is converted on its own, so a switch at only one place moves just that row.
 */
export function planDay(
  date: string,
  hereZone: string,
  rows: readonly PlannerRow[],
): PlannerSlot[] {
  const start = zonedInstant(date, '00:00', hereZone);
  const end = zonedInstant(addDaysStr(date, 1), '00:00', hereZone);
  if (start === undefined || end === undefined) return [];
  const slots: PlannerSlot[] = [];
  for (let at = start; at < end; at += HOUR) {
    const own = showIn(at, hereZone, hereZone);
    const cells = rows.map((row): PlannerCell => {
      const there = showIn(at, row.zone, hereZone);
      const minutes = minutesOf(there.time);
      return {
        time: there.time,
        date: there.date,
        dayDiff: dayDiff(there.date, date),
        band: bandOf(minutes / 60),
        inWork: hourInWork(minutes, row.work),
      };
    });
    slots.push({
      at,
      time: own.time,
      date: own.date,
      cells,
      fitsAll: cells.length > 0 && cells.every((c) => c.inWork),
    });
  }
  return slots;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00Z`) - Date.parse(`${b}T00:00Z`)) / 86_400_000);
}

/** What the calendar gets for a slot: date, start and (on the same day) end one hour later on the own clock. */
export function meetingDraft(
  slot: Pick<PlannerSlot, 'at' | 'date' | 'time'>,
  hereZone: string,
): { date: string; time: string; endTime?: string } {
  const end = showIn(slot.at + HOUR, hereZone, hereZone);
  return {
    date: slot.date,
    time: slot.time,
    ...(end.date === slot.date && end.time > slot.time ? { endTime: end.time } : {}),
  };
}

/** The calendar's new-entry link, filled (`/calendar?new=1&date&time&end&title`). */
export function calendarLink(
  draft: { date: string; time: string; endTime?: string },
  title: string,
): string {
  const p = new URLSearchParams({ new: '1', date: draft.date, time: draft.time });
  if (draft.endTime) p.set('end', draft.endTime);
  p.set('title', title);
  return `/calendar?${p.toString()}`;
}
