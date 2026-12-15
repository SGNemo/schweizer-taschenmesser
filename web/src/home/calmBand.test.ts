// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  CALM_BAND_END_REM,
  CALM_BAND_REM,
  calmFrameOf,
  inCalmBand,
  useCalmFrame,
} from './calmBand';
import { WIDE_PAGE_REM } from './widePlace';

/** „Kurz“ in the last 2-column row (P5 b): CSS (`Home.module.css`) and `calmBand.ts` name the same band. */
const css = readFileSync(join(__dirname, 'Home.module.css'), 'utf8');

const BAND = /@container page \(([\d.]+)rem <= width < ([\d.]+)rem\)\s*\{/g;
const bands = [...css.matchAll(BAND)];
/** The standard columns rules' thresholds (frame width) at which the grid's column count changes. */
const colSteps = [
  ...css.matchAll(/@container page \(min-width: ([\d.]+)rem\)\s*\{\s*\.steps \.grid\s*\{/g),
].map((m) => Number(m[1]));
/** The standard rows' frame widths at the default gap (1.5 rem). */
const frames = [
  ...css.matchAll(
    /\.steps\s*\{\s*width: calc\((\d+) \* ([\d.]+)rem(?: \+ (?:(\d+) \* )?var\(--step-gap\))?\)/g,
  ),
].map((m) => ({
  n: Number(m[1]),
  width: Number(m[1]) * Number(m[2]) + (m[3] ? Number(m[3]) : Number(m[1]) - 1) * 1.5,
}));

describe('calm band', () => {
  it('the CSS band is the one of calmBand.ts, ending at the 3-column rule', () => {
    expect(bands).toHaveLength(1);
    expect(Number(bands[0]![1])).toBe(CALM_BAND_REM);
    // the same half-open range as `inCalmBand`: it ends where the 3-column rule starts
    expect(Number(bands[0]![2])).toBe(CALM_BAND_END_REM);
    expect(colSteps[1]).toBe(CALM_BAND_END_REM);
  });

  it('holds exactly the widest 2-column frame, with a 44 rem main zone and an aside of at least 18.5 rem', () => {
    const inBand = frames.filter((f) => inCalmBand(f.width));
    expect(inBand).toEqual([{ n: 2, width: 65 }]);
    const body = css.slice(bands[0]!.index);
    expect(body).toContain(`calc(100% - ${WIDE_PAGE_REM}rem - var(--grid-gap))`);
    // the aside at the widest gap the calm frame has (the grid gap, 1.5 rem)
    expect(65 - WIDE_PAGE_REM - 1.5).toBeGreaterThanOrEqual(18.5);
  });

  it('reads the zone wrapper before the first paint; no wrapper, no step', () => {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ width: 1040 }) as DOMRect;
    expect(renderHook(() => useCalmFrame(el)).result.current).toBe('band');
    // 3-column rows (1112 px) and a wrapper without a box (below the band: no zones)
    el.getBoundingClientRect = () => ({ width: 1112 }) as DOMRect;
    expect(renderHook(() => useCalmFrame(el)).result.current).toBe('wide');
    el.getBoundingClientRect = () => ({ width: 0 }) as DOMRect;
    expect(renderHook(() => useCalmFrame(el)).result.current).toBe('narrow');
    expect(renderHook(() => useCalmFrame(null)).result.current).toBeNull();
  });

  it('follows a new root font size (the text size setting) at the same px width', () => {
    const callbacks: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          callbacks.push(cb);
        }
        observe() {}
        disconnect() {}
      },
    );
    const root = document.documentElement;
    try {
      root.style.fontSize = '16px';
      const el = document.createElement('div');
      el.getBoundingClientRect = () => ({ width: 1040 }) as DOMRect;
      const { result, unmount } = renderHook(() => useCalmFrame(el));
      expect(result.current).toBe('band'); // 65 rem
      root.style.fontSize = '17px'; // 1040 px = 61.2 rem: below the band
      const entry = { contentRect: { width: 1040 } } as ResizeObserverEntry;
      act(() => {
        for (const cb of callbacks) cb([entry], {} as ResizeObserver);
      });
      expect(result.current).toBe('narrow');
      unmount();
    } finally {
      root.style.fontSize = '';
      vi.unstubAllGlobals();
    }
  });

  it('is a range of frame widths', () => {
    expect(inCalmBand(63.99)).toBe(false);
    expect(inCalmBand(64)).toBe(true);
    expect(inCalmBand(65)).toBe(true);
    expect(inCalmBand(67.5)).toBe(false);
    expect(calmFrameOf(63.99)).toBe('narrow');
    expect(calmFrameOf(64)).toBe('band');
    expect(calmFrameOf(67.5)).toBe('wide');
  });

  it('places the lines and the strip in the aside, the main grid from the top of the zones', () => {
    const body = css.slice(bands[0]!.index, css.indexOf('\n}\n', bands[0]!.index));
    expect(body).toMatch(/\.calmZone:is\(\.split, \.lined\) > \.linesZone \{[^}]*grid-column: 2;/);
    expect(body).toMatch(/\.calmZone:is\(\.split, \.lined\) > \.aside \{[^}]*grid-column: 2;/);
    expect(body).toMatch(/> :is\(\.widthProbe, \.grid\) \{\s*grid-row: 2 \/ 5;/);
    // a box from the band on, whatever the blocks do: never a change of `display` on load
    expect(body).toMatch(/\.calmZone \{\s*display: grid;/);
  });
});
