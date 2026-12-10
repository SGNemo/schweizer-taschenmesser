import { readSkipped } from '@/core/focus/state';
import { loadModuleStates } from '@/core/modules/activation';
import { activeManifests, collectPlanToday } from '@/core/modules/contributions';
import type { AttentionSource, DueName } from '@/core/modules/types';
import { getFocusSettings } from '@/core/settings/focus';
import { t } from '@/strings';
import { compareTasks } from './logic';
import { pickNext, type PickTask } from './next';
import { taskRepo } from './repo';
import { dueMark, isToday } from './views';

/** How many of today's ToDos the context line names (one: the strip stays short on a phone; „Jetzt dran“ names the next); the rest is counted. */
export const NAMED_TODOS = 1;

/** Only a passed deadline is marked here („seit 2 Tagen fällig“): „heute“ is what the entry says already. */
const sinceText = (x: Parameters<typeof dueMark>[0], today: string): string | undefined => {
  const m = dueMark(x, today);
  return m?.kind === 'since' ? t.time.dueSince(m.days) : undefined;
};

/**
 * The ToDo „Jetzt dran“ names on the „Heute“ card, as far as the card's rule can be read without the card: the
 * planner's next step when it is a ToDo, else the ToDo pick (`pickNext`, the skipped ones left out). Read only to keep
 * it out of the head's line „Fällig“ (QA 8 T2: nothing twice). Not known here: whether the card shows a routine as the
 * plan's step (then the pick is left out of „Fällig“ all the same – the named price of reading it from here).
 */
async function nowTodoId(
  open: readonly PickTask[],
  today: string,
  states: Record<string, boolean>,
): Promise<string | undefined> {
  if (!(await getFocusSettings()).nextOne) return undefined;
  const plannerOn = states.planner === true;
  if (plannerOn) {
    const plan = await collectPlanToday(activeManifests(states));
    const key = plan?.next?.key;
    if (plan && plan.rows + plan.routinesOpen > 0 && key?.startsWith('todos:'))
      return key.slice('todos:'.length);
  }
  return pickNext(open, today, await readSkipped(today), plannerOn)?.id;
}

/**
 * ToDos for today (`isToday`: planned for today, due today and overdue – QA 8 H1, decision 2026-12-09) as one entry,
 * accent, `due` (never folded under „Kann warten“). Its context line names the deadlines first, the oldest first
 * (`compareTasks`: by due date, the undated plan last), so what is overdue is never only a number; a passed one is
 * marked in words („seit 2 Tagen fällig“) – no red, no second „warten“ entry, in both modes of „ruhiges Jetzt wichtig“.
 */
const source: AttentionSource = async ({ today }) => {
  const open = (await taskRepo.active().toArray()).filter(
    (x) => !x.done && !x.someday && !x.parentId,
  );
  const states = await loadModuleStates();
  const plannerOn = states.planner === true;
  // the same „heute“ as the page's head and its section (`isToday`)
  const due = open.filter((x) => isToday(x, today, plannerOn)).sort(compareTasks);
  if (due.length === 0) return [];
  // the deadlines by name for the head's line „Fällig“ (QA 8 T2), oldest first, never the one „Jetzt dran“ names
  const nowId = await nowTodoId(open, today, states);
  const dueNames: DueName[] = due.flatMap((x) => {
    const m = x.id === nowId ? undefined : dueMark(x, today);
    return m ? [{ title: x.title, ...(m.kind === 'since' ? { sinceDays: m.days } : {}) }] : [];
  });
  const named = due
    .slice(0, NAMED_TODOS)
    .map((x) => t.attention.todoNamed(x.title, sinceText(x, today)));
  const rest = due.length - named.length;
  return [
    {
      id: 'todos:today',
      tone: 'accent' as const,
      icon: 'checklist' as const,
      title: t.attention.todosToday(due.length),
      detail: [...named, ...(rest > 0 ? [t.attention.todosMore(rest)] : [])].join(' · '),
      to: '/todos',
      rank: 2,
      // The "Heute" card names one ToDo („Jetzt dran“) and the plan, not every ToDo of today: only the head's line
      // „Fällig“ covers the entry (QA 8 T2) – the deadlines by name, the plan in the card.
      coveredBy: ['dueLine'] as const,
      due: 'today' as const,
      dueNames,
    },
  ];
};

export default source;
