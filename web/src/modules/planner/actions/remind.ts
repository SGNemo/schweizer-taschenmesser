/** „Erinnern um …“ on a row and the answers to its reminder (`reminders.ts`). */
import { collectPlannable, type PlannableEntry } from '@/core/modules/contributions';
import type { EventMap } from '@/core/events';
import { today } from '@/core/time/now';
import { tPlanner } from '@/strings.planner';
import { movedTo, parseRemindKey } from '../reminders';
import { assignmentRepo, itemKeyOf, itemRepo, putRow } from '../repo';
import { requestedIds } from '../run';
import type { AssignmentRow } from '../schema';
import { activeSources } from '../services';
import { doneMany } from './done';
import { act, layOn, rowOf, rowsOf } from './run';

/**
 * Sets (`time`) or removes (`undefined`) the reminder of a thing on the day `on`. The rows on `on` carry it – a thing
 * without a row there (a dated turn, a waiting thing, the plan rest of a passed day) is laid on `on` first. A time makes the row „fest“: a proposal never takes a thing
 * with a time off its day. Removing it leaves „fest“ as it is. `loud`: the reminder also vibrates („Deutlicher
 * erinnern“). One undoable action with its toast.
 */
export function setRemind(
  e: PlannableEntry,
  time: string | undefined,
  on: string,
  titles: Record<string, string>,
  loud = false,
): Promise<boolean> {
  const r = tPlanner.remind;
  return act(
    r.menu,
    time ? r.toastSet(time) : r.toastOff,
    titles,
    async () => {
      const key = itemKeyOf(e.moduleId, e.id);
      const before = await rowsOf(key);
      // A time is for `on`: a thing lying elsewhere (no row yet, the plan rest of a passed day) is laid there first.
      const laid = !before.some((x) => x.date === on);
      if (laid) {
        if (!time) return;
        await layOn(e, on);
      }
      // A thing in parts on several days: only the parts of that day carry the time.
      for (const row of (await rowsOf(key)).filter((x) => x.date === on)) {
        const { remindAt: _was, remindLoud: _loud, ...rest } = rowOf(row);
        void _was;
        void _loud;
        await putRow(
          assignmentRepo,
          row.id,
          time
            ? { ...rest, remindAt: time, locked: true, ...(loud ? { remindLoud: true } : {}) }
            : rest,
        );
      }
      // Only a thing that got its row here is news for the run (its source hears the day).
      return laid ? { touched: [key] } : undefined;
    },
    { leadOnly: true },
  );
}

/** The rows a reminder key names: every row of that day with that time. */
async function rowsAt(date: string, time: string): Promise<(AssignmentRow & { id: string })[]> {
  const rows = (await assignmentRepo.active().toArray()) as (AssignmentRow & { id: string })[];
  return rows.filter((r) => r.date === date && r.remindAt === time);
}

/**
 * The answer to an „Erinnern um“ reminder (event `reminder.answered`). „Erledigt“: every open thing of that minute is
 * ticked in its source (one undoable action, `doneMany`). „Später“: their rows move to the new minute – the next day
 * when it lies past midnight; the row stays „fest“. Any other key is not the planner's: nothing happens.
 */
export async function answerReminder(answer: EventMap['reminder.answered']): Promise<void> {
  const at = parseRemindKey(answer.key);
  if (!at) return;
  const rows = await rowsAt(at.date, at.time);
  if (rows.length === 0) return;
  if (answer.answer === 'later') {
    const to = movedTo(answer.until);
    for (const row of rows)
      await putRow(assignmentRepo, row.id, rowOf({ ...row, date: to.date, remindAt: to.time }));
    return;
  }
  const keys = new Set(rows.map((r) => r.itemKey));
  const day = today();
  const [manifests, itemRows] = await Promise.all([activeSources(), itemRepo.active().toArray()]);
  const listed = await collectPlannable(
    { today: day, until: at.date > day ? at.date : day },
    manifests,
    requestedIds(itemRows),
  );
  const entries = listed.filter((e) => !e.done && keys.has(itemKeyOf(e.moduleId, e.id)));
  if (entries.length === 0) return;
  await doneMany(
    entries,
    Object.fromEntries(entries.map((e) => [itemKeyOf(e.moduleId, e.id), e.title])),
  );
}
