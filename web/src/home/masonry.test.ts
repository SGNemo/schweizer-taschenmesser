// @vitest-environment jsdom
import { createElement, type ReactNode } from 'react';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import misc from '@/ui/Misc.module.css';
import {
  AREA_HEADING,
  COMPACT,
  clearPack,
  gridColumns,
  PACK_ROUNDS,
  packElement,
  SETTLE_CAP_MS,
  stagedCards,
  stillLoading,
  usePackedGrid,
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
    /** Cards of the next step, not mounted yet (`data-placeholder`, `Home.tsx`). */
    placeholders?: string[];
  }): ReactNode {
    // the build-up is keyed by the mounted cards (`Home.tsx`): a placeholder is not one
    const ref = useGridBuildUp<HTMLDivElement>(
      props.keys.filter((k) => !props.placeholders?.includes(k)).join('|'),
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
          'data-placeholder': props.placeholders?.includes(k) ? '' : undefined,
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

  it('never takes in a placeholder; its card waits with the step it mounts in, in the same element', async () => {
    const { getByTestId, rerender } = render(
      createElement(Grid, { keys: ['a', 'b'], loading: ['b'], placeholders: ['b'] }),
    );
    const grid = getByTestId('grid');
    const b = grid.querySelector('[data-k="b"]');
    // the placeholder's skeleton never holds the step
    expect(waits(grid)).toEqual([]);
    rerender(createElement(Grid, { keys: ['a', 'b'], loading: ['b'] }));
    expect(grid.querySelector('[data-k="b"]')).toBe(b);
    expect(waits(grid)).toEqual(['b']);
    rerender(createElement(Grid, { keys: ['a', 'b'], loading: [] }));
    await frame();
    expect(waits(grid)).toEqual([]);
  });

  it('a card released by the cap while it loads keeps its reserve (`data-loading`) until it has its content', async () => {
    const { getByTestId, rerender } = render(
      createElement(Grid, { keys: ['a', 'b'], loading: ['b'] }),
    );
    const grid = getByTestId('grid');
    const b = () => grid.querySelector('[data-k="b"]')!;
    act(() => vi.advanceTimersByTime(SETTLE_CAP_MS + 10));
    expect(waits(grid)).toEqual([]);
    expect(b()).toHaveAttribute('data-loading');
    expect(grid.querySelector('[data-k="a"]')).not.toHaveAttribute('data-loading');
    rerender(createElement(Grid, { keys: ['a', 'b'], loading: [] }));
    await frame();
    expect(b()).not.toHaveAttribute('data-loading');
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
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });
  const spanOf = (el: HTMLElement) => el.style.gridColumnEnd;
  const rowsOf = (el: HTMLElement) => Number(/span\s+(\d+)/.exec(el.style.gridRowEnd)?.[1]);

  /** The CSS span of each card (jsdom has no stylesheet): what `getComputedStyle` reports for it. */
  function withNaturalSpans(kids: HTMLElement[], spans: number[]) {
    const original = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = original(el, pseudo);
      const i = kids.indexOf(el as HTMLElement);
      if (i < 0) return cs;
      return {
        ...cs,
        gridColumnStart: 'auto',
        gridColumnEnd: `span ${spans[i]}`,
        display: 'block',
      } as CSSStyleDeclaration;
    });
  }

  it('a card that takes dead space is measured again at its new span', () => {
    // A wide card and a one-column card side by side (40 px), a tall card under them: with the column to its right
    // taken by nothing it spans all three columns and is only 45 px high there (90 px in one column)
    const { grid, kids } = gridOf([() => 40, (span) => (span > 1 ? 45 : 90), () => 40]);
    withNaturalSpans(kids, [2, 1, 1]);
    const rounds = packElement(grid, true);
    expect(rounds).toBe(2);
    expect(spanOf(kids[1]!)).toBe('span 3');
    // 45 px measured at span 3 (not the 90 px of one column)
    expect(rowsOf(kids[1]!)).toBe(45);
    // the stretch: the two cards above it reach down to it
    expect(rowsOf(kids[0]!)).toBe(40);
    expect(kids[0]!.style.minHeight).toBe('40px');
    expect(grid.hasAttribute('data-packed')).toBe(true);
    clearPack(grid);
    expect(grid.hasAttribute('data-packed')).toBe(false);
    expect(kids.every((el) => !el.style.gridRowEnd && !el.style.minHeight)).toBe(true);
    grid.remove();
  });

  it('when the widening keeps flipping, the pack ends without it, measured at the plain spans', () => {
    // the third card's height changes with every measurement (3 cards per measurement): the lower card's place (and
    // its dead space) flips
    const { grid, kids } = gridOf([
      () => 40,
      (span) => (span > 1 ? 45 : 90),
      (_, call) => (Math.floor(call / 3) % 2 ? 300 : 40),
    ]);
    withNaturalSpans(kids, [2, 1, 1]);
    expect(packElement(grid, true)).toBe(PACK_ROUNDS + 1);
    expect(kids.map(spanOf)).toEqual(['span 2', 'span 1', 'span 1']);
    grid.remove();
  });

  it('flags an area heading (`data-area-heading`): only above one is the band end closed', () => {
    for (const heading of [true, false]) {
      // two cards (40 and 60 px) and a full row under them: an area heading, or a row like "Mehr anzeigen"
      const { grid, kids } = gridOf([() => 40, () => 60, () => 30]);
      if (heading) kids[2]!.setAttribute(AREA_HEADING, '');
      const original = window.getComputedStyle;
      vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
        const cs = original(el, pseudo);
        const i = kids.indexOf(el as HTMLDivElement);
        if (i < 0) return cs;
        return {
          ...cs,
          gridColumnStart: i === 2 ? '1' : 'auto',
          gridColumnEnd: i === 2 ? '-1' : 'span 1',
          display: 'block',
        } as CSSStyleDeclaration;
      });
      packElement(grid, true);
      expect(rowsOf(kids[0]!)).toBe(heading ? 60 : 40);
      vi.restoreAllMocks();
      grid.remove();
    }
  });

  it('reads `data-compact` fresh on every pack: such a card closes its band in a row of its own', () => {
    // three one-column cards on three columns: b shows only its empty state
    const { grid, kids } = gridOf([() => 100, () => 30, () => 60]);
    withNaturalSpans(kids, [1, 1, 1]);
    const colOf = (el: HTMLElement) => el.style.gridColumnStart;
    const rowOf = (el: HTMLElement) => el.style.gridRowStart;
    packElement(grid, true);
    expect(kids.map(colOf)).toEqual(['1', '2', '3']);
    kids[1]!.setAttribute(COMPACT, '');
    packElement(grid, true);
    // a and c share the row (2 + 1 columns), b stands under the band over the full width
    expect(kids.map(spanOf)).toEqual(['span 1', 'span 3', 'span 2']);
    expect([colOf(kids[1]!), rowOf(kids[1]!)]).toEqual(['1', '101']);
    kids[1]!.removeAttribute(COMPACT);
    packElement(grid, true);
    expect(kids.map(colOf)).toEqual(['1', '2', '3']);
    grid.remove();
  });
});

describe('usePackedGrid with a width probe', () => {
  type Callback = (entries: unknown[]) => void;
  let callbacks: Callback[];
  let observed: Element[][];
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    callbacks = [];
    observed = [];
    frames = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly i: number;
        constructor(cb: Callback) {
          this.i = callbacks.push(cb) - 1;
          observed[this.i] = [];
        }
        observe(target: Element) {
          observed[this.i]!.push(target);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  function setup() {
    const grid = document.body.appendChild(document.createElement('div'));
    grid.style.gridTemplateColumns = '100px 100px';
    const probe = document.body.appendChild(document.createElement('div'));
    const kids = [120, 80].map((h) => {
      const el = grid.appendChild(document.createElement('div'));
      el.getBoundingClientRect = () => ({ height: h }) as DOMRect;
      return el;
    });
    renderHook(() => usePackedGrid(grid, true, true, probe));
    return { grid, kids };
  }
  // Observers in the order the hook makes them: the cards' content, the cards, the probe.
  const observer = (i: 0 | 1 | 2) => callbacks[i]!;
  /** The next frame starts: the pack's own frame ends (its "fresh" mark is cleared). */
  const nextFrame = () => {
    const due = frames.splice(0);
    for (const f of due) f(0);
  };
  const entry = (target: HTMLElement, blockSize: number) => ({
    target,
    borderBoxSize: [{ blockSize }],
    contentRect: { height: blockSize },
  });

  it('packs before the first paint and writes the stretch', () => {
    const { grid, kids } = setup();
    expect(grid.hasAttribute('data-packed')).toBe(true);
    // the content observer, the card observer, the probe's
    expect(callbacks).toHaveLength(3);
    // two columns: both cards stand side by side with nothing under them; each keeps its own height (never pulled to
    // the band's end, the taller card's 120 px)
    expect(kids.map((k) => k.style.minHeight)).toEqual(['120px', '80px']);
  });

  it('a card that is as high as its stretch (inline min-height) schedules no pack', () => {
    const { kids } = setup();
    nextFrame();
    observer(1)([entry(kids[0]!, 120), entry(kids[1]!, 80.5)]);
    expect(frames).toHaveLength(0);
  });

  it('a card that is taller than its stretch schedules a pack for the next frame', () => {
    const { grid, kids } = setup();
    nextFrame();
    observer(1)([entry(kids[0]!, 120), entry(kids[1]!, 150)]);
    expect(frames).toHaveLength(1);
    grid.removeAttribute('data-pack-rounds');
    frames.shift()!(0);
    expect(grid.hasAttribute('data-pack-rounds')).toBe(true);
  });

  it('a width change on the probe packs at once, without waiting for a frame', () => {
    const { grid } = setup();
    nextFrame();
    grid.removeAttribute('data-pack-rounds');
    observer(2)([]);
    expect(grid.hasAttribute('data-pack-rounds')).toBe(true);
    // the only frame asked for is the one that ends the pack's own frame, no second pack
    nextFrame();
    expect(frames).toHaveLength(0);
  });

  it('a new shape (the zones of „Kurz“ come or go) packs in its own commit, nothing is left for a later frame', () => {
    const grid = document.body.appendChild(document.createElement('div'));
    grid.style.gridTemplateColumns = '100px 100px 100px';
    const probe = document.body.appendChild(document.createElement('div'));
    const kids = [120, 80].map((h) => {
      const el = grid.appendChild(document.createElement('div'));
      el.getBoundingClientRect = () => ({ height: h }) as DOMRect;
      return el;
    });
    const { rerender } = renderHook(
      ({ shape }: { shape: string }) => usePackedGrid(grid, true, true, probe, shape),
      { initialProps: { shape: 'grid' } },
    );
    nextFrame();
    // the aside comes: the main grid gets its class and one column less in the same commit
    grid.removeAttribute('data-pack-rounds');
    grid.className = 'grid zoned';
    grid.style.gridTemplateColumns = '100px 100px';
    rerender({ shape: 'grid zoned' });
    expect(grid.hasAttribute('data-pack-rounds')).toBe(true);
    // that layout's notifications (still before the paint): the probe's new width packs at once, the cards stand at
    // their stretch; no pack waits for the next frame
    observer(2)([]);
    observer(1)([entry(kids[0]!, 120), entry(kids[1]!, 80)]);
    grid.removeAttribute('data-pack-rounds');
    nextFrame();
    expect(frames).toHaveLength(0);
    expect(grid.hasAttribute('data-pack-rounds')).toBe(false);
  });

  it('content that gets shorter inside a stretched card packs in the next frame', () => {
    const { grid, kids } = setup();
    const card = kids[0]!.appendChild(document.createElement('section'));
    const body = card.appendChild(document.createElement('ul'));
    observer(2)([]); // a pack (the probe) watches the new content
    nextFrame();
    expect(observed[0]).toContain(body);
    // the first notification only reports the size the pack measured
    observer(0)([entry(body as HTMLElement, 300)]);
    expect(frames).toHaveLength(0);
    observer(0)([entry(body as HTMLElement, 200)]);
    expect(frames).toHaveLength(1);
    grid.removeAttribute('data-pack-rounds');
    nextFrame();
    expect(grid.hasAttribute('data-pack-rounds')).toBe(true);
  });

  it('watches through a wrapper with display: contents (it has no box of its own)', () => {
    const { kids } = setup();
    const card = kids[0]!.appendChild(document.createElement('section'));
    const wrapper = card.appendChild(document.createElement('div'));
    wrapper.style.display = 'contents';
    const list = wrapper.appendChild(document.createElement('ul'));
    observer(2)([]);
    expect(observed[0]).toContain(list);
    expect(observed[0]).not.toContain(wrapper);
  });

  it('content sizes in the frame of a pack (its own layout) pack nothing again', () => {
    const { kids } = setup();
    const card = kids[0]!.appendChild(document.createElement('section'));
    const body = card.appendChild(document.createElement('ul'));
    observer(2)([]);
    observer(0)([entry(body as HTMLElement, 300)]);
    // still the frame of that pack: a changed size there is the pack's own layout
    observer(0)([entry(body as HTMLElement, 200)]);
    expect(frames).toHaveLength(1); // only the frame that ends the pack's own frame
  });
});

describe('packElement with a probe: cached CSS reads', () => {
  const PLACEMENT = ['grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end'];
  let step = '1px';
  let cardReads: HTMLElement[];

  function setup() {
    const grid = document.body.appendChild(document.createElement('div'));
    grid.style.gridTemplateColumns = '100px 100px 100px';
    const probe = grid.parentElement!.appendChild(document.createElement('div'));
    const kids = [40, 60, 50].map((height) => {
      const el = grid.appendChild(document.createElement('div'));
      el.getBoundingClientRect = () => ({ height }) as DOMRect;
      return el;
    });
    const original = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = original(el, pseudo);
      if (el === (probe as Element)) return { outlineOffset: step } as CSSStyleDeclaration;
      if (!(kids as Element[]).includes(el as Element)) return cs;
      cardReads.push(el as HTMLElement);
      return {
        ...cs,
        gridColumnStart: 'auto',
        gridColumnEnd: 'span 1',
        display: 'block',
      } as CSSStyleDeclaration;
    });
    return { grid, probe, kids };
  }

  /** Placement writes (set or remove) on the cards while `run` executes. */
  function placementWrites(kids: HTMLElement[], run: () => void): number {
    let count = 0;
    for (const el of kids) {
      const set = el.style.setProperty.bind(el.style);
      const remove = el.style.removeProperty.bind(el.style);
      el.style.setProperty = (prop: string, ...rest: [string | null, string?]) => {
        if (PLACEMENT.includes(prop)) count++;
        return set(prop, ...rest);
      };
      el.style.removeProperty = (prop: string) => {
        if (PLACEMENT.includes(prop)) count++;
        return remove(prop);
      };
    }
    run();
    return count;
  }

  beforeEach(() => {
    step = '1px';
    cardReads = [];
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('a second pack at the same step and classes reads no card and writes no placement', () => {
    const { grid, probe, kids } = setup();
    packElement(grid, true, probe);
    expect(cardReads.length).toBe(kids.length);
    const placed = kids.map((el) => PLACEMENT.map((p) => el.style.getPropertyValue(p)));
    cardReads = [];
    const writes = placementWrites(kids, () => packElement(grid, true, probe));
    expect(cardReads).toEqual([]);
    expect(writes).toBe(0);
    expect(kids.map((el) => PLACEMENT.map((p) => el.style.getPropertyValue(p)))).toEqual(placed);
  });

  it('without a probe every pack reads the cards again', () => {
    const { grid, kids } = setup();
    packElement(grid, true);
    cardReads = [];
    packElement(grid, true);
    expect(cardReads.length).toBe(kids.length);
  });

  it('a changed card class makes it read the cards again', () => {
    const { grid, probe, kids } = setup();
    packElement(grid, true, probe);
    cardReads = [];
    kids[1]!.className = 'other';
    packElement(grid, true, probe);
    expect(cardReads.length).toBeGreaterThan(0);
  });

  it('a changed grid class makes it read the cards again', () => {
    const { grid, probe } = setup();
    packElement(grid, true, probe);
    cardReads = [];
    grid.className = 'dense';
    packElement(grid, true, probe);
    expect(cardReads.length).toBeGreaterThan(0);
  });

  it('a changed probe step makes it read the cards again', () => {
    const { grid, probe, kids } = setup();
    packElement(grid, true, probe);
    cardReads = [];
    step = '2px';
    packElement(grid, true, probe);
    expect(cardReads.length).toBe(kids.length);
    // and the new step is cached in turn
    cardReads = [];
    packElement(grid, true, probe);
    expect(cardReads).toEqual([]);
  });

  it('a step visited before reads nothing on the second visit (the reads are kept per step)', () => {
    const { grid, probe, kids } = setup();
    packElement(grid, true, probe);
    step = '2px';
    packElement(grid, true, probe);
    cardReads = [];
    step = '1px';
    packElement(grid, true, probe);
    expect(cardReads).toEqual([]);
    step = '2px';
    packElement(grid, true, probe);
    expect(cardReads).toEqual([]);
    // a step never seen still reads
    step = '3px';
    packElement(grid, true, probe);
    expect(cardReads.length).toBe(kids.length);
  });

  it('a class change on a child still misses, also at a step visited before', () => {
    const { grid, probe, kids } = setup();
    packElement(grid, true, probe);
    step = '2px';
    packElement(grid, true, probe);
    kids[0]!.className = 'other';
    cardReads = [];
    step = '1px';
    packElement(grid, true, probe);
    expect(cardReads.length).toBe(kids.length);
  });

  it('keeps a bounded number of steps: the oldest is read again', () => {
    const { grid, probe, kids } = setup();
    for (let i = 1; i <= 13; i++) {
      step = `${i}px`;
      packElement(grid, true, probe);
    }
    cardReads = [];
    step = '13px';
    packElement(grid, true, probe);
    step = '2px';
    packElement(grid, true, probe);
    expect(cardReads).toEqual([]);
    step = '1px';
    packElement(grid, true, probe);
    expect(cardReads.length).toBe(kids.length);
  });

  it('a grid not laid out yet is not kept: the next pack at that step reads its columns again', () => {
    const { grid, probe } = setup();
    grid.style.gridTemplateColumns = '';
    expect(packElement(grid, true, probe)).toBe(0);
    grid.style.gridTemplateColumns = '100px 100px';
    expect(packElement(grid, true, probe)).toBeGreaterThanOrEqual(1);
    expect(grid.hasAttribute('data-packed')).toBe(true);
  });

  it('a second pack takes the heights measured at the written spans instead of measuring them again', () => {
    // the case of 'a card that takes dead space is measured again at its new span' (the describe above)
    const grid = document.body.appendChild(document.createElement('div'));
    grid.style.gridTemplateColumns = '100px 100px 100px';
    let measured = 0;
    const kids = [() => 40, (span: number) => (span > 1 ? 45 : 90), () => 40].map((size) => {
      const el = grid.appendChild(document.createElement('div'));
      el.getBoundingClientRect = () => {
        measured++;
        return {
          height: size(Number(/span\s+(\d+)/.exec(el.style.gridColumnEnd)?.[1] ?? 1)),
        } as DOMRect;
      };
      return el;
    });
    const original = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = original(el, pseudo);
      const i = (kids as Element[]).indexOf(el as Element);
      if (i < 0) return cs;
      return {
        ...cs,
        gridColumnStart: 'auto',
        gridColumnEnd: `span ${[2, 1, 1][i]}`,
        display: 'block',
      } as CSSStyleDeclaration;
    });
    packElement(grid, true);
    const first = measured;
    measured = 0;
    packElement(grid, true);
    expect(kids[1]!.style.gridColumnEnd).toBe('span 3');
    expect(Number(/span\s+(\d+)/.exec(kids[1]!.style.gridRowEnd)?.[1])).toBe(45);
    expect(measured).toBeLessThan(first);
  });
});
