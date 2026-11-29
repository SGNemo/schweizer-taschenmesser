// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { setNow } from '@/core/time/now';
import { accountRepo, transactionRepo } from '../repo';
import { ImportLines } from '../intake/ImportLine';
import { addBankFile, advance } from '../intake/line';
import { useImportLines } from '../intake/lineStore';

// Invented data; generic bank CSV.
const CSV = [
  'Buchungstag;Betrag;Beguenstigter;Verwendungszweck',
  '12.11.2026;-12,90;Bäckerei Beispiel;Karte',
  '11.11.2026;-16,99;Buchladen Seitenweise;Einkauf',
].join('\n');

let giro: string;
beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const c of ['account', 'category', 'transaction']) await db.table(`finance_${c}`).clear();
  await db.table('_imports').clear();
  await db.table('_meta').clear();
  useImportLines.setState({ files: [], say: '', focus: undefined });
  giro = (await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 0, order: 0 })).id;
  await accountRepo.create({ name: 'Bargeld', openingBalanceMinor: 0, order: 1 });
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('<ImportLines>', () => {
  it('the status region exists before any line; the account question is a named group of buttons', async () => {
    render(<ImportLines />);
    const live = screen.getByTestId('import-live');
    expect(live.textContent).toBe('');
    await act(() => addBankFile(new File([CSV], 'umsaetze.csv'), { refuseAsLine: true }));
    const group = await screen.findByRole('group', { name: 'Auf welches Konto?' });
    expect(group.querySelectorAll('button')).toHaveLength(2);
    expect(live.textContent).toContain('Auf welches Konto?');
  });

  it('ready: counts without an amount (also with hidden values), title focused; "Übernehmen" → "Rückgängig" focused', async () => {
    await setHideValues(true);
    render(<ImportLines />);
    await act(() => addBankFile(new File([CSV], 'umsaetze.csv'), { refuseAsLine: true }));
    // The user answers "Auf welches Konto?" a moment later.
    await act(() => advance(useImportLines.getState().files[0]!.id, giro));
    const line = await screen.findByRole('group', { name: 'Import: umsaetze.csv' });
    expect(line.textContent).toContain('2 neue Buchungen');
    expect(line.textContent).not.toMatch(/€|\d+,\d\d/);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Bank-Export gelesen'));
    expect(screen.getByTestId('import-live').textContent).toBe(
      'Bank-Export gelesen, 2 neue Buchungen',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    const undo = await screen.findByRole('button', { name: 'Rückgängig' });
    await waitFor(() => expect(document.activeElement).toBe(undo));
    expect(screen.getByTestId('import-live').textContent).toBe('2 Buchungen übernommen.');
    expect(await transactionRepo.active().count()).toBe(2);
    await setHideValues(false);
  });

  it('three accounts: a radio list with the first chosen, "Weiter" ready at once', async () => {
    await accountRepo.create({ name: 'Tagesgeld', openingBalanceMinor: 0, order: 2 });
    render(<ImportLines />);
    await act(() => addBankFile(new File([CSV], 'umsaetze.csv'), { refuseAsLine: true }));
    const group = await screen.findByRole('radiogroup', { name: 'Auf welches Konto?' });
    expect(
      (group.querySelector('input:checked') as HTMLInputElement | null)?.parentElement?.textContent,
    ).toBe('Girokonto');
    expect((screen.getByRole('button', { name: 'Weiter' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('a refused drop is a line with its two sentences and "Schließen"', async () => {
    render(<ImportLines />);
    await act(() => addBankFile(new File(['x'], 'auszug.pdf'), { refuseAsLine: true }));
    expect(await screen.findByText('Diese Datei kenne ich nicht als Bank-Export.')).toBeTruthy();
    expect(screen.getByText('Es gehen CSV, CAMT-XML, OFX und QIF.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(useImportLines.getState().files).toHaveLength(0);
  });
});
