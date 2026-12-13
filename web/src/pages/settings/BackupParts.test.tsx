// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RestorePlan } from '@/core/backup/restore';
import { allManifests } from '@/core/modules/registry';
import { tBackup } from '@/strings.backup';
import { PlanView } from './BackupParts';

const plan = (dropped: RestorePlan['dropped']): RestorePlan => ({
  mode: 'merge',
  modules: [],
  totals: { added: 0, replaced: 0, removed: 0, unchanged: 0 },
  skippedTables: dropped.length,
  dropped,
});

describe('PlanView: tables this version no longer has', () => {
  it('names each dropped module with its entries', () => {
    const habits = allManifests.find((m) => m.id === 'habits')!;
    render(
      <PlanView
        plan={plan([
          { module: 'habits', rows: 2, tables: ['habits_habit'] },
          { module: 'shopping', rows: 12, tables: ['shopping_item'] },
          { module: 'zzz', rows: 1, tables: ['zzz_thing'] },
        ])}
      />,
    );
    const list = within(screen.getByTestId('backup-dropped'));
    expect(list.getByText(tBackup.droppedOnRestore)).toBeTruthy();
    const rows = list.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toEqual([
      tBackup.droppedRow(tBackup.droppedOlder(habits.name), 2),
      tBackup.droppedRow(tBackup.retiredModules.shopping, 12),
      tBackup.droppedRow(tBackup.droppedUnknown('zzz'), 1),
    ]);
  });

  it('shows nothing when no module is dropped', () => {
    render(<PlanView plan={plan([])} />);
    expect(screen.queryByTestId('backup-dropped')).toBeNull();
  });
});
