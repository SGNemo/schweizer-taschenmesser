import { Link } from 'react-router';
import { usePictureShown } from '@/stores/ui';
import { CardPicture, kindFor, pictureGate, useSceneEnv } from '@/ui/scene';
import { t } from '@/strings';
import styles from './LakePicture.module.css';

/** Where the lake stands on the page (pictures round 2, handoff 2 "What is built"). */
export type LakePlace = 'aside' | 'beside' | 'strip';

/**
 * The lake on the ToDos page: the card's picture (`todos:next`) in the built wide form, the box alone picks the form,
 * and under it the day's count as text – the only words a screen reader meets here, the picture is `aria-hidden`. At 0
 * there is no line and no reserved room; the link to the tab "Erledigt" is left out while that tab is open. Where the
 * page shows no scene ("Bilder: Aufgeräumt" or "Dezent", "Bild zeigen" off for ToDos) neither picture nor caption is
 * there – as on the habits page; the tab "Erledigt" keeps the day's ticks.
 */
export function LakePicture({
  place,
  doneToday,
  doneHref,
}: {
  place: LakePlace;
  doneToday: number;
  /** The tab "Erledigt" (`?view=done` with the page's other filters); absent while that tab is open. */
  doneHref?: string;
}) {
  const env = useSceneEnv();
  const shown = usePictureShown('todos');
  if (kindFor('scene', pictureGate(env.pictures, shown)) !== 'scene') return null;
  return (
    <div className={styles.box} data-place={place} data-testid="todos-picture">
      <CardPicture widgetKey="todos:next" kind="scene" className={styles.picture} />
      {doneToday > 0 ? (
        <p className={styles.caption} data-testid="todos-picture-caption">
          <span>{t.widgets.todosDoneToday(doneToday)}</span>
          {doneHref ? (
            <Link to={doneHref} replace className={styles.link}>
              {t.todos.picture.link}
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
