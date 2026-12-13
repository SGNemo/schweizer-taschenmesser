import { describe, expect, it } from 'vitest';
import type { AttentionItem, CalendarItem, DueName } from '@/core/modules/types';
import { buildHeadLines, NEAR_MIN, nowTodoOf, type HeadLinesInput } from './dayLines';

const DAY = '2026-12-08';
const TOMORROW = '2026-12-09';

const ev = (id: string, date: string, time?: string, more: Partial<CalendarItem> = {}) =>
  ({
    id,
    source: 'calendar',
    kind: 'event',
    title: id,
    date,
    ...(time ? { time } : {}),
    allDay: !time,
    ...more,
  }) as CalendarItem;

const todos = (names: DueName[]): AttentionItem => ({
  id: 'todos:today',
  tone: 'accent',
  icon: 'checklist',
  title: `${names.length} ToDos für heute`,
  to: '/todos',
  due: 'today',
  coveredBy: ['dueLine'],
  dueNames: names,
});

const lines = (over: Partial<HeadLinesInput> = {}) =>
  buildHeadLines({
    items: [],
    attention: [],
    day: DAY,
    nowHhmm: '07:30',
    agenda: false,
    timeToNext: true,
    nowTodo: { pick: true },
    ...over,
  });

describe("the head's line „Heute“ (QA 8 T2)", () => {
  it('0 appointments: no line', () => {
    expect(lines().today).toBeUndefined();
  });

  it('1 appointment far off: named with its time, no „in n Min“', () => {
    expect(lines({ items: [ev('Zahnarzt', DAY, '10:00')] }).today).toEqual({
      items: [expect.objectContaining({ id: 'Zahnarzt' })],
      more: 0,
    });
  });

  it('a near appointment starts the line with the minutes to it; off with „Zeit bis zum nächsten Termin“', () => {
    const items = [ev('Zahnarzt', DAY, '08:00')];
    expect(lines({ items }).today?.until).toBe(30);
    // near = at most NEAR_MIN (60) minutes before it
    expect(lines({ items, nowHhmm: '07:00' }).today?.until).toBe(NEAR_MIN);
    expect(lines({ items, nowHhmm: '06:59' }).today?.until).toBeUndefined();
    expect(lines({ items, timeToNext: false }).today?.until).toBeUndefined();
  });

  it('3 appointments: all three, by time, nothing counted', () => {
    const items = [ev('c', DAY, '15:00'), ev('a', DAY, '09:00'), ev('b', DAY, '12:00')];
    expect(lines({ items }).today?.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(lines({ items }).today?.more).toBe(0);
  });

  it('5 appointments: three named, „2 weitere“', () => {
    const items = ['09:00', '10:00', '11:00', '12:00', '13:00'].map((t, n) => ev(`e${n}`, DAY, t));
    const today = lines({ items }).today;
    expect(today?.items.map((i) => i.id)).toEqual(['e0', 'e1', 'e2']);
    expect(today?.more).toBe(2);
  });

  it('no birthdays, no ToDos, no plan chips, nothing done or over', () => {
    const items = [
      ev('Anna wird 29', DAY, undefined, { source: 'people' }),
      ev('ToDo', DAY, undefined, { source: 'todos', kind: 'task' }),
      ev('Plan', DAY, '09:00', { source: 'planner', kind: 'plan' }),
      ev('erledigt', DAY, '11:00', { done: true }),
      ev('vorbei', DAY, '06:00', { endTime: '07:00' }),
    ];
    expect(lines({ items }).today).toBeUndefined();
  });

  it('appointments with a time first, then all-day ones, then reminders and what other modules add', () => {
    const items = [
      ev('Medikament', DAY, '08:00', { kind: 'reminder' }),
      ev('Urlaub', DAY),
      ev('Training', DAY, '07:45', { source: 'fitness', kind: 'session' }),
      ev('Zahnarzt', DAY, '10:00'),
    ];
    expect(lines({ items }).today?.items.map((i) => i.id)).toEqual([
      'Zahnarzt',
      'Urlaub',
      'Medikament',
    ]);
    // the time to the next is an appointment's, not a reminder's
    expect(lines({ items, nowHhmm: '09:30' }).today?.until).toBe(30);
  });

  it('with the agenda on the page the agenda lists the day: no line „Heute“ and no line „Morgen“', () => {
    const items = [ev('Zahnarzt', DAY, '10:00'), ev('Physio', TOMORROW, '09:00')];
    const out = lines({ items, agenda: true, attention: [todos([{ id: 's', title: 'Steuer' }])] });
    expect(out.today).toBeUndefined();
    expect(out.tomorrow).toBeUndefined();
    expect(out.due?.names).toEqual([{ id: 's', title: 'Steuer' }]);
  });
});

describe("the head's line „Fällig“ (QA 8 T2)", () => {
  const names = (n: number): DueName[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `f${i}`,
      title: `f${i}`,
      dueDate: `2026-11-${String(10 + i).padStart(2, '0')}`,
    }));

  it('0 deadlines: no line (also when the ToDos have an entry without names)', () => {
    expect(lines().due).toBeUndefined();
    expect(lines({ attention: [todos([])] }).due).toBeUndefined();
  });

  it('1 deadline: named', () => {
    expect(lines({ attention: [todos(names(1))] }).due).toEqual({
      names: [{ id: 'f0', title: 'f0', dueDate: '2026-11-10' }],
      more: 0,
    });
  });

  it("2 deadlines: both named in the source's order (oldest first)", () => {
    expect(lines({ attention: [todos(names(2))] }).due?.names.map((n) => n.title)).toEqual([
      'f0',
      'f1',
    ]);
  });

  it('5 deadlines: two named, „3 weitere“', () => {
    const due = lines({ attention: [todos(names(5))] }).due;
    expect(due?.names.map((n) => n.title)).toEqual(['f0', 'f1']);
    expect(due?.more).toBe(3);
  });

  it('the task under „Jetzt dran“ is not named again: the marked pick, or the planner’s ToDo step', () => {
    const attention = [
      todos([
        { id: 'a', title: 'a' },
        { id: 'b', title: 'b', next: true },
      ]),
    ];
    const names = (nowTodo: HeadLinesInput['nowTodo']) =>
      lines({ attention, nowTodo }).due?.names.map((n) => n.title);
    expect(names({ pick: true })).toEqual(['a']);
    expect(names({ id: 'a' })).toEqual(['b']);
    // no ToDo under „Jetzt dran“ (the card is not on the page): every deadline is named
    expect(names(null)).toEqual(['a', 'b']);
  });

  it('only the pick is due: no line', () => {
    const attention = [todos([{ id: 'b', title: 'b', next: true }])];
    expect(lines({ attention }).due).toBeUndefined();
  });

  it('never names what the vault would say', () => {
    const vault = { ...todos([{ id: 'x', title: 'secret' }]), id: 'accounts:due' };
    expect(lines({ attention: [vault] }).due).toBeUndefined();
  });
});

describe("the head's line „Morgen“ (QA 8 T2)", () => {
  it('nothing tomorrow: no line', () => {
    expect(lines({ items: [ev('heute', DAY, '10:00')] }).tomorrow).toBeUndefined();
  });

  it('the first appointment of tomorrow, the rest counted', () => {
    const items = [ev('b', TOMORROW, '14:00'), ev('a', TOMORROW, '09:00'), ev('c', TOMORROW)];
    expect(lines({ items }).tomorrow).toEqual({
      item: expect.objectContaining({ id: 'a' }),
      more: 2,
    });
  });

  it('an appointment at 09:00 stands before a medication reminder at 08:00 and a routine', () => {
    const items = [
      ev('Medikament nehmen', TOMORROW, '08:00', { kind: 'reminder' }),
      ev('Lüften', TOMORROW, '07:00', { source: 'routines', kind: 'routine' }),
      ev('Physio', TOMORROW, '09:00'),
    ];
    expect(lines({ items }).tomorrow?.item.id).toBe('Physio');
    expect(lines({ items }).tomorrow?.more).toBe(2);
  });

  it('only reminders tomorrow: the first reminder is named', () => {
    const items = [ev('Medikament nehmen', TOMORROW, '08:00', { kind: 'reminder' })];
    expect(lines({ items }).tomorrow?.item.id).toBe('Medikament nehmen');
  });

  it('a multi-day appointment counts once; birthdays are left out', () => {
    const items = [
      ev('Messe', TOMORROW, undefined, { endDate: '2026-12-11' }),
      ev('Messe', TOMORROW, undefined, { continued: true }),
      ev('Anna wird 29', TOMORROW, undefined, { source: 'people' }),
    ];
    expect(lines({ items }).tomorrow).toEqual({
      item: expect.objectContaining({ id: 'Messe' }),
      more: 0,
    });
  });
});

describe('nowTodoOf: what „Jetzt dran“ names, read as the card does', () => {
  const plan = (key?: string, rows = 2) => ({
    rows,
    routinesOpen: 0,
    ...(key ? { next: { key, title: key } } : {}),
  });
  it('without the card nothing is under „Jetzt dran“', () => {
    expect(nowTodoOf(false, null)).toBeNull();
  });
  it("without a planner (or an empty plan) the ToDos' pick", () => {
    expect(nowTodoOf(true, null)).toEqual({ pick: true });
    expect(nowTodoOf(true, plan('todos:x', 0))).toEqual({ pick: true });
  });
  it('the planner’s step: a ToDo by its id, another thing none, a routine leaves it to the pick', () => {
    expect(nowTodoOf(true, plan('todos:x'))).toEqual({ id: 'x' });
    expect(nowTodoOf(true, plan('invoices:r1'))).toBeNull();
    expect(nowTodoOf(true, plan('routines:m:2026-12-08'))).toEqual({ pick: true });
  });
  it('the small card lists no routines: or without its routines group: with a routine’s step it names no ToDo', () => {
    expect(nowTodoOf(true, plan('routines:m:2026-12-08'), true)).toBeNull();
    expect(nowTodoOf(true, null, true)).toEqual({ pick: true });
    expect(nowTodoOf(true, plan('todos:x'), true)).toEqual({ id: 'x' });
  });
});
