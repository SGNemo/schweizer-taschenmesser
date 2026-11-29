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
  // the import loads every manifest: seconds on a busy runner
}, 60_000);

it("lists of records of numbers and flags fit (the way's cairns, the garden's plants), still no text (package 1b)", () => {
  expectTypeOf<{
    cairns: { at: number; size: number }[];
    plants: { state: number; growth: number; today: boolean; rest: null }[];
    now: number | null;
  }>().toExtend<SpotVars>();
  // @ts-expect-error – a word inside a record is text all the same
  const inRecord: SpotVars = { cairns: [{ at: 0.2, label: 'Einkauf' }] };
  // @ts-expect-error – a list of words
  const words: SpotVars = { names: ['Anna'] };
  void inRecord;
  void words;
});
