import { useId, useMemo, useRef, type ReactNode } from 'react';
import type { SceneState } from '@/core/weather/scene';
import { pictureGate } from './gate';
import { tileScene, type PxBox } from './pictures';
import { SceneSvg } from './SceneSvg';
import { useBox } from './useBox';
import { useSceneEnv } from './useSceneEnv';
import styles from './scene.module.css';

export interface SkyTileProps {
  /** The tile's sky (the shared sky, or a place's own for the clock). */
  sky: SceneState;
  /** The text's box in px inside the tile (A11Y §2: the text stands on plain sky). */
  textBox?: PxBox;
  /** A colour expression for aurora ribbons (music while it plays). */
  aurora?: string;
  /** The body keeps to this share of the width (clock: `[0.6, 1]`, the right 40 %). */
  bodyZone?: readonly [number, number];
  /** The ink of the text follows the sky (`data-ink` on the tile). */
  className?: string;
  children?: ReactNode;
}

/**
 * A sky tile (CONCEPT-KIT §1, step 1): sky and body over a low far ridge as the tile's whole background, the
 * widget's text on it. Placed by the widget itself; under "Aufgeräumt" or "Bild zeigen" off (the widget passes
 * nothing then) the tile is plain – the children alone, as today.
 */
export function SkyTile({ sky, textBox, aurora, bodyZone, className, children }: SkyTileProps) {
  const ref = useRef<HTMLDivElement>(null);
  const env = useSceneEnv();
  const on = pictureGate(env.pictures).tile;
  const box = useBox(ref, on);
  const idPrefix = `st${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const drawn = useMemo(
    () =>
      on && box.w > 0
        ? tileScene(sky, [box.w, box.h], { textBox, aurora, bodyZone, idPrefix })
        : null,
    [on, sky, box.w, box.h, textBox, aurora, bodyZone, idPrefix],
  );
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
