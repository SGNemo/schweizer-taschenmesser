// @vitest-environment jsdom
/**
 * "Was noch kommt" (hand-off 06): the rows of "Geht sicher ab" from the one `free.ts` result, by date, the passed deadline
 * the only red, "Zusammen" equal to what the formula takes off, more than six rows folded behind "Alle ‹n› anzeigen",
 * a link per source. Invented data.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { formatMoney } from '@/core/money';
import { ComingList } from '../components/ComingList';
import { computeFree } from '../free';
import type { FreeResult } from '../free';
import { e1, eur } from './freeFixtures';

const list = (free: FreeResult, hide = false) =>
  render(
    <MemoryRouter>
      <ComingList free={free} currency="EUR" hide={hide} />
    </MemoryRouter>,
  );
const rows = () => screen.getAllByTestId('coming-row');
const nameOf = (row: HTMLElement) => row.querySelector('[aria-hidden] span')?.textContent;

afterEach(cleanup);

describe('Was noch kommt', () => {
  it('E1: six rows by date, Radladen past its deadline in danger ink with text, no "Alle anzeigen"', () => {
    const free = computeFree(e1());
    list(free);
    expect(rows().map(nameOf)).toEqual([
      'Radladen Kette & Co',
      'Streamly',
      'Stadtwerke Musterstadt',
      'Fitwerk',
      'Zahnarzt Dr. Beispiel',
      'Wolkenplatz',
    ]);
    const overdue = within(rows()[0]!).getByTestId('coming-overdue');
    expect(overdue.textContent).toBe('Frist war am 10. Nov.');
    expect(overdue.className).toMatch(/overdue/);
    expect(screen.getAllByTestId('coming-overdue')).toHaveLength(1);
    expect(rows()[2]!.textContent).toContain('17. Nov.');
    expect(screen.queryByTestId('coming-all')).toBeNull();
    // "Zusammen" is what "Geht sicher ab" takes off: 297,28 €.
    expect(free.goingMinor).toBe(eur(297.28));
    expect(screen.getByTestId('coming-sum').textContent).toContain(formatMoney(eur(297.28), 'EUR'));
  });

  it('names each row with its long date and amount for screen readers', () => {
    list(computeFree(e1()));
    expect(rows()[2]!.querySelector('.sr-only')?.textContent).toBe(
      `Stadtwerke Musterstadt, Dienstag, 17. November, ${formatMoney(eur(86.4), 'EUR')}`,
    );
  });

  it('links each row to its invoice, subscription or repeating booking', () => {
    const free = computeFree(
      e1({
        extra: [
          {
            id: 'gym',
            accountId: 'giro',
            amountMinor: eur(19),
            date: '2026-10-25',
            repeat: 'monthly',
            payee: 'Kletterhalle',
          },
        ],
      }),
    );
    list(free);
    const all = () => rows().map((r) => r.getAttribute('href'));
    fireEvent.click(screen.getByTestId('coming-all'));
    expect(all()).toContain('/invoices?open=stw');
    expect(all()).toContain('/subscriptions?open=streamly');
    expect(all()).toContain('/finance?tab=transactions&open=gym');
  });

  it('E1 + one repeating expense: six rows and "Alle 7 anzeigen", a tap shows all seven in place', () => {
    const free = computeFree(
      e1({
        extra: [
          {
            id: 'gym',
            accountId: 'giro',
            amountMinor: eur(19),
            date: '2026-10-25',
            repeat: 'monthly',
            payee: 'Kletterhalle',
          },
        ],
      }),
    );
    list(free);
    expect(rows()).toHaveLength(6);
    const more = screen.getByTestId('coming-all');
    expect(more.textContent).toBe('Alle 7 anzeigen');
    fireEvent.click(more);
    expect(rows()).toHaveLength(7);
    expect(screen.queryByTestId('coming-all')).toBeNull();
    // The focus moves to the first row the tap brought.
    expect(document.activeElement).toBe(rows()[6]);
  });

  it('nothing planned: the one line', () => {
    list(computeFree(e1({ charges: [], invoices: [] })));
    expect(screen.getByTestId('coming-empty').textContent).toBe(
      'Bis zum 30. Nov. ist nichts Geplantes eingetragen.',
    );
    expect(screen.queryByTestId('coming-sum')).toBeNull();
  });

  it('with "Werte ausblenden" no amount is shown or read', () => {
    const { container } = list(computeFree(e1()), true);
    expect(container.textContent).not.toMatch(/\d\s?€/);
    expect(rows()[0]!.querySelector('.sr-only')?.textContent).toContain('Betrag ausgeblendet');
  });
});
