/**
 * Planner day room 4 (L10): the board's `listing` comes from the read itself – a list that carries its window gets the
 * rule for exactly those days; a list without one (a copy, a filter) gets the old rule only.
 */
import { describe, expect, it } from 'vitest';
import { collectPlannable, type PlannableList } from '@/core/modules/contributions';
import type { ModuleManifest } from '@/core/modules/types';
import { boardInputs } from '../assemble';
import { DEFAULT_PLANNER_SETTINGS } from '../settings';

const own = { dayRows: [], itemRows: [], assignments: [], last: undefined };
const inputs = (entries: PlannableList) =>
  boardInputs({
    day: '2026-11-09',
    settings: DEFAULT_PLANNER_SETTINGS,
    own,
    entries,
    calendar: [],
    blocks: [],
    parts: [],
  }).input;

describe('boardInputs: the L10 window', () => {
  it('a read carries its window and who answered: the listing covers exactly those days', async () => {
    const todos = {
      id: 'todos',
      contributions: { plannable: async () => ({ default: { list: async () => [] } }) },
    } as unknown as ModuleManifest;
    const list = await collectPlannable({ today: '2026-11-09', until: '2026-11-15' }, [todos]);
    expect(inputs(list).listing).toEqual({
      sources: new Set(['todos']),
      from: '2026-11-09',
      until: '2026-11-15',
    });
  });

  it('a list without its window (a copy) gets no listing: the old rule only', async () => {
    const list = await collectPlannable({ today: '2026-11-09', until: '2026-11-15' }, []);
    expect(inputs([...list]).listing).toBeUndefined();
  });
});
