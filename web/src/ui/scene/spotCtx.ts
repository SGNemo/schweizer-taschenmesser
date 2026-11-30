import { isSnow, type Cond } from '@/core/weather/scene';
import { skyOffsets, type LayerCtx } from '@/ui/weather-scene/draw';
import type { SpotColours, SpotCtx } from './spots/types';
import { tok } from './svg';

/** The conditions in which rain falls (the weather's `WET_CONDS`; `spotCtx.test.ts` holds both in step). */
const WET: ReadonlySet<Cond> = new Set<Cond>([
  'drizzle',
  'freezingDrizzle',
  'rain',
  'freezingRain',
  'showers',
  'thunder',
  'thunderHail',
]);

/** Whether rain or snow falls in this state (the mockup's `X.s.falling`). */
export const fallingOf = (cond: Cond): '' | 'rain' | 'snow' =>
  WET.has(cond) ? 'rain' : isSnow(cond) ? 'snow' : '';

/**
 * The layer context with what a spot needs besides (package 1b): the scene's colours `C` – built from the context's
 * own light and colour book, so each is the very expression the landscape uses (`spotCtx.test.ts` checks that) and
 * declared only when a spot asks for it –, `falling` and the unlit `tok`.
 */
export function spotCtx(ctx: LayerCtx, form: SpotCtx['form'] = 'wide'): SpotCtx {
  const s = ctx.state;
  const key = ctx.sky;
  const n = skyOffsets(key, s.theme === 'dark' ? 'dark' : 'light').length;
  const top0 = `sky-${key}-0`;
  const bottom = `sky-${key}-${n - 1}`;
  const memo = new Map<keyof SpotColours, string>();
  const once = (k: keyof SpotColours, make: () => string): string => {
    let v = memo.get(k);
    if (v === undefined) memo.set(k, (v = make()));
    return v;
  };
  const meadowTok = `land-${s.season}-meadow`;
  const C: SpotColours = {
    get meadow() {
      return once('meadow', () =>
        s.heat ? ctx.mix(ctx.lit(meadowTok), ctx.lit('dry-meadow'), 0.6) : ctx.lit(meadowTok),
      );
    },
    get water() {
      return once('water', () => ctx.mix(ctx.mix(top0, bottom, 0.5), ctx.lit('water-deep'), 0.45));
    },
    get waterHi() {
      return once('waterHi', () => ctx.mix(C.water, ctx.dark ? 'moon' : 'white', 0.55));
    },
    get smoke() {
      return once('smoke', () =>
        ctx.dark || /storm|rain/.test(key)
          ? ctx.mix('smoke-dark', bottom, 0.3)
          : ctx.lit('smoke', 0.5),
      );
    },
  };
  return { ...ctx, C, falling: fallingOf(s.cond), tok, form };
}
