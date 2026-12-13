import { describe, expect, it } from 'vitest';
import type { SyncRow } from '@/core/sync/ops';
import { droppedModules, isRetiredModule, moduleOfTable, RETIRED_MODULES } from './dropped';

const row = (id: string, deletedAt: number | null = null): SyncRow =>
  ({ id, createdAt: 1, updatedAt: 1, deviceId: 'd', deletedAt, _f: {} }) as SyncRow;

describe('droppedModules', () => {
  const known = ['todos_task', '_settings'];

  it('groups unknown tables by module and counts entries, not tombstones', () => {
    const dropped = droppedModules(
      {
        tables: {
          todos_task: [row('t1')],
          packing_list: [row('l1'), row('l2', 5)],
          packing_item: [row('i1'), row('i2')],
          shopping_item: [row('s1')],
        },
      },
      known,
    );
    expect(dropped).toEqual([
      { module: 'packing', rows: 3, tables: ['packing_list', 'packing_item'] },
      { module: 'shopping', rows: 1, tables: ['shopping_item'] },
    ]);
  });

  it('leaves out empty tables and tables with only tombstones', () => {
    const dropped = droppedModules(
      { tables: { news_feed: [], gifts_idea: [row('g1', 7)], habits_habit: [row('h1')] } },
      known,
    );
    expect(dropped).toEqual([{ module: 'habits', rows: 1, tables: ['habits_habit'] }]);
  });

  it('maps system tables to core', () => {
    expect(moduleOfTable('_oldThing')).toBe('core');
    expect(moduleOfTable('launcher_link')).toBe('launcher');
  });

  it('knows every module retired in 0.9.0 and no module that still exists', () => {
    expect(RETIRED_MODULES).toHaveLength(8);
    expect(isRetiredModule('shopping')).toBe(true);
    expect(isRetiredModule('habits')).toBe(false);
  });
});
