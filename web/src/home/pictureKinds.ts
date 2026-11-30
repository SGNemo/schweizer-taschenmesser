import type { WidgetPicture } from '@/core/modules/types';
import type { PicturesChoice } from '@/stores/ui';
import type { PictureKind } from '@/ui/scene/gate';

/** How many scene cards a page shows (CONCEPT-HOME §4): the overview 6, the cockpit 2, the home view "Ruhig" none. */
export const SCENE_CAP = { all: 6, cockpit: 2, calm: 0 } as const;
export type OverviewView = keyof typeof SCENE_CAP;

export interface KindCard {
  /** `<moduleId>:<widgetId>`. */
  key: string;
  moduleId: string;
  picture?: WidgetPicture;
}

export interface KindOptions {
  view: OverviewView;
  pictures: PicturesChoice;
  /** Modules whose "Bild zeigen" is off. */
  off: readonly string[];
  /** Scenes drawn outside the cards that count against the cap first (the cockpit's weather tile). */
  reserved?: number;
}

/**
 * Loud and quiet (CONCEPT-HOME §4): for the visible cards in reading order, which shows a scene, which its sign and
 * which neither. The weather card is always a scene (its own, untouched by "Bilder") and counted while it is on the
 * page; the next step-2 cards take the remaining places up to the cap, a further one shows its fallback sign (or its
 * mark); step-1 cards show their sign. "Bilder: Dezent" turns every scene into its sign, "Aufgeräumt" and a module's
 * "Bild zeigen" off show nothing. Nothing is reordered, and there is no rule about neighbours.
 */
export function pictureKinds(
  cards: readonly KindCard[],
  { view, pictures, off, reserved = 0 }: KindOptions,
): Record<string, PictureKind> {
  const cap = SCENE_CAP[view];
  const out: Record<string, PictureKind> = {};
  let scenes = reserved;
  for (const c of cards) {
    const p = c.picture;
    if (p?.own) {
      // the weather's own scene: always drawn by the weather itself, it takes a place in the cap
      out[c.key] = 'scene';
      scenes++;
      continue;
    }
    if (!p || pictures === 'tidy' || off.includes(c.moduleId)) {
      out[c.key] = 'none';
      continue;
    }
    // a step-2 picture without a spot is a sky scene the widget places itself (music's aurora, package 7): it counts
    if (p.step === 2 && pictures === 'playful' && scenes < cap) {
      out[c.key] = 'scene';
      scenes++;
      continue;
    }
    out[c.key] = p.sign ? 'sign' : 'none';
  }
  return out;
}

/**
 * The "Heute" card (ToDos, `todayKey`) shows the picture of a widget folded into it while it has none of its own
 * (living scenes, package 7: the birds of `calendar:today`, decided by the maintainer until package 3 gives the card
 * its own): the folded widget's module and picture take its place in `pictureKinds`, so that module's "Bild zeigen" and
 * the cap apply. The widget draws it with `<CardPicture widgetKey={folded.key} />`; the panorama keeps one picture per spot.
 */
export function withFoldedPicture<T extends KindCard>(
  cards: readonly T[],
  todayKey: string,
  folded: KindCard | undefined,
): T[] {
  if (!folded?.picture) return [...cards];
  return cards.map((c) =>
    c.key === todayKey && !c.picture
      ? { ...c, moduleId: folded.moduleId, picture: folded.picture }
      : c,
  );
}
