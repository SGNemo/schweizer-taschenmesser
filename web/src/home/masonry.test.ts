// @vitest-environment jsdom
import { createElement, type ReactNode } from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import misc from '@/ui/Misc.module.css';
import {
  clearPack,
  gridColumns,
  PACK_ROUNDS,
  packElement,
  SETTLE_CAP_MS,
  stagedCards,
  stillLoading,
  useGridBuildUp,
} from './masonry';

describe('build-up helpers', () => {
  const card = (loading: boolean) => {
    const el = document.createElement('div');
    if (loading) el.innerHTML = '<span class="sk"></span>';
    return el;
  };
  it('a step is loading while one of its cards shows a skeleton', () => {
    expect(stillLoading([card(false), card(true)], '.sk')).toBe(true);
    expect(stillLoading([card(false), card(false)], '.sk')).toBe(false);
    expect(stillLoading([], '.sk')).toBe(false);
  });
  it('counts the grid columns, at least one', () => {
    const grid = document.body.appendChild(document.createElement('div'));
    grid.style.gridTemplateColumns = '100px 100px 100px';
    expect(gridColumns(grid)).toBe(3);
    grid.remove();
    expect(gridColumns(document.createElement('div'))).toBe(1);
  });
  it('mounts the first step only while a second one holds more than one more row', () => {
    const cards = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    expect(stagedCards(cards, 3, false)).toEqual(['a', 'b', 'c']);
    // Column count not read yet: nothing yet.
    expect(stagedCards(cards, 0, false)).toEqual([]);
    // Few cards ("Ruhig"): one step.
    expect(stagedCards(cards.slice(0, 6), 3, false)).toEqual(cards.slice(0, 6));
    // Built (or the edit mode was open): everything, never staged again.
    expect(stagedCards(cards, 3, true)).toEqual(cards);
  });
  it('has a cap, so a card that never loads cannot hide the others', () => {
    expect(SETTLE_CAP_MS).toBeGreaterThan(0);
    expect(SETTLE_CAP_MS).toBeLessThanOrEqual(2000);
  });
});

describe('build-up: cards of a step show together, once', () => {
  const skeleton = `<span class="${misc.skeleton}"></span>`;
  function Grid(props: {
    keys: string[];
    loading: string[];
    /** Cards whose body is an empty state (`WidgetBody` marks it `data-empty`). */
    empty?: string[];
    ready?: boolean;
    onShown?: () => void;
    holdNew?: boolean;
  }): ReactNode {
    const ref = useGridBuildUp<HTMLDivElement>(
      props.keys.join('|'),
      true,
      props.ready ?? true,
      props.onShown,
      props.holdNew ?? true,
    );
    return createElement(
      'div',
      { ref, 'data-testid': 'grid' },
      props.keys.map((k) =>
        createElement('div', {
          key: k,
          'data-k': k,
          dangerouslySetInnerHTML: {
            __html: props.loading.includes(k)
              ? skeleton
              : props.empty?.includes(k)
                ? `<div data-empty=""><p>${k}</p></div>`
                : k,
          },
        }),
      ),
    );
  }
  const waits = (c: HTMLElement) =>
    Array.from(c.querySelectorAll('[data-k]'))
      .filter((el) => el.hasAttribute('data-wait'))
      .map((el) => el.getAttribute('data-k'));
  // The mutation observer answers in a microtask, the frame after it is a timer here.
  const frame = () =>
    act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(20);
    });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      setTimeout(() => cb(0), 16),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('holds every card of the step until the last one has its content, then shows them in one go', async () => {
    const onShown = vi.fn();
    const { getByTestId, rerender } = render(
      createElement(Grid, { keys: ['a', 'b'], loading: ['b'], onShown }),
    );
    const grid = getByTestId('grid');
    expect(waits(grid)).toEqual(['a', 'b']);
    expect(grid.getAttribute('aria-busy')).toBe('true');
    rerender(createElement(Grid, { keys: ['a', 'b'], loading: [], onShown }));
    await frame();
    expect(waits(grid)).toEqual([]);
    expect(grid.hasAttribute('data-settling')).toBe(false);
    expect(grid.hasAttribute('aria-busy')).toBe(false);
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it('waits for the page (ready) before a step may show', async () => {
    const { getByTestId, rerender } = render(
      createElement(Grid, { keys: ['a'], loading: [], ready: false }),
    );
    expect(waits(getByTestId('grid'))).toEqual(['a']);
    rerender(createElement(Grid, { keys: ['a'], loading: [], ready: true }));
    expect(waits(getByTestId('grid'))).toEqual([]);
  });

  it('a later step waits on its own; cards already shown never wait again', async () => {
    const { getByTestId, rerender } = render(createElement(Grid, { keys: ['a'], loading: [] }));
    const grid = getByTestId('grid');
    expect(waits(grid)).toEqual([]);
    rerender(createElement(Grid, { keys: ['a', 'b', 'c'], loading: ['c'] }));
    expect(waits(grid)).toEqual(['b', 'c']);
    // Only the first step is announced as busy.
    expect(grid.hasAttribute('aria-busy')).toBe(false);
    rerender(createElement(Grid, { keys: ['a', 'b', 'c'], loading: [] }));
    await frame();
    expect(waits(grid)).toEqual([]);
  });

  it('shows a step at the cap even if a card never loads, counted from when it could start', () => {
    const { getByTestId } = render(createElement(Grid, { keys: ['a', 'b'], loading: ['b'] }));
    act(() => vi.advanceTimersByTime(SETTLE_CAP_MS - 10));
    expect(waits(getByTestId('grid'))).toEqual(['a', 'b']);
    act(() => vi.advanceTimersByTime(20));
    expect(waits(getByTestId('grid'))).toEqual([]);
  });

  it('marks a card whose body is an empty state, by its data attribute, not a style class', () => {
    const { getByTestId } = render(
      createElement(Grid, { keys: ['a', 'b'], loading: [], empty: ['b'] }),
    );
    const card = (k: string) => getByTestId('grid').querySelector(`[data-k="${k}"]`)!;
    expect(card('b')).toHaveAttribute('data-empty');
    expect(card('a')).not.toHaveAttribute('data-empty');
  });

  it('once built, a card that mounts later (another view) shows at once', () => {
    const { getByTestId, rerender } = render(
      createElement(Grid, { keys: ['a'], loading: [], holdNew: false }),
    );
    rerender(createElement(Grid, { keys: ['a', 'b'], loading: ['b'], holdNew: false }));
    expect(waits(getByTestId('grid'))).toEqual([]);
  });
});

describe('packElement: rows always come from heights measured at the written spans', () => {
  // jsdom lays nothing out: the grid's columns come from its inline template, each child's height from `size`.
  function gridOf(sizes: ((span: number, call: number) => number)[]) {
    const grid = document.body.appendChild(document.createElement('div'));
    grid.style.gridTemplateColumns = '100px 100px 100px';
    let call = 0;
    const kids = sizes.map((size) => {
      const el = grid.appendChild(document.createElement('div'));
      el.getBoundingClientRect = () => {
        const span = Number(/span\s+(\d+)/.exec(el.style.gridColumnEnd)?.[1] ?? 1);
        return { height: size(span, call++) } as DOMRect;
      };
      return el;
    });
    return { grid, kids };
  }
  const spanOf = (el: HTMLElement) => el.style.gridColumnEnd;
  const rowsOf = (el: HTMLElement) => Number(/span\s+(\d+)/.exec(el.style.gridRowEnd)?.[1]);

  it('a card that takes dead space is measured again at its new span', () => {
    // A tall card, a wide one beside it, then a card under the wide one with the right column free beside it
    const wide = (h: number) => (span: number) => (span > 1 ? h : h * 2);
    const { grid, kids } = gridOf([() => 300, wide(50), (span) => (span > 1 ? 40 : 90)]);
    // the wide card's class is `span 2` (jsdom: inline before the first pack, as the size class would)
    kids[1]!.style.gridColumnEnd = 'span 2';
    // (the CSS span is read with the inline override off: give the class a stand-in)
    const original = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = original(el, pseudo);
      if (el === kids[1])
        return {
          ...cs,
          gridColumnStart: 'auto',
          gridColumnEnd: 'span 2',
          display: 'block',
        } as CSSStyleDeclaration;
      return cs;
    });
    const rounds = packElement(grid, true);
    expect(rounds).toBe(2);
    expect(spanOf(kids[2]!)).toBe('span 2');
    // 40 px measured at span 2 (not the 90 px of one column)
    expect(rowsOf(kids[2]!)).toBe(40);
    expect(grid.hasAttribute('data-packed')).toBe(true);
    clearPack(grid);
    expect(grid.hasAttribute('data-packed')).toBe(false);
    expect(kids.every((el) => el.getAttribute('style') === '' || !el.style.gridRowEnd)).toBe(true);
    vi.restoreAllMocks();
    grid.remove();
  });

  it('when the widening keeps flipping, the pack ends without it, measured at the plain spans', () => {
    // the first card's height changes with every measurement: the third card's place (and its dead space) flips
    const { grid, kids } = gridOf([
      (_, call) => (Math.floor(call / 3) % 2 ? 300 : 40),
      () => 50,
      () => 30,
    ]);
    const original = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = original(el, pseudo);
      if (el === kids[1])
        return {
          ...cs,
          gridColumnStart: 'auto',
          gridColumnEnd: 'span 2',
          display: 'block',
        } as CSSStyleDeclaration;
      return cs;
    });
    expect(packElement(grid, true)).toBe(PACK_ROUNDS + 1);
    expect(kids.map(spanOf)).toEqual(['span 1', 'span 2', 'span 1']);
    vi.restoreAllMocks();
    grid.remove();
  });
});
