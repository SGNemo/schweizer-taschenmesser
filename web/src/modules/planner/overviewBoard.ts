import { useMemo } from 'react';
import { addDays, daysBetween } from '@/core/plan/dates';
import { today } from '@/core/time/now';
import type { BoardDay } from './board';
import { bandStart } from './room';
import { useBoard } from './useBoard';

/** The longest stretch the week card shows (`l`: six days from today). */
export const CARD_DAYS_MAX = 6;

/**
 * The one board read of the overview: today to the end of the band's week, at least the card's six days; the band's
 * week before today (Monday on) as the view. The week card, its sign „Wochenlast“ and the panorama's way take their
 * days from it, so every source is read once while they stand together (each used to read its own stretch).
 */
export function overviewReach(day: string): {
  span: number;
  view: { from: string; span: number } | undefined;
} {
  const from = bandStart(day);
  const bandEnd = addDays(from, 6);
  const cardEnd = addDays(day, CARD_DAYS_MAX - 1);
  const end = bandEnd > cardEnd ? bandEnd : cardEnd;
  const span = daysBetween(day, end) + 1;
  return { span, view: from === day ? undefined : { from, span: daysBetween(from, end) + 1 } };
}

export interface OverviewBoard {
  today: string;
  /** The board's days from today on (at least six): the card takes the first two, four or six. */
  days: readonly BoardDay[];
  /** The band's week, Monday to Sunday (at the weekend from today): the sign's seven days. */
  week: readonly BoardDay[];
}

/**
 * The overview's board for the week card, the sign and the panorama's way; `undefined` while loading. Every caller
 * passes the same reach, so the shared reads (`useBoard`: the planner's rows, the calendar, blocks, things, „Geschafft“,
 * piles) are one live query each, and the board is built once.
 */
export function useOverviewBoard(): OverviewBoard | undefined {
  const { span, view } = overviewReach(today());
  const data = useBoard(span, view);
  return useMemo(
    () =>
      data && {
        today: data.today,
        days: data.board.days,
        week: (data.view ?? data.board.days).slice(0, 7),
      },
    [data],
  );
}
