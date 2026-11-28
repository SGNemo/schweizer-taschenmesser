import { expectTypeOf, it } from 'vitest';
import type { SpotVars } from './types';

it('a spot\'s vars cannot hold text (00-common "Every package proves" 6)', () => {
  expectTypeOf<{ n: number; open: boolean; days: number[] }>().toExtend<SpotVars>();
  // @ts-expect-error – a title, a name or an amount as text never reaches a picture
  const bad: SpotVars = { title: 'Einkauf' };
  // @ts-expect-error – not even a word that looks like an enum
  const word: SpotVars = { state: '~open' };
  void bad;
  void word;
});

it('the runtime guard fails closed: text deep down, in a Map or a Set counts as text', async () => {
  const { holdsText } = await import('../usePictureVars');
  const { expect } = await import('vitest');
  expect(holdsText({ n: 1, days: [1, 2] })).toBe(false);
  expect(holdsText({ a: { b: { c: { d: { e: { f: 1 } } } } } })).toBe(true);
  expect(holdsText({ m: new Map([[1, 'x']]) })).toBe(true);
  expect(holdsText({ s: new Set(['x']) })).toBe(true);
  expect(holdsText([{ t: 'x' }])).toBe(true);
  expect(holdsText({ f: () => 1 })).toBe(true);
});
