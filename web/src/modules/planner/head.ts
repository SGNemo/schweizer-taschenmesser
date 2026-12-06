/**
 * The head of the planner page (planner hub R1, CONCEPT-DESIGN §5; QA 7 P3/P4): it reports today, calmly. At most one
 * figure, one context line.
 * Pure; the texts are read at call time.
 */
import { formatDay } from '@/core/time/dates';
import type { BoardDay } from './board';
import { compact } from './components/capacity';
import { tPlanner } from '@/strings.planner';

export interface PlannerHead {
  value: string;
  /** The unit beside a count („Dinge“, „ToDos“); none for a time („1 h 20 frei“). */
  unit?: string;
  detail: string;
}

type HeadDay = Pick<BoardDay, 'date' | 'isToday' | 'free' | 'over' | 'rows' | 'blockers'>;

/** The first day of the board that holds planned things (the day the page opens on). */
export function firstDayWithRows<T extends Pick<BoardDay, 'rows'>>(
  days: readonly T[],
): T | undefined {
  return days.find((d) => d.rows.length > 0);
}

type LateThing = { entry?: { kind: string } };

/** „6 Rechnungen“ – the things of „Frist vorbei“ counted in their own word; mixed kinds are „6 Dinge“. */
export function lateCount(late: readonly LateThing[]): string {
  return late.every((r) => r.entry?.kind === 'invoice')
    ? tPlanner.late.invoices(late.length)
    : tPlanner.board.things(late.length);
}

/** Open things of a day (a thing cut into parts counts once). */
const thingsOf = (day: HeadDay): number => new Set(day.rows.map((r) => r.itemKey)).size;

/** Appointments of a day: the calendar's blockers (a habit's kept time or a break is none). */
const appointmentsOf = (day: HeadDay): number => day.blockers.filter((b) => b.calendar).length;

/**
 * QA 7 P3/P4: the head speaks of today only, with at most one figure. Rule 1: today has things → its free time; when it
 * holds all that fits, the count of its things („3 Dinge“) and the state in words in the context („heute · ziemlich
 * voll“, never a growing number of minutes over); the context counts things and appointments („heute · 3 Dinge · 2
 * Termine“; exactly one thing and no appointment: „Heute: … Das reicht für heute.“). Rule 2: today holds no things →
 * „0 ToDos“ (never „frei“ over appointments); the context names today's appointments, else the next day with things
 * (`short`: without „als Nächstes“, for the phone), else late money. Rule 3: no things on any day and no late money →
 * no head (appointments alone make none, W13). QA 7 K3: the value is a number or a time, never a sentence.
 */
export function plannerHead(
  days: readonly HeadDay[],
  opts: { short?: boolean; late?: readonly LateThing[] } = {},
): PlannerHead | undefined {
  const h = tPlanner.head;
  const today = days.find((d) => d.isToday) ?? days[0];
  if (!today) return undefined;
  const things = thingsOf(today);
  const appointments = appointmentsOf(today);
  if (things > 0) {
    const one = things === 1 && appointments === 0;
    if (today.free > 0)
      return {
        value: h.free(compact(today.free)),
        detail: one ? h.first(today.rows[0]!.title) : h.ctxToday(things, appointments),
      };
    return {
      value: String(things),
      unit: h.thingsUnit(things),
      detail: one
        ? h.first(today.rows[0]!.title)
        : h.ctxState(today.over > 0 ? h.busy : h.full, appointments),
    };
  }
  // A board without things (only appointments, or nothing) has no head (W13); late money names its group.
  const next = firstDayWithRows(days);
  const late = opts.late ?? [];
  if (!next && late.length === 0) return undefined;
  const none = { value: '0', unit: h.noTodos };
  if (appointments > 0) return { ...none, detail: h.ctxToday(0, appointments) };
  if (!next) return { ...none, detail: h.ctxLate(lateCount(late)) };
  const tomorrow = days[1]?.date === next.date;
  const name = formatDay(next.date, 'EEE d.');
  return {
    ...none,
    detail: opts.short ? h.ctxNextShort(name, tomorrow) : h.ctxNext(name, tomorrow),
  };
}
