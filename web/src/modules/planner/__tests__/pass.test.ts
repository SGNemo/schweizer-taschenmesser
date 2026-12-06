/**
 * Planner day room 3, the pass's pure parts (`pass.ts`): which list a thing is in, what step 1 may tick and when the
 * offer stands. Invented data; Monday 2026-11-09.
 */
import { describe, expect, it } from 'vitest';
import type { PlannableEntry } from '@/core/modules/contributions';
import type { Board, BoardDay, BoardRow, OpenRow, WaitingRow } from '../board';
import {
  lateNote,
  leftKeys,
  listedKeys,
  offered,
  passLists,
  readDraft,
  readKeys,
  tickable,
  PASS_OFFER_MIN,
} from '../pass';

const TODAY = '2026-11-09';
const entry = (id: string, over: Partial<PlannableEntry> = {}): PlannableEntry =>
  ({ moduleId: 'todos', id, title: id, kind: 'task', to: '/todos', ...over }) as PlannableEntry;
const row = (
  id: string,
  over: Partial<BoardRow> = {},
  e: Partial<PlannableEntry> = {},
): BoardRow => ({
  unitId: `todos:${id}#0`,
  itemKey: `todos:${id}`,
  title: id,
  minutes: 15,
  k: 0,
  of: 1,
  reason: 'new',
  approx: false,
  pinned: false,
  entry: entry(id, e),
  ...over,
});
const open = (id: string, date: string, over: Partial<BoardRow> = {}): OpenRow => ({
  ...row(id, over),
  date,
});
const waiting = (id: string, over: Partial<WaitingRow> = {}): WaitingRow => ({
  unitId: `todos:${id}#0`,
  itemKey: `todos:${id}`,
  title: id,
  minutes: 15,
  k: 0,
  of: 1,
  reason: 'noRoom' as WaitingRow['reason'],
  entry: entry(id),
  ...over,
});
const day = (date: string, rows: BoardRow[]): BoardDay =>
  ({ date, isToday: date === TODAY, rows, routines: [], blockers: [] }) as unknown as BoardDay;
const board = (over: Partial<Board> = {}): Board => ({
  days: [],
  waiting: [],
  late: [],
  lateFolded: [],
  open: [],
  todayCount: 0,
  ...over,
});
const keys = (rows: { itemKey: string }[]) => rows.map((r) => r.itemKey);

describe('passLists', () => {
  const b = board({
    open: [
      open('b-alt', '2026-11-04'),
      open('a-alt', '2026-11-05'),
      open('b-alt', '2026-11-06', { k: 1, of: 2 }),
    ],
    late: [row('rechnung', { late: true }, { moduleId: 'invoices', kind: 'invoice' })],
    days: [
      day(TODAY, [row('heute'), row('routine', {}, { recurring: true })]),
      day('2026-11-10', [
        row('morgen'),
        row('neu-morgen'),
        row('block', { fixed: { from: '09:00', to: '10:00' } }),
      ]),
    ],
    waiting: [
      waiting('ohne-tag-1'),
      waiting('ohne-tag-2'),
      waiting('nicht-planen', { reason: 'excluded' }),
    ],
  });

  it('„Von vorher“: rows on passed days once each, by day, then late money; routines in no list', () => {
    const l = passLists(
      b,
      ['todos:heute', 'todos:morgen', 'todos:ohne-tag-1', 'todos:ohne-tag-2'],
      TODAY,
    );
    expect(keys(l.left)).toEqual(['todos:b-alt', 'todos:a-alt', 'todos:rechnung']);
    expect(l.left[2]?.late).toBe(true);
    expect(keys(l.fresh)).toEqual(['todos:neu-morgen']);
    expect(keys(l.onDay)).toEqual(['todos:heute', 'todos:morgen']);
    // Newest first under „Noch ohne Tag“; „Nicht planen“ is his own choice: not offered.
    expect(keys(l.noDay)).toEqual(['todos:ohne-tag-2', 'todos:ohne-tag-1']);
    const all = [...l.left, ...l.fresh, ...l.onDay, ...l.noDay].map((r) => r.itemKey);
    expect(all).not.toContain('todos:routine');
    expect(all).not.toContain('todos:block');
  });

  it('no `known` yet: nothing is new', () => {
    expect(passLists(b, undefined, TODAY).fresh).toEqual([]);
  });

  it('`listedKeys` is every open thing the pass could list („Nicht planen“ is not); `leftKeys` only the ones from before', () => {
    expect(listedKeys(b, TODAY).sort()).toEqual(
      [
        'todos:a-alt',
        'todos:b-alt',
        'todos:heute',
        'todos:morgen',
        'todos:neu-morgen',
        'todos:ohne-tag-1',
        'todos:ohne-tag-2',
        'todos:rechnung',
      ].sort(),
    );
    expect(leftKeys(b).sort()).toEqual(['todos:a-alt', 'todos:b-alt', 'todos:rechnung']);
  });
});

describe('tickable', () => {
  it('only rows whose source takes a tick', () => {
    const l = passLists(
      board({
        late: [row('kuendigung', { late: true }, { moduleId: 'subscriptions', kind: 'cancel' })],
        open: [open('x', '2026-11-05')],
      }),
      undefined,
      TODAY,
    );
    expect(keys(tickable(l.left, (m) => m === 'todos'))).toEqual(['todos:x']);
  });
});

describe('offered', () => {
  const five = board({
    open: Array.from({ length: PASS_OFFER_MIN }, (_, i) => open(`d${i}`, '2026-11-0' + (i + 1))),
  });
  const rows: [string, Board, { passOffer?: boolean }, string[] | undefined, boolean][] = [
    ['five from before, setting unset (= on)', five, {}, undefined, true],
    ['setting off', five, { passOffer: false }, undefined, false],
    ['one of five dismissed', five, {}, ['todos:d0'], false],
    ['four from before', board({ open: five.open.slice(1) }), {}, undefined, false],
    [
      'late money counts toward the five',
      board({ open: five.open.slice(1), late: [row('r', { late: true }, { kind: 'invoice' })] }),
      {},
      undefined,
      true,
    ],
    [
      'a dismissal never blocks a later, different pile',
      board({
        open: [
          ...five.open,
          open('n1', '2026-11-08'),
          open('n2', '2026-11-08'),
          open('n3', '2026-11-08'),
          open('n4', '2026-11-08'),
          open('n5', '2026-11-08'),
        ],
      }),
      {},
      five.open.map((r) => r.itemKey),
      true,
    ],
  ];
  it.each(rows)('%s', (_n, b, s, dismissed, want) => {
    expect(offered(b, s, dismissed)).toBe(want);
  });
});

describe('stored values are untrusted', () => {
  it('a draft: step and keys only', () => {
    expect(readDraft({ step: 2, ticked: ['a', 3, 'b'] })).toEqual({ step: 2, ticked: ['a', 'b'] });
    expect(readDraft({ step: 4 })).toBeUndefined();
    expect(readDraft('x')).toBeUndefined();
    expect(readKeys(['a', null])).toEqual(['a']);
    expect(readKeys({})).toBeUndefined();
  });
});

describe('QA 7 P19/P20: „Frist vorbei“ is named once, and both lists agree', () => {
  const l = passLists(
    board({
      open: [open('a', '2026-11-05')],
      late: [
        row('r1', { late: true }, { moduleId: 'invoices', kind: 'invoice' }),
        row('r2', { late: true }, { moduleId: 'invoices', kind: 'invoice' }),
        row('k', { late: true }, { moduleId: 'subscriptions', kind: 'cancel' }),
      ],
    }),
    undefined,
    TODAY,
  );
  const late = l.left.filter((r) => r.late);
  // Step 1 shows the two payments (a cancellation takes no tick there).
  const shown = l.left.filter((r) => r.title !== 'k');

  it('step 1 names the late thing it cannot tick, so „Von vorher“ 2 + 1 = „Frist vorbei“ 3', () => {
    expect(lateNote(1, 1, late, shown)).toBe(
      '1 weiteres steht unter „Frist vorbei“ – erledigt wird es dort.',
    );
    expect(lateNote(1, 1, late, l.left)).toBeUndefined();
  });

  it('steps 2 and 3 say nothing when step 1 was shown; a skipped step 1 hands the line to step 2', () => {
    expect(lateNote(2, 1, late, shown)).toBeUndefined();
    expect(lateNote(3, 1, late, shown)).toBeUndefined();
    expect(lateNote(2, 2, late, shown)).toBe('3 stehen unter „Frist vorbei“.');
    expect(lateNote(3, 2, late, shown)).toBeUndefined();
    expect(lateNote(1, 1, [], [])).toBeUndefined();
  });
});
