/**
 * iCalendar (RFC 5545) writer: the user's own events as one `.ics` file, the way out of the app
 * (local first: the data can always leave). It is the counterpart of the reader in `core/io/ics.ts`
 * and is built so that `parseIcs` reads every field back (pinned by `icsExport.test.ts`).
 *
 * Times are written "floating" (no zone, no `Z`): an event is stored as local wall-clock time, and
 * a floating time stays at that clock time in every calendar app, as it does here.
 */
import { addDaysStr } from '@/core/time/dates';
import { usableSetPos, type Recurrence } from '@/core/recurrence/types';
import type { CalendarEvent } from './schema';

/** A stored event with the envelope fields the export needs. */
export type ExportEvent = CalendarEvent & { id: string; updatedAt: number };

const WEEKDAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

/** RFC 5545 3.3.11: backslash, semicolon, comma and line breaks are escaped in TEXT values. */
export function escapeText(v: string): string {
  return v
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const encoder = new TextEncoder();

/**
 * RFC 5545 3.1: lines longer than 75 octets are folded, the continuation starts with a space.
 * Counted in UTF-8 bytes and never inside a character (an umlaut or emoji stays whole).
 */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    // The first line holds 75 octets, every continuation 74 plus its leading space.
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const icsDate = (date: string) => date.replace(/-/g, '');
const icsDateTime = (date: string, time: string) => `${icsDate(date)}T${time.replace(':', '')}00`;

/** DTSTAMP: the record's last change in UTC. */
function stamp(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** `from`..`to` as a comma list ("28,29,30"). */
const dayRange = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i).join(',');

/**
 * The RRULE value for a stored rule. The app's own monthly and yearly rules move a day the month
 * lacks to its last day (the 31st → Feb 28); RFC 5545 skips such months instead, so those rules are
 * written as "the last of the days 28 … n" (`BYMONTHDAY=28,29,30,31;BYSETPOS=-1`), which other
 * calendar apps show on the same days.
 */
export function rruleOf(
  rule: Recurrence,
  ev: { startDate: string; allDay: boolean; startTime?: string },
): string {
  const parts = [`FREQ=${rule.freq.toUpperCase()}`];
  const interval = rule.interval ?? 1;
  if (interval > 1) parts.push(`INTERVAL=${interval}`);
  const startDay = Number(ev.startDate.slice(8, 10));
  const monthly = rule.freq === 'monthly' || rule.freq === 'yearly';
  const setPos = monthly ? usableSetPos(rule) : undefined;

  if (rule.freq === 'yearly') {
    const month = rule.monthOfYear ?? Number(ev.startDate.slice(5, 7));
    parts.push(`BYMONTH=${month}`);
  }
  if (rule.freq === 'weekly' && rule.byWeekday?.length) {
    parts.push(`BYDAY=${rule.byWeekday.map((d) => WEEKDAY_CODES[d - 1]).join(',')}`);
    if (interval > 1) parts.push('WKST=MO');
  } else if (setPos !== undefined) {
    const days = rule.byWeekday!.map((d) => WEEKDAY_CODES[d - 1]);
    // One weekday: the common "2TU" form; several: the weekdays plus BYSETPOS.
    if (days.length === 1) parts.push(`BYDAY=${setPos}${days[0]}`);
    else parts.push(`BYDAY=${days.join(',')}`, `BYSETPOS=${setPos}`);
  } else if (monthly) {
    const want = rule.byMonthDay ?? startDay;
    if (want !== -1 && want > 28 && !rule.skipMissingDays)
      parts.push(`BYMONTHDAY=${dayRange(28, want)}`, 'BYSETPOS=-1');
    else if (rule.byMonthDay !== undefined) parts.push(`BYMONTHDAY=${rule.byMonthDay}`);
  }

  if (rule.count) parts.push(`COUNT=${rule.count}`);
  else if (rule.until)
    // UNTIL has the type of DTSTART (RFC 5545 3.3.10): a date, or the end of that day.
    parts.push(`UNTIL=${icsDate(rule.until)}${ev.allDay || !ev.startTime ? '' : 'T235959'}`);
  return parts.join(';');
}

/** Minutes of an `HH:mm` time since midnight. */
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** TRIGGER relative to DTSTART; `minutes` > 0 is after it. */
const trigger = (minutes: number) => `${minutes < 0 ? '-' : ''}PT${Math.abs(minutes)}M`;

function eventLines(ev: ExportEvent, allDayNotifyTime: string): string[] {
  const timed = !ev.allDay && !!ev.startTime;
  const lines = [
    'BEGIN:VEVENT',
    `UID:${ev.id}@nemo`,
    `DTSTAMP:${stamp(ev.updatedAt)}`,
    `SUMMARY:${escapeText(ev.title)}`,
  ];
  if (timed) {
    lines.push(`DTSTART:${icsDateTime(ev.startDate, ev.startTime!)}`);
    if (ev.endTime) lines.push(`DTEND:${icsDateTime(ev.endDate ?? ev.startDate, ev.endTime)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${icsDate(ev.startDate)}`);
    // DTEND of an all-day event is the day after the last one (exclusive).
    lines.push(`DTEND;VALUE=DATE:${icsDate(addDaysStr(ev.endDate ?? ev.startDate, 1))}`);
  }
  if (ev.location) lines.push(`LOCATION:${escapeText(ev.location)}`);
  if (ev.note) lines.push(`DESCRIPTION:${escapeText(ev.note)}`);
  if (ev.recurrence) {
    lines.push(`RRULE:${rruleOf(ev.recurrence, ev)}`);
    if (ev.exdates?.length)
      lines.push(
        timed
          ? `EXDATE:${ev.exdates.map((d) => icsDateTime(d, ev.startTime!)).join(',')}`
          : `EXDATE;VALUE=DATE:${ev.exdates.map(icsDate).join(',')}`,
      );
  }
  if (ev.notify?.enabled) {
    const leads = [ev.notify.minutesBefore, ...(ev.notify.extraMinutes ?? [])];
    // An all-day event's DTSTART is midnight; the app notifies at its all-day time (09:00) instead.
    const base = timed ? 0 : minutesOf(allDayNotifyTime);
    for (const minutes of [...new Set(leads)])
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(ev.title)}`,
        `TRIGGER:${trigger(base - minutes)}`,
        'END:VALARM',
      );
  }
  lines.push('END:VEVENT');
  return lines;
}

/** The whole calendar file (CRLF line ends, folded lines). Deleted events are the caller's to leave out. */
export function buildIcs(
  events: readonly ExportEvent[],
  calendarName: string,
  /** The module's notify time for all-day events (`allDayNotifyTime`). */
  allDayNotifyTime = '09:00',
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nemo//Kalender//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
    ...events.flatMap((ev) => eventLines(ev, allDayNotifyTime)),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
