// @vitest-environment jsdom
/**
 * A module's line on the card "Geld" (Budgets' proposal and rest, hand-off 03): amounts masked with "Werte
 * ausblenden", the buttons a group named by the sentence, a confirmation spoken once with the focus on its button.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MoneyNotice } from '@/core/modules/types';
import { NoticeLine } from '../widgets/FreeWidget';

const slot = (i: number) => `⁣${i}⁣`;
const ask = (run = vi.fn(() => Promise.resolve())): MoneyNotice => ({
  id: 'budgets:proposal:inc:urlaub',
  text: `Gehalt ist da. ${slot(0)} für Urlaub zurücklegen?`,
  amounts: ['150,00 €'],
  hiddenText: 'Gehalt ist da. Etwas für Urlaub zurücklegen?',
  actions: [
    { label: 'Zurücklegen', variant: 'secondary', run },
    { label: 'Diesen Monat nicht', variant: 'ghost', run },
  ],
});

const line = (notice: MoneyNotice, hide: boolean, announce = vi.fn()) =>
  render(
    <MemoryRouter>
      <NoticeLine notice={notice} hide={hide} announce={announce} />
    </MemoryRouter>,
  );

describe('notice line on the card "Geld"', () => {
  it('shows the sentence with the amount; the buttons are a group named by it', () => {
    line(ask(), false);
    expect(screen.getByTestId('free-notice').textContent).toContain('150,00 €');
    expect(
      screen.getByRole('group', { name: 'Gehalt ist da. 150,00 € für Urlaub zurücklegen?' }),
    ).toBeTruthy();
  });

  it('with "Werte ausblenden" the masked sentence carries no amount', () => {
    line(ask(), true);
    const text = screen.getByTestId('free-notice').textContent ?? '';
    expect(text).toContain('Etwas für Urlaub zurücklegen?');
    expect(text).not.toMatch(/\d\s?€/);
  });

  it('a confirmation is spoken once and takes the focus to "Rückgängig"; amounts masked when hidden', async () => {
    const announce = vi.fn();
    const undo = vi.fn(() => Promise.resolve());
    line(
      {
        id: 'budgets:done:d1',
        text: `${slot(0)} für Urlaub zurückgelegt.`,
        amounts: ['150,00 €'],
        done: true,
        actions: [{ label: 'Rückgängig', variant: 'ghost', run: undo }],
      },
      true,
      announce,
    );
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Rückgängig'));
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Betrag ausgeblendet für Urlaub zurückgelegt.');
    expect(screen.getByTestId('free-notice').textContent).not.toMatch(/\d\s?€/);
    fireEvent.click(screen.getByRole('button', { name: 'Rückgängig' }));
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it('a confirmation seen again (back on the overview) is not spoken again', async () => {
    const notice: MoneyNotice = {
      id: 'budgets:done:d2',
      text: 'Fertig.',
      done: true,
      actions: [{ label: 'Rückgängig', variant: 'ghost', run: () => Promise.resolve() }],
    };
    const first = vi.fn();
    line(notice, false, first).unmount();
    const again = vi.fn();
    line(notice, false, again);
    await waitFor(() => expect(first).toHaveBeenCalledTimes(1));
    expect(again).not.toHaveBeenCalled();
  });
});
