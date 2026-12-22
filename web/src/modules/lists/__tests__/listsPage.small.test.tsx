// @vitest-environment jsdom
/**
 * QA 8 F3 and X5 on the lists page: a long list name is cut in its tab with „…“ while the page title keeps it whole
 * and the name field has a `maxLength`; after ticking, „In Vorräte übernehmen“ stands beside „Gekauftes entfernen“.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { LIST_NAME_MAX, TAB_NAME_MAX, tabLabel } from '../logic';
import { itemRepo, listRepo } from '../repo';
import ListsPage from '../routes/ListsPage';
import { useUiStore } from '@/stores/ui';
import { tLists } from '@/strings.lists';

const LONG =
  'Alles was ich vor dem langen Sommerurlaub mit der ganzen Familie noch besorgen muss'.repeat(2);

const moduleRow = (id: string) => ({
  id,
  enabled: true,
  dataPolicy: null,
  createdAt: 1,
  updatedAt: 1,
  deviceId: 't',
  deletedAt: null,
  _f: {},
});

beforeEach(async () => {
  for (const t of ['lists_list', 'lists_item', '_modules']) await db.table(t).clear();
});
afterEach(cleanup);

const draw = (url = '/lists') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ListsPage />
    </MemoryRouter>,
  );

describe('tabLabel', () => {
  it('keeps a short name and cuts a long one with „…“ at the limit', () => {
    expect(tabLabel('Einkauf')).toBe('Einkauf');
    const cut = tabLabel(LONG);
    expect([...cut]).toHaveLength(TAB_NAME_MAX);
    expect(cut.endsWith('…')).toBe(true);
    expect(tabLabel('x'.repeat(TAB_NAME_MAX))).toBe('x'.repeat(TAB_NAME_MAX));
  });
});

describe('long list name (F3)', () => {
  it('cuts the tab, names it whole for assistive tech and keeps the page title free', async () => {
    await listRepo.create({ name: LONG, kind: 'shopping', order: 0 }, { id: 'long' });
    await itemRepo.create({ listId: 'long', name: 'Milch', done: false, order: 0 });
    draw('/lists?list=long');
    const tab = await screen.findByRole('button', { name: LONG });
    expect(tab).toHaveTextContent(tabLabel(LONG));
    expect(tab.textContent).not.toBe(LONG);
    // The list itself is still labelled with the whole name (the head's figure shows it too, in the frame).
    expect(await screen.findByRole('list', { name: LONG })).toBeInTheDocument();
  });

  it('the new-list field stops at the limit', async () => {
    await listRepo.create({ name: 'Einkauf', kind: 'shopping', order: 0 }, { id: 'a' });
    draw('/lists');
    // The page's action adds to the open list; a new list lies in the "⋯" menu.
    expect(await screen.findByRole('button', { name: 'Artikel eintragen' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Neue Liste' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Name der Liste')).toHaveAttribute(
      'maxLength',
      String(LIST_NAME_MAX),
    );
  });
});

describe('after shopping (X5)', () => {
  const shop = async (pantry: boolean) => {
    if (pantry) await db.table('_modules').put(moduleRow('pantry'));
    await db.table('_modules').put(moduleRow('lists'));
    await listRepo.create({ name: 'Einkauf', kind: 'shopping', order: 0 }, { id: 's' });
    await itemRepo.create({ listId: 's', name: 'Milch', done: true, order: 0 }, { id: 'm' });
  };

  it('with the pantry on, „In Vorräte übernehmen“ stands beside „Gekauftes entfernen“', async () => {
    await shop(true);
    draw('/lists?list=s');
    const take = await screen.findByTestId('lists-to-pantry');
    expect(take).toHaveTextContent('In Vorräte übernehmen (1)');
    expect(screen.getByRole('button', { name: 'Gekauftes entfernen (1)' })).toBeVisible();
    expect(take.parentElement).toBe(
      screen.getByRole('button', { name: 'Gekauftes entfernen (1)' }).parentElement,
    );
    // The pantry acknowledges what it stored; only then the entry leaves the list.
    const off = bus.on('pantry.restock', (req) => req.ack());
    try {
      await userEvent.click(take);
      await waitFor(async () => expect(await itemRepo.active().count()).toBe(0));
    } finally {
      off();
    }
  });

  it('a second tap while it runs hands nothing over twice', async () => {
    await shop(true);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const seen: string[] = [];
    const off = bus.on('pantry.restock', async (req) => {
      seen.push(req.name);
      await gate;
      req.ack();
    });
    try {
      draw('/lists?list=s');
      const take = await screen.findByTestId('lists-to-pantry');
      act(() => {
        take.click();
        take.click();
      });
      await waitFor(() => expect(seen).toEqual(['Milch']));
      expect(take).toBeDisabled();
      await act(async () => release());
      await waitFor(async () => expect(await itemRepo.active().count()).toBe(0));
      expect(seen).toEqual(['Milch']);
    } finally {
      off();
    }
  });

  it('keeps the bought entries when the pantry does not acknowledge them', async () => {
    await shop(true);
    draw('/lists?list=s');
    await userEvent.click(await screen.findByTestId('lists-to-pantry'));
    await waitFor(() =>
      expect(useUiStore.getState().toasts.at(-1)?.message).toBe(tLists.toPantryKept(0, 1)),
    );
    expect(await itemRepo.active().count()).toBe(1);
  });

  it('without the pantry only the removing button shows', async () => {
    await shop(false);
    draw('/lists?list=s');
    await screen.findByRole('button', { name: 'Gekauftes entfernen (1)' });
    expect(screen.queryByTestId('lists-to-pantry')).toBeNull();
  });
});

describe('sharing and duplicates', () => {
  const lastToast = () => useUiStore.getState().toasts.at(-1)?.message;
  const open = async () => {
    await listRepo.create({ name: 'Einkauf', kind: 'shopping', order: 0 }, { id: 's' });
    await itemRepo.create({ listId: 's', name: 'Milch', quantity: '2', done: false, order: 0 });
    draw('/lists?list=s');
    await screen.findByText('Milch');
  };
  const share = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Als Text teilen' }));
  };
  afterEach(() => vi.unstubAllGlobals());

  it('copies the list when the share sheet fails, and does nothing when it is closed', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const shareFn = vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    vi.stubGlobal('navigator', { ...navigator, share: shareFn, clipboard: { writeText } });
    await open();
    await share();
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Milch')));
    expect(lastToast()).toBe(tLists.shareCopied);

    writeText.mockClear();
    shareFn.mockRejectedValue(new DOMException('closed', 'AbortError'));
    await share();
    await waitFor(() => expect(shareFn).toHaveBeenCalledTimes(2));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('says so when neither the share sheet nor the clipboard works', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      share: undefined,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    await open();
    await share();
    await waitFor(() => expect(lastToast()).toBe(tLists.shareFailed));
  });

  it('typing an open entry again adds the amount and says so', async () => {
    await open();
    const field = screen.getByRole('textbox', { name: 'Eintrag hinzufügen' });
    await userEvent.type(field, '3 milch{Enter}');
    await waitFor(() => expect(lastToast()).toBe(tLists.mergedOnList('Milch', '5')));
    expect((await itemRepo.active().toArray()).map((i) => i.quantity)).toEqual(['5']);
    await userEvent.type(field, 'Milch{Enter}');
    await waitFor(() => expect(lastToast()).toBe(tLists.alreadyOnList('Milch')));
  });
});

describe('adding quickly', () => {
  it('keeps what is typed while the entry before is still being stored', async () => {
    await listRepo.create({ name: 'Einkauf', kind: 'shopping', order: 0 }, { id: 'a' });
    draw('/lists?list=a');
    const field = within(await screen.findByTestId('lists-add')).getAllByRole('textbox')[0]!;
    fireEvent.change(field, { target: { value: 'Milch' } });
    fireEvent.submit(field.closest('form')!);
    // the next words come before the write is through
    fireEvent.change(field, { target: { value: 'Brot' } });
    expect(await screen.findByText('Milch')).toBeInTheDocument();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(field).toHaveValue('Brot');
  });
});
