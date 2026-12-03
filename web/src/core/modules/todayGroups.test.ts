/**
 * QA round 7 H3: the card „Heute“ reads the routines' and habits' rows of the day through `plannable.todayRows` – no
 * second contribution kind. A module that is off gives no group, `accounts` never gives one, a failing source never
 * breaks the others.
 */
import { describe, expect, it, vi } from 'vitest';
import { collectTodayGroups } from './contributions';
import { getManifest } from './registry';
import type { ModuleManifest, PlannableSource, TodayRow } from './types';

const DAY = '2026-11-09';
const row = (id: string, group: TodayRow['group']): TodayRow => ({
  id,
  group,
  title: id,
  tap: group === 'due' ? 'tick' : 'plus',
  to: '/',
});
const fake = (id: string, todayRows?: PlannableSource['todayRows']): ModuleManifest =>
  ({
    id,
    contributions: {
      plannable: async () => ({ default: { list: async () => [], todayRows } }),
    },
  }) as unknown as ModuleManifest;

describe('collectTodayGroups', () => {
  it('gathers the rows by group; a module that is on keeps its group even with no row', async () => {
    const out = await collectTodayGroups(DAY, [
      fake('routines', async () => [row('r1', 'due')]),
      fake('habits', async () => []),
      fake('todos'),
    ]);
    expect(out.due?.map((r) => [r.moduleId, r.id])).toEqual([['routines', 'r1']]);
    expect(out.habits).toEqual([]);
  });

  it('a module that is off (not passed) gives no group', async () => {
    const out = await collectTodayGroups(DAY, [fake('habits', async () => [row('h', 'habits')])]);
    expect(out.due).toBeUndefined();
    expect(out.habits).toHaveLength(1);
  });

  it('never asks accounts; a failing source leaves the others', async () => {
    const vault = vi.fn(async () => [row('secret', 'due')]);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await collectTodayGroups(DAY, [
      fake('accounts', vault),
      fake('routines', async () => {
        throw new Error('boom');
      }),
      fake('habits', async () => [row('h', 'habits')]),
    ]);
    expect(vault).not.toHaveBeenCalled();
    expect(out.due).toBeUndefined();
    expect(out.habits).toHaveLength(1);
    err.mockRestore();
  });

  it('only routines and habits provide rows; accounts has no plan source at all', async () => {
    for (const id of ['routines', 'habits']) {
      const source = (await getManifest(id)!.contributions!.plannable!()).default;
      expect(source.todayRows).toBeTypeOf('function');
      expect(source.onTodayTap).toBeTypeOf('function');
    }
    expect(getManifest('accounts')?.contributions?.plannable).toBeUndefined();
  });
});
