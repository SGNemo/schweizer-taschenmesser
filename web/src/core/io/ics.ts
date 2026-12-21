/**
 * iCalendar (RFC 5545) reader for calendar imports: the events of an `.ics` file or subscription feed.
 * Supported: all-day and timed events, UTC and `TZID` times (converted to the device's wall clock),
 * DURATION, folded lines, escaped text, the common RRULE forms, EXDATE (skipped occurrences) and
 * RECURRENCE-ID (a changed or cancelled single occurrence of a series: the series skips that day,
 * the changed one becomes an event of its own). Anything the calendar cannot represent is reported
 * as an issue and the event is still imported as far as possible.
 */
import { addDaysStr, daysBetween, pad2, toDateString } from '@/core/time/dates';
import { recurrenceInputSchema, type Recurrence } from '@/core/recurrence/types';

export interface IcsEvent {
  uid?: string;
  title: string;
  allDay: boolean;
  startDate: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  location?: string;
  note?: string;
  recurrence?: Recurrence;
  /** Skipped occurrence days of a series (local dates), from EXDATE and RECURRENCE-ID. */
  exdates?: string[];
}

export type IcsIssueCode =
  | 'exdate' // an EXDATE value could not be read; that occurrence stays
  | 'rrule-unsupported' // imported as a single event
  | 'override' // a modified single occurrence of a series became an event of its own
  | 'tzid' // a series in a zone that changes to summer time on other days: off by an hour in between
  | 'cancelled'
  | 'invalid';

export interface IcsIssue {
  code: IcsIssueCode;
  title: string;
}

export interface IcsResult {
  events: IcsEvent[];
  issues: IcsIssue[];
}

/** Events per file or feed; anything beyond is dropped (a feed is not a bulk-import channel). */
export const MAX_ICS_EVENTS = 5000;
/** Longest title, location or uid that is kept. */
export const ICS_TEXT_LIMIT = 500;
/** Longest description (note) that is kept. */
export const ICS_NOTE_LIMIT = 2000;

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Joins folded lines (a continuation starts with a space or tab) and splits into logical lines. */
export function unfold(text: string): string[] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  return src.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
}

function parseProp(line: string): Prop | undefined {
  // The first colon outside a quoted parameter value separates name/params from the value.
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    else if (c === ':' && !quoted) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return undefined;
  const [name, ...rawParams] = line.slice(0, colon).split(';');
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name!.toUpperCase(), params, value: line.slice(colon + 1) };
}

export const unescapeText = (v: string): string =>
  v.replace(/\\([nN,;\\])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

const formatters = new Map<string, Intl.DateTimeFormat>();

/** One formatter per zone (building one is far slower than using it); throws for an unknown zone. */
function formatterFor(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(zone, f);
  }
  return f;
}

/** Offset (ms) of `zone` at the given instant, via Intl (works for any IANA zone the runtime knows). */
function zoneOffsetMs(zone: string, at: Date): number {
  const parts = formatterFor(zone).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Instant for a wall-clock time in `zone` (two passes handle offsets that change around the time). */
function instantIn(
  zone: string,
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let instant = guess - zoneOffsetMs(zone, new Date(guess));
  instant = guess - zoneOffsetMs(zone, new Date(instant));
  return new Date(instant);
}

const driftCache = new Map<string, boolean>();

/**
 * True when the gap between `zone` and the device's zone changes during `year` (one of them has
 * summer time, or both change on different days): a series kept at one local time is then an hour
 * off on the days in between. Checked once a day at noon UTC; cached per zone and year.
 */
export function zoneDrifts(zone: string, year: number): boolean {
  const key = `${zone}|${year}`;
  const cached = driftCache.get(key);
  if (cached !== undefined) return cached;
  let drifts = false;
  try {
    let first: number | undefined;
    for (let day = 0; day < 366 && !drifts; day++) {
      const at = new Date(Date.UTC(year, 0, 1 + day, 12));
      const gap = zoneOffsetMs(zone, at) + at.getTimezoneOffset() * 60_000;
      if (first === undefined) first = gap;
      else drifts = gap !== first;
    }
  } catch {
    drifts = false; // unknown zone: its times are read as floating, nothing drifts
  }
  driftCache.set(key, drifts);
  return drifts;
}

interface When {
  date: string;
  time?: string;
}

const DATE_ONLY = /^(\d{4})(\d{2})(\d{2})$/;
const DATE_TIME = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/;

/** Parses DATE / DATE-TIME values into the device's local wall clock. */
export function parseWhen(value: string, params: Record<string, string>): When | undefined {
  const v = value.trim();
  const dateOnly = DATE_ONLY.exec(v);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return validDate(`${y}-${m}-${d}`) ? { date: `${y}-${m}-${d}` } : undefined;
  }
  const dt = DATE_TIME.exec(v);
  if (!dt) return undefined;
  const [, y, mo, d, h, mi, s = '00', z] = dt;
  const parts = [y, mo, d, h, mi, s].map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (!validDate(`${y}-${mo}-${d}`)) return undefined;
  let instant: Date | undefined;
  if (z === 'Z')
    instant = new Date(
      Date.UTC(
        ...([parts[0], parts[1] - 1, ...parts.slice(2)] as [
          number,
          number,
          number,
          number,
          number,
          number,
        ]),
      ),
    );
  else if (params.TZID) {
    try {
      instant = instantIn(params.TZID, ...parts);
    } catch {
      instant = undefined; // unknown zone: fall through to "floating"
    }
  }
  if (instant) {
    return {
      date: toDateString(instant),
      time: `${pad2(instant.getHours())}:${pad2(instant.getMinutes())}`,
    };
  }
  // Floating time: already wall clock.
  return { date: `${y}-${mo}-${d}`, time: `${h}:${mi}` };
}

function validDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

const WEEKDAYS: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
const FREQ: Record<string, Recurrence['freq']> = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
};

/**
 * BYDAY as ISO weekdays. A position ("2TU", "-1FR") is allowed only with a single weekday;
 * `undefined` when the value is malformed or mixes positions.
 */
function parseByDay(value: string): { days: number[]; pos?: number } | undefined {
  const days = new Set<number>();
  const positions = new Set<number | undefined>();
  for (const part of value.split(',')) {
    const m = /^([+-]?\d{1,2})?([A-Z]{2})$/.exec(part.trim().toUpperCase());
    const day = m ? WEEKDAYS[m[2]!] : undefined;
    if (!m || day === undefined) return undefined;
    days.add(day);
    positions.add(m[1] === undefined ? undefined : Number(m[1]));
  }
  if (positions.size !== 1) return undefined;
  const [pos] = positions;
  // "1MO,1TU" is the first Monday and the first Tuesday (two days); the model picks one day.
  if (pos !== undefined && days.size !== 1) return undefined;
  return { days: [...days].sort((a, b) => a - b), ...(pos === undefined ? {} : { pos }) };
}

/** Maps the RRULE forms our recurrence model knows; `undefined` = cannot be represented. */
export function parseRrule(value: string): Recurrence | undefined {
  const rule: Record<string, string> = {};
  for (const part of value.split(';')) {
    const [k, v] = part.split('=');
    if (k && v !== undefined) rule[k.toUpperCase()] = v;
  }
  const freq = FREQ[rule.FREQ ?? ''];
  if (!freq) return undefined;
  const unsupported = ['BYWEEKNO', 'BYYEARDAY', 'BYHOUR', 'BYMINUTE', 'BYSECOND', 'RSCALE'];
  if (unsupported.some((k) => k in rule)) return undefined;

  // "The last of the days 28 … n" (BYMONTHDAY=28,29,30,31;BYSETPOS=-1): the n-th, or the month's last
  // day when it is shorter. That is the app's own clamping rule, as its export writes it (icsExport.ts).
  let clamps = false;
  const clampDays = /^28(?:,29(?:,30(?:,31)?)?)?$/.exec(rule.BYMONTHDAY ?? '');
  // Yearly only with one BYMONTH (without, BYSETPOS would pick among the days of the whole year).
  const oneMonth =
    freq === 'monthly' || (freq === 'yearly' && /^\d{1,2}$/.test(rule.BYMONTH ?? ''));
  if (clampDays && rule.BYMONTHDAY !== '28' && rule.BYSETPOS === '-1' && !rule.BYDAY && oneMonth) {
    clamps = true;
    rule.BYMONTHDAY = rule.BYMONTHDAY!.slice(-2);
    delete rule.BYSETPOS;
  }

  const out: Record<string, unknown> = {
    freq,
    interval: rule.INTERVAL ? Number(rule.INTERVAL) : 1,
  };
  if (rule.BYDAY) {
    const byDay = parseByDay(rule.BYDAY);
    if (!byDay) return undefined;
    const monthly = freq === 'monthly' || freq === 'yearly';
    if (byDay.pos !== undefined) {
      // "2TU", "-1FR": the n-th weekday of the month; with BYSETPOS as well it cannot be represented.
      if (!monthly || rule.BYSETPOS) return undefined;
      out.bySetPos = byDay.pos;
    } else if (rule.BYSETPOS) {
      // "BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1": one position among the listed weekdays.
      if (!monthly || !/^-?\d+$/.test(rule.BYSETPOS)) return undefined;
      out.bySetPos = Number(rule.BYSETPOS);
    } else if (freq !== 'weekly') return undefined;
    out.byWeekday = byDay.days;
  } else if (rule.BYSETPOS) return undefined;
  if (rule.BYMONTHDAY) {
    const days = rule.BYMONTHDAY.split(',');
    // Yearly: one day of the one BYMONTH ("every Feb 29"), as the app's own yearly rules hold it.
    if (days.length !== 1 || !oneMonth) return undefined;
    out.byMonthDay = Number(days[0]);
  }
  if (rule.BYMONTH) {
    if (rule.BYMONTH.includes(',') || freq !== 'yearly') return undefined;
    out.monthOfYear = Number(rule.BYMONTH);
  }
  // A yearly "2TU" without a month counts Tuesdays of the whole year; the model counts within one month.
  if (freq === 'yearly' && out.bySetPos !== undefined && out.monthOfYear === undefined)
    return undefined;
  if (rule.COUNT) out.count = Number(rule.COUNT);
  // RFC 5545: a month day the month lacks (Feb 29, the 31st) is skipped, not moved (X18).
  if ((freq === 'monthly' || freq === 'yearly') && !clamps) out.skipMissingDays = true;
  if (rule.UNTIL) {
    const until = parseWhen(rule.UNTIL, {});
    if (!until) return undefined;
    out.until = until.date;
  }
  const parsed = recurrenceInputSchema.safeParse(out);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The rule for a start that moved from day `from` (its own zone) to `to` (local wall clock): BYDAY
 * and BYMONTHDAY move by the same days. `undefined` when the moved rule cannot be expressed (the
 * 31st one day later, a month day past the 28th, an n-th weekday).
 */
function shiftRule(rec: Recurrence, from: string, to: string): Recurrence | undefined {
  const days = daysBetween(from, to);
  if (days === 0) return rec;
  // The last Friday one day later is not the last Saturday (the month may end in between).
  if (rec.bySetPos !== undefined) return undefined;
  const out: Recurrence = { ...rec };
  if (out.byWeekday)
    out.byWeekday = [
      ...new Set(out.byWeekday.map((d) => ((((d - 1 + days) % 7) + 7) % 7) + 1)),
    ].sort((a, b) => a - b);
  if (out.byMonthDay !== undefined) {
    // The last day of a month, one day later, is the 1st; other days stay inside every month.
    const day = out.byMonthDay === -1 ? (days === 1 ? 1 : 0) : out.byMonthDay + days;
    if (day < 1 || day > 28) return undefined;
    out.byMonthDay = day;
  }
  if (out.monthOfYear !== undefined && from.slice(5, 7) !== to.slice(5, 7)) {
    if (out.monthOfYear !== Number(from.slice(5, 7))) return undefined;
    out.monthOfYear = Number(to.slice(5, 7));
  }
  return out;
}

/** ISO 8601 duration ("PT1H30M", "P1D", "P1W") in minutes. */
export function durationMinutes(value: string): number | undefined {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
    value.trim(),
  );
  if (!m) return undefined;
  const n = (i: number) => Number(m[i] ?? 0);
  const total = n(2) * 7 * 1440 + n(3) * 1440 + n(4) * 60 + n(5) + Math.floor(n(6) / 60);
  return m[1] === '-' ? -total : total;
}

function addMinutes(when: When, minutes: number): When {
  const [y, mo, d] = when.date.split('-').map(Number) as [number, number, number];
  const [h, mi] = (when.time ?? '00:00').split(':').map(Number) as [number, number];
  const date = new Date(y, mo - 1, d, h, mi + minutes);
  return {
    date: toDateString(date),
    time: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
  };
}

export function parseIcs(text: string): IcsResult {
  const events: IcsEvent[] = [];
  const issues: IcsIssue[] = [];
  const blocks: Prop[][] = [];
  let current: Prop[] | undefined;
  let depth = 0; // nested components inside a VEVENT (VALARM …)

  for (const line of unfold(text)) {
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      current = [];
      depth = 0;
    } else if (current && upper === 'END:VEVENT') {
      blocks.push(current);
      current = undefined;
    } else if (current && upper.startsWith('BEGIN:')) depth++;
    else if (current && upper.startsWith('END:')) depth--;
    else if (current && depth === 0) {
      const prop = parseProp(line);
      if (prop) current.push(prop);
    }
  }
  // Series first: a changed occurrence (RECURRENCE-ID) may come before its series in the file.
  const isOverride = (b: Prop[]) => b.some((p) => p.name === 'RECURRENCE-ID');
  const series = new Map<string, IcsEvent>();
  for (const block of blocks.filter((b) => !isOverride(b))) {
    if (events.length >= MAX_ICS_EVENTS) break;
    const event = convert(block, issues);
    if (!event) continue;
    events.push(event);
    if (event.uid && event.recurrence) series.set(event.uid, event);
  }
  for (const block of blocks.filter(isOverride)) {
    if (events.length >= MAX_ICS_EVENTS) break;
    const event = convertOverride(block, series, issues);
    if (event) events.push(event);
  }
  return { events, issues };
}

/** Adds skipped days to a series, sorted and without repeats. */
function addExdates(event: IcsEvent, dates: string[]): void {
  const kept = dates.filter((d) => d >= event.startDate);
  if (!kept.length) return;
  event.exdates = [...new Set([...(event.exdates ?? []), ...kept])].sort();
}

/**
 * A changed or cancelled single occurrence: its series skips the original day; a changed one is
 * kept as an event of its own (uid `<series uid>#<RECURRENCE-ID>`, unique and stable per feed).
 */
function convertOverride(
  props: Prop[],
  series: Map<string, IcsEvent>,
  issues: IcsIssue[],
): IcsEvent | undefined {
  const first = (name: string) => props.find((p) => p.name === name);
  const rid = first('RECURRENCE-ID')!;
  const original = parseWhen(rid.value, rid.params);
  const uid = cut(first('UID')?.value.trim() ?? '', ICS_TEXT_LIMIT);
  const master = uid ? series.get(uid) : undefined;
  if (master && original) addExdates(master, [original.date]);
  const cancelled = first('STATUS')?.value.toUpperCase() === 'CANCELLED';
  if (cancelled && master && original) return undefined; // the series skipping the day is all
  // The occurrence itself never repeats; without a parsable series day it still shows once.
  const event = convert(
    props.filter((p) => p.name !== 'RRULE' && p.name !== 'EXDATE'),
    issues,
  );
  if (!event) return undefined;
  event.uid = cut(`${uid || event.title}#${rid.value.trim()}`, ICS_TEXT_LIMIT);
  issues.push({ code: 'override', title: event.title });
  return event;
}

/** At most `max` UTF-16 units, never half an emoji: a cut pair is dropped whole (X37). */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const last = text.charCodeAt(max - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max);
}

function convert(props: Prop[], issues: IcsIssue[]): IcsEvent | undefined {
  const first = (name: string) => props.find((p) => p.name === name);
  const summary = cut(unescapeText(first('SUMMARY')?.value ?? '').trim(), ICS_TEXT_LIMIT);
  const title = summary || '(ohne Titel)';

  if (first('STATUS')?.value.toUpperCase() === 'CANCELLED') {
    issues.push({ code: 'cancelled', title });
    return undefined;
  }
  const dtstart = first('DTSTART');
  const start = dtstart && parseWhen(dtstart.value, dtstart.params);
  if (!start) {
    issues.push({ code: 'invalid', title });
    return undefined;
  }
  const allDay = start.time === undefined;
  const event: IcsEvent = { title, allDay, startDate: start.date };
  if (!allDay) event.startTime = start.time;

  // End: DTEND, else DURATION, else nothing (a point event / a single all-day date).
  const dtend = first('DTEND');
  const duration = first('DURATION');
  let end: When | undefined;
  if (dtend) end = parseWhen(dtend.value, dtend.params);
  else if (duration) {
    const minutes = durationMinutes(duration.value);
    if (minutes !== undefined && minutes > 0)
      end = allDay
        ? { date: addDaysStr(start.date, Math.floor(minutes / 1440)) }
        : addMinutes(start, minutes);
  }
  if (end) {
    if (allDay) {
      // DTEND of an all-day event is exclusive.
      const last = addDaysStr(end.date, -1);
      if (last > start.date) event.endDate = last;
    } else if (end.time) {
      if (end.date > start.date) {
        event.endDate = end.date;
        event.endTime = end.time;
      } else if (end.date === start.date && end.time > start.time!) {
        event.endTime = end.time;
      }
    }
  }

  const location = cut(unescapeText(first('LOCATION')?.value ?? '').trim(), ICS_TEXT_LIMIT);
  if (location) event.location = location;
  const note = cut(unescapeText(first('DESCRIPTION')?.value ?? '').trim(), ICS_NOTE_LIMIT);
  if (note) event.note = note;
  const uid = cut(first('UID')?.value.trim() ?? '', ICS_TEXT_LIMIT);
  if (uid) event.uid = uid;

  const rrule = first('RRULE');
  if (rrule) {
    // A TZID / UTC start can land on another local day; the rule's weekdays move along (X18).
    const own = DATE_TIME.exec(dtstart.value.trim());
    const parsedRule = parseRrule(rrule.value);
    const recurrence =
      parsedRule && own
        ? shiftRule(parsedRule, `${own[1]}-${own[2]}-${own[3]}`, start.date)
        : parsedRule;
    if (recurrence) event.recurrence = recurrence;
    else issues.push({ code: 'rrule-unsupported', title });
    // A zone (or UTC) series keeps its time there; stored at one local time, it is an hour off
    // between two summer-time changes (X18). Said once at import rather than shown wrong silently.
    const zone = own?.[7] === 'Z' ? 'UTC' : dtstart.params.TZID;
    if (recurrence && !allDay && zone && zoneDrifts(zone, Number(start.date.slice(0, 4))))
      issues.push({ code: 'tzid', title });
  }
  if (event.recurrence) {
    // EXDATE: one or more values per line, DATE or DATE-TIME (UTC / TZID), to local days.
    const skipped: string[] = [];
    let unreadable = false;
    for (const p of props.filter((q) => q.name === 'EXDATE')) {
      for (const value of p.value.split(',')) {
        const when = parseWhen(value, p.params);
        if (when) skipped.push(when.date);
        else unreadable = true;
      }
    }
    addExdates(event, skipped);
    if (unreadable) issues.push({ code: 'exdate', title });
  }
  return event;
}
