/**
 * „Losgehen“: help against time blindness before an appointment with a travel time („Wegzeit“). Pure helpers: when to
 * leave (start − travel − buffer), the waiting phase until then and what still fits into it. Rules:
 * docs/design/FOCUS-GUIDELINES.md (calm wording, no countdown that cannot be hidden, off switch `focus.leaveHint`).
 * In core so the calendar, the ToDos' „Heute“ card and the cockpit read the same rule; the travel time comes with the
 * calendar item (`CalendarItem.travelMinutes`).
 */
import { pad2 } from './now';

/** Step lengths the waiting line names („passt noch rein: etwas für 15 Min“), the planner's short steps. */
export const FIT_STEPS = [5, 15, 30, 60] as const;

const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};

const clock = (min: number): string => {
  const t = ((min % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
};

/** Minutes before the start at which to leave: travel time plus buffer. */
export const leaveLead = (travel: number, buffer: number): number => travel + buffer;

/** 'HH:mm' of leaving for an appointment at `start` (wraps past midnight: 00:20 with 40 min lead → 23:40). */
export const leaveClock = (start: string, travel: number, buffer: number): string =>
  clock(toMin(start) - leaveLead(travel, buffer));

export type LeaveState =
  /** Before leaving: `minutes` until it is time to go. */
  | { phase: 'wait'; leaveAt: string; minutes: number }
  /** Time to go: `minutes` until the appointment starts. */
  | { phase: 'go'; leaveAt: string; minutes: number };

/**
 * Where `now` stands for an appointment at `start` today; `undefined` once it has started. Wall-clock minutes of the
 * day: on the night the clocks change the figure can be off by that hour, which a waiting line can live with (the
 * notification itself is placed on real instants, `notifications.ts`).
 */
export function leaveState(
  nowHhmm: string,
  start: string,
  travel: number,
  buffer: number,
): LeaveState | undefined {
  const now = toMin(nowHhmm);
  const begin = toMin(start);
  if (now >= begin) return undefined;
  const leave = begin - leaveLead(travel, buffer);
  const leaveAt = clock(leave);
  return now < leave
    ? { phase: 'wait', leaveAt, minutes: leave - now }
    : { phase: 'go', leaveAt, minutes: begin - now };
}

/** The longest usual step that fits into `free` minutes; `undefined` under five minutes. */
export function fitStep(free: number): number | undefined {
  return [...FIT_STEPS].reverse().find((s) => s <= free);
}

export interface FitCandidate {
  title: string;
  durationMin?: number;
  priority?: 0 | 1 | 2 | 3;
  done?: boolean;
  /** A thing with its own fixed time window never moves into the waiting time. */
  fixed?: unknown;
  /** A routine's turn is shown in its own group, never offered on its own. */
  recurring?: true;
}

/**
 * One open thing with an estimate that fits into `free` minutes: highest priority first, then the one that uses the
 * time best (longest that still fits), then the given order. Things without an estimate are never guessed into it.
 */
export function pickFitting<T extends FitCandidate>(
  items: readonly T[],
  free: number,
): T | undefined {
  return items
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) =>
        !item.done &&
        !item.fixed &&
        !item.recurring &&
        item.durationMin !== undefined &&
        item.durationMin > 0 &&
        item.durationMin <= free,
    )
    .sort(
      (a, b) =>
        (b.item.priority ?? 0) - (a.item.priority ?? 0) ||
        b.item.durationMin! - a.item.durationMin! ||
        a.index - b.index,
    )[0]?.item;
}
