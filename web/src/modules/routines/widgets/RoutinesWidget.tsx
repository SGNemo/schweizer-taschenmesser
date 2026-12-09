import { useLiveQuery } from 'dexie-react-hooks';
import { today } from '@/core/time/dates';
import { ChecklistWidget } from '@/ui';
import { donePatch, isDue, sortRoutines, turnState, whoseTurn } from '../logic';
import { routineRepo } from '../repo';
import { tRoutines } from '@/strings.routines';

/**
 * Home-screen widget (catalogue type checklist): what is due today, ticked in place. A tick is "Erledigt" (next
 * day, next name); the toast's "Rückgängig" puts the routine back as it was. No red, no count of days.
 */
export default function RoutinesWidget() {
  const day = today();
  const all = useLiveQuery(() => routineRepo.active().toArray(), []);
  const due = sortRoutines(all ?? [], day).filter((r) => isDue(r, day));
  // What a tick replaced, kept until the toast is gone, so "Rückgängig" restores it exactly.
  const before = new Map(due.map((r) => [r.id, turnState(r)]));
  const titleOf = (r: (typeof due)[number]) => {
    const who = whoseTurn(r);
    return who ? `${r.name} · ${who}` : r.name;
  };
  // The same toast as on the page: what was done and whose turn it is then.
  const toasts = new Map(
    due.map((r) => [
      titleOf(r),
      tRoutines.doneToast(r.name, whoseTurn({ people: r.people, turn: donePatch(r, day).turn })),
    ]),
  );
  return (
    <ChecklistWidget
      loading={!all}
      empty={all && all.length > 0 ? tRoutines.nothingDue : tRoutines.widgetEmpty}
      emptyAction={
        all && all.length > 0 ? undefined : { label: tRoutines.add, to: '/routines?new=1' }
      }
      summary={due.length ? tRoutines.widgetSummary(due.length, all?.length ?? 0) : undefined}
      entries={due.map((r) => ({ key: r.id, title: titleOf(r), checked: false }))}
      doneMessage={(title) => toasts.get(title) ?? tRoutines.done}
      onToggle={async (id, checked) => {
        const r = due.find((x) => x.id === id);
        if (checked && r) await routineRepo.update(id, donePatch(r, day));
        else if (!checked && before.has(id)) await routineRepo.update(id, before.get(id)!);
      }}
    />
  );
}
