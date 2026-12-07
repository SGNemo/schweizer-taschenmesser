import { expect, test } from '@playwright/test';
import { enable, moreFields, ready } from './helpers';

// The fixed test day is 2026-09-29 (the clock is installed per test: the app otherwise follows the real day, and the
// 2026-12-01 charge below would roll over to 2027 once the real date passes it).
test.describe('Deadlines (B08, V15)', () => {
  test.beforeEach(({ page }) => page.clock.install({ time: new Date('2026-09-29T10:00:00') }));

  test('a missed cancellation deadline is shown calmly in list, widget and calendar', async ({
    page,
  }) => {
    await enable(page, 'vault');
    await ready(page, '/vault?new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titel').fill('Zeitschrift');
    await dialog.getByLabel('Ende / Ablauf').fill('2026-12-31');
    // 4 calendar months before 31 Dec → deadline 2026-08-31, already behind us. The calendar shows counts, never a title (C04).
    await moreFields(page);
    await dialog.getByRole('spinbutton', { name: 'Kündigungsfrist' }).fill('4');
    await dialog.getByLabel('Einheit').selectOption('months');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // The folder itself; "Verlängert: Zeitschrift" beside it is the row's own button (module package T-a).
    const row = page.locator('main [data-row]', { hasText: 'Zeitschrift' });
    await expect(row).toContainText('Frist vorbei am 31. Aug. 2026');
    await expect(row).not.toContainText('Kündigungsfrist endet');

    await ready(page, '/calendar?view=week&date=2026-08-31');
    await expect(page.getByText(/Frist vorbei: 1 Unterlage/).first()).toBeVisible();
  });

  test('subscription: notice in months, "Kündigen bis" large, no 31-day grid', async ({ page }) => {
    await ready(page, '/subscriptions?new=1');
    const dialog = page.getByRole('dialog', { name: 'Abo eintragen' });
    await dialog.getByLabel('Name').fill('Jahreszeitung');
    await dialog.getByLabel('Betrag').fill('120');
    await dialog.getByLabel('Abbuchung am').fill('2026-12-01');
    await dialog.getByLabel('Wiederholung').selectOption('yearly');
    await moreFields(page);
    await dialog.getByRole('spinbutton', { name: 'Kündigungsfrist' }).fill('3');
    await dialog.getByLabel('Einheit').selectOption('months');
    // 3 calendar months before the charge; the 2026 deadline (1 Sep) is behind us, the next is 2027
    await expect(dialog.getByTestId('cancel-by')).toContainText('Kündigen bis');
    await expect(dialog.getByTestId('cancel-by')).toContainText('1. Sep. 2027');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // the deadline of the first charge is behind us: the row names only its next charge (A1: one chip); the
    // passed deadline is a calm note in the plan and the calendar, the next reachable one is in the dialog
    const row = page.getByRole('button', { name: /Jahreszeitung/ });
    await expect(row).toContainText('1. Dez.');
    await expect(row).not.toContainText('Frist vorbei');

    await page.getByRole('button', { name: /Jahreszeitung/ }).click();
    const edit = page.getByRole('dialog', { name: 'Abo bearbeiten' });
    await edit.getByLabel('Wiederholung').selectOption('monthly');
    await expect(edit.getByLabel('Wiederholung')).toHaveValue('monthly');
    await expect(edit.getByLabel('Tag des Monats')).toHaveCount(0);
  });
});
