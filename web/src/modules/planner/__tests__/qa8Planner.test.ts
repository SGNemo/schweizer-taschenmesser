/**
 * QA 8 package 9 (`fix/qa8-planner`): H2 – a deadline is never passed silently and „Noch ohne Tag“ is calm only while
 * nothing in it is due; H3 – the plan rest of a passed day stands on today and counts in the week load; N3 – the
 * planner's field reads „… 1 Std Sa“ as Saturday without „Sa“ in the title.
 */
import { describe, expect, it } from 'vitest';
import type { PlannableEntry } from '@/core/modules/contributions';
import { buildBoard, dueByToday, type BoardInput, type WaitingRow } from '../board';
import { readFieldWithPart, withDayWord } from '../dueWords';
import { duesOf, previewDues } from '../rest';
import { roomParts } from '../room';
import type { AssignmentRow } from '../schema';
import { DEFAULT_PLANNER_SETTINGS } from '../settings';
import { thingCount } from '../components/WeekBand';
import { weekLoads } from '../weekLoad';
import { weekEntries } from '../widgets/WeekWidget';

const MON = '2026-12-07';
const TUE = '2026-12-08';
const THU = '2026-12-10'; // today
const FRI = '2026-12-11';
const SAT = '2026-12-12';

const entry = (id: string, over: Partial<PlannableEntry> = {}): PlannableEntry => ({
  moduleId: 'todos',
  id,
  kind: 'task',
  title: id,
  to: `/todos?open=${id}`,
  durationMin: 60,
  createdAt: 1,
  ...over,
});
const row = (
  id: string,
  date: string,
  over: Partial<AssignmentRow> = {},
): AssignmentRow & { id: string } => ({
  id: `todos:${id}#0`,
  itemKey: `todos:${id}`,
  k: 0,
  of: 1,
  date,
  minutes: 60,
  order: 0,
  reason: 'new',
  ...over,
});
const input = (over: Partial<BoardInput> = {}): BoardInput => ({
  today: THU,
  span: 7,
  settings: { ...DEFAULT_PLANNER_SETTINGS, horizonDays: '7' as const },
  dayRows: [],
  itemRows: [],
  assignments: [],
  entries: [],
  calendar: [],
  unplaced: [],
  ...over,
});

describe('H3: the plan rest stands on today', () => {
  const board = buildBoard(
    input({
      entries: [entry('putzen'), entry('steuer'), entry('heute')],
      assignments: [row('putzen', MON), row('steuer', TUE), row('heute', THU)],
    }),
  );

  it('today holds its own rows and, apart, the rest of Monday and Tuesday, each said where it comes from', () => {
    const today = board.days[0]!;
    expect(today.isToday).toBe(true);
    // `rows` stay the day's own (sentences, „Tag abschließen“, the chat read them); the room shows both.
    expect(today.rows.map((r) => r.title)).toEqual(['heute']);
    expect(today.rest!.map((r) => [r.title, r.restFrom])).toEqual([
      ['putzen', MON],
      ['steuer', TUE],
    ]);
    expect(roomParts(today).later.map((r) => r.title)).toEqual(['putzen', 'steuer']);
    // „Noch offen“ still lists them to hand them over.
    expect(board.open.map((r) => r.title)).toEqual(['putzen', 'steuer']);
  });

  it('the rest counts in today’s load, the week load and the widget – never „Noch nichts geplant“', () => {
    const today = board.days[0]!;
    expect(today.planned).toBe(180);
    const loads = weekLoads(board.days);
    expect(loads![0]).toBeGreaterThan(0);
    expect(weekEntries(board.days)[0]!.value).toBe(180);
    // The tile counts the things its load counts.
    expect(thingCount(board.days[0]!)).toBe(3);
  });

  it('a spread of „Noch offen“ names the deadline it crosses (the preview reads open rows too)', () => {
    const b = buildBoard(
      input({
        entries: [entry('alt', { due: { date: TUE, hard: false } })],
        assignments: [row('alt', MON)],
      }),
    );
    expect(duesOf(b)).toEqual({ 'todos:alt': TUE });
    // A ToDo's own date: the preview says „nach dem Fälligkeitstag“, never „Frist“.
    expect([...previewDues(b).soft]).toEqual(['todos:alt']);
  });

  it('only the rest: today is no empty day', () => {
    const only = buildBoard(
      input({ entries: [entry('putzen')], assignments: [row('putzen', MON)] }),
    );
    expect(only.days[0]!.rest!.map((r) => r.restFrom)).toEqual([MON]);
    expect(only.days[0]!.planned).toBe(60);
    // Never „Noch nichts geplant“: the room's next step is the rest.
    expect(roomParts(only.days[0]!)).toMatchObject({ next: { title: 'putzen' } });
    expect(roomParts(only.days[0]!).empty).toBeUndefined();
  });
});

describe('H2: a row after its deadline says so, calmly', () => {
  it('a soft due the row lies after is carried on the row (`lateDue`); one in time is not', () => {
    const board = buildBoard(
      input({
        entries: [
          entry('spaet', { due: { date: FRI, hard: false } }),
          entry('puenktlich', { due: { date: SAT, hard: false } }),
        ],
        assignments: [row('spaet', SAT, { late: true }), row('puenktlich', FRI)],
      }),
    );
    const rows = board.days.flatMap((d) => d.rows);
    expect(rows.find((r) => r.title === 'spaet')).toMatchObject({ late: true, lateDue: FRI });
    expect(rows.find((r) => r.title === 'puenktlich')?.lateDue).toBeUndefined();
    // The preview reads the same deadline.
    expect(duesOf(board)).toMatchObject({ 'todos:spaet': FRI, 'todos:puenktlich': SAT });
  });

  it('„Nichts davon muss heute sein“ only while nothing in „Noch ohne Tag“ is due today or earlier', () => {
    const w = (due?: string, over: Partial<WaitingRow> = {}) =>
      ({
        reason: 'no-day',
        entry: entry('x', due ? { due: { date: due, hard: false } } : {}),
        ...over,
      }) as WaitingRow;
    expect(dueByToday([w(), w(FRI)], THU)).toBe(0);
    expect(dueByToday([w(THU), w(TUE), w(FRI)], THU)).toBe(2);
    // „Nicht planen“ is no matter of today's list.
    expect(dueByToday([w(TUE, { reason: 'excluded' })], THU)).toBe(0);
  });
});

describe('N3: the planner field reads a bare short weekday', () => {
  const now = new Date(2026, 11, 7, 19, 40);
  it('„Wohnung putzen 1 Std Sa“ lies on Saturday, „Sa“ is no part of the title', () => {
    const r = readFieldWithPart('Wohnung putzen 1 Std Sa', now, MON, true);
    expect(r.fields).toMatchObject({ title: 'Wohnung putzen', date: SAT, estimateMin: 60 });
    expect(readFieldWithPart('Wohnung putzen Sa 1 Std', now, MON, true).fields).toMatchObject({
      title: 'Wohnung putzen',
      date: SAT,
    });
  });

  it('leaves alone what is no day: a capital word at the start, a word inside the line, a deadline', () => {
    expect(withDayWord('So geht es')).toBe('So geht es');
    expect(withDayWord('To Do Liste schreiben')).toBe('To Do Liste schreiben');
    expect(withDayWord('Steuer bis Sa')).toBe('Steuer bis Sa');
    expect(withDayWord('Training am Sa')).toBe('Training am Sa');
    // A name before a length, a number that is no length or hour: no day.
    expect(withDayWord('Treffen mit Mo 1 Std')).toBe('Treffen mit Mo 1 Std');
    expect(withDayWord('Termin Do 3 Kopien')).toBe('Termin Do 3 Kopien');
    expect(withDayWord('Lauf Sa 18:00')).toBe('Lauf am Sa 18:00');
    // English (`de` false): nothing is read.
    expect(readFieldWithPart('Clean flat Sa', now, MON, false).fields.title).toBe('Clean flat Sa');
  });
});
