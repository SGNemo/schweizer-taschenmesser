import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { wallTime } from '@/core/time/zones';
import { skyOn, useWeatherSettings } from '@/core/weather/settings';
import type { SceneState } from '@/core/weather/scene';
import { usePictureShown } from '@/stores/ui';
import { SkyTile, pictureGate, useSceneEnv, watchRead, type PxBox } from '@/ui/scene';
import { placeScene, skyOfPlace } from '../picture';
import styles from '../clock.module.css';

/** Whether the clock's skies show: "Bilder" not "Aufgeräumt" and the clock's "Bild zeigen" on. */
export function useClockSkies(): boolean {
  const env = useSceneEnv();
  return pictureGate(env.pictures, usePictureShown('clock')).tile;
}

/** A place's sky at an instant, for the kit's tile (theme, colour mode and the moon switch as the app has them). */
export function usePlaceScene(): (at: number, zone: string) => SceneState {
  const env = useSceneEnv();
  const [settings] = useWeatherSettings();
  const moon = skyOn(settings);
  return useCallback(
    (at: number, zone: string) =>
      placeScene(skyOfPlace(at, zone, moon), env.theme, env.calm, wallTime(at, zone).mo),
    [moon, env.theme, env.calm],
  );
}

/**
 * An equal sky keeps its object (`SkyTile` compares it by identity): a re-render of the page (a menu, a dialog, a
 * drag) does not redraw the tile, only a new minute or a switch does.
 */
function useStableSky(sky: SceneState): SceneState {
  const key = JSON.stringify(sky);
  return useMemo(() => JSON.parse(key) as SceneState, [key]);
}

/** The union of the text's boxes inside `root` in px relative to it (the ink, not the block's full width). */
function textBoxOf(root: Element, content: Element): PxBox | undefined {
  const base = root.getBoundingClientRect();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const child of Array.from(content.children)) {
    const range = document.createRange();
    range.selectNodeContents(child);
    const rects =
      typeof range.getClientRects === 'function'
        ? Array.from(range.getClientRects())
        : [child.getBoundingClientRect()];
    for (const r of rects) {
      if (r.width === 0 && r.height === 0) continue;
      x0 = Math.min(x0, r.left - base.left);
      y0 = Math.min(y0, r.top - base.top);
      x1 = Math.max(x1, r.right - base.left);
      y1 = Math.max(y1, r.bottom - base.top);
    }
  }
  if (!Number.isFinite(x0)) return undefined;
  // a little air round the text: the glow's edge never touches a letter
  const pad = 4;
  return [
    Math.round(x0 - pad),
    Math.round(y0 - pad),
    Math.round(x1 - x0 + 2 * pad),
    Math.round(y1 - y0 + 2 * pad),
  ];
}

/**
 * The text's box inside its tile, measured before the first paint and again whenever the tile or the text resizes
 * or the text changes; an equal box keeps its value, so the tile does not redraw. A resize is read in the read phase
 * of the observer the tile's picture is drawn by (`watchRead`): the layout the notification reports, no layout forced
 * after the drawings, and box and text box come in one commit (one drawing per resize step).
 */
function useTextBox(content: HTMLElement | null, textKey: string): PxBox | undefined {
  const [textBox, setTextBox] = useState<{ key: string; box: PxBox } | undefined>();
  useLayoutEffect(() => {
    const root = content?.parentElement;
    if (!content || !root) return;
    let last: string | undefined;
    // an update a window jump defers (`useBox` `later`) is dropped once this effect has ended (a newer text read it)
    let live = true;
    const read = () => {
      const box = textBoxOf(root, content);
      const key = JSON.stringify(box ?? null);
      if (key === last) return undefined;
      last = key;
      return () => {
        if (live) setTextBox((prev) => (prev?.key === key ? prev : box ? { key, box } : undefined));
      };
    };
    read()?.();
    const stop = watchRead([root, content], read);
    return () => {
      live = false;
      stop();
    };
  }, [content, textKey]);
  return textBox?.box;
}

/**
 * A place's tile on the overview (mockup `cards.js` `tile`): the sky of its hour is the whole background, the body in
 * the right 40 %, the horizon along the foot; the three lines stand on plain sky in its ink (A11Y §2). The text's box
 * is measured, so the kit keeps the body and its glow out of it (or leaves the body out).
 */
export function SkyKachel({
  sky,
  textKey,
  children,
}: {
  sky: SceneState;
  /** Changes when the text changes (time, name, line): the text's box is measured again. */
  textKey: string;
  children: (ref: (el: HTMLElement | null) => void) => ReactNode;
}) {
  const [content, setContent] = useState<HTMLElement | null>(null);
  const textBox = useTextBox(content, textKey);
  const stable = useStableSky(sky);
  return (
    <SkyTile
      moduleId="clock"
      sky={stable}
      textBox={textBox}
      bodyZone={BODY_ZONE}
      className={styles.skyTile}
    >
      {children(setContent)}
    </SkyTile>
  );
}

/** The body keeps to the tile's right 40 % (handoff 05). */
export const BODY_ZONE = [0.6, 1] as const;

/**
 * The panel keeps the body off its edges: without a zone the moon of 21:00 (t = 0) stood half outside the panel's left
 * edge (the mockup's row draws the tile without a zone).
 */
const PANEL_ZONE = [0.12, 0.88] as const;

/** The page's row: the sky as a flush panel in the row's right 40 %, no text on it. */
export function SkyPanel({ sky }: { sky: SceneState }) {
  const stable = useStableSky(sky);
  return (
    <div className={styles.skyPanel} aria-hidden="true" data-testid="clock-sky-panel">
      <SkyTile
        moduleId="clock"
        sky={stable}
        bodyZone={PANEL_ZONE}
        className={styles.skyPanelTile}
      />
    </div>
  );
}
