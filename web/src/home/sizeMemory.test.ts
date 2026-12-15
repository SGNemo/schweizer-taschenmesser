// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cardReserve,
  linesReserveOf,
  mainCardPlace,
  MAX_CARDS,
  MAX_WIDTHS,
  NEAR_WIDTH,
  readSizeStore,
  rememberSizes,
  sizesOf,
  stillReserved,
  useSizeMemory,
  WRITE_DELAY_MS,
} from './sizeMemory';

const KEY = 'tm-overview-sizes';

function setWidth(width: number): void {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
}

beforeEach(() => {
  localStorage.clear();
  setWidth(800);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('size memory: storage', () => {
  it('reads back blocks and cards for the same view and width, rounded', () => {
    rememberSizes('all', 800, { blocks: { strip: 120.456 }, cards: { 'todos:next': 312.004 } });
    expect(sizesOf(readSizeStore(), 'all', 800)).toEqual({
      blocks: { strip: 120.46 },
      cards: { 'todos:next': 312 },
    });
  });

  it('keys by view and width: another view or a width far away knows nothing', () => {
    rememberSizes('all', 800, { blocks: { agenda: 300 } });
    expect(sizesOf(readSizeStore(), 'calm', 800)).toBeUndefined();
    expect(sizesOf(readSizeStore(), 'all', 1024)).toBeUndefined();
    expect(sizesOf(readSizeStore(), 'all', 800 + NEAR_WIDTH + 1)).toBeUndefined();
    rememberSizes('dense', 800, { cards: { 'clock:places': 200 } });
    expect(sizesOf(readSizeStore(), 'cockpit', 800)).toBeUndefined();
    expect(sizesOf(readSizeStore(), 'dense', 800)?.cards).toEqual({ 'clock:places': 200 });
  });

  it('a width without a note takes the nearest one of the same view within NEAR_WIDTH (P5 B)', () => {
    rememberSizes('calm', 1920, { blocks: { strip: 300 }, cards: { a: 400 } });
    rememberSizes('calm', 1366, { blocks: { strip: 200 } });
    rememberSizes('all', 1900, { blocks: { strip: 999 } });
    const store = readSizeStore();
    // a resized window near a remembered one: not unknown (the grid is not held)
    expect(sizesOf(store, 'calm', 1900)).toEqual({ blocks: { strip: 300 }, cards: { a: 400 } });
    expect(sizesOf(store, 'calm', 1920 + NEAR_WIDTH)?.blocks.strip).toBe(300);
    expect(sizesOf(store, 'calm', 1400)?.blocks.strip).toBe(200);
    // the exact width wins over a nearer neighbour of another view, and never mixes views
    expect(sizesOf(store, 'all', 1900)?.blocks.strip).toBe(999);
    expect(sizesOf(store, 'cockpit', 1900)).toBeUndefined();
    // between two notes: the nearer one
    expect(sizesOf(store, 'calm', 1700)).toBeUndefined();
    rememberSizes('calm', 1760, { blocks: { strip: 250 } });
    expect(sizesOf(readSizeStore(), 'calm', 1830)?.blocks.strip).toBe(250);
    expect(sizesOf(readSizeStore(), 'calm', 1860)?.blocks.strip).toBe(300);
    // a tie: the more recently written one
    rememberSizes('calm', 1000, { blocks: { strip: 10 } });
    rememberSizes('calm', 1100, { blocks: { strip: 20 } });
    expect(sizesOf(readSizeStore(), 'calm', 1050)?.blocks.strip).toBe(20);
  });

  it('merges into what is kept; a block set to null is forgotten', () => {
    rememberSizes('calm', 800, { blocks: { strip: 100, lines: 80 }, cards: { a: 200 } });
    rememberSizes('calm', 800, { blocks: { strip: null }, cards: { b: 210 } });
    expect(sizesOf(readSizeStore(), 'calm', 800)).toEqual({
      blocks: { lines: 80 },
      cards: { a: 200, b: 210 },
    });
  });

  it('never stores nonsense, zero or oversized heights', () => {
    for (const bad of [0, -5, 3000, 99999, Number.NaN, Number.POSITIVE_INFINITY]) {
      rememberSizes('all', 800, { blocks: { strip: 120 }, cards: { a: 100 } });
      rememberSizes('all', 800, { blocks: { strip: bad }, cards: { a: bad } });
      expect(sizesOf(readSizeStore(), 'all', 800)).toEqual({ blocks: {}, cards: {} });
    }
  });

  it('does not trust bad stored values', () => {
    for (const saved of [
      'text',
      42,
      { view: 'all', w: 800 },
      [{ view: 'nope', w: 800, blocks: { strip: 100 }, cards: {} }],
      [{ view: 'all', w: '800', blocks: { strip: 100 }, cards: {} }],
    ]) {
      localStorage.setItem(KEY, JSON.stringify(saved));
      expect(sizesOf(readSizeStore(), 'all', 800)).toBeUndefined();
    }
    localStorage.setItem(
      KEY,
      JSON.stringify([
        {
          view: 'all',
          w: 800,
          blocks: { strip: 0, agenda: '300', lines: 90, other: 50 },
          cards: { a: -1, b: 5000, c: 'x', d: 140 },
        },
      ]),
    );
    expect(sizesOf(readSizeStore(), 'all', 800)).toEqual({
      blocks: { lines: 90 },
      cards: { d: 140 },
    });
    localStorage.setItem(KEY, '{not json');
    expect(readSizeStore()).toEqual([]);
  });

  it('keeps the last widths only, the most recently written last', () => {
    for (let i = 0; i < MAX_WIDTHS + 2; i++) rememberSizes('all', 400 + i, { cards: { a: 100 } });
    // writing an old width again makes it the newest
    rememberSizes('all', 400 + 2, { cards: { a: 110 } });
    const store = readSizeStore();
    expect(store).toHaveLength(MAX_WIDTHS);
    expect(store.map((b) => b.w)).toEqual([403, 404, 405, 406, 407, 402]);
  });

  it('caps the widths per view: another view keeps its notes', () => {
    rememberSizes('calm', 800, { blocks: { lines: 90 } });
    for (let i = 0; i < MAX_WIDTHS + 1; i++) rememberSizes('all', 400 + i, { cards: { a: 100 } });
    const store = readSizeStore();
    expect(store.filter((b) => b.view === 'all')).toHaveLength(MAX_WIDTHS);
    expect(sizesOf(store, 'calm', 800)).toEqual({ blocks: { lines: 90 }, cards: {} });
  });

  it('keeps a bounded number of cards per width (the oldest go)', () => {
    const cards: Record<string, number> = {};
    for (let i = 0; i < MAX_CARDS + 5; i++) cards[`m:${i}`] = 100 + i;
    rememberSizes('all', 800, { cards });
    const kept = sizesOf(readSizeStore(), 'all', 800)!.cards;
    expect(Object.keys(kept)).toHaveLength(MAX_CARDS);
    expect(kept['m:0']).toBeUndefined();
    expect(kept[`m:${MAX_CARDS + 4}`]).toBe(100 + MAX_CARDS + 4);
  });

  it('keeps a card per place under its own key (P5 B: zone, full width, opened rest)', () => {
    rememberSizes('calm', 800, {
      blocks: { lines: 60, linesZone: 92 },
      cards: { 'todos:next': 300, 'zone:todos:next': 380, 'rest:notes:recent': 250 },
    });
    const sizes = sizesOf(readSizeStore(), 'calm', 800);
    expect(sizes).toEqual({
      blocks: { lines: 60, linesZone: 92 },
      cards: { 'todos:next': 300, 'zone:todos:next': 380, 'rest:notes:recent': 250 },
    });
    expect(cardReserve(sizes, 'todos:next', '')).toBe(300);
    expect(cardReserve(sizes, 'todos:next', 'zone')).toBe(380);
    expect(cardReserve(sizes, 'notes:recent', 'rest')).toBe(250);
    expect(linesReserveOf(sizes, false)).toBe(60);
    expect(linesReserveOf(sizes, true)).toBe(92);
  });

  it('a place without a note takes the other place of its grid; the rest falls back to the full width', () => {
    const zoneOnly = { blocks: { linesZone: 92 }, cards: { 'zone:a:b': 380 } };
    expect(cardReserve(zoneOnly, 'a:b', '')).toBe(380);
    expect(cardReserve(zoneOnly, 'a:b', 'zone')).toBe(380);
    // the rest is the full frame wide: never a zone height
    expect(cardReserve(zoneOnly, 'a:b', 'rest')).toBeUndefined();
    expect(linesReserveOf(zoneOnly, false)).toBe(92);
    const plainOnly = { blocks: { lines: 60 }, cards: { 'a:b': 300, 'rest:a:b': 250 } };
    expect(cardReserve(plainOnly, 'a:b', 'zone')).toBe(300);
    expect(cardReserve(plainOnly, 'a:b', '')).toBe(300);
    expect(cardReserve({ blocks: {}, cards: { 'a:b': 300 } }, 'a:b', 'rest')).toBe(300);
    // a rest note never stands in for the main grid
    expect(cardReserve({ blocks: {}, cards: { 'rest:a:b': 250 } }, 'a:b', '')).toBeUndefined();
    expect(linesReserveOf(plainOnly, true)).toBe(60);
    expect(cardReserve(undefined, 'a:b', '')).toBeUndefined();
    expect(linesReserveOf({ blocks: {}, cards: {} }, true)).toBeUndefined();
  });

  it('the cap counts every place: the oldest placed keys go first', () => {
    const cards: Record<string, number> = {};
    for (let i = 0; i < MAX_CARDS; i++) cards[`zone:m:${i}`] = 100 + i;
    rememberSizes('calm', 800, { cards });
    rememberSizes('calm', 800, { cards: { 'm:0': 90, 'rest:m:1': 80 } });
    const kept = sizesOf(readSizeStore(), 'calm', 800)!.cards;
    expect(Object.keys(kept)).toHaveLength(MAX_CARDS);
    expect(kept['zone:m:0']).toBeUndefined();
    expect(kept['zone:m:1']).toBeUndefined();
    expect(kept['m:0']).toBe(90);
    expect(kept['rest:m:1']).toBe(80);
  });

  it('ignores the strip note of before and removes it with the first write', () => {
    localStorage.setItem('tm-attention-reserve', JSON.stringify({ w: 800, h: 120 }));
    expect(sizesOf(readSizeStore(), 'all', 800)).toBeUndefined();
    rememberSizes('all', 800, { blocks: { strip: 120 } });
    expect(localStorage.getItem('tm-attention-reserve')).toBeNull();
  });
});

describe('size memory: notes', () => {
  const card = (key: string, attrs: Record<string, string> = {}, html = '') => {
    const el = document.createElement('div');
    el.setAttribute('data-testid', `widget-${key}`);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.innerHTML = html;
    return el;
  };

  it('a card is still reserved as a placeholder, while it waits or loads, or while its body is busy', () => {
    expect(stillReserved(card('a', { 'data-placeholder': '' }))).toBe(true);
    expect(stillReserved(card('a', { 'data-wait': '' }))).toBe(true);
    expect(stillReserved(card('a', { 'data-loading': '' }))).toBe(true);
    expect(stillReserved(card('a', {}, '<div aria-busy="true"></div>'))).toBe(true);
    expect(stillReserved(card('a', {}, '<p>content</p>'))).toBe(false);
  });

  it('writes settled heights for the width of the note, once settled and after the delay', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ settled }) => useSizeMemory('all', settled), {
      initialProps: { settled: false },
    });
    act(() => {
      result.current.noteCard(card('todos:next'), 320);
      // not a card of its own content yet, or not a card at all: never noted
      result.current.noteCard(card('finance:free', { 'data-wait': '' }), 500);
      result.current.noteCard(document.createElement('div'), 44);
      result.current.noteBlock('strip', 130);
    });
    act(() => vi.advanceTimersByTime(WRITE_DELAY_MS * 2));
    // the page has not built up yet: nothing written
    expect(localStorage.getItem(KEY)).toBeNull();
    rerender({ settled: true });
    act(() => vi.advanceTimersByTime(WRITE_DELAY_MS));
    expect(sizesOf(readSizeStore(), 'all', 800)).toEqual({
      blocks: { strip: 130 },
      cards: { 'todos:next': 320 },
    });
    act(() => {
      result.current.noteBlock('strip', undefined);
      vi.advanceTimersByTime(WRITE_DELAY_MS);
    });
    expect(sizesOf(readSizeStore(), 'all', 800)?.blocks).toEqual({});
  });

  it('notes a card under its place', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSizeMemory('calm', true));
    act(() => {
      result.current.noteCard(card('todos:next'), 320, 'zone');
      result.current.noteCard(card('todos:next'), 300);
      result.current.noteCard(card('notes:recent'), 250, 'rest');
      result.current.noteBlock('linesZone', 92);
      vi.advanceTimersByTime(WRITE_DELAY_MS);
    });
    expect(sizesOf(readSizeStore(), 'calm', 800)).toEqual({
      blocks: { linesZone: 92 },
      cards: { 'zone:todos:next': 320, 'todos:next': 300, 'rest:notes:recent': 250 },
    });
  });

  it('below the band no zone exists: the zoned grid is noted over the full width only (P5c)', () => {
    // seed, „Kurz“ at 1024 px (frame below 64 rem, the strip shows): before, a card was noted under both keys
    expect(mainCardPlace(true, 'narrow')).toBe('');
    expect(mainCardPlace(true, 'band')).toBe('zone');
    expect(mainCardPlace(true, 'wide')).toBe('zone');
    expect(mainCardPlace(false, 'wide')).toBe('');
    // another view: no wrapper, never zoned
    expect(mainCardPlace(false, null)).toBe('');
    vi.useFakeTimers();
    const { result } = renderHook(() => useSizeMemory('calm', true));
    act(() => {
      result.current.noteCard(card('todos:next'), 300, mainCardPlace(true, 'narrow'));
      vi.advanceTimersByTime(WRITE_DELAY_MS);
    });
    expect(sizesOf(readSizeStore(), 'calm', 800)?.cards).toEqual({ 'todos:next': 300 });
  });

  it('reads once at mount, for the width the page was opened at', () => {
    rememberSizes('calm', 800, { blocks: { lines: 90 } });
    const { result } = renderHook(() => useSizeMemory('calm', false));
    expect(result.current.sizes?.blocks.lines).toBe(90);
    setWidth(1200);
    rememberSizes('calm', 800, { blocks: { lines: 120 } });
    expect(result.current.sizes?.blocks.lines).toBe(90);
  });
});
