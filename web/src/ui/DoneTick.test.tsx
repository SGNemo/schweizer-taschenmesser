// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DoneTick } from './DoneTick';

function Live({ start = false, onChange }: { start?: boolean; onChange?: (on: boolean) => void }) {
  const [on, setOn] = useState(start);
  return (
    <DoneTick
      label="Milch"
      checked={on}
      onChange={(next) => {
        setOn(next);
        onChange?.(next);
      }}
    />
  );
}

describe('DoneTick', () => {
  it('is a checkbox named by its label, and the rest lands on the input', () => {
    render(
      <DoneTick label="Milch" checked={false} onChange={() => {}} data-row-tick data-item="i1" />,
    );
    const box = screen.getByRole('checkbox', { name: 'Milch' });
    expect(box).toHaveAttribute('data-row-tick');
    expect(box).toHaveAttribute('data-item', 'i1');
    expect(box).not.toBeChecked();
  });

  it('toggling calls onChange with the new value', () => {
    const seen = vi.fn();
    render(<Live onChange={seen} />);
    const box = screen.getByRole('checkbox', { name: 'Milch' });
    fireEvent.click(box);
    expect(seen).toHaveBeenLastCalledWith(true);
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(seen).toHaveBeenLastCalledWith(false);
  });

  it('pops only when ticked on, never on mount or when unticked', () => {
    vi.useFakeTimers();
    const { container } = render(<Live start />);
    const slot = () => container.querySelector('[data-pop]');
    expect(slot()).toBeNull();
    const box = screen.getByRole('checkbox', { name: 'Milch' });
    fireEvent.click(box);
    expect(box).not.toBeChecked();
    expect(slot()).toBeNull();
    fireEvent.click(box);
    expect(slot()).not.toBeNull();
    // Cleared by the animation's end or, without one (motion off), by the fallback.
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(slot()).toBeNull();
    vi.useRealTimers();
  });

  it('with a visible label, clicking the text ticks', () => {
    const seen = vi.fn();
    render(<DoneTick label="Schritt eins" labelVisible checked={false} onChange={seen} />);
    fireEvent.click(screen.getByText('Schritt eins'));
    expect(seen).toHaveBeenCalledWith(true, expect.anything());
    expect(screen.getByRole('checkbox', { name: 'Schritt eins' })).toBeInTheDocument();
  });

  it('a visible label may be markup (masked amounts in an overview card) and still names the box', () => {
    render(
      <DoneTick
        labelVisible
        label={
          <>
            Miete{' '}
            <span>
              <span aria-hidden="true">••••</span>
              <span className="sr-only">Ausgeblendet</span>
            </span>{' '}
            zahlen
          </>
        }
        checked={false}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole('checkbox', { name: 'Miete Ausgeblendet zahlen' })).toBeInTheDocument();
  });

  it('disabled: the input is disabled', () => {
    render(<DoneTick label="Termin" checked disabled onChange={() => {}} />);
    const box = screen.getByRole('checkbox', { name: 'Termin' });
    expect(box).toBeDisabled();
    expect(box).toBeChecked();
  });
});
