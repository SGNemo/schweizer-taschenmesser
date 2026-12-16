// @vitest-environment jsdom
/**
 * Wochenziele (package C): „McFit 3× pro Woche“ pasted into the planner becomes a weekly goal of the habits module that
 * stands in the plan; the line under the week band says this week's count.
 */
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { applyPaste, pasteKnown } from '../actions';
import { WeekGoals } from '../components/WeekGoals';
import { matchPaste, readPastedPlan } from '../pastePlan';
import { setManifestsForTests } from '../services';

const MON = '2026-11-16';
const habits = getManifest('habits')!;
const goalRepo = createCollectionRepo(habits, 'goal');

describe('weekly goals from „Plan einfügen“', () => {
  let stop: void | (() => void);
  beforeEach(async () => {
    setNow(() => new Date(2026, 10, 16, 10, 0).getTime());
    for (const t of [
      'planner_day',
      'planner_item',
      'planner_assignment',
      'habits_goal',
      'habits_entry',
      '_settings',
      '_meta',
      '_modules',
    ])
      await db.table(t).clear();
    bus.clear();
    setManifestsForTests(async () => [habits]);
    await db.table('_modules').put({
      id: 'habits',
      enabled: true,
      dataPolicy: null,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 't',
      deletedAt: null,
      _f: {},
    });
    stop = (await habits.contributions!.services!()).default();
  });
  afterEach(() => {
    stop?.();
    setNow();
    setManifestsForTests(undefined);
  });

  it('makes the goal once, in the plan; pasted again it changes nothing', async () => {
    const plan = readPastedPlan('McFit 3× pro Woche', MON);
    const first = matchPaste(plan, await pasteKnown(), MON, 'none');
    expect(first.lines).toMatchObject([{ change: 'goal', weekly: 3 }]);
    expect(await applyPaste(first.lines, [], {})).toBe(true);
    expect(await goalRepo.active().toArray()).toMatchObject([
      { name: 'McFit', period: 'week', weeklyTimes: 3, planner: true },
    ]);
    const again = matchPaste(plan, await pasteKnown(), MON, 'none');
    expect(again.lines).toMatchObject([{ change: 'same', weekly: 3 }]);
    expect(await applyPaste(again.lines, [], {})).toBe(false);
  });
});

describe('the line under the week band', () => {
  it('says each goal’s count and the days left; „heute dran“ only when every day left is needed', () => {
    render(
      <WeekGoals
        today="2026-11-20"
        goals={[
          { itemKey: 'habits:a:w', title: 'McFit', done: 0, of: 3, until: '2026-11-22' },
          { itemKey: 'habits:b:w', title: 'Mama anrufen', done: 0, of: 1, until: '2026-11-22' },
          { itemKey: 'habits:c:w', title: 'Laufen', done: 2, of: 2, doneToday: true },
        ]}
      />,
    );
    const line = screen.getByRole('region', { name: 'Diese Woche' });
    expect(line.textContent).toContain('McFit0 von 3heute dran');
    expect(line.textContent).toContain('Mama anrufen0 von 1');
    expect(line.textContent).not.toContain('Mama anrufen0 von 1heute dran');
    expect(line.textContent).toContain('Laufengeschafft');
    expect(line.textContent).toContain('noch 3 Tage');
  });

  it('shows nothing without weekly goals', () => {
    const { container } = render(<WeekGoals today="2026-11-20" goals={[]} />);
    expect(container.textContent).toBe('');
  });
});
