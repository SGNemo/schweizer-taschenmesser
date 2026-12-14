// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ServiceTile, ServiceTiles, ToggleChips } from './ServiceTiles';

function OneTile() {
  const [open, setOpen] = useState(false);
  return (
    <ServiceTiles label="Dienste">
      <ServiceTile
        testId="tile"
        title="Kalender-Abo"
        state="Verbunden"
        tone="ok"
        line="Termine aus einer Adresse"
        open={open}
        onToggle={() => setOpen(!open)}
        buttonLabel={open ? 'Einklappen' : 'Verwalten'}
      >
        <label>
          Adresse <input />
        </label>
      </ServiceTile>
    </ServiceTiles>
  );
}

describe('ServiceTile', () => {
  it('shows name, state word and one button; the button opens the form', async () => {
    const user = userEvent.setup();
    render(<OneTile />);
    const tile = screen.getByTestId('tile');
    expect(screen.getByRole('list', { name: 'Dienste' })).toContainElement(tile);
    expect(within(tile).getByText('Verbunden')).toBeInTheDocument();
    expect(within(tile).getAllByRole('button')).toHaveLength(1);
    expect(within(tile).queryByLabelText('Adresse')).toBeNull();

    const button = within(tile).getByRole('button', { name: 'Verwalten' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // The button is described by the tile's name: "Verwalten" alone would not say which service.
    expect(button).toHaveAccessibleDescription('Kalender-Abo');
    await user.click(button);
    expect(within(tile).getByLabelText('Adresse')).toBeInTheDocument();
    expect(within(tile).getByRole('button', { name: 'Einklappen' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(tile).toHaveAttribute('data-open');
  });
});

describe('ToggleChips', () => {
  it('is a named group of toggle buttons; a click reports the new state', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <ToggleChips
        label="Module"
        items={[
          { id: 'finance', label: 'Finanzen', on: true, anchor: 'ai-write--module-finance' },
          { id: 'todos', label: 'Aufgaben', on: false },
        ]}
        onToggle={onToggle}
      />,
    );
    const group = screen.getByRole('group', { name: 'Module' });
    const finance = within(group).getByRole('button', { name: 'Finanzen' });
    expect(finance).toHaveAttribute('aria-pressed', 'true');
    expect(finance).toHaveAttribute('id', 'ai-write--module-finance');
    expect(within(group).getByRole('button', { name: 'Aufgaben' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(finance);
    expect(onToggle).toHaveBeenCalledWith('finance', false);
    await user.click(within(group).getByRole('button', { name: 'Aufgaben' }));
    expect(onToggle).toHaveBeenLastCalledWith('todos', true);
  });
});
