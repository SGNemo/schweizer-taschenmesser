import type { AttentionItem, CalendarItem, DueName, PlanToday } from '@/core/modules/types';
import { addDaysStr } from '@/core/time/dates';
import { pad2 } from '@/core/time/now';
import { minutesUntil } from '@/core/time/until';

/**
 * The head's morning lines of „Kurz“ (QA 8 D1 direction C, package T2; `docs/design/qa8-today/PLAN.md`): „Heute“,
 * „Fällig“, „Morgen“ – pure selection, nothing here writes or knows a module. Each line exists only with content.
 */

/** Appointments the line „Heute“ names; the rest is „n weitere“. */
export const TODAY_NAMED = 3;
/** Deadlines the line „Fällig“ names; the rest is „n weitere“. */
export const DUE_NAMED = 2;
/** „Near“: the line „Heute“ starts with the time to the next appointment from this many minutes before it. */
export const NEAR_MIN = 60;

/** A person's day (birthday, gift) is no appointment (as in the card, QA 7 Ü6). */
const PEOPLE_SOURCE = 'people';
/** The planner's day chips (`kind: 'plan'`) and the ToDos' own items are the plan, not appointments. */
const PLAN_KIND = 'plan';
const TODOS_SOURCE = 'todos';
/** A calendar reminder (a routine's or a medication's „Erinnerung“) stands behind the appointments. */
const REMINDER_KIND = 'reminder';

/** Local 'HH:mm' of an epoch time. */
export const clockOf = (at: number): string => {
  const d = new Date(at);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

export interface HeadLines {
  /** Today's appointments: the minutes to the next one when it is near, at most three, the rest counted. */
  today?: { until?: number; items: CalendarItem[]; more: number };
  /** Today's ToDo deadlines by name, oldest first, without the one „Jetzt dran“ names. */
  due?: { names: DueName[]; more: number };
  /** Tomorrow's first appointment, the rest counted. */
  tomorrow?: { item: CalendarItem; more: number };
}

/**
 * The ToDo under „Jetzt dran“, as far as the overview can tell (the card's rule, `todos/widgets/NextWidget`): the
 * ToDos' marked pick (`DueName.next`), the planner's step when it is a ToDo, or none – the card is not on the page, or
 * the planner's step is another thing (an invoice). A routine's step (or a plan of routines only) leaves „Jetzt dran“
 * to the pick only where the card lists the routines itself: not at size `s`, not with the routines' card hidden
 * (`noRoutines`). Not known here: a routine's step while the group is empty for another reason (the routines are
 * all done – then the plan leads with no routine; the pick is left out all the same).
 */
export type NowTodo = { pick: true } | { id: string } | null;

export function nowTodoOf(
  cardShown: boolean,
  plan: PlanToday | null | undefined,
  noRoutines = false,
): NowTodo {
  if (!cardShown) return null;
  const leads = !!plan && plan.rows + plan.routinesOpen > 0;
  const key = leads ? plan.next?.key : undefined;
  if (key?.startsWith('todos:')) return { id: key.slice('todos:'.length) };
  if (key && !key.startsWith('routines:')) return null;
  // the plan leads with a routine (or holds routines only) and the card has no routines group: no ToDo there
  if (leads && noRoutines) return null;
  return { pick: true };
}

export interface HeadLinesInput {
  /** Calendar items of all active modules for a span that holds today and tomorrow. */
  items: readonly CalendarItem[];
  attention: readonly AttentionItem[];
  day: string;
  /** Local 'HH:mm' now. */
  nowHhmm: string;
  /** The agenda block stands on the page: it lists the appointments, only „Fällig“ stays a line. */
  agenda: boolean;
  /** „Zeit bis zum nächsten Termin“ is on (Fokus settings, as in the card). */
  timeToNext: boolean;
  /** What „Jetzt dran“ names (`nowTodoOf`): not named a second time in „Fällig“. */
  nowTodo: NowTodo;
}

const isAppointment = (i: CalendarItem): boolean =>
  !i.done && i.kind !== PLAN_KIND && i.source !== TODOS_SOURCE && i.source !== PEOPLE_SOURCE;

/**
 * Order inside a day: own and outside appointments with a time (by time), then all-day ones, then calendar reminders,
 * then what other modules add (a training, a contract's end) – so a medication reminder at 08:00 never takes the place
 * of the appointment at 09:00.
 */
const rank = (i: CalendarItem): number =>
  i.source !== 'calendar' ? 3 : i.kind === REMINDER_KIND ? 2 : i.allDay || !i.time ? 1 : 0;

const byRank = (a: CalendarItem, b: CalendarItem): number =>
  rank(a) - rank(b) || (a.time ?? '').localeCompare(b.time ?? '');

/** Over once its end time has passed, unless it ends on a later day (overnight); as the card. */
const notOver = (i: CalendarItem, day: string, nowHhmm: string): boolean =>
  i.allDay || !i.time || (i.endDate ?? day) > day || (i.endTime ?? i.time) >= nowHhmm;

/** One entry per thing: a multi-day item arrives once per day it covers. */
function once(items: readonly CalendarItem[]): CalendarItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const key = `${i.source}:${i.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildHeadLines(input: HeadLinesInput): HeadLines {
  const { day, nowHhmm } = input;
  const out: HeadLines = {};
  if (!input.agenda) {
    const today = once(
      input.items.filter((i) => i.date === day && isAppointment(i) && notOver(i, day, nowHhmm)),
    ).sort(byRank);
    if (today.length > 0) {
      // the next appointment that has not started: its time only when near
      const next = today
        .filter((i) => rank(i) === 0 && !!i.time && i.time > nowHhmm)
        .sort((a, b) => a.time!.localeCompare(b.time!))[0];
      const minutes = next ? minutesUntil(day, nowHhmm, next.time!) : undefined;
      out.today = {
        ...(input.timeToNext && minutes !== undefined && minutes <= NEAR_MIN
          ? { until: minutes }
          : {}),
        items: today.slice(0, TODAY_NAMED),
        more: Math.max(0, today.length - TODAY_NAMED),
      };
    }
  }
  // Only the ToDos' entry carries names; a secret collection never does (the vault has no part in the head).
  const names = input.attention
    .filter((i) => !i.id.startsWith('accounts:'))
    .flatMap((i) => i.dueNames ?? [])
    .filter((n) => {
      const now = input.nowTodo;
      return !now || ('id' in now ? n.id !== now.id : !n.next);
    });
  if (names.length > 0)
    out.due = { names: names.slice(0, DUE_NAMED), more: Math.max(0, names.length - DUE_NAMED) };
  if (!input.agenda) {
    const tomorrowDate = addDaysStr(day, 1);
    const tomorrow = once(
      input.items.filter((i) => i.date === tomorrowDate && isAppointment(i)),
    ).sort(byRank);
    if (tomorrow.length > 0) out.tomorrow = { item: tomorrow[0]!, more: tomorrow.length - 1 };
  }
  return out;
}
