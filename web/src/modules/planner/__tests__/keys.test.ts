import { describe, expect, it } from 'vitest';
import { quickDays } from '../components/RowChoice';
import { plannerShortcutItems } from '../keys';
import manifest from '../manifest';

describe('the planner keys in the `?` sheet (QA 7 P17)', () => {
  it('lists rows, done, open, move, next and previous day/week, the level switch, today and back, with their keys', () => {
    expect(manifest.contributions?.shortcuts?.items).toBe(plannerShortcutItems);
    expect(plannerShortcutItems().map((i) => [i.id, i.keys.join('/')])).toEqual([
      ['rows', 'J/K'],
      ['done', 'Leertaste'],
      ['open', 'Enter'],
      ['move', 'M'],
      ['next', ']'],
      ['prev', '['],
      ['back', 'Esc'],
      ['week', 'W'],
      ['today', 'H'],
    ]);
    expect(manifest.contributions?.shortcuts?.title).toBe('Planer (auf der Planer-Seite)');
  });
});

describe('the quick days of „Verschieben …“ (QA 7 P31)', () => {
  it('Monday to Thursday: today, tomorrow and the coming Saturday', () => {
    expect(quickDays('2026-12-02')).toEqual([
      { key: 'today', date: '2026-12-02' },
      { key: 'tomorrow', date: '2026-12-03' },
      { key: 'weekend', date: '2026-12-05' },
    ]);
    expect(quickDays('2026-11-30').at(-1)).toEqual({ key: 'weekend', date: '2026-12-05' });
  });
  it('Friday to Sunday: no „Wochenende“ (tomorrow is it already, or it is a week away)', () => {
    for (const day of ['2026-12-04', '2026-12-05', '2026-12-06'])
      expect(quickDays(day).map((q) => q.key)).toEqual(['today', 'tomorrow']);
  });
});
