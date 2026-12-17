/** „Plan einfügen“ with weekly goals (Wochenziele, package C): „McFit 3× pro Woche“. */
import { describe, expect, it } from 'vitest';
import { matchPaste, readPastedPlan, readWeekly, type Known } from '../pastePlan';

const TODAY = '2026-12-16';

describe('pasted weekly goals', () => {
  it('reads the count at a title’s end in the usual spellings; anything else stays a title', () => {
    expect(readWeekly('McFit 3× pro Woche')).toEqual({ title: 'McFit', times: 3 });
    expect(readWeekly('McFit 3x die Woche')).toEqual({ title: 'McFit', times: 3 });
    expect(readWeekly('Laufen (2 mal/Woche)')).toEqual({ title: 'Laufen', times: 2 });
    expect(readWeekly('Mama anrufen – einmal pro Woche')).toEqual({
      title: 'Mama anrufen',
      times: 1,
    });
    expect(readWeekly('Gym 3 times a week')).toEqual({ title: 'Gym', times: 3 });
    expect(readWeekly('Call mum twice a week')).toEqual({ title: 'Call mum', times: 2 });
    expect(readWeekly('3× pro Woche')).toBeUndefined();
    expect(readWeekly('Pfand diese Woche')).toBeUndefined();
    expect(readWeekly('Wochenplan schreiben')).toBeUndefined();
    expect(readWeekly('McFit 9× pro Woche')).toBeUndefined();
  });

  it('a weekly line under any heading is a goal, never a thing of a day', () => {
    const plan = readPastedPlan('heute\n17:30 McFit 3× pro Woche\nPfand', TODAY);
    expect(plan.things).toEqual([
      { title: 'McFit', when: { kind: 'week' }, weekly: 3 },
      { title: 'Pfand', when: { kind: 'day', date: TODAY } },
    ]);
  });

  it('matches a weekly turn of the same count as „same“, a ToDo of the same title never; habits off: unavailable', () => {
    const known: Known[] = [
      { key: 'todos:a', title: 'McFit', place: { kind: 'week' }, canLater: true },
      {
        key: 'habits:m:w2026-12-14',
        title: 'Mama anrufen',
        place: { kind: 'day', date: TODAY },
        canLater: false,
        dated: true,
        weekly: 1,
      },
    ];
    const plan = readPastedPlan('McFit 3× pro Woche\nMama anrufen 1× pro Woche', TODAY);
    const { lines } = matchPaste(plan, known, TODAY, 'none');
    expect(lines.map((l) => [l.id, l.change, l.weekly, l.known])).toEqual([
      ['goal:mcfit', 'goal', 3, undefined],
      ['goal:mama anrufen', 'same', 1, undefined],
    ]);
    const off = matchPaste(plan, known, TODAY, 'none', false);
    expect(off.lines[0]).toMatchObject({ change: 'goal', unavailable: true });
  });
});
