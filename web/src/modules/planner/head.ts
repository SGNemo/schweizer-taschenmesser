/**
 * The head of the planner page (planner hub R1, CONCEPT-DESIGN §5; QA 7 P3/P4): it reports today, calmly. At most one
 * figure, one context line.
 * Pure; the texts are read at call time.
 */
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import type { BoardDay } from './board';
import { compact } from './components/capacity';

export interface PlannerHead {
  value: string;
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
    ? t.planner.late.invoices(late.length)
    : t.planner.board.things(late.length);
}

/** Open things of a day (a thing cut into parts counts once). */
const thingsOf = (day: HeadDay): number => new Set(day.rows.map((r) => r.itemKey)).size;

/** Appointments of a day: the calendar's blockers (a habit's kept time or a break is none). */
const appointmentsOf = (day: HeadDay): number => day.blockers.filter((b) => b.calendar).length;

/**
 * QA 7 P3/P4: the head speaks of today only, with at most one figure. Rule 1: today has things → its free time, or in
 * words when it holds more than fits („Heute ziemlich voll“, never a growing number); the context counts things and
 * appointments („heute · 3 Dinge · 2 Termine“; exactly one thing and no appointment: „Heute: … Das reicht für heute.“).
 * Rule 2: today holds no things → „Heute keine ToDos geplant.“ (never „frei“ over appointments); the context names
 * today's appointments, else the next day with things (`short`: without „als Nächstes“, for the phone), else late money.
 * Rule 3: no things on any day and no late money → no head (appointments alone make none, W13).
 */
export function plannerHead(
  days: readonly HeadDay[],
  opts: { short?: boolean; late?: readonly LateThing[] } = {},
): PlannerHead | undefined {
  const h = t.planner.head;
  const today = days.find((d) => d.isToday) ?? days[0];
  if (!today) return undefined;
  const things = thingsOf(today);
  const appointments = appointmentsOf(today);
  if (things > 0) {
    const value =
      today.free > 0 ? h.free(compact(today.free)) : today.over > 0 ? h.busy : h.full;
    return {
      value,
      detail:
        things === 1 && appointments === 0
          ? h.first(today.rows[0]!.title)
          : h.ctxToday(things, appointments),
    };
  }
  // A board without things (only appointments, or nothing) has no head (W13); late money names its group.
  const next = firstDayWithRows(days);
  const late = opts.late ?? [];
  if (!next && late.length === 0) return undefined;
  if (appointments > 0) return { value: h.noTodos, detail: h.ctxToday(0, appointments) };
  if (!next) return { value: h.noTodos, detail: h.ctxLate(lateCount(late)) };
  const tomorrow = days[1]?.date === next.date;
  const name = formatDay(next.date, 'EEE d.');
  return {
    value: h.noTodos,
    detail: opts.short ? h.ctxNextShort(name, tomorrow) : h.ctxNext(name, tomorrow),
  };
}
