import { useId, useMemo, useRef, type ReactNode } from 'react';
import type { SceneState } from '@/core/weather/scene';
import { usePictureShown } from '@/stores/ui';
import { pictureGate } from './gate';
import { tileScene, type PxBox } from './pictures';
import { SceneSvg } from './SceneSvg';
import { usePicturesHeld } from './hold';
import { useBox } from './useBox';
import { useSceneEnv } from './useSceneEnv';
import styles from './scene.module.css';

export interface SkyTileProps {
  /** The module the tile belongs to: its "Bild zeigen" off gives the plain tile. */
  moduleId: string;
  /** The tile's sky (the shared sky, or a place's own for the clock). */
  sky: SceneState;
  /** The text's box in px inside the tile (A11Y §2: the text stands on plain sky). */
  textBox?: PxBox;
  /** The aurora's tone (music while it plays): a token (`var(--…)`) or `#rrggbb`; anything else draws none. */
  aurora?: string;
  /** The module's sky rule (music, `MUSIC_SKY`): never the moon, and the stars of a dark sky. */
  night?: { moon: boolean; stars: boolean };
  /** The body keeps to this share of the width (clock: `[0.6, 1]`, the right 40 %). */
  bodyZone?: readonly [number, number];
  /** The ink of the text follows the sky (`data-ink` on the tile). */
  className?: string;
  children?: ReactNode;
}

/**
 * A sky tile (CONCEPT-KIT §1, step 1): sky and body over a low far ridge as the tile's whole background, the
 * widget's text on it. Placed by the widget itself; under "Aufgeräumt" or with the module's "Bild zeigen" off
 * the tile is plain – the children alone, as today.
 */
export function SkyTile({
  moduleId,
  sky,
  textBox,
  aurora,
  bodyZone,
  night,
  className,
  children,
}: SkyTileProps) {
  const ref = useRef<HTMLDivElement>(null);
  const env = useSceneEnv();
  const on = pictureGate(env.pictures, usePictureShown(moduleId)).tile;
  const box = useBox(ref, on);
  const idPrefix = `st${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // boxes given inline are compared by value: the tile redraws only when they really change
  const shape = JSON.stringify([textBox, bodyZone, night]);
  const held = usePicturesHeld();
  const drawn = useMemo(() => {
    if (!on || held || box.w === 0) return null;
    const [tb, bz, nt] = JSON.parse(shape) as [
      SkyTileProps['textBox'],
      SkyTileProps['bodyZone'],
      SkyTileProps['night'],
    ];
    return tileScene(sky, [box.w, box.h], {
      textBox: tb,
      aurora,
      bodyZone: bz,
      noMoon: nt ? !nt.moon : undefined,
      stars: nt?.stars,
      idPrefix,
    });
  }, [on, held, sky, box.w, box.h, shape, aurora, idPrefix]);
  if (!on) return <div className={className}>{children}</div>;
  return (
    <div
      ref={ref}
      className={`${styles.tile} ${sky.calm ? styles.calm : ''} ${className ?? ''}`}
      data-ink={drawn?.ink}
      data-testid="sky-tile"
    >
      {drawn ? (
        <SceneSvg
          className={`${styles.svg} ${styles.tileSky}`}
          drawn={drawn}
          preserveAspectRatio="xMidYMid slice"
        />
      ) : null}
      {children}
    </div>
  );
}
