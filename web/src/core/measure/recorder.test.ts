// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./env', () => ({
  readEnv: () => ({
    version: 'test',
    commit: '-',
    channel: 'dev',
    platform: 'web',
    os: 'test',
    browser: 'test',
    window: '1x1',
    screen: '1x1',
    dpr: 1,
    reducedMotion: false,
    page: { scripts: { count: 0, lastDone: 0 }, styles: { count: 0, lastDone: 0 } },
  }),
  pageStart: () => ({ scripts: { count: 0, lastDone: 0 }, styles: { count: 0, lastDone: 0 } }),
  assetKind: (url: string) => (/\.m?js$/.test(url) ? 'script' : undefined),
}));

import type * as Rec from './recorder';
import type { MeasureResult } from './recorder';

/** Minimal `PerformanceObserver`: feed entries by hand, see what was disconnected. */
class FakeObserver {
  static supportedEntryTypes = ['longtask', 'long-animation-frame', 'event', 'resource'];
  static all: FakeObserver[] = [];
  disconnected = false;
  constructor(private cb: (list: { getEntries: () => PerformanceEntry[] }) => void) {
    FakeObserver.all.push(this);
  }
  observe(init: { type?: string }) {
    this.type = init.type;
  }
  type?: string;
  disconnect() {
    this.disconnected = true;
  }
  feed(entries: unknown[]) {
    this.cb({ getEntries: () => entries as PerformanceEntry[] });
  }
}

class FakeMutationObserver {
  static all: FakeMutationObserver[] = [];
  disconnected = false;
  constructor() {
    FakeMutationObserver.all.push(this);
  }
  observe() {}
  disconnect() {
    this.disconnected = true;
  }
}

let rec: typeof Rec;
let clock = 0;
let rafId = 0;
let rafCancelled: number[] = [];

const observerOf = (type: string) => {
  const o = FakeObserver.all.find((x) => x.type === type);
  if (!o) throw new Error(`no observer for ${type}`);
  return o;
};

/** Typed arrays become plain arrays so the whole result can be stringified. */
const json = (r: MeasureResult) =>
  JSON.stringify(r, (_k, v: unknown) =>
    ArrayBuffer.isView(v) ? Array.from(v as unknown as ArrayLike<number>) : v,
  );

const finished = (): MeasureResult => {
  const r = rec.getSnapshot().result;
  if (!r) throw new Error('no result');
  return r;
};

beforeEach(async () => {
  clock = 0;
  rafId = 0;
  rafCancelled = [];
  FakeObserver.all = [];
  FakeMutationObserver.all = [];
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('PerformanceObserver', FakeObserver);
  vi.stubGlobal('MutationObserver', FakeMutationObserver);
  vi.stubGlobal('requestAnimationFrame', () => ++rafId);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => rafCancelled.push(id));
  vi.resetModules();
  rec = await import('./recorder');
});

afterEach(() => {
  rec.stopRecording();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('zero cost when not recording', () => {
  it('attaches nothing before the start', () => {
    const w = vi.spyOn(window, 'addEventListener');
    const d = vi.spyOn(document, 'addEventListener');
    expect(rec.isRecording()).toBe(false);
    expect(w).not.toHaveBeenCalled();
    expect(d).not.toHaveBeenCalled();
    expect(FakeObserver.all).toHaveLength(0);
    expect(FakeMutationObserver.all).toHaveLength(0);
    expect(rafId).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removes everything again at the stop', () => {
    const wAdd = vi.spyOn(window, 'addEventListener');
    const dAdd = vi.spyOn(document, 'addEventListener');
    const wRemove = vi.spyOn(window, 'removeEventListener');
    const dRemove = vi.spyOn(document, 'removeEventListener');
    rec.startRecording();
    expect(rec.isRecording()).toBe(true);
    expect(wAdd).toHaveBeenCalled();
    expect(dAdd).toHaveBeenCalled();
    expect(FakeObserver.all).toHaveLength(4);
    expect(FakeMutationObserver.all).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(1);

    expect(rec.stopRecording()).toBeDefined();
    expect(rec.isRecording()).toBe(false);
    // every added listener is removed with the same function
    for (const [add, remove] of [
      [wAdd, wRemove],
      [dAdd, dRemove],
    ] as const) {
      for (const [type, fn] of add.mock.calls) {
        expect(remove.mock.calls.some(([t, f]) => t === type && f === fn)).toBe(true);
      }
    }
    expect(FakeObserver.all.every((o) => o.disconnected)).toBe(true);
    expect(FakeMutationObserver.all.every((o) => o.disconnected)).toBe(true);
    expect(rafCancelled).toEqual([rafId]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores entries and input that arrive after the stop', () => {
    rec.startRecording();
    const long = observerOf('longtask');
    rec.stopRecording();
    long.feed([{ startTime: 1, duration: 80 }]);
    document.dispatchEvent(new Event('click'));
    expect(finished().longTasks).toEqual([]);
    expect(finished().click).toEqual([]);
  });
});

describe('start and stop', () => {
  it('a second start keeps the one recording', () => {
    rec.startRecording();
    const before = FakeObserver.all.length;
    clock = 50;
    rec.startRecording({ mode: 'reload' });
    expect(FakeObserver.all).toHaveLength(before);
    expect(vi.getTimerCount()).toBe(1);
    expect(rec.getSnapshot().mode).toBe('manual');
    expect(rec.getSnapshot().startedAt).toBe(0);
    expect(rec.stopRecording()?.mode).toBe('manual');
    expect(rec.stopRecording()).toBeUndefined();
  });

  it('stop without a recording returns undefined', () => {
    expect(rec.stopRecording()).toBeUndefined();
    expect(rec.getSnapshot().seq).toBe(0);
  });

  it('the time cap stops the recording with reason cap', () => {
    rec.startRecording({ capMs: 1000 });
    vi.advanceTimersByTime(999);
    expect(rec.isRecording()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(rec.isRecording()).toBe(false);
    expect(finished().stopReason).toBe('cap');
    expect(FakeObserver.all.every((o) => o.disconnected)).toBe(true);
  });

  it('the default cap is five minutes', () => {
    rec.startRecording();
    vi.advanceTimersByTime(rec.MAX_RECORDING_MS - 1);
    expect(rec.isRecording()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(finished().stopReason).toBe('cap');
  });
});

describe('Event Timing', () => {
  const entry = (name: string) => ({
    name,
    entryType: 'event',
    startTime: 100,
    duration: 40,
    processingStart: 110,
    processingEnd: 130,
    target: { id: 'secret-field' },
    interactionId: 7,
  });

  it('keeps only deliberate types', () => {
    rec.startRecording();
    const kept = [
      'click',
      'dblclick',
      'contextmenu',
      'pointerdown',
      'pointerup',
      'mousedown',
      'mouseup',
      'keydown',
      'keypress',
      'keyup',
      'beforeinput',
      'input',
      'compositionend',
    ];
    const dropped = ['pointerenter', 'mouseover', 'pointerover', 'mouseenter', 'focus'];
    observerOf('event').feed([...dropped, ...kept].map(entry));
    rec.stopRecording();
    expect(finished().interactions.map((i) => i.type)).toEqual(kept);
  });

  it('stores type and durations only', () => {
    rec.startRecording();
    observerOf('event').feed([entry('click')]);
    rec.stopRecording();
    const [i] = finished().interactions;
    expect(Object.keys(i!).sort()).toEqual(['duration', 'inputDelay', 'processing', 'type']);
    expect(i).toEqual({ type: 'click', duration: 40, inputDelay: 10, processing: 20 });
    expect(json(finished())).not.toContain('secret-field');
  });
});

describe('input events', () => {
  it('a key press stores a timestamp only', () => {
    rec.startRecording();
    clock = 321;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', bubbles: true }));
    rec.stopRecording();
    const r = finished();
    expect(r.typing).toEqual([321]);
    const text = json(r);
    expect(text).not.toContain('"x"');
    expect(text).not.toContain('KeyX');
    const fields = new Set<string>();
    JSON.parse(text, (k, v: unknown) => (fields.add(k), v));
    for (const forbidden of ['key', 'code', 'target']) expect(fields.has(forbidden)).toBe(false);
  });

  it('a click stores a timestamp only', () => {
    rec.startRecording();
    clock = 77;
    document.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 9, bubbles: true }));
    rec.stopRecording();
    expect(finished().click).toEqual([77]);
    expect(json(finished())).not.toContain('clientX');
  });
});

describe('markRoute', () => {
  it('a visit starts at a click within 1000 ms before the mark', () => {
    rec.startRecording();
    clock = 100;
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    clock = 1100;
    rec.markRoute('notes');
    rec.stopRecording();
    expect(finished().visits).toMatchObject([{ moduleId: 'notes', mark: 1100, t0: 100 }]);
  });

  it('a key press counts as the start, the later of click and key wins', () => {
    rec.startRecording();
    clock = 100;
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    clock = 400;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    clock = 900;
    rec.markRoute('notes');
    rec.stopRecording();
    expect(finished().visits[0]).toMatchObject({ mark: 900, t0: 400 });
  });

  it("a click is timed by the event's own time, not by when its listener runs", () => {
    const clickAt = (timeStamp: number) => {
      const ev = new MouseEvent('click', { bubbles: true });
      Object.defineProperty(ev, 'timeStamp', { value: timeStamp });
      document.dispatchEvent(ev);
    };
    rec.startRecording();
    clock = 1000;
    clickAt(700); // the main thread was busy: the listener runs 300 ms late
    rec.markRoute('notes');
    clock = 1500;
    clickAt(2000); // a timestamp from the future is not trusted: the listener's time
    rec.markRoute('todos');
    rec.stopRecording();
    expect(finished().click).toEqual([700, 1500]);
    expect(finished().visits).toMatchObject([
      { moduleId: 'notes', mark: 1000, t0: 700 },
      { moduleId: 'todos', mark: 1500, t0: 1500 },
    ]);
  });

  it('an input older than 1000 ms is not the start', () => {
    rec.startRecording();
    clock = 100;
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    clock = 1101;
    rec.markRoute('notes');
    rec.stopRecording();
    expect(finished().visits[0]).toMatchObject({ mark: 1101, t0: 1101 });
  });

  it('without any input the visit starts at the mark', () => {
    rec.startRecording();
    clock = 250;
    rec.markRoute('notes');
    rec.stopRecording();
    expect(finished().visits[0]).toMatchObject({ mark: 250, t0: 250 });
  });

  it('the same module twice in a row is one visit', () => {
    rec.startRecording();
    clock = 10;
    rec.markRoute('notes');
    clock = 20;
    rec.markRoute('notes');
    rec.stopRecording();
    expect(finished().visits).toHaveLength(1);
  });

  it('flags the first visit of a module only', () => {
    rec.startRecording();
    clock = 10;
    rec.markRoute('notes');
    clock = 20;
    rec.markRoute('todos');
    clock = 30;
    rec.markRoute('notes');
    rec.stopRecording();
    expect(finished().visits.map((v) => [v.moduleId, v.firstVisit])).toEqual([
      ['notes', true],
      ['todos', true],
      ['notes', false],
    ]);
  });

  it('marks outside a recording open no visit', () => {
    rec.markRoute('notes');
    rec.startRecording();
    rec.stopRecording();
    expect(finished().visits).toEqual([]);
  });
});
