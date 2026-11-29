import { describe, expect, it } from 'vitest';
import type { PlannableEntry } from '@/core/modules/contributions';
import { buildBoard } from '../board';
import { instructionItems, planLines } from '../say';
import { filterBoard } from '../components/topicView';
import { looseAll, withFold, type RunDeps, type RunInputs } from '../run';
import { DEFAULT_PLANNER_SETTINGS } from '../settings';

// Planner day room 2a: the board's routines group. Monday 2026-11-09, invented data.
const MON = '2026-11-09';
const TUE = '2026-11-10';
const turn = (id: string, day: string, extra: Partial<PlannableEntry> = {}): PlannableEntry => ({
  moduleId: 'routines',
  id: `${id}:${day}`,
  entityId: id,
  kind: 'routine',
  title: id,
  to: '/routines',
  durationMin: 15,
  day,
  recurring: true,
  ...extra,
});
const thing: PlannableEntry = {
  moduleId: 'todos',
  id: 't1',
  kind: 'task',
  title: 'Steuer',
  to: '/todos',
};
const board = (entries: PlannableEntry[], itemRows: { id: string; asThing?: string }[] = []) =>
  buildBoard({
    today: MON,
    span: 7,
    settings: DEFAULT_PLANNER_SETTINGS,
    dayRows: [],
    itemRows: itemRows.map((r) => ({
      source: { module: 'routines', id: r.id.slice('routines:'.length) },
      order: 0,
      ...r,
    })),
    assignments: [
      {
        id: 'todos:t1#0',
        itemKey: 'todos:t1',
        k: 0,
        of: 1,
        date: MON,
        minutes: 30,
        order: 0,
        reason: 'new',
      },
    ],
    entries: [thing, ...entries],
    calendar: [],
    unplaced: [],
  });

describe('BoardDay.routines', () => {
  it('turns of something that repeats leave the rows and stand in the group; their minutes still count', () => {
    const b = board([turn('lüften', MON), turn('bad', TUE)]);
    const mon = b.days.find((d) => d.date === MON)!;
    expect(mon.rows.map((r) => r.itemKey)).toEqual(['todos:t1']);
    expect(mon.routines.map((r) => r.itemKey)).toEqual([`routines:lüften:${MON}`]);
    expect(mon.planned).toBe(45);
    expect(b.days.find((d) => d.date === TUE)!.routines).toHaveLength(1);
  });

  it('„Als Nächstes“ of the day leads its rows; another day’s `asThing` changes nothing', () => {
    const chosen = board([turn('lüften', MON)], [{ id: `routines:lüften:${MON}`, asThing: MON }]);
    const mon = chosen.days.find((d) => d.date === MON)!;
    expect(mon.rows.map((r) => r.itemKey)).toEqual([`routines:lüften:${MON}`, 'todos:t1']);
    expect(mon.routines).toEqual([]);
    const stale = board(
      [turn('lüften', MON)],
      [{ id: `routines:lüften:${MON}`, asThing: '2026-11-08' }],
    );
    expect(stale.days.find((d) => d.date === MON)!.routines).toHaveLength(1);
  });

  it('a turn done today is counted, never a row', () => {
    const b = board([turn('lüften', MON), turn('zähne', MON, { done: true })]);
    const mon = b.days.find((d) => d.date === MON)!;
    expect(mon.routinesDone).toBe(1);
    expect(mon.routines).toHaveLength(1);
  });

  it('no proposal takes a recurring turn (`withFold`)', async () => {
    const inputs = {
      entries: [thing, turn('lüften', MON)],
      items: [{ key: 'todos:t1' }, { key: `routines:lüften:${MON}` }],
      lockedKeys: new Set<string>(),
    } as unknown as RunInputs;
    await withFold({ settings: DEFAULT_PLANNER_SETTINGS } as RunDeps, inputs);
    expect(looseAll(inputs)).toEqual(['todos:t1']);
  });
  it('a topic shows only its members of the group, and no done count of the whole day', () => {
    const b = board([turn('lüften', MON), turn('bad', MON), turn('zähne', MON, { done: true })]);
    const data = { board: b } as unknown as Parameters<typeof filterBoard>[0];
    const mon = filterBoard(data, new Set([`routines:bad`])).board.days.find(
      (d) => d.date === MON,
    )!;
    expect(mon.routines.map((r) => r.itemKey)).toEqual([`routines:bad:${MON}`]);
    expect(mon.routinesDone).toBeUndefined();
  });
  it('a habit with a kept-free block: the member shows the minutes, the blocker row never – also after its tick', () => {
    const habit = (done?: boolean): PlannableEntry => ({
      moduleId: 'habits',
      id: `h1:${MON}`,
      entityId: 'h1',
      kind: 'habit',
      title: 'Lesen',
      to: '/habits',
      day: MON,
      recurring: true,
      ...(done ? { done: true } : {}),
    });
    const withBlock = (e: PlannableEntry) =>
      buildBoard({
        today: MON,
        span: 1,
        settings: DEFAULT_PLANNER_SETTINGS,
        dayRows: [],
        itemRows: [],
        assignments: [],
        entries: [e],
        calendar: [],
        blocks: [{ moduleId: 'habits', date: MON, id: `h1:${MON}`, label: 'Lesen', min: 15 }],
        unplaced: [],
      }).days[0]!;
    const open = withBlock(habit());
    expect(open.routines.map((r) => [r.minutes, r.kept])).toEqual([[0, 15]]);
    expect(open.blockers).toEqual([]);
    const done = withBlock(habit(true));
    expect(done.routines).toEqual([]);
    expect(done.routinesDone).toBe(1);
    expect(done.blockers).toEqual([]);
    // The block still takes the day's time.
    const free = buildBoard({
      today: MON,
      span: 1,
      settings: DEFAULT_PLANNER_SETTINGS,
      dayRows: [],
      itemRows: [],
      assignments: [],
      entries: [habit(true)],
      calendar: [],
      unplaced: [],
    }).days[0]!;
    expect(done.usable).toBeLessThan(free.usable);
  });

  it('a habit is never in a sentence line nor an item „Rest verteilen“ could move – also when promoted', () => {
    const habit: PlannableEntry = {
      moduleId: 'habits',
      id: `h1:${MON}`,
      kind: 'habit',
      title: 'Lesen',
      to: '/habits',
      day: MON,
      recurring: true,
    };
    const b = board([habit], [{ id: `habits:h1:${MON}`, asThing: MON }]);
    expect(b.days.find((d) => d.date === MON)!.rows.map((r) => r.itemKey)).toContain(
      `habits:h1:${MON}`,
    );
    expect(planLines(b).some((l) => l.title === 'Lesen')).toBe(false);
    expect(instructionItems(b).find((i) => i.key === `habits:h1:${MON}`)).toBeUndefined();
  });
});
