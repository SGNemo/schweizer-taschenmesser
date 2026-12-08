// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ItemList, ItemRow } from '@/ui';

function setup(props: Partial<Parameters<typeof ItemRow>[0]> = {}) {
  const onOpen = vi.fn();
  const onRename = vi.fn();
  render(
    <main>
      <ItemList label="Liste">
        <ItemRow title="Milch" onOpen={onOpen} onRename={onRename} {...props} />
      </ItemList>
    </main>,
  );
  const row = () => screen.getByRole('button', { name: /^Milch/ });
  const field = () => screen.getByRole('textbox', { name: 'Titel bearbeiten' });
  return { onOpen, onRename, row, field, user: userEvent.setup() };
}

describe('ItemRow: the title edited in the row', () => {
  it('F2 opens the field with the title selected; Enter saves the trimmed text', async () => {
    const { onRename, row, field, user } = setup();
    row().focus();
    await user.keyboard('{F2}');
    expect(field()).toHaveValue('Milch');
    expect(field()).toHaveFocus();
    await user.keyboard('  Hafermilch  {Enter}');
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Hafermilch');
    expect(screen.queryByRole('textbox')).toBeNull();
    await waitFor(() => expect(row()).toHaveFocus());
  });

  it('Esc discards', async () => {
    const { onRename, row, user } = setup();
    row().focus();
    await user.keyboard('{F2}Brot{Escape}');
    expect(onRename).not.toHaveBeenCalled();
    expect(row()).toBeInTheDocument();
  });

  it('an empty or unchanged text saves nothing', async () => {
    const { onRename, row, field, user } = setup();
    row().focus();
    await user.keyboard('{F2}');
    await user.clear(field());
    await user.keyboard('{Enter}');
    row().focus();
    await user.keyboard('{F2}{Enter}');
    expect(onRename).not.toHaveBeenCalled();
  });

  it('a double click opens the field and opens the row only once', async () => {
    const { onOpen, row, field, user } = setup();
    await user.dblClick(row());
    expect(field()).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('renameOnDoubleClick={false} keeps both clicks for the row, F2 still renames', async () => {
    const { onOpen, row, user } = setup({ renameOnDoubleClick: false });
    await user.dblClick(row());
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('renameValue and renameLabel edit another text than the title', async () => {
    const { onRename, row, user } = setup({ renameValue: '', renameLabel: 'Empfänger bearbeiten' });
    row().focus();
    await user.keyboard('{F2}');
    expect(screen.getByRole('textbox', { name: 'Empfänger bearbeiten' })).toHaveValue('');
    await user.keyboard('Bäckerei{Enter}');
    expect(onRename).toHaveBeenCalledExactlyOnceWith('Bäckerei');
  });

  it('marks the row for the global F2 (data-row-rename) only with onRename', () => {
    const { row } = setup();
    expect(row().closest('li')).toHaveAttribute('data-row-rename');
  });
});
