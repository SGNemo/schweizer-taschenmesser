// @vitest-environment jsdom
/**
 * Living scenes, package 3 – the way (modules/planner.md "Variables", handoff/03-planner; 00-common "Every package
 * proves" 1, 2, 4a, 5, 6): each row of the variables table as a `wayVars` case; rule 3 (nothing planned or open reaches
 * the picture, time alone takes nothing away); measured minutes before the estimate; the strip in today's room only;
 * "Aufgeräumt" and "Bild zeigen" off draw nothing, "Ruhig" greys; a cairn settles only after the planner's own tick,
 * never with less motion. Friday 2026-10-02, invented data.
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanDoneEntry } from '@/core/modules/contributions';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { markAct, resetActs } from '@/ui/scene/act';
import { spotScene } from '@/ui/scene/pictures';
import { way, type WayVars } from '@/ui/scene/spots/way';
import kit from '@/ui/scene/scene.module.css';
import { skyGrid } from '@/ui/scene/testing';
import type { BoardDay, BoardRow } from '../board';
import { WayStrip } from '../components/WayStrip';
import { measureKey } from '../measure';
import {
  UNTIMED_STEP,
  cairnSize,
  measuredOn,
  onSpan,
  wayDone,
  wayOfDay,
  wayVars,
  type WayDone,
} from '../picture';

const DAY = '2026-10-02';
const at = (h: number, m = 0, d = 2) => new Date(2026, 9, d, h, m).getTime();
const W = { from: '08:00', to: '18:00' };
const sizes = (v: WayVars) => v.cairns.map((c) => c.size);
const ats = (v: WayVars) => v.cairns.map((c) => c.at);

describe('wayVars: the variables table, row by row', () => {
  it('where the day stands: the walker from the window’s begin to its end; before it, none', () => {
    expect(wayVars([], W, at(7, 59), false).now).toBeNull();
    expect(wayVars([], W, at(8), false).now).toBe(0);
    expect(wayVars([], W, at(13), false).now).toBe(0.5);
    expect(wayVars([], W, at(17, 30), false)).toMatchObject({ now: 0.95, evening: false });
  });
  it('no window (and a day off, which has none): 06:00 – 22:00', () => {
    expect(wayVars([], undefined, at(14), false).now).toBe(0.5);
    expect(wayVars([], undefined, at(5, 59), false).now).toBeNull();
    const off = { done: [], window: { from: '09:00', to: '10:00' }, off: true };
    expect(wayOfDay(off, at(14), false)).toEqual(wayVars([], undefined, at(14), false));
  });
  it('a window over midnight is measured on its span', () => {
    const late = { from: '20:00', to: '02:00' };
    expect(onSpan(23 * 60, late)).toBe(0.5);
    expect(onSpan(60, late)).toBeCloseTo(5 / 6);
    expect(wayVars([], late, at(23), false)).toMatchObject({ now: 0.5 });
    // before its begin in the afternoon: no walker yet
    expect(wayVars([], late, at(15), false).now).toBeNull();
    expect(wayVars([{ at: at(1) }], late, at(1, 30), false).cairns[0]!.at).toBeCloseTo(0.833, 2);
  });
  it('things done today: one cairn each, where the walker stood when it was done', () => {
    const v = wayVars([{ at: at(10) }, { at: at(13) }], W, at(14), false);
    expect(ats(v)).toEqual([0.2, 0.5]);
  });
  it('a thing done before the window began stands at the way’s start', () => {
    expect(ats(wayVars([{ at: at(6, 30) }], W, at(9), false))).toEqual([0]);
  });
  it('a thing without a time: a fixed step from the start by its order, never by the hour', () => {
    const step = UNTIMED_STEP;
    const v = wayVars([{}, {}, {}], W, at(13), false);
    expect(ats(v)).toEqual([step, 2 * step, 3 * step].map((x) => Math.round(x * 1000) / 1000));
    expect(ats(wayVars([{}], W, at(7), false))).toEqual(ats(wayVars([{}], W, at(17), false)));
  });
  it('as the walker moves over 48 half-hours, every cairn stays where it stands', () => {
    const done: WayDone[] = [{ at: at(6, 10) }, { at: at(9, 40), min: 50 }, {}, { at: at(12) }, {}];
    const first = ats(wayVars(done, W, at(12, 0), false));
    for (let h = 12; h < 24; h++)
      for (const m of [0, 30])
        expect(
          ats(wayVars(done, W, at(h, m), false, h >= 19 ? 'golden' : 'day')),
          `${h}:${m}`,
        ).toEqual(first);
    // and over the whole day, the walker from morning to night
    for (let i = 0; i < 48; i++) {
      const t = at(0) + i * 30 * 60_000;
      expect(ats(wayVars(done, W, t, false)), String(i)).toEqual(first);
    }
  });
  it('how long a done thing was: 1 stone ≤ 15 min · 2 ≤ 30 · 3 ≤ 60 · 4 beyond; none = one stone', () => {
    const done: WayDone[] = [5, 15, 16, 30, 31, 60, 61, 240].map((min, i) => ({
      at: at(9, i),
      min,
    }));
    expect(sizes(wayVars(done, W, at(12), false))).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(sizes(wayVars([{ at: at(9) }], W, at(12), false))).toEqual([1]);
    expect([cairnSize(undefined), cairnSize(Number.NaN), cairnSize(0)]).toEqual([1, 1, 1]);
  });
  it('at most twelve cairns, the earliest first', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ at: at(8, 4 * i) }));
    const v = wayVars(many, W, at(12), false);
    expect(v.cairns).toHaveLength(12);
    expect(v.cairns.at(-1)!.at).toBeCloseTo(44 / 60 / 10, 3);
  });
  it('evening: the window’s end passed, or golden hour or later in the shared sky', () => {
    expect(wayVars([], W, at(18), false).evening).toBe(true);
    expect(wayVars([], W, at(16), false, 'golden').evening).toBe(true);
    expect(wayVars([], W, at(16), false, 'dusk').evening).toBe(true);
    expect(wayVars([], W, at(16), false, 'day').evening).toBe(false);
    // a morning's golden hour or dawn is no evening
    expect(wayVars([], W, at(8, 30), false, 'golden').evening).toBe(false);
    expect(wayVars([], W, at(7), false, 'dawn').evening).toBe(false);
  });
  it('no fire before a late window has begun, even under an evening sky', () => {
    const late = { from: '20:00', to: '02:00' };
    expect(wayVars([], late, at(18), false, 'golden').evening).toBe(false);
    expect(wayVars([], late, at(19, 30), false, 'dusk').evening).toBe(false);
    expect(wayVars([], late, at(20, 30), false, 'night').evening).toBe(true);
  });
  it('the closed day', () => {
    expect(wayVars([], W, at(10), true).closed).toBe(true);
  });
  it('carries numbers and flags only', () => {
    const v = wayVars([{ at: at(9), min: 20 }, {}], W, at(12), true, 'day');
    const flat = JSON.stringify(v);
    expect(flat).not.toMatch(/"[^"]*":"/);
  });
});

describe('the data: measured minutes before the estimate, from the done list only', () => {
  const entry = (title: string, over: Partial<PlanDoneEntry> = {}): PlanDoneEntry => ({
    moduleId: 'todos',
    itemKey: `todos:${title}`,
    title,
    reopen: true,
    ...over,
  });
  it('a measured round of today wins over the estimate; another day’s does not', () => {
    const a = entry('Steuer sortieren', { doneAt: at(10), minutes: 20 });
    const key = measureKey(a)!;
    const rows = [
      { key, minutes: 50, on: DAY, createdAt: 1 },
      { key, minutes: 70, on: DAY, createdAt: 2 },
      { key, minutes: 5, on: '2026-10-01', createdAt: 3 },
    ];
    expect(wayDone([a], measuredOn(rows, DAY))).toEqual([{ at: at(10), min: 70 }]);
    expect(wayDone([a])).toEqual([{ at: at(10), min: 20 }]);
    expect(wayDone([entry('Lüften')])).toEqual([{}]);
  });
});

/** A board day of today with the given open rows and routines (they must change nothing). */
const boardDay = (done: PlanDoneEntry[], rows = 0, routines = 0, over: Partial<BoardDay> = {}) =>
  ({
    date: DAY,
    isToday: true,
    availableMin: 480,
    raw: 480,
    usable: 400,
    planned: rows * 30,
    free: 400 - rows * 30,
    over: 0,
    off: false,
    defaultMin: 480,
    window: W,
    blockers: [],
    rows: Array.from({ length: rows }, (_, i) => ({ itemKey: `todos:o${i}` }) as BoardRow),
    routines: Array.from({ length: routines }, (_, i) => ({ itemKey: `r:${i}` }) as BoardRow),
    done,
    ...over,
  }) as BoardDay;
const doneList = (n: number, min?: number): PlanDoneEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    moduleId: 'todos',
    itemKey: `todos:d${i}`,
    title: `Ding ${i}`,
    reopen: true,
    doneAt: at(9, i * 4),
    ...(min ? { minutes: min } : {}),
  }));

describe('rule 3 (Leitsatz 3): the picture knows nothing of what is planned or open', () => {
  const GRID = skyGrid();
  const DAYSKY = GRID.find((s) => s.phase === 'day' && s.cond === 'clear' && s.theme === 'light')!;
  const layer = (v: WayVars) => spotScene(DAYSKY, 'way', way, v, [336, 269]).inner;
  it('the number of planned or open things changes no part of the picture', () => {
    for (const n of [0, 1, 12, 15]) {
      const base = wayOfDay(boardDay(doneList(n, 45)), at(13), false, 'day');
      for (const [rows, routines] of [
        [0, 0],
        [1, 0],
        [9, 3],
        [40, 12],
      ] as const) {
        const v = wayOfDay(boardDay(doneList(n, 45), rows, routines), at(13), false, 'day');
        expect(v).toEqual(base);
        expect(layer(v)).toBe(layer(base));
      }
    }
  });
  it('the fire burns in the evening with nothing done, and on a closed day at noon', () => {
    const parts = (v: WayVars, p: string) =>
      (layer(v).match(new RegExp(`data-part="${p}"`, 'g')) ?? []).length;
    expect(parts(wayOfDay(boardDay([]), at(19), false, 'dusk'), 'fire')).toBe(1);
    expect(parts(wayOfDay(boardDay([]), at(12), true, 'day'), 'fire')).toBe(1);
    expect(parts(wayOfDay(boardDay([], 9), at(12), false, 'day'), 'fire')).toBe(0);
  });
  it('no part count falls when only time passes during the day', () => {
    const count = (m: string, p: string) =>
      (m.match(new RegExp(`data-part="${p}"`, 'g')) ?? []).length;
    const things = (m: string) => [
      // the stones' layers (each one path) and the figure, standing or sitting
      count(m, 'stone'),
      count(m, 'walker') + count(m, 'walker-sitting'),
      count(m, 'fire'),
      count(m, 'way'),
    ];
    for (const done of [[], doneList(3, 20), doneList(12, 90)]) {
      let last = [0, 0, 0, 0];
      for (let h = 0; h < 24; h++)
        for (const m of [0, 30]) {
          const phase = h < 6 || h >= 21 ? 'night' : h < 7 ? 'dawn' : h >= 19 ? 'golden' : 'day';
          // the cairns of the day stand from the moment they were done: only those done by now
          const by = done.filter((d) => d.doneAt! <= at(h, m));
          const now = things(layer(wayOfDay(boardDay(by), at(h, m), false, phase)));
          now.forEach((x, i) => expect(x, `${h}:${m} part ${i}`).toBeGreaterThanOrEqual(last[i]!));
          last = now;
        }
    }
  });
});

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}

describe('the strip in today’s room (WayStrip)', () => {
  beforeEach(() => {
    setNow(() => at(13));
    resetActs();
    vi.stubGlobal('ResizeObserver', RO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 520,
      height: 200,
      top: 0,
      left: 0,
      right: 520,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('planner', true);
  });
  afterEach(() => {
    cleanup();
    setNow();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.motion;
    delete document.documentElement.dataset.color;
    delete document.documentElement.dataset.pictures;
  });
  const strip = (day: BoardDay) => <WayStrip day={day} closed={false} />;

  it('draws the way, aria-hidden, with the cairns of the done list', async () => {
    const { findByTestId, container } = render(strip(boardDay(doneList(3, 20), 7)));
    const pic = await findByTestId('room-way');
    expect(pic).toHaveAttribute('aria-hidden', 'true');
    await vi.waitFor(() => expect(container.querySelector('svg')).not.toBeNull());
    expect(container.querySelectorAll('[data-part="walker"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-part="stone"]').length).toBeGreaterThan(0);
  });
  it('"Bilder: Aufgeräumt" and "Bild zeigen" off: nothing at all', () => {
    act(() => useUiStore.getState().setPictures('tidy'));
    document.documentElement.dataset.pictures = 'tidy';
    const a = render(strip(boardDay(doneList(3))));
    expect(a.container.innerHTML).toBe('');
    a.unmount();
    delete document.documentElement.dataset.pictures;
    act(() => useUiStore.getState().setPictureShown('planner', false));
    const b = render(strip(boardDay(doneList(3))));
    expect(b.container.innerHTML).toBe('');
  });
  it('"Ruhig": the same shapes in greys', async () => {
    document.documentElement.dataset.color = 'calm';
    const { findByTestId } = render(strip(boardDay(doneList(2))));
    expect((await findByTestId('room-way')).className).toContain(kit.calm!);
  });
  it('a cairn settles only after the planner’s own tick, and never with less motion', async () => {
    const view = render(strip(boardDay(doneList(2))));
    await vi.waitFor(() => expect(view.container.querySelector('svg')).not.toBeNull());
    // a third thing done without an act (a sync, another device): no arrival
    view.rerender(strip(boardDay(doneList(3))));
    await vi.waitFor(() =>
      expect(view.container.querySelectorAll('[data-part="stone"]').length).toBe(1),
    );
    expect(view.container.querySelector('[data-new]')).toBeNull();
    // the person's tick in the planner (`markAct('planner')` in actions.ts): the new cairn settles once
    act(() => markAct('planner'));
    view.rerender(strip(boardDay(doneList(4))));
    await vi.waitFor(() => expect(view.container.querySelector('[data-new]')).not.toBeNull());
    expect(view.getByTestId('room-way').className).toContain(kit.celebrate!);
    view.unmount();
    // less motion: the act changes the picture, nothing arrives
    document.documentElement.dataset.motion = 'reduce';
    const calm = render(strip(boardDay(doneList(4))));
    await vi.waitFor(() => expect(calm.container.querySelector('svg')).not.toBeNull());
    act(() => markAct('planner'));
    calm.rerender(strip(boardDay(doneList(5))));
    await vi.waitFor(() => expect(calm.container.querySelector('svg')).not.toBeNull());
    expect(calm.getByTestId('room-way').className).not.toContain(kit.celebrate!);
    expect(calm.container.querySelector('[data-new]')).toBeNull();
  });
});
