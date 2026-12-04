import { useLiveQuery } from 'dexie-react-hooks';
import { today } from '@/core/time/dates';
import { undoable } from '@/core/undo';
import { Button, FortschrittBody, WidgetBody } from '@/ui';
import { CardPicture } from '@/ui/scene';
import { markAct } from '@/ui/scene/act';
import { dailyTarget, dayState, isScheduled } from '../logic';
import { entryRepo, goalRepo, bump, entryId, setEntry } from '../repo';
import { tHabits } from '@/strings.habits';

/** Today's rings (`FortschrittBody` rings, G10: the same shape as the head), and one tap for the first open goal ("+1 Wasser trinken"). */
export default function HabitsWidget() {
  const day = today();
  const data = useLiveQuery(async () => {
    const goals = (await goalRepo.active().sortBy('order')).filter(
      (g) => !g.archived && isScheduled(g, day),
    );
    const entries = new Map(
      (await Promise.all(goals.map((g) => entryRepo.get(entryId(g.id, day))))).flatMap((e) =>
        e ? [[e.goalId, e] as const] : [],
      ),
    );
    return { goals, entries };
  }, [day]);
  const goals = data?.goals ?? [];
  const entries = data?.entries;
  const done = goals.filter((g) => dayState(g, entries?.get(g.id), day) === 'done').length;
  const next = goals.find((g) => {
    const s = dayState(g, entries?.get(g.id), day);
    return s === 'open' || s === 'partial';
  });
  // Ü10 (QA round 7): the one tap stands right under the ring it fills, not below the whole row of rings
  const action = next ? (
    <Button
      size="sm"
      aria-label={
        next.kind === 'count'
          ? tHabits.widget.plusFor(next.name)
          : `${next.name}: ${tHabits.today.markDone}`
      }
      data-testid="habits-widget-act"
      onClick={() => {
        // the user's own tick: the garden may open this bloom (CONCEPT-KIT §6)
        markAct('habits');
        void undoable(next.name, () =>
          next.kind === 'count'
            ? bump(next.id, day, 1)
            : setEntry(next.id, day, { count: 1, skipped: undefined }).then(() => undefined),
        );
      }}
    >
      {next.kind === 'count' ? '+1' : tHabits.today.markDone}
    </Button>
  ) : null;
  return (
    <>
      <WidgetBody
        loading={!data}
        isEmpty={goals.length === 0}
        empty={tHabits.widget.empty}
        emptyAction={{ label: tHabits.widget.addAction, to: '/habits?new=1' }}
      >
        <FortschrittBody
          kind="rings"
          summary={goals.length ? tHabits.widget.summary(done, goals.length) : undefined}
          entries={goals.map((g) => ({
            key: g.id,
            title: g.name,
            value: Math.min(entries?.get(g.id)?.count ?? 0, dailyTarget(g)),
            max: dailyTarget(g),
            detail:
              g.kind === 'count'
                ? tHabits.widget.detail(entries?.get(g.id)?.count ?? 0, g.target, g.unit)
                : (entries?.get(g.id)?.count ?? 0) >= 1
                  ? tHabits.today.done
                  : '',
            ...(g.id === next?.id ? { action } : {}),
          }))}
        />
      </WidgetBody>
      {/* the garden: the right 44 % of a wide card, a strip at the foot of a narrow one (home places the slot) */}
      {/* the garden only once every goal of the day is done (QA round 7: beside a list only when nothing is open) */}
      {goals.length > 0 && done === goals.length ? <CardPicture widgetKey="habits:today" /> : null}
    </>
  );
}
