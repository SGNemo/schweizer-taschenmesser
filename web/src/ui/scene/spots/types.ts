import type { LayerCtx } from '@/ui/weather-scene/draw';

/** The spots of this round (CONCEPT-KIT §4): a crop of the one landscape for one module's things. */
export type SpotId = 'way' | 'lake' | 'garden' | 'camp' | 'party' | 'wire';

/**
 * A spot's variables never carry text: no title, name or amount ever reaches a picture (00-common "Every package
 * proves" 6). The type forbids a `string` field; enums are numbers or literal unions of the spot's own.
 */
export type SpotVars = {
  readonly [field: string]: number | boolean | null | readonly number[] | SpotEnum;
};
/** A closed set of words a spot defines for itself (e.g. `'bud' | 'open'`), never free text. */
export type SpotEnum = `~${string}`;

export interface Spot<V extends SpotVars = SpotVars> {
  /** The things' x-range in scene units: the crop's width is this span (`viewFor`). */
  span: readonly [number, number];
  /** The lowest crop that still shows the things, scene units; a lower strip widens to the left. */
  minHeight: number;
  /**
   * The spot's things as markup (`ctx` = the scene's light and shapes). `prev` is the last drawn vars while the picture
   * was visible – the spot marks the one part that is new against it with `data-new` (the kit animates it once);
   * absent on the first drawing. Only a thing the user's own act adds may be marked (a tick, a done item) – never
   * one that comes by time alone (midnight, a new day) or from loading: the spot compares the fields that only an act
   * raises, and the module's vars never grow by time (CONCEPT-KIT §6, rule 3). A stub draws nothing.
   */
  layer(vars: V, ctx: LayerCtx, prev?: V): string;
}
