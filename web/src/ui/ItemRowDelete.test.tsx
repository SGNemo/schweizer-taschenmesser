// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ItemList, ItemRow, type RowMenuItem } from '@/ui';

/** Rows sit inside `main` like on a real page: the focus move after a delete looks at `main [data-row]`. */
function setup(rows: { title: string; props?: Partial<Parameters<typeof ItemRow>[0]> }[]) {
  render(
    <main>
      <ItemList label="Liste">
        {rows.map((r) => (
          <ItemRow key={r.title} title={r.title} onOpen={vi.fn()} {...r.props} />
        ))}
      </ItemList>
    </main>,
  );
  const main = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) });
  return { main };
}

const del = (onSelect = vi.fn(), extra: Partial<RowMenuItem> = {}): RowMenuItem => ({
  id: 'delete',
  label: 'Löschen',
  onSelect,
  ...extra,
});

describe('ItemRow: the Delete key on the focused row', () => {
  it('runs onDelete', async () => {
    const onDelete = vi.fn();
    const { main } = setup([{ title: 'A', props: { onDelete } }]);
    main('A').focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it('prefers onDelete over the menu entry', async () => {
    const onDelete = vi.fn();
    const onSelect = vi.fn();
    const { main } = setup([{ title: 'A', props: { onDelete, menu: [del(onSelect)] } }]);
    main('A').focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('falls back to the menu entry with the id delete (top level)', async () => {
    const onSelect = vi.fn();
    const { main } = setup([
      {
        title: 'A',
        props: { menu: [{ id: 'edit', label: 'Bearbeiten', onSelect: vi.fn() }, del(onSelect)] },
      },
    ]);
    main('A').focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it('finds the entry one level down („Mehr …“)', async () => {
    const onSelect = vi.fn();
    const { main } = setup([
      {
        title: 'A',
        props: {
          menu: [{ id: 'more', label: 'Mehr …', onSelect: vi.fn(), items: [del(onSelect)] }],
        },
      },
    ]);
    main('A').focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it('ignores a disabled delete entry', async () => {
    const onSelect = vi.fn();
    const { main } = setup([{ title: 'A', props: { menu: [del(onSelect, { disabled: true })] } }]);
    main('A').focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('with neither onDelete nor an entry it does nothing and leaves the key alone', () => {
    const { main } = setup([
      { title: 'A', props: { menu: [{ id: 'edit', label: 'Bearbeiten', onSelect: vi.fn() }] } },
    ]);
    main('A').focus();
    // fireEvent returns false when preventDefault was called.
    expect(fireEvent.keyDown(main('A'), { key: 'Delete' })).toBe(true);
  });

  it('prevents the default when it deletes', () => {
    const { main } = setup([{ title: 'A', props: { onDelete: vi.fn() } }]);
    expect(fireEvent.keyDown(main('A'), { key: 'Delete' })).toBe(false);
  });

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Shift', { shiftKey: true }],
    ['Alt', { altKey: true }],
    ['Meta', { metaKey: true }],
    ['a key repeat', { repeat: true }],
  ])('ignores Delete with %s', (_name, init) => {
    const onDelete = vi.fn();
    const { main } = setup([{ title: 'A', props: { onDelete } }]);
    expect(fireEvent.keyDown(main('A'), { key: 'Delete', ...init })).toBe(true);
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('ignores Delete typed into a field inside the row', async () => {
    const onDelete = vi.fn();
    setup([
      { title: 'A', props: { onDelete, end: <input aria-label="Menge" defaultValue="12" /> } },
    ]);
    const input = screen.getByRole('textbox', { name: 'Menge' });
    input.focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('ignores Delete from inside the below area', async () => {
    const onDelete = vi.fn();
    setup([{ title: 'A', props: { onDelete, below: <button type="button">Schritt</button> } }]);
    screen.getByRole('button', { name: 'Schritt' }).focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('moves the focus to the next row, and to the previous one from the last row', async () => {
    const user = userEvent.setup();
    const { main } = setup([
      { title: 'A', props: { onDelete: vi.fn() } },
      { title: 'B', props: { onDelete: vi.fn() } },
      { title: 'C', props: { onDelete: vi.fn() } },
    ]);
    main('A').focus();
    await user.keyboard('{Delete}');
    await waitFor(() => expect(main('B')).toHaveFocus());
    main('C').focus();
    await user.keyboard('{Delete}');
    await waitFor(() => expect(main('B')).toHaveFocus());
  });
});
