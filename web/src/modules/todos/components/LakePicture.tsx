import { memo, useMemo } from 'react';
import { Link } from 'react-router';
import { useNow } from '@/core/focus/useNow';
import { toDateString } from '@/core/time/now';
import { usePictureShown } from '@/stores/ui';
import { CardPicture, kindFor, pictureGate, useSceneEnv } from '@/ui/scene';
import { t } from '@/strings';
import { allDone, dayPlan, type PickTask } from '../next';
import styles from './LakePicture.module.css';
import { tTodos } from '@/strings.todos';

/** Where the lake stands on the page (pictures round 2, handoff 2 "What is built"). */
export type LakePlace = 'aside' | 'beside' | 'strip';

/**
 * The lake on the ToDos page: the card's picture (`todos:next`) in the built wide form, the box alone picks the form,
 * and under it the day's count as text – the only words a screen reader meets here, the picture is `aria-hidden`. At 0
 * there is no line and no reserved room; the link to the tab "Erledigt" is left out while that tab is open. Where the
 * page shows no scene ("Bilder: Aufgeräumt" or "Dezent", "Bild zeigen" off for ToDos) neither picture nor caption is
 * there – as on the habits page; the tab "Erledigt" keeps the day's ticks. Memoised: the page re-renders on every
 * dialog, menu and selection; the picture only when its place, the ToDos or the link change. Only while no ToDo is open
 * (`allDone`, QA round 7): beside open rows the list carries the day.
 */
export const LakePicture = memo(function LakePicture({
  place,
  tasks,
  doneHref,
}: {
  place: LakePlace;
  /** The page's ToDos; the count is the card's: `dayPlan().doneToday`, top-level ToDos ticked today. */
  tasks: readonly PickTask[] | undefined;
  /** The tab "Erledigt" (`?view=done` with the page's other filters); absent while that tab is open. */
  doneHref?: string;
}) {
  // the date from a minute tick (as the card's `useLakeVars`): caption and picture go back to 0 together at midnight;
  // the tick lives here, so only this small part of the page re-renders each minute
  const day = toDateString(new Date(useNow(60_000)));
  const doneToday = useMemo(() => (tasks ? dayPlan(tasks, day, 0).doneToday : 0), [tasks, day]);
  const env = useSceneEnv();
  const shown = usePictureShown('todos');
  if (kindFor('scene', pictureGate(env.pictures, shown)) !== 'scene') return null;
  // beside a list only while nothing is open (QA round 7): the open rows carry the day, the lake is the reward
  if (!tasks || !allDone(tasks)) return null;
  return (
    <div className={styles.box} data-place={place} data-testid="todos-picture">
      <CardPicture widgetKey="todos:next" kind="scene" className={styles.picture} />
      {doneToday > 0 ? (
        <p className={styles.caption} data-testid="todos-picture-caption">
          <span>{t.widgets.todosDoneToday(doneToday)}</span>
          {doneHref ? (
            <Link to={doneHref} replace className={styles.link}>
              {tTodos.picture.link}
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
});
