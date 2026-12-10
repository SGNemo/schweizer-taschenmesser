// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AreaId } from '@/core/modules/types';
import { DEFAULT_LAYOUT, type HomeLayout } from './layout';

const preloadComponent = vi.fn((_loader: unknown) => Promise.resolve({ default: () => null }));
vi.mock('@/core/modules/lazy', () => ({
  preloadComponent: (loader: unknown) => preloadComponent(loader),
}));

const { firstPageCards, preloadOverview, resetOverviewPreload } = await import('./preload');
type Card = Parameters<typeof firstPageCards>[0][number];

const component = async () => ({ default: () => null });
const card = (key: string, area?: AreaId, maturity?: 'preview'): Card => ({
  key,
  area,
  widget: { component, ...(maturity ? { maturity } : {}) },
});
const layout = (over: Partial<HomeLayout> = {}): HomeLayout => ({ ...DEFAULT_LAYOUT, ...over });
const keys = (cards: readonly Card[]) => cards.map((c) => c.key);
const all = { view: 'all', showPreview: false, phone: false, folds: {} } as const;

describe('firstPageCards', () => {
  it('leaves out hidden keys', () => {
    const cards = [card('a:w', 'plan'), card('b:w', 'plan')];
    expect(keys(firstPageCards(cards, layout({ hidden: ['a:w'] }), all))).toEqual(['b:w']);
  });

  it('applies the saved order inside a section', () => {
    const cards = [card('a:w', 'plan'), card('b:w', 'plan'), card('c:w', 'plan')];
    expect(keys(firstPageCards(cards, layout({ order: ['c:w', 'a:w', 'b:w'] }), all))).toEqual([
      'c:w',
      'a:w',
      'b:w',
    ]);
  });

  it('leaves out a preview widget unless "In Arbeit anzeigen" is on or it is pinned', () => {
    const cards = [card('a:w', 'plan'), card('p:w', 'plan', 'preview')];
    expect(keys(firstPageCards(cards, layout(), all))).toEqual(['a:w']);
    expect(keys(firstPageCards(cards, layout(), { ...all, showPreview: true }))).toEqual([
      'a:w',
      'p:w',
    ]);
    expect(keys(firstPageCards(cards, layout({ pinned: ['p:w'] }), all))).toEqual(['a:w', 'p:w']);
  });

  it('keeps only the calm cards in the calm view', () => {
    const cards = [card('todos:next', 'plan'), card('a:w', 'plan'), card('b:w', 'money')];
    const calm = { ...all, view: 'calm' } as const;
    expect(keys(firstPageCards(cards, layout(), calm))).toEqual(['todos:next']);
    expect(keys(firstPageCards(cards, layout({ pinned: ['b:w'] }), calm))).toEqual([
      'todos:next',
      'b:w',
    ]);
  });

  it('puts the front widgets first, then the sections in area order', () => {
    const cards = [
      card('s:w', 'system'),
      card('m:w', 'money'),
      card('finance:free', 'money'),
      card('p:w', 'plan'),
      card('todos:next', 'plan'),
      card('o:w'),
    ];
    expect(keys(firstPageCards(cards, layout(), { ...all, folds: { system: true } }))).toEqual([
      'todos:next',
      'finance:free',
      'p:w',
      'm:w',
      's:w',
      'o:w',
    ]);
  });

  it('drops the cards folded into "Heute" while that card is there', () => {
    const cards = [card('todos:next', 'plan'), card('calendar:next', 'plan')];
    expect(keys(firstPageCards(cards, layout(), all))).toEqual(['todos:next']);
    expect(keys(firstPageCards([cards[1]!], layout(), all))).toEqual(['calendar:next']);
  });

  it('opens only the first two sections on the phone, unless the folds open another', () => {
    const cards = [
      card('p:w', 'plan'),
      card('m:w', 'money'),
      card('h:w', 'household'),
      card('k:w', 'knowledge'),
    ];
    const phone = { ...all, phone: true };
    expect(keys(firstPageCards(cards, layout(), phone))).toEqual(['p:w', 'm:w']);
    expect(keys(firstPageCards(cards, layout(), { ...phone, folds: { household: true } }))).toEqual(
      ['p:w', 'm:w', 'h:w'],
    );
  });

  it('starts vault and system closed on a wide page, and lets the folds override', () => {
    const cards = [card('p:w', 'plan'), card('v:w', 'vault'), card('s:w', 'system')];
    expect(keys(firstPageCards(cards, layout(), all))).toEqual(['p:w']);
    expect(keys(firstPageCards(cards, layout(), { ...all, folds: { vault: true } }))).toEqual([
      'p:w',
      'v:w',
    ]);
    expect(keys(firstPageCards(cards, layout(), { ...all, folds: { plan: false } }))).toEqual([]);
  });
});

describe('preloadOverview', () => {
  beforeEach(() => {
    preloadComponent.mockClear();
    resetOverviewPreload();
  });
  afterEach(() => {
    delete (window as unknown as { __tmNoPreload?: boolean }).__tmNoPreload;
    resetOverviewPreload();
  });

  it('loads nothing under the e2e hook that keeps page code away', async () => {
    (window as unknown as { __tmNoPreload?: boolean }).__tmNoPreload = true;
    await expect(preloadOverview()).resolves.toBeUndefined();
    expect(preloadComponent).not.toHaveBeenCalled();
  });
});
