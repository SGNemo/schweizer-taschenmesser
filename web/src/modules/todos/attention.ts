import { loadModuleStates } from '@/core/modules/activation';
import type { AttentionSource } from '@/core/modules/types';
import { getFocusSettings } from '@/core/settings/focus';
import { t } from '@/strings';
import { taskRepo } from './repo';
import { isToday } from './views';

/**
 * ToDos for today (`isToday`, accent, `due`) and ToDos whose date passed. By default ("ruhiges Jetzt wichtig") the
 * old ones are "waiting" (warning tone, no day counter); with the setting off they are overdue (danger).
 */
const source: AttentionSource = async ({ today }) => {
  const open = (await taskRepo.active().toArray()).filter(
    (x) => !x.done && !x.someday && !x.parentId,
  );
  const { calmAttention } = await getFocusSettings();
  // „Neu planen möglich“ only points at the ToDo page's „Neu planen“, which is hidden while the planner is on.
  const plannerOn = (await loadModuleStates()).planner === true;
  // a passed due date waits – unless the thing was laid on today itself (then it counts as „heute“ below)
  const overdue = open.filter(
    (x) => x.dueDate && x.dueDate < today && !isToday(x, today, plannerOn),
  ).length;
  // Ü6/T3: the same „heute“ as the page's head and its section (`isToday`), not only the due date.
  const due = open.filter((x) => isToday(x, today, plannerOn)).length;
  return [
    ...(overdue
      ? [
          calmAttention
            ? {
                id: 'todos:waiting',
                tone: 'warning' as const,
                icon: 'checklist' as const,
                title: t.attention.todosWaiting(overdue),
                ...(plannerOn ? {} : { detail: t.attention.todosWaitingDetail }),
                to: '/todos',
                rank: 2,
              }
            : {
                id: 'todos:overdue',
                tone: 'danger' as const,
                icon: 'checklist' as const,
                title: t.attention.todosOverdue(overdue),
                to: '/todos',
                rank: 2,
              },
        ]
      : []),
    ...(due
      ? [
          {
            id: 'todos:today',
            tone: 'accent' as const,
            icon: 'checklist' as const,
            title: t.attention.todosToday(due),
            to: '/todos',
            rank: 2,
            // No `coveredBy`: the "Heute" card lists the planned ToDos and the next one, not every ToDo due today.
            due: 'today' as const,
          },
        ]
      : []),
  ];
};

export default source;
