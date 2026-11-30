import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useRef } from 'react';
import { useSharedSky } from '@/core/scene/sharedSky';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { usePictureShown } from '@/stores/ui';
import {
  pictureGate,
  SceneSvg,
  spotScene,
  useArrival,
  useBox,
  useNear,
  useSceneEnv,
} from '@/ui/scene';
import { way, type WayVars } from '@/ui/scene/spots/way';
import kit from '@/ui/scene/scene.module.css';
import type { BoardDay } from '../board';
import { measuredOn, wayOfDay } from '../picture';
import { measureRepo } from '../repo';
import styles from '../routes/planner.module.css';

/** The module whose act (`markAct`) lets a new cairn settle: the planner's own ticks (`actions.ts`). */
const ACTS = ['planner'] as const;

/**
 * The way in today's room (living scenes, package 3; planner-day-look: the right column's top, column width × 200 px,
 * on the phone full width × 96 px before the hint). Drawn only under "Bilder: Verspielt" with the planner's "Bild
 * zeigen" on; aria-hidden – „Geschafft“ names what the cairns show. The walker moves with the minute, without motion;
 * a cairn settles once after the person's own tick in the planner (`markAct('planner')`), never with less motion.
 */
export function WayStrip({ day, closed }: { day: BoardDay; closed: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const env = useSceneEnv();
  const shown = usePictureShown('planner');
  const on = pictureGate(env.pictures, shown).scene;
  const near = useNear(ref, on);
  const box = useBox(ref, on);
  const sky = useSharedSky();
  const now = useMinuteNow();
  // measured minutes of today's rounds (package 8): the cairn's height before the estimate – the whole table is small
  // (at most five records per key, pruned in `recordMeasure`; only `key` is indexed, so no index on `on` to filter by)
  const records = useLiveQuery(() => (on ? measureRepo.active().toArray() : []), [on]);
  // known, cosmetic: a focus round's measured minutes may land one render after the board, so a new cairn's size can
  // change while it settles – the kit's `useArrival` then jumps to the end
  const measured = useMemo(() => measuredOn(records ?? [], day.date), [records, day.date]);
  const vars: WayVars = useMemo(
    () => wayOfDay(day, now, closed, sky.phase, measured),
    [day, now, closed, sky.phase, measured],
  );
  const visible = on && near && box.w > 0;
  const { prev, celebrating, end, settle } = useArrival(vars, visible, ACTS);
  const idPrefix = `way${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const drawn = useMemo(
    () => (visible ? spotScene(sky, 'way', way, vars, [box.w, box.h], { prev, idPrefix }) : null),
    [visible, sky, vars, box.w, box.h, prev, idPrefix],
  );
  settle(drawn?.inner);
  if (!on) return null;
  return (
    <div
      ref={ref}
      className={`${kit.picture} ${sky.calm ? kit.calm : ''} ${celebrating ? kit.celebrate : ''} ${styles.roomWay}`}
      aria-hidden="true"
      data-testid="room-way"
      data-spot="way"
    >
      {drawn ? (
        <SceneSvg className={kit.svg} drawn={drawn} data-ink={drawn.ink} onAnimationEnd={end} />
      ) : null}
    </div>
  );
}
