// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DateChips } from './DateChips';
import { ItemList, ItemRow } from './Patterns';

const items = (a = vi.fn(), b = vi.fn()) => [
  { id: 'a', label: 'Morgen', onSelect: a, group: 'Später' },
  { id: 'b', label: 'Löschen', onSelect: b, danger: true },
];

describe('ItemRow menu', () => {
  it('opens from the "⋯" button, picks an entry with a click and closes', async () => {
    const user = userEvent.setup();
    const a = vi.fn();
    render(
      <ItemList>
        <ItemRow title="Zahnarzt" onOpen={() => undefined} menu={items(a)} />
      </ItemList>,
    );
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    expect(screen.getByRole('menu')).toBeVisible();
    await user.click(screen.getByRole('menuitem', { name: 'Morgen' }));
    expect(a).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens on right-click / long press (contextmenu) and focuses the first entry', () => {
    render(
      <ItemList>
        <ItemRow title="Zahnarzt" onOpen={() => undefined} menu={items()} />
      </ItemList>,
    );
    fireEvent.contextMenu(screen.getByRole('listitem'));
    expect(screen.getByRole('menu')).toBeVisible();
    expect(screen.getByRole('menuitem', { name: 'Morgen' })).toHaveFocus();
  });

  it('moves with the arrow keys and closes with Escape, returning focus to the button', async () => {
    const user = userEvent.setup();
    render(
      <ItemList>
        <ItemRow title="Zahnarzt" onOpen={() => undefined} menu={items()} />
      </ItemList>,
    );
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Löschen' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Morgen' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Weitere Aktionen' })).toHaveFocus();
  });

  it('a row without a menu keeps the browser context menu and shows no "⋯"', () => {
    render(
      <ItemList>
        <ItemRow title="A" onOpen={() => undefined} />
      </ItemList>,
    );
    expect(screen.queryByRole('button', { name: 'Weitere Aktionen' })).toBeNull();
    expect(fireEvent.contextMenu(screen.getByRole('listitem'))).toBe(true);
  });
});

describe('DateChips', () => {
  it('offers today, tomorrow and next week from the given day and marks the current value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateChips value="2026-09-30" from="2026-09-29" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Morgen' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Nächste Woche' }));
    expect(onChange).toHaveBeenCalledWith('2026-10-05');
  });
});

describe('RowMenu second level (QA 7 P14)', () => {
  const nested = (pick = vi.fn()) => [
    { id: 'move', label: 'Verschieben …', onSelect: vi.fn() },
    {
      id: 'more',
      label: 'Mehr …',
      onSelect: vi.fn(),
      items: [
        { id: 'why', label: 'Warum hier?', onSelect: pick },
        { id: 'open', label: 'Öffnen', onSelect: vi.fn() },
      ],
    },
  ];

  it('„Mehr …“ opens the second level in place, led by „Zurück“; a pick there acts and closes', async () => {
    const user = userEvent.setup();
    const pick = vi.fn();
    render(
      <ItemList>
        <ItemRow title="Steuer" onOpen={() => undefined} menu={nested(pick)} />
      </ItemList>,
    );
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await user.click(screen.getByRole('menuitem', { name: 'Mehr …' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'Zurück',
      'Warum hier?',
      'Öffnen',
    ]);
    expect(screen.getByRole('menuitem', { name: 'Zurück' })).toHaveFocus();
    await user.click(screen.getByRole('menuitem', { name: 'Zurück' }));
    expect(screen.getByRole('menuitem', { name: 'Mehr …' })).toHaveFocus();
    await user.click(screen.getByRole('menuitem', { name: 'Mehr …' }));
    await user.click(screen.getByRole('menuitem', { name: 'Warum hier?' }));
    expect(pick).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    // Opened again, it starts on the first level.
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    expect(screen.getByRole('menuitem', { name: 'Mehr …' })).toBeInTheDocument();
  });

  it('→ on „Mehr …“ opens it with the focus on the first entry, ← goes back', async () => {
    const user = userEvent.setup();
    render(
      <ItemList>
        <ItemRow title="Steuer" onOpen={() => undefined} menu={nested()} />
      </ItemList>,
    );
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Mehr …' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('menuitem', { name: 'Zurück' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Warum hier?' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('menuitem', { name: 'Mehr …' })).toHaveFocus();
    expect(screen.queryByRole('menuitem', { name: 'Zurück' })).toBeNull();
  });
});

describe('RowMenu second level: Escape', () => {
  it('Esc on the second level goes back one level; a second Esc closes', async () => {
    const user = userEvent.setup();
    render(
      <ItemList>
        <ItemRow
          title="Steuer"
          onOpen={() => undefined}
          menu={[
            {
              id: 'more',
              label: 'Mehr …',
              onSelect: vi.fn(),
              items: [{ id: 'open', label: 'Öffnen', onSelect: vi.fn() }],
            },
          ]}
        />
      </ItemList>,
    );
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    expect(screen.getByRole('menuitem', { name: 'Mehr …' })).toHaveAttribute(
      'aria-haspopup',
      'menu',
    );
    await user.click(screen.getByRole('menuitem', { name: 'Mehr …' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('menuitem', { name: 'Mehr …' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
