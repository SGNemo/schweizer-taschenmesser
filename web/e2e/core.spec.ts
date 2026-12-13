import { expect, test } from '@playwright/test';
import { openEditor } from './money-helpers';
import {
  calendarEntry,
  moreFields,
  openTodosMenu,
  pickTodosList,
  ready,
  showAllWidgets,
} from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
const NOW = new Date('2026-09-29T10:00:00');

test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
  await page.clock.setFixedTime(NOW);
});

test.describe('ToDos', () => {
  test('lists, tasks, priority, due date and subtasks', async ({ page }) => {
    await ready(page, '/todos');
    await expect(page.getByText('Nichts zu tun – gut so.')).toBeVisible();

    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    await page.getByRole('dialog').getByLabel('Titel').fill('Steuererklärung');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
      .click();
    await expect(page.getByRole('checkbox', { name: 'Steuererklärung' })).toBeVisible();

    // Edit: priority, due date, subtask
    await openEditor(page, page.getByRole('button', { name: /Steuererklärung/ }));
    const dialog = page.getByRole('dialog', { name: 'Aufgabe bearbeiten' });
    await dialog.getByLabel('Priorität').selectOption('3');
    await dialog.getByLabel('Fällig am').fill('2026-09-30');
    await dialog.getByLabel('Unteraufgabe hinzufügen').fill('Belege sortieren');
    await dialog.getByLabel('Unteraufgabe hinzufügen').press('Enter');
    await expect(dialog.getByRole('checkbox', { name: 'Belege sortieren' })).toBeVisible();
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed

    const row = page.getByRole('button', { name: /Steuererklärung/ });
    // T1: the priority is a mark at the tick, said in words for a screen reader – not a word in the row's text.
    await expect(
      page.getByRole('checkbox', { name: 'Steuererklärung', exact: true }),
    ).toHaveAccessibleDescription('Priorität: Hoch');
    await expect(row).toContainText('Morgen');
    await expect(row).toContainText('0/1');
    await expect(page.getByRole('checkbox', { name: 'Belege sortieren' })).toBeVisible();

    await page.getByRole('checkbox', { name: 'Belege sortieren' }).click();
    await expect(page.getByRole('button', { name: /Steuererklärung/ })).toContainText('1/1');
  });

  test('a new list scopes the tasks; deleting a task removes it', async ({ page }) => {
    await ready(page, '/todos');
    await (await openTodosMenu(page)).getByRole('menuitem', { name: 'Neue Liste' }).click();
    await page.getByLabel('Listenname').fill('Haushalt');
    await page.getByRole('button', { name: 'Speichern' }).click();
    // The new list is shown; the filter lives in the "⋯" menu and is named on the page.
    await expect(page.getByTestId('todos-filter')).toContainText('Liste: Haushalt');

    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    await page.getByRole('dialog').getByLabel('Titel').fill('Fenster putzen');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
      .click();
    await expect(page.getByRole('checkbox', { name: 'Fenster putzen' })).toBeVisible();

    await pickTodosList(page, 'Eingang');
    await expect(page.getByRole('checkbox', { name: 'Fenster putzen' })).toHaveCount(0);
    await page.getByTestId('todos-filter').getByRole('button', { name: 'Alle offenen' }).click();
    await expect(page.getByRole('checkbox', { name: 'Fenster putzen' })).toBeVisible();

    await openEditor(page, page.getByRole('button', { name: /Fenster putzen/ }));
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByRole('checkbox', { name: 'Fenster putzen' })).toHaveCount(0);
  });
});

test.describe('Reminders', () => {
  test('creates a monthly "every 1st" reminder and shows the next occurrence', async ({ page }) => {
    await ready(page, '/calendar?tab=reminders&new=1');
    const dialog = page.getByRole('dialog', { name: 'Erinnerung eintragen' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Titel').fill('Miete überweisen');
    await dialog.getByLabel('Datum').fill('2026-10-01');
    await dialog.getByLabel('Beginn').fill('08:00');
    await dialog.getByLabel('Wiederholung').selectOption('monthly');
    await dialog.getByLabel('Tag des Monats').selectOption('1');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed

    const card = page.getByRole('listitem').filter({ hasText: 'Miete überweisen' });
    await expect(card).toContainText('Jeden 1. des Monats');
    await expect(card).toContainText('Do., 1. Okt. 2026 · 08:00');
  });

  test('pausing keeps the reminder but removes it from the calendar', async ({ page }) => {
    await ready(page, '/calendar?tab=reminders&new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titel').fill('Wasser trinken');
    await dialog.getByLabel('Datum').fill('2026-09-30');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed

    await ready(page, '/calendar?view=week&date=2026-09-30');
    await expect(calendarEntry(page, /Wasser trinken/)).toBeVisible();

    await ready(page, '/calendar?tab=reminders');
    await page
      .getByRole('listitem')
      .filter({ hasText: 'Wasser trinken' })
      .getByRole('button', { name: 'Weitere Aktionen' })
      .click();
    await page.getByRole('menuitem', { name: 'Pausieren' }).click();
    await page.getByRole('button', { name: 'Erledigt ausklappen' }).click(); // paused ones sit in the folded group
    await expect(page.getByText('Pausiert', { exact: true })).toBeVisible();
    await ready(page, '/calendar?view=week&date=2026-09-30');
    await expect(calendarEntry(page, /Wasser trinken/)).toHaveCount(0);
  });
});

test.describe('Calendar', () => {
  test('creates an event, shows it in all views and aggregates other modules', async ({ page }) => {
    // A task due today and a reminder today
    await ready(page, '/todos');
    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    await page.getByRole('dialog').getByLabel('Titel').fill('Paket abholen');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
      .click();
    await openEditor(page, page.getByRole('button', { name: /^Paket abholen/ }));
    await page.getByLabel('Fällig am').fill('2026-09-29');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed
    await expect(page.getByRole('button', { name: /^Paket abholen/ })).toContainText('Heute');

    await ready(page, '/calendar?tab=reminders&new=1');
    await page.getByLabel('Titel').fill('Blumen gießen');
    await page.getByLabel('Datum').fill('2026-09-29');
    await page.getByLabel('Beginn').fill('18:00');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed
    await expect(calendarEntry(page, /Blumen gießen/)).toBeVisible();

    // Event via quick-add route
    await ready(page, '/calendar?new=1');
    const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
    await dialog.getByLabel('Titel').fill('Zahnarzt');
    await dialog.getByLabel('Beginn').fill('14:30');
    await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
    await dialog.getByRole('textbox', { name: 'Ort' }).fill('Praxis Dr. Meier');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed

    // Day view: all three sources, sorted (all-day task first, then by time)
    await ready(page, '/calendar?view=day&date=2026-09-29');
    const rows = page
      .locator('ul[class*="itemList"] > li')
      .and(page.locator('xpath=//*[not(ancestor::aside)]'));
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Paket abholen');
    await expect(rows.nth(1)).toContainText('14:30');
    await expect(rows.nth(1)).toContainText('Zahnarzt');
    await expect(rows.nth(2)).toContainText('18:00');
    await expect(rows.nth(2)).toContainText('Blumen gießen');

    // Week view and navigation
    await page.getByRole('button', { name: 'Woche' }).click();
    await expect(page.getByRole('heading', { name: /KW 40/ })).toBeVisible();
    await expect(calendarEntry(page, /Zahnarzt/)).toBeVisible();
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await expect(page.getByRole('heading', { name: /KW 41/ })).toBeVisible();
    await expect(calendarEntry(page, /Zahnarzt/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Heute', exact: true }).click();
    await expect(page.getByRole('heading', { name: /KW 40/ })).toBeVisible();

    // Month view header
    await page.getByRole('button', { name: 'Monat' }).click();
    await expect(page.getByRole('heading', { name: 'September 2026' })).toBeVisible();
    await expect(page.getByRole('button', { name: /29\. September, 3 Einträge/ })).toBeVisible();
  });

  test('edits and deletes an event; recurring events repeat', async ({ page }) => {
    await ready(page, '/calendar?new=1&view=week&date=2026-09-29');
    const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
    await dialog.getByLabel('Titel').fill('Sport');
    await moreFields(page);
    await dialog.getByLabel('Wiederholung').selectOption('weekly');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed

    await expect(calendarEntry(page, /Sport/)).toHaveCount(1);
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await expect(calendarEntry(page, /Sport/)).toHaveCount(1); // next week again

    await calendarEntry(page, /Sport/).click();
    await page
      .getByRole('dialog', { name: 'Termin bearbeiten' })
      .getByLabel('Titel')
      .fill('Sport im Park');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    // the entry opened is a later day of the series (next week): the dialog asks which days the change is for
    const scope = page.getByTestId('series-scope');
    await scope.getByRole('button', { name: 'Alle' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed
    await expect(calendarEntry(page, /Sport im Park/)).toBeVisible();

    await calendarEntry(page, /Sport im Park/).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await scope.getByRole('button', { name: 'Alle' }).click();
    await expect(calendarEntry(page, /Sport/)).toHaveCount(0);
  });

  test('rejects an end date before the start', async ({ page }) => {
    await ready(page, '/calendar?new=1');
    const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
    await dialog.getByLabel('Titel').fill('Reise');
    await moreFields(page);
    await dialog.getByLabel('Ende (Datum)').fill('2026-09-01');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Das Ende darf nicht vor dem Beginn liegen.',
    );
  });
});

test.describe('Dashboard', () => {
  test('the "Heute" card shows today\'s appointment and the ToDo that is due', async ({ page }) => {
    await ready(page, '/calendar?new=1');
    await page.getByLabel('Titel').fill('Teammeeting');
    await page.getByLabel('Beginn').fill('11:30');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed
    await ready(page, '/todos');
    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    await page.getByRole('dialog').getByLabel('Titel').fill('Bericht senden');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
      .click();
    await openEditor(page, page.getByRole('button', { name: /Bericht senden/ }));
    await page.getByLabel('Fällig am').fill('2026-09-29');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0); // write is done once the dialog closed

    await ready(page, '/');
    // One card for the day (focus audit 2): time to the appointment, the suggested ToDo, the appointment.
    const widget = page.getByTestId('widget-todos:next');
    await expect(widget.getByTestId('today-until')).toContainText('in 1 Std 30 Min');
    await expect(widget.getByTestId('next-card')).toContainText('Bericht senden');
    await expect(page.getByTestId('agenda-today')).toContainText('Teammeeting');
    await expect(page.getByTestId('widget-calendar:today')).toHaveCount(0);
    // one ToDo card: the open list is part of it, nothing stands twice
    await expect(page.getByTestId('widget-todos:open')).toHaveCount(0);
  });

  test('widgets can be hidden and the choice persists', async ({ page }) => {
    await ready(page, '/');
    await page.getByRole('button', { name: 'Anpassen' }).click();
    const card = () => page.getByTestId('widget-finance:balance');
    await card().getByRole('button', { name: 'Ausblenden' }).click();
    await expect(card()).toContainText('Ausgeblendet');
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(card()).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await expect(card()).toHaveCount(0);

    // Show again
    await page.getByRole('button', { name: 'Anpassen' }).click();
    await card().getByRole('button', { name: 'Einblenden' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(card()).toBeVisible();
  });

  test('widgets can be reordered with the keyboard and the order persists', async ({ page }) => {
    const order = () =>
      page
        .locator('[data-testid^="widget-"]')
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid));
    await ready(page, '/');
    await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
    const before = await order();
    expect(before).toEqual([
      'widget-todos:next',
      'widget-finance:free',
      'widget-finance:balance',
      // the weather without a place stands in „Noch einzurichten“ (QA round 7 H1)
      'widget-invoices:due',
      'widget-subscriptions:next',
    ]);

    await page.getByRole('button', { name: 'Anpassen' }).click();
    // the edit mode shows every card, also those of „Noch einzurichten“: compare within it
    await expect(page.getByTestId('widget-weather:today')).toBeVisible();
    const editing = await order();
    const handle = page.getByRole('button', { name: 'Kontostand verschieben' });
    await handle.focus();
    // dnd-kit announces every step in a live region; waiting for it keeps the keyboard steps reliable.
    const live = page.locator('[id^="DndLiveRegion"]');
    await page.keyboard.press('Space');
    await expect(live).toContainText('Position 3 verschoben'); // picked up (starts at position 3, after "Geld"); a card moves inside its area section only (QA 7 H2), so it goes down past the next money card
    // dnd-kit needs a moment to measure the drop targets; keep pressing until the item moved.
    // Down, within „Geld“: "Ausführlich" groups the cards by area (QA 7 H2), so a step up past the weather
    // (another area) changes the saved order but not what is shown.
    await expect(async () => {
      await page.keyboard.press('ArrowDown');
      await expect(live).not.toContainText('Position 3', { timeout: 500 });
    }).toPass();
    await page.keyboard.press('Space');
    await expect(live).toContainText('abgelegt');

    await expect.poll(order).not.toEqual(editing);
    const after = await order();
    expect(after.indexOf('widget-finance:balance')).toBeGreaterThan(
      editing.indexOf('widget-finance:balance'),
    );

    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.reload();
    await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
    expect(await order()).toEqual(after.filter((k) => k !== 'widget-weather:today'));
  });
});
