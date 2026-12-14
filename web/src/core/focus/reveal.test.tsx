// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { Amount } from '@/ui/Amount';
import { SensitiveValue } from '@/ui/SensitiveValue';
import { AMOUNT_IN_TEXT, useAmountLabel, useAmountMask } from './maskAmounts';
import { RevealScope } from './reveal';

function Card({ label = 'Strom 87,40 €' }: { label?: string }) {
  const mask = useAmountMask();
  const aria = useAmountLabel();
  return (
    <div>
      <SensitiveValue>1.234,56 €</SensitiveValue>
      <p>
        Miete <Amount>800,00 €</Amount>
      </p>
      <p>{mask('Stadtwerke · 42,00 €')}</p>
      <button type="button" aria-label={aria(label)} title={aria(label)}>
        x
      </button>
    </div>
  );
}

const amounts = (el: HTMLElement) => {
  const attrs = [...el.querySelectorAll('[aria-label],[title]')].flatMap((n) => [
    n.getAttribute('aria-label') ?? '',
    n.getAttribute('title') ?? '',
  ]);
  return [el.textContent ?? '', ...attrs].filter((s) =>
    new RegExp(AMOUNT_IN_TEXT.source, 'i').test(s),
  );
};

describe('RevealScope and Amount ("Werte ausblenden")', () => {
  beforeEach(async () => {
    await db.table('_meta').clear();
  });

  it('off: every amount is shown', async () => {
    const { container } = render(
      <RevealScope>
        <Card />
      </RevealScope>,
    );
    expect(await screen.findByText('1.234,56 €')).toBeTruthy();
    expect(container.textContent).toContain('800,00 €');
    expect(container.textContent).toContain('42,00 €');
    expect(screen.getByRole('button', { name: 'Strom 87,40 €' })).toBeTruthy();
  });

  it('on: no amount in text, aria-label, title or sr-only; one tap reveals the scope, one hides it again', async () => {
    await setHideValues(true);
    const { container } = render(
      <RevealScope>
        <Card />
      </RevealScope>,
    );
    const mask = await screen.findByTestId('sensitive-value');
    expect(amounts(container)).toEqual([]);
    expect(container.textContent).not.toMatch(/\d/);
    // Text alternative: a screen reader hears "Ausgeblendet", never only dots.
    expect(screen.getAllByText('Ausgeblendet').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'Strom Ausgeblendet' })).toBeTruthy();

    await userEvent.click(mask);
    expect(container.textContent).toContain('1.234,56 €');
    expect(container.textContent).toContain('800,00 €');
    expect(container.textContent).toContain('42,00 €');
    expect(screen.getByRole('button', { name: 'Strom 87,40 €' })).toBeTruthy();
    // Only the tapped control offers the way back.
    expect(screen.getAllByTestId('sensitive-rehide')).toHaveLength(1);

    await userEvent.click(screen.getByTestId('sensitive-rehide'));
    expect(amounts(container)).toEqual([]);
  });

  it('a reveal stays in its scope and ends when the scope key changes', async () => {
    await setHideValues(true);
    const { rerender } = render(
      <>
        <div data-testid="a">
          <RevealScope resetKey="/finance">
            <Card />
          </RevealScope>
        </div>
        <div data-testid="b">
          <RevealScope>
            <Card />
          </RevealScope>
        </div>
      </>,
    );
    const [first] = await screen.findAllByTestId('sensitive-value');
    await userEvent.click(first!);
    expect(screen.getByTestId('a').textContent).toContain('800,00 €');
    expect(screen.getByTestId('b').textContent).not.toMatch(/\d/);

    rerender(
      <>
        <div data-testid="a">
          <RevealScope resetKey="/invoices">
            <Card />
          </RevealScope>
        </div>
        <div data-testid="b">
          <RevealScope>
            <Card />
          </RevealScope>
        </div>
      </>,
    );
    expect(screen.getByTestId('a').textContent).not.toMatch(/\d/);
  });

  it('when the control that revealed goes (another tab, a closed sheet), the scope hides again', async () => {
    await setHideValues(true);
    const { rerender, container } = render(
      <RevealScope>
        <Card />
      </RevealScope>,
    );
    await userEvent.click(await screen.findByTestId('sensitive-value'));
    expect(container.textContent).toContain('800,00 €');
    rerender(
      <RevealScope>
        <p>
          <Amount>800,00 €</Amount>
        </p>
      </RevealScope>,
    );
    expect(container.textContent).not.toMatch(/\d/);
  });

  it('outside a scope a placeholder reveals only itself', async () => {
    await setHideValues(true);
    const { container } = render(<Card />);
    await userEvent.click(await screen.findByTestId('sensitive-value'));
    expect(container.textContent).toContain('1.234,56 €');
    expect(container.textContent).not.toContain('800,00');
  });
});
