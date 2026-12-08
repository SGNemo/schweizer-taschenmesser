import { expect, test } from '@playwright/test';
import { enable, ready } from './helpers';

/**
 * Routinen (UI audit 2026-11, module package H-b): a routine is added with the page's action, a name and Enter;
 * "Erledigt" moves it on to the next name and day and can be taken back; nothing on the page is red or counts days.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

test('a routine: one click, a name, Enter; it is due today', async ({ page }) => {
  await enable(page, 'routines');
  await ready(page, '/routines');
  // Click 1 of at most 2: the page's action (the plus of the bottom bar on the phone).
  const phone = (page.viewportSize()?.width ?? 1280) < 900;
  if (phone) await page.getByTestId('bottom-plus').click();
  else await page.locator('[data-page-action]').click();
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  await expect(dialog).toBeVisible();
  // The name field has the focus: typing and Enter is all that is left.
  await page.keyboard.type('Bad putzen');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);
  const row = page.getByRole('listitem').filter({ hasText: 'Bad putzen' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('dran');
  await expect(page.getByTestId('routines-due')).toContainText('1');
});

test('"Erledigt" hands the routine to the next name, and "Rückgängig" gives it back', async ({
  page,
}) => {
  await enable(page, 'routines');
  await ready(page, '/routines?new=1');
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Müll rausbringen');
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await dialog.getByLabel('Wer wechselt sich ab').fill('Mia, Ben');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toHaveCount(0);

  const row = page.getByRole('listitem').filter({ hasText: 'Müll rausbringen' });
  await expect(row).toContainText('an der Reihe: Mia');
  await row.getByRole('button', { name: 'Erledigt: Müll rausbringen' }).click();
  await expect(page.getByText('Müll rausbringen erledigt. Als Nächstes: Ben.')).toBeVisible();
  // Nothing is due any more; the routine waits under "Alle nach Raum" with the next name.
  await expect(page.getByTestId('routines-nothing-due')).toBeVisible();
  await page.getByRole('button', { name: 'Alle nach Raum' }).click();
  await expect(row).toContainText('an der Reihe: Ben');
  await expect(row).toContainText('Di., 6. Okt.');

  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(row).toContainText('an der Reihe: Mia');
  await page.getByRole('button', { name: 'Dran', exact: true }).click();
  await expect(row).toContainText('dran');
});

test('one way: a start fills the routine; „Los“ ticks it off step by step', async ({ page }) => {
  await enable(page, 'routines');
  await ready(page, '/routines?new=1');
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  await dialog.getByRole('button', { name: 'Abend', exact: true }).click();
  await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('Abendroutine');
  await expect(dialog.getByLabel('Wie oft')).toHaveValue('daily');
  await dialog.getByRole('button', { name: 'Routine eintragen' }).click();
  await expect(dialog).toHaveCount(0);

  const row = page.getByRole('listitem').filter({ hasText: 'Abendroutine' });
  // R1: a step card in the evening group, with the time of day as a chip and the steps as dots.
  await expect(page.getByRole('list', { name: 'Abends' })).toContainText('Abendroutine');
  await expect(row).toContainText('abends');
  await expect(row.getByRole('img', { name: '0 von 5 Schritten erledigt' })).toBeVisible();
  await row.getByRole('button', { name: 'Los: Abendroutine' }).click();
  const run = page.getByRole('dialog', { name: 'Abendroutine' });
  await run.getByRole('checkbox', { name: 'Küche kurz aufräumen' }).check();
  await expect(run.getByTestId('routine-run-progress')).toHaveText('1 von 5 Schritten');
  // Closing keeps the tick: the card's dots say how far it got and it offers „Weiter“.
  await run.getByRole('button', { name: 'Später' }).click();
  await expect(row.getByRole('img', { name: '1 von 5 Schritten erledigt' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'Los: Abendroutine' })).toHaveText('Weiter');
  await row.getByRole('button', { name: 'Los: Abendroutine' }).click();
  for (const step of [
    'Tasche für morgen packen',
    'Kleidung für morgen rauslegen',
    'Handy ans Ladegerät',
    'Zähne putzen',
  ])
    await run.getByRole('checkbox', { name: step }).check();
  await expect(run).toHaveCount(0);
  await expect(page.getByText('Abendroutine erledigt.')).toBeVisible();
  await expect(page.getByTestId('routines-nothing-due')).toBeVisible();
});

test('reminder and planner: optional, in the same form; a daily start stands in the plan (its routines group)', async ({
  page,
}) => {
  await enable(page, 'planner');
  await enable(page, 'routines');
  await ready(page, '/routines?new=morning');
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('Morgenroutine');
  // Planner day room 2a: a routine of every day stands folded in the plan's routines group, so every start is shown.
  const planner = dialog.getByRole('checkbox', { name: 'Im Planer zeigen' });
  await expect(planner).toBeChecked();
  await dialog.getByRole('button', { name: 'Wochenputz' }).click();
  await expect(planner).toBeChecked();
  await dialog.getByRole('button', { name: 'Morgen', exact: true }).click();
  await expect(planner).toBeChecked();
  // His own choice is kept: switched off here, it stays off.
  await planner.click();
  await expect(planner).not.toBeChecked();
  await dialog.getByLabel('Erinnerung (optional)').fill('07:30');
  await dialog.getByRole('button', { name: 'Routine eintragen' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('listitem').filter({ hasText: 'Morgenroutine' }).click();
  const edit = page.getByRole('dialog', { name: 'Routine bearbeiten' });
  await expect(edit.getByLabel('Erinnerung (optional)')).toHaveValue('07:30');
  await expect(edit.getByRole('checkbox', { name: 'Im Planer zeigen' })).not.toBeChecked();
});

test('calm: no red on the page, and a routine that waited is simply "dran"', async ({ page }) => {
  await enable(page, 'routines');
  await ready(page, '/routines?new=1');
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Fenster putzen');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toHaveCount(0);
  // Three weeks later the routine was never ticked: it is "dran", nothing more.
  await page.clock.setFixedTime(new Date('2026-10-20T10:00:00'));
  await ready(page, '/routines');
  const row = page.getByRole('listitem').filter({ hasText: 'Fenster putzen' });
  await expect(row).toContainText('dran');
  await expect(page.locator('main')).not.toContainText(/überfällig|verpasst|seit \d+ Tagen/i);
  const red = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--danger)';
    document.body.append(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    return [...document.querySelectorAll('main *')].filter((el) => {
      const s = getComputedStyle(el);
      return s.color === danger || s.backgroundColor === danger;
    }).length;
  });
  expect(red).toBe(0);
});

test('start templates: ticked routines land on the page, and none of them is due on the first day', async ({
  page,
}) => {
  await enable(page, 'routines');
  await ready(page, '/routines');
  await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
  await page.getByRole('menuitem', { name: 'Importieren' }).click();
  const dialog = page.getByRole('dialog', { name: /Importieren/ });
  await dialog.getByRole('button', { name: /Typische Routinen/ }).click();
  // Nothing is ticked for the user.
  await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(0);
  await dialog.getByRole('checkbox', { name: /Bad putzen/ }).check();
  await dialog.getByRole('checkbox', { name: /Fenster putzen/ }).check();
  await dialog.getByRole('button', { name: 'Vorschau anzeigen' }).click();
  await expect(dialog.getByText('2 Einträge erkannt')).toBeVisible();
  // The preview says when each one comes round first.
  await expect(
    dialog.getByText(/Bad · wöchentlich · erstes Mal Mi\., 30\. Sept?\.?/i),
  ).toBeVisible();
  await dialog.getByRole('button', { name: '2 Einträge importieren' }).click();
  await expect(dialog.getByRole('status')).toHaveText('2 Einträge wurden importiert.');
  await dialog.getByRole('button', { name: 'Schließen' }).last().click();

  // A calm start: the page shows "0 dran", both routines wait under "Alle nach Raum".
  await expect(page.getByTestId('routines-due')).toContainText('0');
  await expect(page.getByTestId('routines-nothing-due')).toBeVisible();
  await page.getByRole('button', { name: 'Alle nach Raum' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Bad putzen' })).toContainText(
    'Morgen',
  );
  await expect(page.getByRole('listitem').filter({ hasText: 'Fenster putzen' })).toBeVisible();
});

test('R1: „Alle nach Raum“ starts with room tiles; a tile names the next chore and shows only its room', async ({
  page,
}) => {
  await enable(page, 'routines');
  for (const [name, room] of [
    ['Bad putzen', 'Bad'],
    ['Abwaschen', 'Küche'],
  ]) {
    await ready(page, '/routines?new=1');
    const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
    await dialog.getByLabel('Name', { exact: true }).fill(name!);
    await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
    await dialog.getByLabel('Raum', { exact: true }).fill(room!);
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(dialog).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Alle nach Raum' }).click();
  const rooms = page.getByRole('group', { name: 'Räume' });
  const kitchen = rooms.getByRole('button', { name: /Küche/ });
  await expect(kitchen).toContainText('Jetzt dran: Abwaschen');
  await expect(page.getByTestId('routine-card')).toHaveCount(2);
  await kitchen.click();
  await expect(kitchen).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('routine-card')).toHaveCount(1);
  await expect(page.getByTestId('routine-card')).toContainText('Abwaschen');
});
