import { useId, useMemo, useRef, useState } from 'react';
import { useSharedSky } from '@/core/scene/sharedSky';
import { usePictureShown } from '@/stores/ui';
import type { SceneSvg } from '@/ui/weather-scene/draw';
import { usePictureKind } from './kindContext';
import { kindFor, pictureGate, type PictureKind } from './gate';
import { spotScene } from './pictures';
import { SceneSvg as Svg } from './SceneSvg';
import { spotOf, type SpotId, type SpotVars } from './spots';
import { usePicturesHeld } from './hold';
import { useArrival } from './useArrival';
import { useBox } from './useBox';
import { useNear } from './useNear';
import { pictureWidget, usePictureVars } from './usePictureVars';
import { useSceneEnv } from './useSceneEnv';
import styles from './scene.module.css';

export interface CardPictureProps {
  /** `<moduleId>:<widgetId>` of the widget the picture belongs to. */
  widgetKey: string;
  /** The card's kind; absent: the kind `home` gives the card (`PictureKindContext`), else none. */
  kind?: PictureKind;
  className?: string;
}

/**
 * A module's scene in its card or on its page (CONCEPT-KIT §4): the crop of its spot under the shared sky, drawn
 * only when the card's kind is `scene`, "Bilder" is "Verspielt" and "Bild zeigen" is on. The slot's size comes from
 * the card; while the vars load it stays empty in the card's own surface. Drawn when it comes near the viewport and
 * not again while away; never a link, never in the reading order (`aria-hidden`).
 */
export function CardPicture({ widgetKey, kind, className }: CardPictureProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pw = pictureWidget(widgetKey);
  const env = useSceneEnv();
  const shown = usePictureShown(pw?.manifest.id ?? '');
  const given = usePictureKind();
  const asked = kind ?? given;
  const own = !!pw?.picture.own;
  const spot = own ? undefined : spotOf(pw?.picture.spot);
  const on = !!pw && !!spot && kindFor(asked, pictureGate(env.pictures, shown)) === 'scene';
  const near = useNear(ref, on);
  // once the module said "nothing to show" (null), its hook keeps running while the slot is hidden, so the picture
  // comes back as soon as there is something (the slot is out of view then, `near` alone would stop the hook); the
  // vars stay in memory and are never drawn while null
  const [quiet, setQuiet] = useState(false);
  // while the overview builds up the slot keeps its place and loads nothing (`hold.ts`)
  const held = usePicturesHeld();
  const { vars, probe } = usePictureVars(widgetKey, on && !held && (near || quiet));
  if ((vars === null) !== quiet) setQuiet(vars === null);
  const box = useBox(ref, on);
  const sky = useSharedSky();
  const visible = on && near && box.w > 0;
  const { prev, celebrating, end, settle } = useArrival(
    vars as SpotVars | null | undefined,
    visible,
    [pw?.manifest.id ?? ''],
  );
  const idPrefix = `cp${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const drawn = useMemo(() => {
    if (!visible || !spot || vars == null || typeof vars !== 'object') return null;
    return spotScene(
      sky,
      (pw?.picture.spot ?? 'test') as SpotId,
      spot,
      vars as SpotVars,
      [box.w, box.h],
      {
        prev,
        idPrefix,
      },
    );
  }, [visible, spot, vars, sky, pw?.picture.spot, box.w, box.h, prev, idPrefix]);
  // away from the viewport the last drawing stays (no redraw while hidden)
  const [kept, setKept] = useState<SceneSvg | null>(null);
  if (drawn && drawn !== kept) setKept(drawn);
  // the kept drawing only while the vars still stand (never a picture of data that no longer applies)
  const shownDrawing = on && vars != null ? (drawn ?? (near ? null : kept)) : null;
  settle(shownDrawing?.inner);
  if (!on) return null;
  // nothing to show (null, or the hook failed): the slot stays mounted but hidden – no hole in the card, and its
  // observers keep watching the same element; loading keeps the empty slot (its size is the card's)
  return (
    <div
      ref={ref}
      className={`${styles.picture} ${sky.calm ? styles.calm : ''} ${celebrating ? styles.celebrate : ''} ${className ?? ''}`}
      hidden={vars === null}
      aria-hidden="true"
      data-testid="card-picture"
      data-card-picture=""
      data-spot={pw?.picture.spot}
    >
      {probe}
      {shownDrawing ? (
        <Svg
          className={styles.svg}
          drawn={shownDrawing}
          data-ink={shownDrawing.ink}
          onAnimationEnd={end}
        />
      ) : null}
    </div>
  );
}
