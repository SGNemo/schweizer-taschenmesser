/**
 * „Rest verteilen“ in the evening (use case „Wochenende retten“, F3): where its preview opens and when it is
 * offered. Pure and light, so the widget does not load the planner's services for it.
 */
import { EVENING_HOUR } from '@/core/settings/focus';
import type { BoardDay, BoardRow, WaitingRow } from './board';

/** The planner page with the preview of „Rest verteilen“ open (the overview's link, the week widget). */
export const REST_PATH = '/planner?rest=1';

/**
 * Offered from 17:00 under `focus.eveningWrapUp`, and only while today holds something the ops would move (a thing
 * nailed to today stays, so it alone does not count). Never with a count of what is left.
 */
export function restOffered(
  eveningWrapUp: boolean,
  clock: number,
  today: Pick<BoardDay, 'date' | 'rows'> | undefined,
): boolean {
  if (!eveningWrapUp || !today || new Date(clock).getHours() < EVENING_HOUR) return false;
  return today.rows.some((r) => !r.pinned);
}

/** The head says „Bald ist Tagesende.“ for this many minutes before the day end. */
export const DAY_END_LEAD_MIN = 30;

/**
 * „Bald ist Tagesende.“ (package 6): from 30 minutes before the day end up to it, under `focus.eveningWrapUp`, in the
 * app only. A day end of '00:00' is midnight (the half hour before it is 23:30–24:00). No line after the day end, no
 * count and no history.
 */
export function dayEndNear(
  eveningWrapUp: boolean,
  clock: number,
  dayEnd: string | undefined,
): boolean {
  if (!eveningWrapUp || !dayEnd) return false;
  const d = new Date(clock);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const endMin = Number(dayEnd.slice(0, 2)) * 60 + Number(dayEnd.slice(3, 5));
  const left = (endMin - nowMin + 1440) % 1440;
  return left > 0 && left <= DAY_END_LEAD_MIN;
}

/**
 * The one evening line under the planner head (REVIEW-FABLE R11: one line at a time): near the day end the
 * sentence, with the „Rest verteilen“ link while today holds something open; else the link from 17:00; else
 * nothing (the Monday „Woche prüfen“ shows only when this is `undefined`).
 */
export type EveningLine = { kind: 'dayEnd'; rest: boolean } | { kind: 'rest' };

export function eveningLine(
  eveningWrapUp: boolean,
  clock: number,
  dayEnd: string | undefined,
  today: Pick<BoardDay, 'date' | 'rows'> | undefined,
): EveningLine | undefined {
  const open = !!today && today.rows.some((r) => !r.pinned);
  if (dayEndNear(eveningWrapUp, clock, dayEnd)) return { kind: 'dayEnd', rest: open };
  return restOffered(eveningWrapUp, clock, today) ? { kind: 'rest' } : undefined;
}

/**
 * Item key → the deadline a preview row names when the proposal lays it after it (C5, QA 8 H2): the planner row's
 * deadline, else the source's – hard or soft, as the engine reads it (a ToDo's date is a deadline too: nothing passes
 * one silently).
 */
export function duesOf(
  board: {
    days: readonly { rows: readonly Pick<BoardRow, 'itemKey' | 'hardDue' | 'item' | 'entry'>[] }[];
    waiting: readonly Pick<WaitingRow, 'itemKey' | 'item' | 'entry'>[];
    /** „Noch offen“: a spread of passed rows names a deadline it crosses too. */
    open?: readonly Pick<BoardRow, 'itemKey' | 'hardDue' | 'item' | 'entry'>[];
  },
  /** Filled with the keys whose deadline is soft (a ToDo's own date): the preview says „fällig“, not „Frist“. */
  soft?: Set<string>,
): Record<string, string> {
  const dues: Record<string, string> = {};
  const add = (r: Pick<BoardRow, 'itemKey' | 'hardDue' | 'item' | 'entry'>) => {
    const due = r.hardDue ?? r.item?.due?.date ?? r.entry?.due?.date;
    if (!due) return;
    dues[r.itemKey] = due;
    const hard = !!r.hardDue || (r.item?.due ? r.item.due.hard : !!r.entry?.due?.hard);
    if (hard) soft?.delete(r.itemKey);
    else soft?.add(r.itemKey);
  };
  for (const r of [...board.days.flatMap((d) => d.rows), ...(board.open ?? [])]) add(r);
  for (const r of board.waiting) add(r);
  return dues;
}

/** The preview's deadlines (`duesOf`) and which of them are soft. */
export function previewDues(board: Parameters<typeof duesOf>[0]): {
  dues: Record<string, string>;
  soft: ReadonlySet<string>;
} {
  const soft = new Set<string>();
  return { dues: duesOf(board, soft), soft };
}
