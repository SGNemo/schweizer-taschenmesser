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

/** The Befund's "Nachsehen" (rows and cards of package 3 have their own). */
const befundCheck = () =>
  within(screen.getByRole('region', { name: 'Was Nemo auf diesem PC sieht' })).getByRole('button', {
    name: 'Nachsehen',
  });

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
    fireEvent.click(befundCheck());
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
      expect(setTweak).toHaveBeenCalledWith(
        'powerPlan',
        '381b4222-f694-41f0-9685-ff5bb260df2e',
        undefined,
      ),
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
    const check = befundCheck();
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

describe('profile "Spielen" (package 2, A11Y "Preview")', () => {
  const HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

  it('the card is an article; the preview is a labelled, described dialog with the focus on its title', async () => {
    renderTab();
    const card = await screen.findByRole('article', { name: 'Spielen' });
    expect(card).toHaveTextContent('1 Änderung · 4 Hinweise');
    expect(card).toHaveTextContent('Aufnahme aus, Nicht stören, Spiele im Fenster');
    const preview = within(card).getByRole('button', { name: 'Vorschau' });
    expect(preview).toHaveAttribute('aria-haspopup', 'dialog');
    expect(preview).toHaveAttribute('data-variant', 'secondary');
    fireEvent.click(preview);
    const dialog = await screen.findByRole('dialog', {
      name: 'Voreinstellung „Spielen“ – Vorschau',
    });
    expect(dialog).toHaveAccessibleDescription(
      'Das ändert sich. Du kannst einzelne Punkte abwählen.',
    );
    await waitFor(() =>
      expect(within(dialog).getByRole('heading', { name: /Vorschau/ })).toHaveFocus(),
    );
    for (const name of ['Nemo stellt um', 'Machst du in Windows'])
      expect(within(dialog).getByRole('group', { name })).toBeInTheDocument();
    const steps = within(
      within(dialog).getByRole('group', { name: 'Machst du in Windows' }),
    ).getByRole('list');
    expect(steps.tagName).toBe('OL');
    expect(within(steps).getAllByRole('listitem')).toHaveLength(4);
    expect(
      within(steps).getByRole('button', { name: 'Öffnen: Hintergrundaufnahme ausschalten' }),
    ).toBeInTheDocument();
    // Said once under the legend, not per step.
    expect(
      within(dialog).getAllByText('Ob das schon so ist, kann Nemo hier nicht nachsehen.'),
    ).toHaveLength(1);
    expect(within(dialog).queryByText('Nemo kann das nicht nachsehen.')).toBeNull();
    // The plan change is a checkbox row; deselecting it leaves nothing to change.
    const box = within(dialog).getByRole('checkbox', { name: 'Energiesparplan' });
    expect(box).toBeChecked();
    expect(box).toHaveAccessibleDescription('Ausbalanciert → Höchstleistung');
    expect(
      within(dialog).getByRole('button', { name: '1 Änderung übernehmen' }),
    ).toBeInTheDocument();
    fireEvent.click(box);
    expect(within(dialog).getByRole('button', { name: 'Fertig' })).toBeInTheDocument();
    // Esc closes and the focus goes back to "Vorschau".
    fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(preview).toHaveFocus());
  });

  it('apply calls the service with the plan, its id and the profile only; the card line takes it back', async () => {
    const setTweak = vi.spyOn(disk.optimize, 'setTweak');
    const undo = vi.spyOn(disk.optimize, 'undo');
    renderTab();
    const card = await screen.findByRole('article', { name: 'Spielen' });
    fireEvent.click(within(card).getByRole('button', { name: 'Vorschau' }));
    fireEvent.click(await screen.findByRole('button', { name: '1 Änderung übernehmen' }));
    await waitFor(() => expect(setTweak).toHaveBeenCalledWith('powerPlan', HIGH, 'play'));
    const back = await within(card).findByRole('button', { name: 'Voreinstellung zurücknehmen' });
    expect(card).toHaveTextContent(/Zuletzt übernommen: /);
    fireEvent.click(back);
    await waitFor(() => expect(undo).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(
        within(card).queryByRole('button', { name: 'Voreinstellung zurücknehmen' }),
      ).toBeNull(),
    );
  });

  it('the group "Spielen" says what Nemo cannot check, offers the jump and no "Nachsehen"', async () => {
    const openTool = vi.spyOn(disk.optimize, 'openTool');
    renderTab();
    const group = await screen.findByRole('group', { name: 'Spielen' });
    expect(
      within(group).getAllByText('Ob das schon so ist, kann Nemo hier nicht nachsehen.'),
    ).toHaveLength(1);
    for (const id of ['capture', 'gameMode', 'windowed', 'dnd'])
      expect(screen.getByTestId(`play-${id}`)).not.toHaveTextContent('nachsehen');
    expect(screen.getByTestId('play-refresh')).toHaveTextContent('60 Hz von 144 Hz');
    expect(within(group).queryByRole('button', { name: 'Nachsehen' })).toBeNull();
    fireEvent.click(
      within(group).getByRole('button', { name: 'In Windows öffnen: Hintergrundaufnahme' }),
    );
    expect(openTool).toHaveBeenCalledWith('gamingCaptures');
  });
});
