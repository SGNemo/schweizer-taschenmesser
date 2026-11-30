import type { PlanDoneEntry } from '@/core/modules/contributions';
import { today } from '@/core/time/now';
import type { Phase } from '@/core/weather/scene';
import { WAY_MAX, type CairnSize, type WayCairn, type WayVars } from '@/ui/scene/spots/way';
import type { BoardDay } from './board';
import { measureKey } from './measure';
import { bandStart } from './room';
import { useBoard } from './useBoard';
import { weekLoads } from './weekLoad';

/**
 * The vars of the sign "Wochenlast" (`picture.vars`, loaded only while the sign shows): the band's week as the planner
 * page shows it (Monday to Sunday; on Saturday and Sunday from today). `undefined` while loading.
 */
export default function usePlannerSign(): { sign: number[] | null } | undefined {
  const day = today();
  const from = bandStart(day);
  const data = useBoard(7, from === day ? undefined : { from, span: 7 });
  if (!data) return undefined;
  return { sign: weekLoads(data.view ?? data.board.days) };
}

/* ---- the way (living scenes, package 3; docs/design/living-scenes/modules/planner.md "Variables") ---- */

/** One thing done today as the way reads it: when (epoch ms, if the source keeps the moment) and how long. */
export interface WayDone {
  at?: number;
  min?: number;
}

/** The day's span without a window of its own (and on a day off): 06:00 – 22:00. */
export const WAY_WINDOW = { from: '06:00', to: '22:00' } as const;

const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const clockMinutes = (ms: number): number => {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
};

/**
 * Where a clock time (minutes after midnight) stands on the window, 0 = its begin, 1 = its end; below 0 before it,
 * above 1 after it. A window over midnight is measured on its span: a time in its tail after midnight lies past 1440.
 */
export function onSpan(minute: number, window: { from: string; to: string }): number {
  const from = minutesOf(window.from);
  const to = minutesOf(window.to);
  const wraps = to <= from;
  const len = wraps ? to + 1440 - from : to - from;
  const m = wraps && minute < to ? minute + 1440 : minute;
  return (m - from) / len;
}

/** The cairn's height from the thing's minutes: ≤ 15 · ≤ 30 · ≤ 60 · more; no minutes = one stone. */
export const cairnSize = (min: number | undefined): CairnSize =>
  min === undefined || !Number.isFinite(min) || min <= 15 ? 1 : min <= 30 ? 2 : min <= 60 ? 3 : 4;

/** The sky's evening: golden hour, dusk or night in the afternoon half of the day (a morning's dawn is no evening). */
const skyEvening = (phase: Phase | undefined, minute: number): boolean =>
  minute >= 12 * 60 && (phase === 'golden' || phase === 'dusk' || phase === 'night');

/**
 * The way's vars (pure): one cairn per thing done today, where the walker stood when it was done – on the window's
 * scale, a thing done before the window at 0, one without a time at a fixed step from the start by its order; at most
 * twelve, the earliest first. The walker from the window's begin (`null` before); evening when the window's end has
 * passed or the shared sky is at golden hour or later. **Nothing planned or open is read** – there is no parameter for
 * it. `window` absent (none set, or a day off): 06:00 – 22:00.
 */
export function wayVars(
  done: readonly WayDone[],
  window: { from: string; to: string } | undefined,
  now: number,
  closed: boolean,
  skyPhase?: Phase,
): WayVars {
  const w = window ?? WAY_WINDOW;
  const minute = clockMinutes(now);
  const t = onSpan(minute, w);
  // no fire before a late window has begun: the sky's evening counts only once the day is under way
  const evening = t >= 1 || (t >= 0 && skyEvening(skyPhase, minute));
  const walker = t < 0 ? null : Math.min(1, t);
  const timed = done
    .filter((d) => d.at !== undefined && Number.isFinite(d.at))
    .sort((a, b) => a.at! - b.at!);
  const untimed = done.filter((d) => d.at === undefined || !Number.isFinite(d.at));
  const shown = [...timed, ...untimed].slice(0, WAY_MAX);
  let u = 0;
  const cairns: WayCairn[] = shown.map((d) => {
    const at =
      d.at !== undefined && Number.isFinite(d.at)
        ? Math.max(0, Math.min(1, onSpan(clockMinutes(d.at), w)))
        : ++u * UNTIMED_STEP;
    return { at: round(at), size: cairnSize(d.min) };
  });
  cairns.sort((a, b) => a.at - b.at);
  return { cairns, now: walker === null ? null : round(walker), evening, closed };
}

/**
 * A thing without a time (rare: a row edited on another day) stands by its place in the done list, a fixed step from
 * the way's start – never by `now`, so no cairn moves while the minute ticks.
 */
export const UNTIMED_STEP = 1 / (WAY_MAX + 1);

/** Three places are enough for a picture (and keep equal vars equal). */
const round = (x: number): number => Math.round(x * 1000) / 1000;

/**
 * Today's done things as the way reads them: the measured minutes of the thing's round today where there are any
 * (`measured`: newest minutes by measure key, `measuredOn`), else the source's minutes.
 */
export function wayDone(
  done: readonly PlanDoneEntry[] | undefined,
  measured: ReadonlyMap<string, number> = new Map(),
): WayDone[] {
  return (done ?? []).map((d) => {
    const key = measureKey(d);
    const min = (key !== undefined ? measured.get(key) : undefined) ?? d.minutes;
    return { ...(d.doneAt !== undefined ? { at: d.doneAt } : {}), ...(min ? { min } : {}) };
  });
}

/** Newest minutes per key among the records of `day` (rows newest last or in any order: `createdAt` decides). */
export function measuredOn(
  rows: readonly { key: string; minutes: number; on: string; createdAt: number }[],
  day: string,
): Map<string, number> {
  const out = new Map<string, { at: number; min: number }>();
  for (const r of rows) {
    if (r.on !== day) continue;
    const had = out.get(r.key);
    if (!had || r.createdAt >= had.at) out.set(r.key, { at: r.createdAt, min: r.minutes });
  }
  return new Map([...out].map(([k, v]) => [k, v.min]));
}

/** The way of today's room: its done list, its window (none on a day off), the closed state – never its rows. */
export function wayOfDay(
  day: Pick<BoardDay, 'done' | 'window' | 'off'>,
  now: number,
  closed: boolean,
  skyPhase?: Phase,
  measured?: ReadonlyMap<string, number>,
): WayVars {
  return wayVars(
    wayDone(day.done, measured),
    day.off ? undefined : day.window,
    now,
    closed,
    skyPhase,
  );
}
