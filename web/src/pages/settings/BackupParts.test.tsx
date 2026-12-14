// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { RestorePlan } from '@/core/backup/restore';
import { allManifests } from '@/core/modules/registry';
import { tBackup } from '@/strings.backup';
import type { VerifyReport } from '@/core/backup/verify';
import { PlanView, VerifyReportView } from './BackupParts';

const plan = (dropped: RestorePlan['dropped'], newerApp = false): RestorePlan => ({
  mode: 'merge',
  modules: [],
  totals: { added: 0, replaced: 0, removed: 0, unchanged: 0 },
  skippedTables: dropped.length,
  dropped,
  newerApp,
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

describe('a backup from a newer app version', () => {
  it('the preview warns and names unknown areas as newer, not as removed', () => {
    const notes = allManifests.find((m) => m.id === 'notes')!;
    render(
      <PlanView plan={plan([{ module: 'notes', rows: 3, tables: ['notes_future'] }], true)} />,
    );
    expect(screen.getByTestId('backup-newer-app').textContent).toBe(tBackup.newerApp);
    const list = within(screen.getByTestId('backup-dropped'));
    expect(list.getByText(tBackup.droppedNewer)).toBeTruthy();
    expect(list.getByRole('listitem').textContent).toBe(
      tBackup.droppedRow(tBackup.droppedNewerVersion(notes.name), 3),
    );
  });

  it('the backup check shows the same line', () => {
    const report: VerifyReport = {
      ok: true,
      encrypted: false,
      steps: [],
      modules: [],
      totals: { records: 0, tombstones: 0 },
      skippedTables: 0,
      dropped: [],
      newerApp: true,
    };
    render(<VerifyReportView report={report} />);
    expect(screen.getByTestId('backup-newer-app').textContent).toBe(tBackup.newerApp);
  });

  it('says nothing for a file of this version', () => {
    render(<PlanView plan={plan([])} />);
    expect(screen.queryByTestId('backup-newer-app')).toBeNull();
  });
});
