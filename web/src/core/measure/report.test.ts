import { describe, expect, it } from 'vitest';
import type { MeasureResult } from './recorder';
import { formatReport } from './report';

const I = 1000 / 60;

function result(over: Partial<MeasureResult> = {}): MeasureResult {
  return {
    mode: 'manual',
    stopReason: 'user',
    startedAt: 1000,
    stoppedAt: 11_000,
    env: {
      version: '1.2.3',
      commit: 'abc1234',
      channel: 'dev',
      platform: 'desktop',
      os: 'Windows NT 10.0; Win64',
      browser: 'Microsoft Edge 131',
      window: '1280x800',
      screen: '1920x1080',
      dpr: 1,
      reducedMotion: false,
      page: { scripts: { count: 3, lastDone: 1840 }, styles: { count: 1, lastDone: 420 } },
    },
    unsupported: [],
    frames: {
      times: Float64Array.from([1016, 1033, 1100, 1117, 2000]),
      deltas: Float64Array.from([I, I, 67, I, I]),
      modules: Int16Array.from([0, 0, 1, 1, 1]),
    },
    moduleIds: ['overview', 'finance'],
    resize: [
      { t: 1900, w: 1280, h: 800, dpr: 1 },
      { t: 1950, w: 1600, h: 800, dpr: 1 },
    ],
    scroll: [1010],
    typing: [],
    click: [1040],
    longTasks: [{ start: 1040, duration: 60 }],
    loafs: [
      {
        start: 1035,
        duration: 64,
        blocking: 14,
        renderMs: 10,
        styleLayoutMs: 8,
        scriptMs: 40,
        forcedMs: 5,
        top: { name: 'render', file: 'index-Ab12.js', duration: 40, forcedMs: 5 },
      },
    ],
    interactions: [{ type: 'pointerdown', duration: 120, inputDelay: 4, processing: 50 }],
    resources: [{ start: 1050, duration: 30, file: 'finance-Xy.js' }],
    visits: [
      {
        moduleId: 'finance',
        mark: 1045,
        t0: 1040,
        first: 1117,
        done: 1500,
        firstVisit: true,
        capped: false,
      },
    ],
    overflow: {},
    ...over,
  };
}

describe('formatReport', () => {
  it('has every section', () => {
    const text = formatReport(result());
    for (const head of [
      'NEMO MEASUREMENT',
      'App:',
      'FRAMES (refresh 60 Hz',
      'MAIN THREAD',
      'Dropped frames >= 50 ms without a long animation frame: 0 of 1',
      'WORST FRAMES',
      'render @ index-Ab12.js',
      'INTERACTIONS',
      'pointerdown',
      'RESIZE: 2 events in 1 bursts',
      'MODULES',
      'finance',
      'before recording: 3 scripts (last done at 1840 ms), 1 styles (last done at 420 ms)',
      'RESOURCES',
      'count 1 | last done at +80 ms after the recording started | longest 30 ms | slowest: finance-Xy.js 30 ms',
      'LIMITS: none hit',
      'Probe overhead',
    ])
      expect(text).toContain(head);
    expect(text.split('\n').length).toBeLessThanOrEqual(120);
  });

  it('says that a reload start is not a cold start', () => {
    expect(formatReport(result({ mode: 'reload', stopReason: 'quiet' }))).toContain(
      'not a process cold start',
    );
  });

  it('never leaks origins, routes, ids, queries or user paths', () => {
    const base = result();
    const text = formatReport(
      result({
        moduleIds: ['overview', '/finance/acc_8f3k2'],
        loafs: [
          {
            ...base.loafs[0]!,
            top: {
              name: 'https://tauri.localhost/notes/note_77xq?token=s3cret',
              file: 'C:\\Users\\Sven Muster\\AppData\\Local\\nemo\\chunk-Q1.js?v=9',
              duration: 40,
              forcedMs: 5,
            },
          },
        ],
        resources: [
          { start: 1050, duration: 90, file: 'https://tauri.localhost/finance/acc_8f3k2?x=1' },
          { start: 1060, duration: 80, file: '/home/sven/private/notes.css' },
        ],
        visits: [{ ...base.visits[0]!, moduleId: '/finance/acc_8f3k2?tab=1' }],
        interactions: [{ type: 'key:a', duration: 120, inputDelay: 4, processing: 50 }],
      }),
    );
    for (const bad of [
      'https://',
      'tauri.localhost',
      'acc_8f3k2',
      'note_77xq',
      'token',
      's3cret',
      '?v=',
      'tab=1',
      'Users',
      'Sven',
      'AppData',
      '/home',
      'private',
      'key:a',
    ])
      expect(text).not.toContain(bad);
    expect(text).toContain('chunk-Q1.js');
    expect(text).toContain('notes.css');
    expect(text).toContain('other');
  });

  it('formats an empty recording without NaN, Infinity or undefined', () => {
    const text = formatReport(
      result({
        stoppedAt: 1000,
        frames: {
          times: new Float64Array(),
          deltas: new Float64Array(),
          modules: new Int16Array(),
        },
        moduleIds: [],
        resize: [],
        scroll: [],
        click: [],
        longTasks: [],
        loafs: [],
        interactions: [],
        resources: [],
        visits: [],
        unsupported: ['long-animation-frame'],
      }),
    );
    expect(text).not.toMatch(/NaN|Infinity|undefined/);
    expect(text).toContain('long task (long animation frames not supported)');
  });
});
