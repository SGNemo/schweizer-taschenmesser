import { expect, test, type Page } from '@playwright/test';
import { backSettled, calendarEntry, ready } from './helpers';

test.describe('Calendar: repeating shifts (QA V04)', () => {
  test('an appointment repeating every 2 weeks on Mo–Mi shows on exactly those days, end time visible', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-10-29T10:00:00') });
    await ready(page, '/calendar?new=1');
    const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
    await dialog.getByLabel('Titel').fill('Frühdienst');
    await dialog.getByLabel('Datum', { exact: true }).fill('2026-11-02');
    await dialog.getByLabel('Beginn').fill('06:00');
    // The end time is in the dialog itself. The repeat rule is one click away (UI audit 2026-11, B10: a new
    // appointment shows five fields), and what it holds is named beside "Mehr Felder" until then.
    await dialog.getByLabel('Ende', { exact: true }).fill('14:30');
    await expect(dialog.getByTestId('more-fields-summary')).toContainText('Einmalig');
    await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
    await dialog.getByLabel('Wiederholung').selectOption('weekly');
    await dialog.getByLabel('Alle (Wochen)').fill('2');
    for (const day of ['Mo', 'Di', 'Mi'])
      await dialog.getByRole('button', { name: day, exact: true }).click();
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The editor closes with an in-app URL change (its Back entry pops); a goto in that gap can be aborted.
    await backSettled(page);

    await page.goto('/calendar?view=month&date=2026-11-02');
    await expect(
      page.getByRole('button', { name: 'Montag, 2. November, 1 Eintrag' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Mittwoch, 4. November, 1 Eintrag' }),
    ).toBeVisible();
    // The week in between is free, the one after repeats.
    await expect(
      page.getByRole('button', { name: 'Montag, 9. November', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Montag, 16. November, 1 Eintrag' }),
    ).toBeVisible();

    await page.goto('/calendar?view=day&date=2026-11-02');
    await expect(page.getByText('06:00–14:30').first()).toBeVisible();
  });
});

test.describe('Calendar: a series opened from a later day', () => {
  test('"Diesen und folgende" splits the series; "Nur diesen" deletes one day', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-10-29T10:00:00') });
    await ready(page, '/calendar?new=1');
    const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
    await dialog.getByLabel('Titel').fill('Yoga');
    await dialog.getByLabel('Datum', { exact: true }).fill('2026-11-02');
    await dialog.getByLabel('Beginn').fill('18:00');
    await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
    await dialog.getByLabel('Wiederholung').selectOption('weekly');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await backSettled(page);

    // Opened on 16 Nov: the new title applies from that day on.
    await page.goto('/calendar?view=day&date=2026-11-16');
    await calendarEntry(page, /Termin Yoga/)
      .first()
      .click();
    const editor = page.getByRole('dialog', { name: 'Termin bearbeiten' });
    await editor.getByLabel('Titel').fill('Pilates');
    await editor.getByRole('button', { name: 'Speichern' }).click();
    const scope = editor.getByTestId('series-scope');
    await expect(scope).toContainText('Der Termin am 16. Nov. gehört zu einer Serie.');
    await scope.getByRole('button', { name: 'Diesen und folgende' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await backSettled(page);

    await page.goto('/calendar?view=day&date=2026-11-09');
    await expect(calendarEntry(page, /Termin Yoga/).first()).toBeVisible();
    await page.goto('/calendar?view=day&date=2026-11-23');
    await expect(calendarEntry(page, /Termin Pilates/).first()).toBeVisible();
    await expect(calendarEntry(page, /Termin Yoga/)).toHaveCount(0);

    // Delete only 30 Nov from the new series: 7 Dec stays.
    await page.goto('/calendar?view=day&date=2026-11-30');
    await calendarEntry(page, /Termin Pilates/)
      .first()
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await page.getByTestId('series-scope').getByRole('button', { name: 'Nur diesen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await backSettled(page);
    await expect(calendarEntry(page, /Termin Pilates/)).toHaveCount(0);
    await page.goto('/calendar?view=day&date=2026-12-07');
    await expect(calendarEntry(page, /Termin Pilates/).first()).toBeVisible();
  });
});

/**
 * A weekly „Yoga“ from 2 Nov with two invented ToDos: „Matte waschen“ linked to the occurrence of 23 Nov,
 * „Beitrag zahlen“ to the whole series.
 */
async function seedYogaWithTodos(page: Page) {
  await ready(page, '/calendar');
  const base = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
  const link = (id: string, task: string, on?: string) => ({
    id,
    from: { module: 'todos', id: task },
    to: { module: 'calendar', id: 'yoga' },
    rel: 'before',
    label: 'Yoga',
    ...(on ? { on } : {}),
    fromKey: `todos:${task}`,
    toKey: 'calendar:yoga',
  });
  const task = (id: string, title: string) => ({
    id,
    listId: 'inbox',
    title,
    done: false,
    priority: 0,
    order: 0,
  });
  const rows: Record<string, Record<string, unknown>[]> = {
    _modules: ['todos', 'calendar'].map((id) => ({ id, enabled: true, dataPolicy: null })),
    todos_list: [{ id: 'inbox', name: 'Eingang', order: 0 }],
    todos_task: [task('t1', 'Matte waschen'), task('t2', 'Beitrag zahlen')],
    calendar_event: [
      {
        id: 'yoga',
        title: 'Yoga',
        allDay: false,
        startDate: '2026-11-02',
        startTime: '18:00',
        recurrence: { freq: 'weekly', interval: 1 },
      },
    ],
    // Invented rows: one link for the occurrence of 23 Nov, one for the whole series.
    _links: [link('l1', 't1', '2026-11-23'), link('l2', 't2')],
  };
  await page.evaluate(
    ({ rows, base }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(Object.keys(rows), 'readwrite');
          for (const [store, list] of Object.entries(rows))
            for (const r of list) tx.objectStore(store).put({ ...base, ...r });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { rows, base },
  );
}

test.describe('Calendar: a split series takes its linked ToDos along', () => {
  test('"Diesen und folgende": a ToDo made for a later occurrence follows the new series; one for the whole series stays', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-10-29T10:00:00') });
    await seedYogaWithTodos(page);

    await page.goto('/calendar?view=day&date=2026-11-16');
    await calendarEntry(page, /Termin Yoga/)
      .first()
      .click();
    const editor = page.getByRole('dialog', { name: 'Termin bearbeiten' });
    await expect(editor.getByTestId('event-todos')).toContainText('Matte waschen');
    await editor.getByLabel('Titel').fill('Pilates');
    await editor.getByRole('button', { name: 'Speichern' }).click();
    await editor
      .getByTestId('series-scope')
      .getByRole('button', { name: 'Diesen und folgende' })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await backSettled(page);

    await page.goto('/calendar?view=day&date=2026-11-23');
    await calendarEntry(page, /Termin Pilates/)
      .first()
      .click();
    const tail = page.getByRole('dialog', { name: 'Termin bearbeiten' }).getByTestId('event-todos');
    await expect(tail).toContainText('Matte waschen');
    await expect(tail).not.toContainText('Beitrag zahlen');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await backSettled(page);

    await page.goto('/calendar?view=day&date=2026-11-09');
    await calendarEntry(page, /Termin Yoga/)
      .first()
      .click();
    const head = page.getByRole('dialog', { name: 'Termin bearbeiten' }).getByTestId('event-todos');
    await expect(head).toContainText('Beitrag zahlen');
    await expect(head).not.toContainText('Matte waschen');
  });
});

test.describe('Calendar: deleting days of a series removes their links', () => {
  test('deleting "Diesen und folgende": the ToDo made for a deleted day loses its link; the series\' ToDo keeps it', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-10-29T10:00:00') });
    await seedYogaWithTodos(page);

    await page.goto('/calendar?view=day&date=2026-11-16');
    await calendarEntry(page, /Termin Yoga/)
      .first()
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await page
      .getByTestId('series-scope')
      .getByRole('button', { name: 'Diesen und folgende' })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await backSettled(page);

    await page.goto('/calendar?view=day&date=2026-11-09');
    await calendarEntry(page, /Termin Yoga/)
      .first()
      .click();
    const todos = page
      .getByRole('dialog', { name: 'Termin bearbeiten' })
      .getByTestId('event-todos');
    await expect(todos).toContainText('Beitrag zahlen');
    await expect(todos).not.toContainText('Matte waschen');
  });
});
