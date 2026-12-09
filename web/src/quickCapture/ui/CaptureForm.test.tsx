// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { disableModule, enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { patchFocusSettings } from '@/core/settings/focus';
import { setNow } from '@/core/time/now';
import { t } from '@/strings';
import { Dialog } from '@/ui';
import type { SavedCapture } from '../targets';
import { CaptureForm } from './CaptureForm';

// The form tests render a lot of UI; on a loaded CI runner the default 5 s is too tight.
vi.setConfig({ testTimeout: 20_000 });

// Wednesday, 2026-09-30, 10:00. Todos, calendar and finance are on by default.
beforeEach(async () => {
  setNow(() => new Date(2026, 8, 30, 10, 0).getTime());
  localStorage.clear();
  await clearAll();
});
afterEach(() => setNow());

const box = () => screen.findByRole('textbox', { name: t.quickCapture.inputLabel });
/** The target of each row, as the row says it (text, no select in the first view). */
const rowTypes = () =>
  screen.getAllByTestId('capture-row-target').map((b) => b.getAttribute('data-type'));
/** A tap on a row's target text opens its choice. */
async function pickTarget(user: ReturnType<typeof userEvent.setup>, row: number, type: string) {
  await user.click(screen.getAllByTestId('capture-row-target')[row]!);
  await user.selectOptions(await screen.findByTestId('capture-row-type'), type);
}
const chips = () => screen.getByTestId('capture-chips');

describe('CaptureForm', () => {
  it('shows a live preview and saves an appointment with Enter', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'morgen 15 Uhr Zahnarzt');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: Kalender'));
    expect(chips()).toHaveTextContent('Morgen, 1. Okt');
    expect(chips()).toHaveTextContent('15:00 Uhr');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [event] = await db.table('calendar_event').toArray();
    expect(event).toMatchObject({ title: 'Zahnarzt', startDate: '2026-10-01', startTime: '15:00' });
  });

  it('lets ArrowDown switch the type before saving', async () => {
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    await user.type(await box(), 'Blumen gießen');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: ToDos'));
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: Kalender'));
    await user.keyboard('{Enter}');
    await waitFor(async () => expect(await db.table('calendar_event').count()).toBe(1));
    expect(await db.table('todos_task').count()).toBe(0);
  });

  it('asks instead of guessing on a low-confidence input when "Ohne Rückfrage" is off, and does not save', async () => {
    await patchFocusSettings({ captureNoQuestion: false });
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Zahnarzt morgen 15 Uhr 80 €');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(t.quickCapture.chooseType);
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(screen.getByRole('radio', { name: t.quickCapture.type.event }));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('books finance with one tap on the main button, which says „Buchen“ (QA round 8 N2)', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), '$ 12,50 Mittagessen');
    // Nothing is booked while typing; the main button names the booking, no second box follows.
    const book = await screen.findByRole('button', { name: t.quickCapture.book });
    expect(screen.queryByRole('button', { name: t.quickCapture.save })).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
    expect(await db.table('finance_transaction').count()).toBe(0);
    await user.click(book);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [tx] = await db.table('finance_transaction').toArray();
    expect(tx).toMatchObject({ amountMinor: 1250, kind: 'expense', payee: 'Mittagessen' });
  });

  it('asks to book only a complete entry: "$ " alone is incomplete (X33)', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), '$ {Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(t.quickCapture.errors.invalid);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shows a foreign amount and sends it to the full form instead of the euro account (X21)', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Ausgabe 12 USD Kaffee');
    await waitFor(() => expect(chips()).toHaveTextContent(t.quickCapture.chip.currency('USD')));
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t.quickCapture.errors.currency('USD'),
    );
    expect(await db.table('finance_transaction').count()).toBe(0);
  });

  it('closes with Escape', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<CaptureForm onSaved={() => undefined} onCancel={onCancel} />);
    await user.type(await box(), 'x{Escape}');
    expect(onCancel).toHaveBeenCalled();
  });

  it('Tab switches the type in the capture window', async () => {
    const user = userEvent.setup();
    render(<CaptureForm tabSwitchesType onSaved={() => undefined} />);
    await user.type(await box(), 'Blumen gießen');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: ToDos'));
    await user.tab();
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: Kalender'));
    expect(await box()).toHaveFocus();
  });

  it('flags assumptions instead of hiding them', async () => {
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    await user.type(await box(), '15 Uhr Zahnarzt');
    await waitFor(() => expect(chips()).toHaveTextContent(t.quickCapture.chip.assumedDate));
  });

  it('a date that does not exist is shown and blocks saving instead of a silent today (X20)', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Zahnarzt 31.11. 10 Uhr');
    await waitFor(() => expect(chips()).toHaveTextContent(t.quickCapture.chip.invalidDate));
    expect(chips()).not.toHaveTextContent(t.quickCapture.chip.assumedDate);
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(t.quickCapture.errors.invalid);
    expect(onSaved).not.toHaveBeenCalled();
    expect(await db.table('calendar_event').count()).toBe(0);
  });

  it('without the question: unclear text is saved as typed in the ToDo inbox', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Zahnarzt morgen 15 Uhr 80 €');
    expect(await screen.findByTestId('capture-inbox-hint')).toHaveTextContent('Landet in „ToDos“');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [task] = await db.table('todos_task').toArray();
    expect(task).toMatchObject({ title: 'Zahnarzt morgen 15 Uhr 80 €', listId: 'inbox' });
    expect(await db.table('calendar_event').count()).toBe(0);
    expect(await db.table('finance_transaction').count()).toBe(0);
  });

  it('Ctrl+Enter opens the full form pre-filled instead of saving', async () => {
    const user = userEvent.setup();
    const onOpenFull = vi.fn();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} onOpenFull={onOpenFull} />);
    await user.type(await box(), 'Blumen gießen');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: ToDos'));
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onOpenFull).toHaveBeenCalledWith('/todos?new=1&title=Blumen%20gie%C3%9Fen');
    expect(onSaved).not.toHaveBeenCalled();
    expect(await db.table('todos_task').count()).toBe(0);
  });

  it('Ctrl+Enter just saves where no full form can be pre-filled', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} onOpenFull={() => undefined} />);
    await user.type(await box(), 'morgen 15 Uhr Zahnarzt');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: Kalender'));
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('one line is read exactly as before: no preview rows, same chips', async () => {
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    await user.type(await box(), 'Statistik Vorlesung Mo und Mi 10 bis 12 Uhr');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: Kalender'));
    expect(screen.queryByTestId('capture-rows')).toBeNull();
  });

  it('two lines: two rows with their own target, one click saves both, undo takes both back', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Milch kaufen{Shift>}{Enter}{/Shift}morgen 15 Uhr Zahnarzt');
    const rows = await screen.findAllByTestId('capture-row');
    expect(rows).toHaveLength(2);
    expect(rowTypes()).toEqual(['todo', 'event']);
    // The first view has no select: the target is text („Termin · …“), a tap opens the choice.
    expect(screen.queryByTestId('capture-row-type')).toBeNull();
    expect(rows[1]).toHaveTextContent(t.quickCapture.type.event);
    expect(rows[1]).toHaveTextContent('Morgen, 1. Okt');
    expect(rows[1]).toHaveTextContent('15:00 Uhr');
    // The type chips stay, nothing picked: each line keeps what was read until a type is picked for all (N1).
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0);
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const saved = onSaved.mock.calls[0]![0] as SavedCapture;
    expect(saved.count).toBe(2);
    expect(await db.table('todos_task').count()).toBe(1);
    const [event] = await db.table('calendar_event').toArray();
    expect(event).toMatchObject({ title: 'Zahnarzt', startDate: '2026-10-01', startTime: '15:00' });
    await saved.undo();
    expect((await db.table('todos_task').toArray())[0]?.deletedAt).toBeTruthy();
    expect((await db.table('calendar_event').toArray())[0]?.deletedAt).toBeTruthy();
  });

  it('a row target changes through its menu', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Milch kaufen, Oma anrufen');
    await screen.findAllByTestId('capture-row-target');
    await pickTarget(user, 1, 'reminder');
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    // The batch writes one entry after the other: the ToDo is there before the reminder is.
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await db.table('todos_task').count()).toBe(1);
    const [reminder] = await db.table('calendar_event').toArray();
    expect(reminder).toMatchObject({ title: 'Oma anrufen', kind: 'reminder' });
  });

  it('W25: once a timed line is in the batch and none says „erinnere mich“, the hint names it once', async () => {
    render(<CaptureForm onSaved={() => undefined} />);
    const hint = () => screen.getByTestId('capture-line-hint');
    fireEvent.change(await box(), { target: { value: 'Milch kaufen\nAuto waschen' } });
    await waitFor(() => expect(rowTypes()).toEqual(['todo', 'todo']));
    expect(hint()).toHaveTextContent(t.quickCapture.multi.calmHint);
    expect(hint()).not.toHaveTextContent('erinnere mich');
    // A ToDo with a deadline hour is no Termin: no hint.
    fireEvent.change(await box(), {
      target: { value: 'Steuer abgeben bis Fr 18:00\nMilch kaufen' },
    });
    await waitFor(() => expect(rowTypes()).toEqual(['todo', 'todo']));
    expect(hint()).not.toHaveTextContent('erinnere mich');
    fireEvent.change(await box(), {
      target: { value: 'So 19 Uhr kurz schauen wie es mir geht\nMilch kaufen' },
    });
    await waitFor(() => expect(rowTypes()).toEqual(['event', 'todo']));
    expect(hint()).toHaveTextContent(t.quickCapture.multi.calmHint);
    expect(hint()).toHaveTextContent(t.quickCapture.multi.reminderHint);
    // A line that already says it: the hint is the calm one again.
    fireEvent.change(await box(), {
      target: { value: 'So 19 Uhr kurz schauen\nerinnere mich Mo 8 Uhr Arzt anrufen' },
    });
    await waitFor(() => expect(rowTypes()).toEqual(['event', 'reminder']));
    expect(hint()).not.toHaveTextContent('erinnere mich');
  });

  it('W06: a row with day and time switches from „Termin“ to „Erinnerung“ in the preview, the kinds line follows, it fires once', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    fireEvent.change(await box(), {
      target: { value: 'Mo 7:30 krankmelden falls nötig\nFr 20 Uhr Kino mit Anna\nMilch kaufen' },
    });
    await waitFor(() => expect(rowTypes()).toEqual(['event', 'event', 'todo']));
    expect(screen.getByTestId('capture-kinds')).toHaveTextContent('Termin 2 · ToDo 1');
    await pickTarget(user, 0, 'reminder');
    await waitFor(() => expect(rowTypes()).toEqual(['reminder', 'event', 'todo']));
    expect(screen.getByTestId('capture-kinds')).toHaveTextContent(
      'Erinnerung 1 · Termin 1 · ToDo 1',
    );
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(3) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const events = await db.table('calendar_event').toArray();
    expect(events.find((e) => /krankmelden/i.test(e.title))).toMatchObject({
      kind: 'reminder',
      once: true,
      startDate: '2026-10-05',
      startTime: '07:30',
    });
    // The counter line stays an appointment with the calendar's own rule.
    expect(events.find((e) => /Kino/.test(e.title))).not.toHaveProperty('once');
  });

  it('unclear rows land in the inbox as typed; a batch never books (one tap, a `$` line becomes a ToDo)', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(
      await box(),
      'Zahnarzt morgen 15 Uhr 80 €{Shift>}{Enter}{/Shift}$ 12,50 Mittagessen',
    );
    const rows = await screen.findAllByTestId('capture-row');
    expect(rows[0]).toHaveTextContent(t.quickCapture.multi.inbox);
    // The money line offers to be booked on its own; the batch target list has no booking.
    expect(screen.getByTestId('capture-row-book')).toHaveTextContent(
      t.quickCapture.multi.bookExpense,
    );
    await user.click(screen.getAllByTestId('capture-row-target')[1]!);
    const select = await screen.findByTestId('capture-row-type');
    expect(Array.from((select as HTMLSelectElement).options).map((o) => o.value)).not.toContain(
      'finance',
    );
    await user.click(await box());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const tasks = await db.table('todos_task').toArray();
    const titles = tasks.map((x) => String(x.title).replace(/\s/g, ' ')).sort();
    expect(titles).toEqual(['Mittagessen · 12,50 €', 'Zahnarzt morgen 15 Uhr 80 €']);
    expect(await db.table('finance_transaction').count()).toBe(0);
  });

  it('„Als Ausgabe buchen“ opens the single sheet with the line; booked, it leaves the batch', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(
      await box(),
      'Müll runterbringen{Shift>}{Enter}{/Shift}Mittagessen 12,50 € ausgegeben',
    );
    await user.click(await screen.findByTestId('capture-row-book'));
    const sheet = await screen.findByRole('dialog', { name: t.quickCapture.multi.bookExpense });
    const inner = (await screen.findAllByRole('textbox', { name: t.quickCapture.inputLabel })).at(
      -1,
    )! as HTMLTextAreaElement;
    expect(inner.value).toBe('Mittagessen 12,50 € ausgegeben');
    // The single sheet's main button says „Buchen“: one tap books (N2).
    await user.click(await within(sheet).findByRole('button', { name: t.quickCapture.book }));
    await waitFor(async () => expect(await db.table('finance_transaction').count()).toBe(1));
    const outer = (await screen.findAllByRole('textbox', { name: t.quickCapture.inputLabel }))[0]!;
    await waitFor(() => expect((outer as HTMLTextAreaElement).value).toBe('Müll runterbringen'));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('shared text (`oneEntry`) is one entry, never split', async () => {
    render(
      <CaptureForm
        oneEntry
        initialText={'Hallo, kannst du das prüfen\nund mir sagen'}
        onSaved={() => undefined}
      />,
    );
    await box();
    expect(screen.queryByTestId('capture-rows')).toBeNull();
    expect(screen.getByTestId('capture-chips')).toBeInTheDocument();
  });

  it('with "Ohne Rückfrage" off, an unclear row must be chosen first', async () => {
    await patchFocusSettings({ captureNoQuestion: false });
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Milch kaufen{Shift>}{Enter}{/Shift}Zahnarzt morgen 15 Uhr 80 €');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(t.quickCapture.chooseType);
    expect(onSaved).not.toHaveBeenCalled();
    await pickTarget(user, 1, 'event');
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await db.table('calendar_event').count()).toBe(1);
  });

  it('shared text with several lines becomes several entries without the shared note on each', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(
      <CaptureForm
        initialText={'Milch kaufen\nOma anrufen'}
        extra={{ note: 'Milch kaufen\nOma anrufen' }}
        onSaved={onSaved}
      />,
    );
    expect(await screen.findAllByTestId('capture-row')).toHaveLength(2);
    // Shared text is there from the first render, the module states are not (one IndexedDB read): until they
    // are, the button is disabled and a click does nothing, however long the test waits afterwards.
    const saveAll = screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) });
    await waitFor(() => expect(saveAll).toBeEnabled());
    await user.click(saveAll);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const tasks = await db.table('todos_task').toArray();
    expect(tasks.map((x) => x.title).sort()).toEqual(['Milch kaufen', 'Oma anrufen']);
    expect(tasks.every((x) => !x.notes)).toBe(true);
  });

  describe('C04: typed text survives the app being killed in the background', () => {
    it('restores the text in a fresh form when the old one never closed', async () => {
      const user = userEvent.setup();
      render(<CaptureForm keepDraft onSaved={() => undefined} />);
      await user.type(await box(), 'Bremsen prüfen morgen');
      // A killed app never unmounts: the next start renders a new form next to nothing.
      render(<CaptureForm keepDraft onSaved={() => undefined} />);
      const boxes = await screen.findAllByRole('textbox', { name: t.quickCapture.inputLabel });
      expect(boxes.at(-1)).toHaveValue('Bremsen prüfen morgen');
    });

    it('forgets the text once the sheet was closed or the entry saved', async () => {
      const user = userEvent.setup();
      const first = render(<CaptureForm keepDraft onSaved={() => undefined} />);
      await user.type(await box(), 'Weg damit');
      first.unmount();
      const second = render(<CaptureForm keepDraft onSaved={() => undefined} />);
      expect(await box()).toHaveValue('');
      await user.type(await box(), 'Ölwechsel');
      await user.keyboard('{Enter}');
      await waitFor(async () => expect(await db.table('todos_task').count()).toBe(1));
      second.unmount();
      render(<CaptureForm keepDraft onSaved={() => undefined} />);
      expect(await box()).toHaveValue('');
    });

    it('drops a draft older than 30 minutes', async () => {
      const user = userEvent.setup();
      render(<CaptureForm keepDraft onSaved={() => undefined} />);
      await user.type(await box(), 'Alt');
      setNow(() => new Date(2026, 8, 30, 10, 31).getTime());
      render(<CaptureForm keepDraft onSaved={() => undefined} />);
      const boxes = await screen.findAllByRole('textbox', { name: t.quickCapture.inputLabel });
      expect(boxes.at(-1)).toHaveValue('');
    });

    it('is off for the other capture places (share page, desktop window)', async () => {
      const user = userEvent.setup();
      render(<CaptureForm keepDraft onSaved={() => undefined} />);
      await user.type(await box(), 'Nur im Blatt');
      render(<CaptureForm onSaved={() => undefined} />);
      const boxes = await screen.findAllByRole('textbox', { name: t.quickCapture.inputLabel });
      expect(boxes.at(-1)).toHaveValue('');
    });
  });

  it('C08: typing the field example shows two rows: an expense and an appointment', async () => {
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    const example = /„(.+)“/.exec(t.quickCapture.placeholder)?.[1] ?? '';
    await user.type(await box(), example);
    const rows = await screen.findAllByTestId('capture-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Tanken');
    expect(rows[0]).toHaveTextContent('62,40');
    expect(rows[1]).toHaveTextContent('Kunde anrufen');
    expect(rows[1]).toHaveTextContent('09:00');
  });
});

describe('QA round 8: a type for all lines, hints that fit (N1, N4)', () => {
  const names = async () =>
    (await db.table('lists_item').toArray()).map((x) => String(x.name)).sort();

  it('„Einkauf“ picked by hand holds for three lines: three items, the chips stay', async () => {
    await enableModule(getManifest('lists')!);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.click(await screen.findByRole('radio', { name: t.quickCapture.type.list }));
    await user.type(await box(), 'Milch{Shift>}{Enter}{/Shift}Brot{Shift>}{Enter}{/Shift}Eier');
    await waitFor(() => expect(rowTypes()).toEqual(['list', 'list', 'list']));
    expect(screen.getByRole('radio', { name: t.quickCapture.type.list })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(3) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await names()).toEqual(['Brot', 'Eier', 'Milch']);
    expect(await db.table('todos_task').count()).toBe(0);
  });

  it('with „Einkauf“ commas separate items: „Milch, Brot, Eier“ = three', async () => {
    await enableModule(getManifest('lists')!);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Milch, Brot, Eier');
    expect(screen.queryByTestId('capture-rows')).toBeNull();
    await user.click(screen.getByRole('radio', { name: t.quickCapture.type.list }));
    await waitFor(() => expect(rowTypes()).toEqual(['list', 'list', 'list']));
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await names()).toEqual(['Brot', 'Eier', 'Milch']);
  });

  it('lines read by the parser keep their own target until a type is picked for all', async () => {
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    await user.type(await box(), 'Milch kaufen{Shift>}{Enter}{/Shift}morgen 15 Uhr Zahnarzt');
    await waitFor(() => expect(rowTypes()).toEqual(['todo', 'event']));
    await user.click(screen.getByRole('radio', { name: t.quickCapture.type.todo }));
    await waitFor(() => expect(rowTypes()).toEqual(['todo', 'todo']));
    // A row's own pick still wins over the one for all.
    await pickTarget(user, 1, 'event');
    await waitFor(() => expect(rowTypes()).toEqual(['todo', 'event']));
  });

  it('„Ausgabe“ picked on one line does not carry into a batch: nothing there offers a booking', async () => {
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    await user.type(await box(), 'Brot kaufen');
    await user.click(await screen.findByRole('radio', { name: t.quickCapture.type.finance }));
    await user.type(await box(), '{Shift>}{Enter}{/Shift}Oma anrufen');
    await waitFor(() => expect(rowTypes()).toEqual(['todo', 'todo']));
    expect(screen.queryByTestId('capture-row-book')).toBeNull();
  });

  it('the money example only while finance is on', async () => {
    await disableModule(getManifest('finance')!, 'keep');
    const user = userEvent.setup();
    render(<CaptureForm onSaved={() => undefined} />);
    const field = await box();
    await waitFor(() =>
      expect(field).toHaveAttribute('placeholder', t.quickCapture.placeholderNoMoney),
    );
    expect(field.getAttribute('placeholder')).not.toContain('62,40');
    try {
      const example = /„(.+)“/.exec(t.quickCapture.placeholderNoMoney)?.[1] ?? '';
      await user.type(field, example);
      expect(await screen.findAllByTestId('capture-row')).toHaveLength(2);
    } finally {
      await enableModule(getManifest('finance')!);
    }
  });

  it('„Strg+Enter …“ only with a keyboard', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <CaptureForm onSaved={() => undefined} onOpenFull={() => undefined} />,
    );
    await user.type(await box(), 'Blumen gießen');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: ToDos'));
    expect(screen.queryByText(t.quickCapture.fullFormHint)).toBeNull();
    unmount();
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('pointer: fine'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      render(<CaptureForm onSaved={() => undefined} onOpenFull={() => undefined} />);
      await user.type(await box(), 'Blumen gießen');
      expect(await screen.findByText(t.quickCapture.fullFormHint)).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});

describe('the booking sheet inside the capture sheet', () => {
  it('Esc in the booking sheet closes only that sheet, never the capture sheet around it', async () => {
    const user = userEvent.setup();
    const outerClose = vi.fn();
    render(
      <Dialog open onClose={outerClose} title="Schnell hinzufügen">
        <CaptureForm onSaved={() => undefined} />
      </Dialog>,
    );
    await user.type(await box(), 'Müll runterbringen{Shift>}{Enter}{/Shift}Brot gekauft 3,80 €');
    await user.click(await screen.findByTestId('capture-row-book'));
    const sheet = await screen.findByRole('dialog', { name: t.quickCapture.multi.bookExpense });
    fireEvent(sheet, new Event('cancel', { cancelable: true }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: t.quickCapture.multi.bookExpense })).toBeNull(),
    );
    expect(outerClose).not.toHaveBeenCalled();
  });
});

describe('payment reminders in a batch („Kopf leer“ package 2)', () => {
  const invoices = () =>
    createCollectionRepo(getManifest('invoices')!, 'invoice') as ReturnType<
      typeof createCollectionRepo
    >;
  const LINES = 'Müll runterbringen{Shift>}{Enter}{/Shift}Mahnung Stadtwerke 87,40 € zahlen';

  it('an open invoice: the line reads „Mahnung zu Rechnung …“ and is noted on it, never a second invoice', async () => {
    await enableModule(getManifest('invoices')!);
    await invoices().createMany([
      {
        id: 'inv-1',
        data: {
          payee: 'Stadtwerke Musterstadt',
          amountMinor: 8430,
          dueDate: '2026-09-15',
          status: 'open',
        },
      },
    ]);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), LINES);
    const target = (await screen.findAllByTestId('capture-row-target'))[1]!;
    await waitFor(() =>
      expect(target).toHaveTextContent('Mahnung zu Rechnung Stadtwerke Musterstadt'),
    );
    // Nothing asks while unloading: no question mark, no select.
    expect(screen.getByTestId('capture-rows').textContent).not.toContain('?');
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const all = await db.table('invoices_invoice').toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 'inv-1', amountMinor: 8430, dunningLevel: 1 });
  });

  it('two equally good invoices: the line stays a ToDo „Mahnung … prüfen“', async () => {
    await enableModule(getManifest('invoices')!);
    for (const id of ['a', 'b'])
      await invoices().createMany([
        {
          id,
          data: { payee: 'Stadtwerke', amountMinor: 8430, dueDate: '2026-09-15', status: 'open' },
        },
      ]);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), LINES);
    const target = (await screen.findAllByTestId('capture-row-target'))[1]!;
    await waitFor(() => expect(target).toHaveAttribute('data-type', 'todo'));
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const titles = (await db.table('todos_task').toArray()).map((x) => x.title).sort();
    expect(titles).toEqual(['Mahnung Stadtwerke prüfen', 'Müll runterbringen']);
    expect((await db.table('invoices_invoice').toArray()).every((x) => !x.dunningLevel)).toBe(true);
  });

  it('no open invoice: a new invoice at dunning level 1', async () => {
    await enableModule(getManifest('invoices')!);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), LINES);
    const target = (await screen.findAllByTestId('capture-row-target'))[1]!;
    await waitFor(() => expect(target).toHaveAttribute('data-type', 'invoice'));
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [inv] = await db.table('invoices_invoice').toArray();
    expect(inv).toMatchObject({ payee: 'Stadtwerke', amountMinor: 8740, dunningLevel: 1 });
  });
});

describe('a target picked by hand is final (council round 3)', () => {
  it('another target picked by hand is final; re-picking „Rechnung“ keeps the check', async () => {
    await enableModule(getManifest('invoices')!);
    await createCollectionRepo(getManifest('invoices')!, 'invoice').createMany([
      {
        id: 'inv-1',
        data: { payee: 'Stadtwerke', amountMinor: 8430, dueDate: '2026-09-15', status: 'open' },
      },
    ]);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(
      await box(),
      'Müll runterbringen{Shift>}{Enter}{/Shift}Mahnung Stadtwerke 87,40 €',
    );
    const target = () => screen.getAllByTestId('capture-row-target')[1]!;
    await waitFor(() => expect(target()).toHaveTextContent('Mahnung zu Rechnung'));
    // The read target again: still noted on the open invoice.
    await pickTarget(user, 1, 'invoice');
    await waitFor(() => expect(target()).toHaveTextContent('Mahnung zu Rechnung'));
    // Another target: final.
    await pickTarget(user, 1, 'reminder');
    await waitFor(() => expect(target()).toHaveAttribute('data-type', 'reminder'));
    await user.click(screen.getByRole('button', { name: t.quickCapture.multi.saveAll(2) }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await db.table('invoices_invoice').count()).toBe(1);
    expect((await db.table('invoices_invoice').get('inv-1'))!.dunningLevel).toBeUndefined();
  });
});

describe('council round 4 – presets, ToDos off, moving lines', () => {
  const invoicesRepo = () => createCollectionRepo(getManifest('invoices')!, 'invoice');
  const open = (id: string) =>
    invoicesRepo().createMany([
      {
        id,
        data: { payee: 'Stadtwerke', amountMinor: 8430, dueDate: '2026-09-15', status: 'open' },
      },
    ]);

  it('a preset target (the mail dialog’s initialType) still looks for the open invoice', async () => {
    await enableModule(getManifest('invoices')!);
    await open('inv-1');
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(
      <CaptureForm
        initialType="invoice"
        initialText="Mahnung Stadtwerke 87,40 €"
        onSaved={onSaved}
      />,
    );
    expect(await screen.findByTestId('capture-dunning-hint')).toHaveTextContent('Stadtwerke');
    await user.click(screen.getByRole('button', { name: t.quickCapture.save }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(await db.table('invoices_invoice').count()).toBe(1);
    expect((await db.table('invoices_invoice').get('inv-1'))!.dunningLevel).toBe(1);
  });

  it('ToDos off and unsure: the line says why and nothing is saved until a target is picked', async () => {
    await enableModule(getManifest('invoices')!);
    await disableModule(getManifest('todos')!, 'keep');
    await open('a');
    await open('b');
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(
      await box(),
      'Zahnarzt morgen 9 Uhr{Shift>}{Enter}{/Shift}Mahnung Stadtwerke 87,40 €',
    );
    const reason = t.quickCapture.multi.dunningChoose('Stadtwerke');
    await waitFor(() =>
      expect(screen.getAllByTestId('capture-row-target')[1]).toHaveTextContent(reason),
    );
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(reason);
    expect(onSaved).not.toHaveBeenCalled();
    expect((await db.table('invoices_invoice').toArray()).every((x) => !x.dunningLevel)).toBe(true);
  });

  it('folds the type chips to six; a folded selected type takes the sixth slot; „Mehr“ shows the rest', async () => {
    for (const id of ['bookmarks', 'lists', 'invoices', 'notes', 'subscriptions', 'people'])
      await enableModule(getManifest(id)!);
    const user = userEvent.setup();
    render(<CaptureForm initialType="note" onSaved={() => undefined} />);
    await box();
    const group = await screen.findByRole('radiogroup', { name: t.quickCapture.title });
    await waitFor(() => expect(within(group).getAllByRole('radio')).toHaveLength(6));
    const radios = within(group).getAllByRole('radio');
    // The first five never move; the sixth is the selected type, which would otherwise be folded.
    expect(radios[5]).toHaveAccessibleName(t.quickCapture.type.note);
    expect(radios[5]).toHaveAttribute('aria-checked', 'true');
    const more = screen.getByTestId('capture-more-types');
    const folded = Number(/\d+/.exec(more.textContent ?? '')?.[0]);
    expect(folded).toBeGreaterThan(0);
    await user.click(more);
    expect(within(group).getAllByRole('radio')).toHaveLength(6 + folded);
    expect(screen.queryByTestId('capture-more-types')).toBeNull();
  });
});

describe('breaks („Wochenende retten“ package 4a)', () => {
  it('with the planner on, „Pause 2 Std Zocken“ is a blocker of today and no ToDo; „Zocken“ stays a ToDo', async () => {
    await enableModule(getManifest('planner')!);
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Pause 2 Std Zocken');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel: Planer (Pause)'));
    expect(chips()).toHaveTextContent('Heute');
    expect(chips()).toHaveTextContent('2 h');
    // A break is reached by its word only: it never sits among the type chips.
    expect(screen.queryByRole('radio', { name: t.quickCapture.type.break })).toBeNull();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [day] = await db.table('planner_day').toArray();
    expect(day.blockers.map((b: { label: string; min: number }) => [b.label, b.min])).toEqual([
      ['Zocken', 120],
    ]);
    expect(await db.table('todos_task').count()).toBe(0);
    // Plain text goes where any plain text goes (the default target); the app never guesses leisure.
    await user.type(await box(), 'Zocken');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel:'));
    expect(chips()).not.toHaveTextContent('Ziel: Planer');
  });

  it('with the planner off, „Pause …“ stays a ToDo', async () => {
    await disableModule(getManifest('planner')!, 'keep');
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<CaptureForm onSaved={onSaved} />);
    await user.type(await box(), 'Pause 2 Std Zocken');
    await waitFor(() => expect(chips()).toHaveTextContent('Ziel:'));
    expect(chips()).not.toHaveTextContent('Ziel: Planer');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onSaved.mock.calls[0]![0].type).not.toBe('break');
    expect(await db.table('planner_day').count()).toBe(0);
  });
});
