import type { LayerCtx } from '@/ui/weather-scene/draw';
import type { SpotUp } from '../view';

/** The spots of this round (CONCEPT-KIT §4): a crop of the one landscape for one module's things. */
export type SpotId = 'way' | 'lake' | 'garden' | 'camp' | 'party' | 'wire';

/**
 * A spot's variables never carry text: no title, name or amount ever reaches a picture (00-common "Every package
 * proves" 6). The type has no `string` at all – a state is a number (e.g. 0 bud, 1 half, 2 open) – and
 * `usePictureVars` drops vars that hold a string at runtime (`holdsText`).
 */
export type SpotValue = number | boolean | null;

/** One thing of a list (a cairn `{ at, size }`, a plant `{ state, growth }`): numbers and flags only. */
export type SpotRecord = { readonly [field: string]: SpotValue };

export type SpotVars = {
  readonly [field: string]: SpotValue | readonly number[] | readonly SpotRecord[];
};

/** The scene's own colours a spot draws with (the mockup's `X.C`), the same expressions the landscape uses. */
export interface SpotColours {
  /** The meadow, dry in heat. */
  readonly meadow: string;
  /** The lake's water and its bright edge. */
  readonly water: string;
  readonly waterHi: string;
  /** Chimney smoke (dark at night and in rain). */
  readonly smoke: string;
}

/**
 * What a spot draws with: the weather's layer context (light, shapes, state) plus the mockup's `X.C` (`C`), whether
 * rain or snow falls (`falling`, the mockup's `X.s.falling`) and an unlit palette colour (`tok`, the mockup's `X.PAL.c`).
 */
export interface SpotCtx extends LayerCtx {
  readonly C: SpotColours;
  readonly falling: '' | 'rain' | 'snow';
  /** A palette colour as it is, without the scene's light (`tok('star')` → `var(--scene-star)`). */
  readonly tok: (name: string) => string;
  /**
   * The picture's form (pictures round 2): `upright` for a box ≥ 1.6 high to 1 wide of a spot that has `up`
   * (`viewUp`), else `wide` (the built crop `viewFor`). A spot without `up` only ever sees `wide`.
   */
  readonly form: 'wide' | 'upright';
}

export interface Spot<V extends SpotVars = SpotVars> {
  /** The things' x-range in scene units: the crop's width is this span (`viewFor`). */
  span: readonly [number, number];
  /** The lowest crop that still shows the things, scene units; a lower strip widens to the left. */
  minHeight: number;
  /**
   * The upright form (pictures round 2): the crop's right edge `x1` and the fewest units `w` it shows across; the
   * things' upright places lie inside `w` units from that edge. Absent: the spot always takes `viewFor`.
   */
  up?: SpotUp;
  /**
   * The spot's things as markup (`ctx` = the scene's light and shapes). `prev` is the last drawn vars while the picture
   * was visible – the spot marks the one part that is new against it with `data-new` (the kit animates it once);
   * absent on the first drawing. Only a thing the user's own act adds may be marked (a tick, a done item) – never
   * one that comes by time alone (midnight, a new day) or from loading: the spot compares the fields that only an act
   * raises, and the module's vars never grow by time (CONCEPT-KIT §6, rule 3). A stub draws nothing.
   */
  layer(vars: V, ctx: SpotCtx, prev?: V): string;
}
