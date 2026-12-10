import { expect, test } from '@playwright/test';
import { enable } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-03T10:00:00'));
});

test.describe('Habits (plan group, new module)', () => {
  test('the water habit from the template: +1 counts a glass, no reminder by default', async ({
    page,
  }) => {
    await enable(page, 'habits');
    await page.goto('/habits?new=1');
    const dialog = page.getByRole('dialog', { name: 'Gewohnheit eintragen' });
    await dialog.getByRole('button', { name: 'Wasser trinken' }).click();
    // QA 8 H12: the template sets no reminder window; it is switched on at „Erinnerung“.
    await expect(dialog.getByLabel('Erinnerung')).toHaveValue('off');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const card = page.getByTestId('habit-card');
    await expect(card.getByText('0 von 8 Gläser')).toBeVisible();
    await card.getByRole('button', { name: '+1 Wasser trinken' }).click();
    await card.getByRole('button', { name: '+1 Wasser trinken' }).click();
    await expect(card.getByText('2 von 8 Gläser')).toBeVisible();
    // The rings row under the head is gone (0b-4b): the row itself names the goal in text, not only by its ring.
    await expect(card).toContainText('Wasser trinken');
    await expect(page.getByTestId('habit-rings')).toHaveCount(0);
  });

  test('the history view shows the year grid with a legend in words', async ({ page }) => {
    await enable(page, 'habits');
    await page.goto('/habits?new=1');
    await page.getByRole('dialog').getByRole('button', { name: 'Dehnen' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Verlauf', exact: true }).click();
    await expect(
      page.getByRole('img', { name: 'Das letzte Jahr, eine Spalte pro Woche' }),
    ).toBeVisible();
    for (const word of ['Geschafft', 'Teilweise', 'Offen', 'Pausentag'])
      await expect(page.getByRole('list').getByText(word, { exact: true }).first()).toBeVisible();
  });

  test('G1: the ring is the button, the toast takes it back; "Verlauf" opens with the week of all habits', async ({
    page,
  }) => {
    await enable(page, 'habits');
    await page.goto('/habits?new=1');
    await page.getByRole('dialog').getByRole('button', { name: 'Dehnen' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const card = page.getByTestId('habit-card');
    const ring = card.getByRole('button', { name: 'Dehnen: Erledigt' });
    await expect(ring).toHaveAttribute('aria-pressed', 'false');
    await expect(card.getByRole('button', { name: /Zurücknehmen/ })).toHaveCount(0);
    await expect(card.getByText('3 × pro Woche')).toBeVisible();
    await ring.click();
    await expect(ring).toHaveAttribute('aria-pressed', 'true');
    await expect(card.getByRole('img', { name: /^An 1 von 7 Tagen erledigt/ })).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(ring).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: 'Verlauf', exact: true }).click();
    const week = page.getByTestId('habit-week');
    await expect(week.getByText('Dehnen', { exact: true })).toBeVisible();
    await expect(page.getByTestId('habit-week-label')).toHaveText('Diese Woche');
    await expect(page.getByRole('button', { name: 'Woche danach' })).toBeDisabled();
    await page.getByRole('button', { name: 'Woche davor' }).click();
    await expect(page.getByTestId('habit-week-label')).not.toHaveText('Diese Woche');
  });

  test('the old path no longer leads away from the module', async ({ page }) => {
    await enable(page, 'habits');
    await page.goto('/habits');
    await expect(page).toHaveURL(/\/habits$/);
    await expect(page.locator('main h1')).toHaveText('Gewohnheiten');
  });
});
