import { readSkipped } from '@/core/focus/state';
import { loadModuleStates } from '@/core/modules/activation';
import type { AttentionSource, DueName } from '@/core/modules/types';
import { getFocusSettings } from '@/core/settings/focus';
import { pastDay } from '@/core/time/dates';
import { t } from '@/strings';
import { compareTasks } from './logic';
import { pickNext } from './next';
import { taskRepo } from './repo';
import { dueMark, isToday } from './views';

/** How many of today's ToDos the context line names (one: the strip stays short on a phone; „Jetzt dran“ names the next); the rest is counted. */
export const NAMED_TODOS = 1;

/** Only a passed deadline is marked here („war am Di. fällig“): „heute“ is what the entry says already. */
const sinceText = (x: Parameters<typeof dueMark>[0], today: string): string | undefined => {
  const m = dueMark(x, today);
  return m?.kind === 'since' ? t.time.overdueOn(pastDay(m.date, today)) : undefined;
};

/**
 * ToDos for today (`isToday`: planned for today, due today and overdue – QA 8 H1, decision 2026-12-09) as one entry,
 * accent, `due` (never folded under „Kann warten“). Its context line names the deadlines first, the oldest first
 * (`compareTasks`: by due date, the undated plan last), so what is overdue is never only a number; a passed one is
 * marked in words („war am Di. fällig“) – no red, no second „warten“ entry, in both modes of „ruhiges Jetzt wichtig“.
 */
const source: AttentionSource = async ({ today }) => {
  const open = (await taskRepo.active().toArray()).filter(
    (x) => !x.done && !x.someday && !x.parentId,
  );
  const plannerOn = (await loadModuleStates()).planner === true;
  // the same „heute“ as the page's head and its section (`isToday`)
  const due = open.filter((x) => isToday(x, today, plannerOn)).sort(compareTasks);
  if (due.length === 0) return [];
  // The deadlines by name for the head's line „Fällig“ (QA 8 T2), oldest first. The ToDo pick of „Jetzt dran“
  // (`pickNext`, the skipped ones left out) is marked: the overview leaves it out while the card names it – and knows
  // whether the planner's step stands there instead (it reads the plan, this source does not).
  const nextId = (await getFocusSettings()).nextOne
    ? pickNext(open, today, await readSkipped(today), plannerOn)?.id
    : undefined;
  const dueNames: DueName[] = due.flatMap((x) => {
    const m = dueMark(x, today);
    return m
      ? [
          {
            id: x.id,
            title: x.title,
            ...(m.kind === 'since' ? { dueDate: m.date } : {}),
            ...(x.id === nextId ? { next: true as const } : {}),
          },
        ]
      : [];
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
