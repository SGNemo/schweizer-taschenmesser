import { expectTypeOf, it } from 'vitest';
import type { SpotVars } from './types';

it('a spot\'s vars cannot hold text (00-common "Every package proves" 6)', () => {
  expectTypeOf<{ n: number; open: boolean; days: number[] }>().toExtend<SpotVars>();
  // @ts-expect-error – a title, a name or an amount as text never reaches a picture
  const bad: SpotVars = { title: 'Einkauf' };
  void bad;
});
