/**
 * The one ToDo card of the overview (pictures round 2, handoff 1 §1, §2): which open ToDos stand under „Danach“ and
 * where the day's count stands. Pure selection; the widget renders it. No ToDo stands twice in the card, and the count
 * stands exactly once – never at 0.
 */
import { compareTasks, isActionable } from './logic';
import type { PickTask } from './next';

/** Open rows under „Danach“: 3, or 5 on a card at least 1000 px wide or when both focus parts are off. */
export const AFTER_ROWS = { base: 3, wide: 5 } as const;
/** From this card width on (px) „Danach“ shows five rows. */
export const AFTER_WIDE_PX = 1000;

/** Where the day's count stands (handoff 1 §2); `undefined` at 0. */
export type CountPlace = 'plan' | 'after' | 'own' | 'narrow';

export interface CardInput<T> {
  tasks: readonly T[];
  day: string;
  /** The one under „Jetzt dran“ (shown), if any. */
  next: T | undefined;
  /** „Heute“ (the day plan) shows. */
  planShown: boolean;
  /** The card is not in the overview's wide place: the line, „Jetzt dran“ and one line, no lists. */
  narrow: boolean;
  /** The number of open rows „Danach“ may show. */
  rows: number;
  /** Top-level ToDos ticked today (`dayPlan().doneToday`). */
  doneToday: number;
}

export interface CardParts<T> {
  /** Every open ToDo (as „Offene ToDos“ counted them: not done, not „Irgendwann“), in the old card's order. */
  open: T[];
  /** Their overdue ones (a date before today). */
  overdue: number;
  /** „Danach“: its rows and how many open ToDos the card shows nowhere; `undefined` when the block does not show. */
  after: { rows: T[]; more: number } | undefined;
  /** Where the day's count stands; `undefined` at 0. */
  countAt: CountPlace | undefined;
}

type CardTask = PickTask & { createdAt: number; priority: number };

/** Planned for today or an earlier day (the plan's rows and its hidden ones: top-level, open, not „Irgendwann“). */
const planned = (x: PickTask, day: string): boolean =>
  !x.done && !x.someday && !x.parentId && x.plannedFor !== undefined && x.plannedFor <= day;

export function todoCard<T extends CardTask>(i: CardInput<T>): CardParts<T> {
  const open = i.tasks.filter((x) => !x.done && isActionable(x)).sort(compareTasks);
  const overdue = open.filter((x) => x.dueDate && x.dueDate < i.day).length;
  // shown above: the one under „Jetzt dran“, and every planned ToDo while „Heute“ shows (else they are open ones)
  const rest = open.filter(
    (x) => x.id !== i.next?.id && !(i.planShown && !i.narrow && planned(x, i.day)),
  );
  const after =
    !i.narrow && rest.length > 0
      ? { rows: rest.slice(0, i.rows), more: Math.max(0, rest.length - i.rows) }
      : undefined;
  const countAt: CountPlace | undefined =
    i.doneToday <= 0
      ? undefined
      : i.narrow
        ? 'narrow'
        : i.planShown
          ? 'plan'
          : after
            ? 'after'
            : 'own';
  return { open, overdue, after, countAt };
}
