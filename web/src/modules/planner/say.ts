/**
 * The planner's field as a place to *say* something (CONCEPT §6c): the things of the board as
 * matching targets for `core/plan/instructions.ts` and one calm line per op for the preview. Pure.
 */
import type { PlanLine } from '@/core/ai/local/prompts/plan';
import { formatMinutes } from '@/core/i18n/format';
import { addDays } from '@/core/plan/dates';
import { dayName } from '@/core/plan/explain';
import { formatDay } from '@/core/time/dates';
import type { InstructionItem, PlanOp } from '@/core/plan/instructions';
import type { Board } from './board';
import { fixedOf, isDayBound } from './days';
import { tPlanner } from '@/strings.planner';

/**
 * The compact plan for the local stage (`localStage.ts`): every thing once with its minutes over all
 * sessions, its priority, its hard due and the first day it is planned on. Titles and planning facts
 * only – never blocker labels, day notes or anything the sentence does not need.
 */
export function planLines(board: Board): PlanLine[] {
  const out = new Map<string, PlanLine>();
  const add = (
    row: { itemKey: string; title: string; minutes: number; hardDue?: string } & Pick<
      Board['days'][number]['rows'][number],
      'item' | 'entry'
    >,
    day?: string,
  ) => {
    const cur = out.get(row.itemKey);
    if (cur) {
      cur.min += row.minutes;
      return;
    }
    const due = row.hardDue ?? (row.item?.due?.hard ? row.item.due.date : undefined);
    out.set(row.itemKey, {
      key: row.itemKey,
      title: row.title,
      min: row.minutes,
      prio: row.item?.priority ?? row.entry?.priority ?? 0,
      ...(due ? { due } : {}),
      ...(day ? { day } : {}),
    });
  };
  // A sentence may name a routine of the group (package 2a: „schieb Lüften auf Mi“), as it named its row before.
  // A habit (2b) is never named in a sentence: nothing may move it, and its name stays on the planner's surfaces.
  for (const day of board.days)
    for (const row of [...day.rows, ...(day.routines ?? [])])
      if (!isDayBound(row.entry)) add(row, day.date);
  for (const w of board.waiting) {
    // Never a habit (2b), wherever it lands – the predicate, not the board's span, keeps its name out.
    if (isDayBound(w.entry)) continue;
    add(w);
    if (w.reason === 'excluded') out.get(w.itemKey)!.excluded = true;
  }
  return [...out.values()];
}

/** The rules' view of the same lines: every thing once with its first day, its hard due, its pin and whether it is fixed. */
export function instructionItems(board: Board): InstructionItem[] {
  const pinned = new Map<string, string>();
  const fixed = new Set<string>();
  for (const day of board.days)
    for (const row of day.rows) {
      // „fest“ on its day: no spread takes it (the rules read that as a pin on that day).
      if (row.pinned) pinned.set(row.itemKey, day.date);
      // A fixed block (S4): its source's day and time – no sentence moves it.
      // A habit made „Als Nächstes“ (2b) belongs to its day: no sentence and no „Rest verteilen“ takes it.
      if (row.fixed || (row.entry && fixedOf(row.entry)) || isDayBound(row.entry))
        fixed.add(row.itemKey);
    }
  return planLines(board).map((l) => ({
    key: l.key,
    title: l.title,
    ...(l.day ? { date: l.day } : {}),
    ...(l.due ? { hardDue: l.due } : {}),
    ...(pinned.has(l.key) ? { pinned: pinned.get(l.key)! } : {}),
    ...(fixed.has(l.key) ? { fixed: true as const } : {}),
  }));
}

/**
 * „Rest verteilen“ leaves nothing to move (only what is nailed, due hard or fixed today is left, or nothing): the
 * page then says one calm line instead of a preview.
 */
export const restIsEmpty = (ops: readonly PlanOp[]): boolean =>
  !ops.some((o) => o.op === 'earliest');

/**
 * A day in a preview line: the short weekday inside the board's week, with the date beyond it – on a
 * Thursday „Donnerstag frei“ is next week's Thursday, and „Do“ alone would read as today.
 */
const dayOf = (date: string, today: string): string =>
  date > addDays(today, 6) ? `${dayName(date)} ${formatDay(date, 'd.M.')}` : dayName(date);

/** What one op asks for, in a calm line („Do ist frei.“, „Steuer festgenagelt auf Fr“). */
export function opLine(op: PlanOp, titleOf: (key: string) => string, today: string): string {
  const o = tPlanner.ops;
  const dayName = (date: string) => dayOf(date, today);
  const min = (m: number) => formatMinutes(m, { compact: true });
  switch (op.op) {
    case 'available':
      return op.min === 0
        ? tPlanner.toast.dayOff(dayName(op.date))
        : tPlanner.toast.available(dayName(op.date), min(op.min));
    case 'block':
      return o.block(dayName(op.date), op.label, op.from, op.to);
    case 'pin':
      return o.pin(titleOf(op.key), dayName(op.date));
    case 'earliest':
      return o.earliest(titleOf(op.key), dayName(op.date));
    case 'priority':
      return o.priority(titleOf(op.key));
    case 'exclude':
      return o.exclude(titleOf(op.key));
    case 'duration':
      return o.duration(titleOf(op.key), min(op.min));
    case 'buffer':
      return o.buffer(op.pct);
    case 'replan':
      return op.reshuffle ? o.reshuffle : o.replan;
    case 'split':
      return o.split(titleOf(op.key));
  }
}

/** The lines of a sentence: several „nicht vor Fr“ of one move are said once („3 Dinge nicht vor Fr“). */
export function opLines(
  ops: readonly PlanOp[],
  titleOf: (key: string) => string,
  today: string,
): string[] {
  const earliest = ops.filter((o) => o.op === 'earliest');
  if (earliest.length > 1) {
    const rest = ops.filter((o) => o.op !== 'earliest').map((o) => opLine(o, titleOf, today));
    const day = dayOf((earliest[0] as Extract<PlanOp, { op: 'earliest' }>).date, today);
    return [...rest, tPlanner.ops.earliestMany(earliest.length, day)];
  }
  return ops.map((o) => opLine(o, titleOf, today));
}
