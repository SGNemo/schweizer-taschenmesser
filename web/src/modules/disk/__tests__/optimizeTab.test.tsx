// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDisk } from '@/core/platform/fakeDisk';
import type { DiskService } from '@/core/platform/disk';
import { deleteMeta } from '@/core/db/metaKv';
import { OptimizeTab } from '../components/OptimizeTab';
import { FOLD_KEYS } from '../optimizeFolds';

let disk: DiskService;
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ disk, app: { openUrl: () => Promise.resolve() } }),
}));

const SAVER = 'a1841308-3541-4fab-bc81-f71556f20b4a';

function renderTab(onTidy = () => undefined) {
  return render(
    <MemoryRouter initialEntries={['/disk?tab=optimize']}>
      <OptimizeTab onTidy={onTidy} />
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  // Every test starts as a first visit (fold states live in fake IndexedDB across tests).
  for (const key of Object.values(FOLD_KEYS)) await deleteMeta(key);
  disk = createFakeDisk();
  Element.prototype.scrollIntoView = () => undefined;
});

describe('tab "Optimieren": roles and names (A11Y.md)', () => {
  it('sections with headings, a Befund list, folds as disclosures', async () => {
    renderTab();
    const befund = await screen.findByRole('region', { name: 'Was Nemo auf diesem PC sieht' });
    expect(screen.getByRole('region', { name: 'Alle Maßnahmen' })).toBeInTheDocument();
    const lines = within(befund).getByRole('list', { name: 'Was Nemo auf diesem PC sieht' });
    expect(within(lines).getAllByRole('listitem')).toHaveLength(3);
    // The first line's button is the primary one and is described by its sentence.
    const review = within(lines).getByRole('button', { name: 'Ansehen' });
    expect(review).toHaveAttribute('data-variant', 'primary');
    expect(review).toHaveAccessibleDescription('3 Programme starten mit Windows.');
    expect(within(lines).getByRole('button', { name: 'Aufräumen öffnen' })).toHaveAttribute(
      'data-variant',
      'secondary',
    );
    expect(
      within(lines).getByRole('button', { name: 'In Windows öffnen' }),
    ).toHaveAccessibleDescription('Dein Hauptbildschirm läuft mit 60 Hz, kann aber 144 Hz.');
    // Folds: buttons with aria-expanded and aria-controls.
    const fold = screen.getByRole('button', { name: 'Befund einklappen' });
    expect(fold).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(fold.getAttribute('aria-controls')!)).not.toBeNull();
    for (const name of ['Start', 'Energie', 'Ruhiger und privater']) {
      const g = screen.getByRole('button', { name: `${name} einklappen` });
      expect(g).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('group', { name })).toBeInTheDocument();
    }
    // The autostart list is a closed disclosure.
    const toggle = screen.getByRole('button', { name: '3 Programme ansehen' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Für dein Konto' })).toBeNull();
    // Rows say what they bring, what they cost and for whom, as words.
    expect(screen.getByTestId('measure-autostart')).toHaveTextContent('Bringt:');
    expect(screen.getByTestId('tweak-powerPlan')).toHaveTextContent('Kostet:');
    expect(screen.getByTestId('tweak-animations')).toHaveTextContent('Für: wer es ruhiger mag');
    expect(screen.getByText(/Setzt die Einstellungen auf den Stand/)).toBeInTheDocument();
  });

  it('"Ansehen" opens the autostart list and moves the focus to its disclosure', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Ansehen' }));
    const toggle = screen.getByRole('button', { name: '3 Programme ansehen' });
    await waitFor(() => expect(toggle).toHaveFocus());
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('list', { name: 'Für dein Konto' })).toBeInTheDocument();
  });

  it('"Aufräumen öffnen" hands over to the tab Aufräumen', async () => {
    const onTidy = vi.fn();
    renderTab(onTidy);
    fireEvent.click(await screen.findByRole('button', { name: 'Aufräumen öffnen' }));
    expect(onTidy).toHaveBeenCalledOnce();
  });

  it('folding the Befund keeps the focus on its button and hides the lines', async () => {
    renderTab();
    const fold = await screen.findByRole('button', { name: 'Befund einklappen' });
    fold.focus();
    fireEvent.click(fold);
    const unfold = screen.getByRole('button', { name: 'Befund zeigen' });
    expect(unfold).toBe(fold);
    expect(unfold).toHaveFocus();
    expect(unfold).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Was Nemo auf diesem PC sieht' })).toBeNull();
  });

  it('the comparison is a table with column and row headers once something changed', async () => {
    renderTab();
    await screen.findByRole('region', { name: 'Was Nemo auf diesem PC sieht' });
    expect(screen.queryByRole('table')).toBeNull();
    await act(async () => {
      await disk.optimize.setTweak('powerPlan', SAVER);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Nachsehen' }));
    const table = await screen.findByRole('table', { name: 'Seit deiner ersten Änderung' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Wert', 'Vorher', 'Jetzt']);
    expect(within(table).getByRole('rowheader', { name: 'Energiesparplan' })).toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /Energiesparplan/ })).toHaveTextContent(
      'EnergiesparplanAusbalanciertEnergiesparmodus',
    );
    // "Nachsehen" says the time once, politely.
    expect(screen.getByText(/^gelesen um /, { selector: '[role="status"]' })).toBeInTheDocument();
  });

  it('P1 calls the service with the setting id and a listed plan id only', async () => {
    await disk.optimize.setTweak('powerPlan', SAVER);
    const setTweak = vi.spyOn(disk.optimize, 'setTweak');
    const openTool = vi.spyOn(disk.optimize, 'openTool');
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Ausbalanciert wählen' }));
    await waitFor(() =>
      expect(setTweak).toHaveBeenCalledWith('powerPlan', '381b4222-f694-41f0-9685-ff5bb260df2e'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'In Windows öffnen' }));
    expect(openTool).toHaveBeenCalledWith('displayAdvanced');
  });

  it('"gelesen um" is said after each "Nachsehen", and not after a change', async () => {
    renderTab();
    await screen.findByRole('region', { name: 'Was Nemo auf diesem PC sieht' });
    const live = () => document.querySelector<HTMLElement>('[aria-live="polite"]')!;
    // Opening the tab is no check: nothing is said.
    expect(live()).toHaveTextContent('');
    const check = screen.getByRole('button', { name: 'Nachsehen' });
    fireEvent.click(check);
    await waitFor(() => expect(live()).toHaveTextContent(/^gelesen um /));
    // A second check empties the region first, so the same minute is said again.
    fireEvent.click(check);
    expect(live()).toHaveTextContent('');
    await waitFor(() => expect(live()).toHaveTextContent(/^gelesen um /));
    // A change reads again quietly.
    fireEvent.click(screen.getByRole('switch', { name: 'Animationen in Fenstern' }));
    await waitFor(() => expect(live()).toHaveTextContent(''));
  });

  it('elsewhere than Windows: one line, no sections', () => {
    disk = { ...createFakeDisk(), optimize: { ...createFakeDisk().optimize, windows: false } };
    renderTab();
    expect(
      screen.getByText(
        'Optimieren gibt es nur unter Windows. Auf diesem Gerät ändert Nemo hier nichts.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region')).toBeNull();
  });
});
