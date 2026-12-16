/** „Plan einfügen“ with clock times: „16:30 Pfand“ keeps its time as „Erinnern um“ on a pasted day. */
import { describe, expect, it } from 'vitest';
import { leadingTime, matchPaste, readPastedPlan, type Known } from '../pastePlan';

const TODAY = '2026-12-16';

describe('pasted clock times', () => {
  it('reads the leading time of a line; a range gives its start; the title loses it', () => {
    expect(leadingTime('16:30 Pfand')).toBe('16:30');
    expect(leadingTime('9:05 Uhr Zähne')).toBe('09:05');
    expect(leadingTime('18:00–19:30 Training')).toBe('18:00');
    expect(leadingTime('25:00 nichts')).toBeUndefined();
    expect(leadingTime('Pfand um 16:30')).toBeUndefined();
    const plan = readPastedPlan(
      'heute\n16:15 Arbeitszeit\n- 16:30 Müll weg/Pfand verstecken\n17:30 McFit\nAufräumen',
      TODAY,
    );
    expect(plan.things.map((t) => [t.title, t.time])).toEqual([
      ['Arbeitszeit', '16:15'],
      ['Müll weg/Pfand verstecken', '16:30'],
      ['McFit', '17:30'],
      ['Aufräumen', undefined],
    ]);
  });

  it('a time goes with a day only; a known thing on its day with another time is a „time“ change', () => {
    const known: Known[] = [
      { key: 'todos:a', title: 'McFit', place: { kind: 'day', date: TODAY }, canLater: false },
      {
        key: 'todos:b',
        title: 'Pfand',
        place: { kind: 'day', date: TODAY },
        canLater: false,
        remindAt: '17:00',
      },
    ];
    const plan = readPastedPlan(
      'heute\n17:30 McFit\n17:00 Pfand\n18:00 Neu\nDiese Woche\n19:00 Post',
      TODAY,
    );
    const lines = matchPaste(plan, known, TODAY, 'today').lines;
    expect(lines.map((l) => [l.title, l.change, l.remindAt])).toEqual([
      ['McFit', 'time', '17:30'],
      ['Pfand', 'same', '17:00'],
      ['Neu', 'new', '18:00'],
      ['Post', 'new', undefined],
    ]);
  });
});
