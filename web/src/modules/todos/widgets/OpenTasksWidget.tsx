import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useFocusSettings } from '@/core/settings/focus';
import { useNow } from '@/core/focus/useNow';
import { formatDay } from '@/core/time/dates';
import { toDateString } from '@/core/time/now';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { ChecklistWidget } from '@/ui';
import { CardPicture, markAct, usePictureKind } from '@/ui/scene';
import { compareTasks, isActionable } from '../logic';
import { dayPlan } from '../next';
import { setDone, taskRepo } from '../repo';

const KEY = 'todos:open';

export default function OpenTasksWidget() {
  const [{ calmAttention: calm }] = useFocusSettings();
  const tasks = useLiveQuery(() => taskRepo.active().toArray(), []);
  const open = useMemo(
    () => tasks?.filter((x) => !x.done && isActionable(x)).sort(compareTasks),
    [tasks],
  );
  // the date once a minute, as the lake's own vars read it: text and picture turn to the new day together
  const day = toDateString(new Date(useNow(60_000)));
  const overdue = (open ?? []).filter((x) => x.dueDate && x.dueDate < day).length;
  // Living scenes (COPY §2): while the card shows its lake or its sign, the summary names what was ticked today –
  // every state a picture shows is text in the same card (A11Y §3); "Aufgeräumt" keeps the line as it was.
  const pictured = usePictureKind() !== 'none';
  const doneToday = pictured && tasks ? dayPlan(tasks, day, 0).doneToday : 0;
  const base =
    open && open.length > 0
      ? calm
        ? t.widgets.todosSummaryCalm(open.length, overdue)
        : t.widgets.todosSummary(open.length, overdue)
      : undefined;
  return (
    <>
      <ChecklistWidget
        loading={!open}
        // nothing open but things ticked: the empty line names them too, beside the boats (A11Y §3)
        empty={
          doneToday > 0
            ? `${t.todos.widgetEmpty} · ${t.widgets.todosDoneToday(doneToday)}`
            : t.todos.widgetEmpty
        }
        emptyAction={{ label: t.homeEmpty.todos, to: '/todos?new=1' }}
        summary={base && doneToday > 0 ? `${base} · ${t.widgets.todosDoneToday(doneToday)}` : base}
        entries={(open ?? []).map((task) => {
          const s = task.dueDate ? dueState(task.dueDate, day) : undefined;
          // Calm: an old date is shown as a plain date, not as a red "seit 12 Tagen".
          const waiting = calm && s?.tone === 'overdue' && task.dueDate;
          return {
            key: task.id,
            title: task.title,
            checked: task.done,
            tone: waiting ? ('later' as const) : s?.tone,
            label: waiting ? formatDay(task.dueDate!, 'EEE, d. MMM') : s?.label,
          };
        })}
        onToggle={async (id, done) => {
          const task = await taskRepo.get(id);
          if (!task) return;
          // the user's own tick: the lake may let its new boat sail in (never for an undo, a sync or a load)
          if (done) markAct('todos');
          await setDone(task, done);
        }}
      />
      <CardPicture widgetKey={KEY} />
    </>
  );
}
