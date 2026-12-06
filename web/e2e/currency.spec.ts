import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';
import { togglePageMoreFields } from './money-helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

async function save(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('an account in another currency is shown in its currency and never mixed into the euro sum', async ({
  page,
}) => {
  await ready(page, '/finance?tab=accounts');
  await togglePageMoreFields(page);
  await page.getByRole('button', { name: 'Konto eintragen' }).click();
  await page.getByLabel('Kontoname').fill('Peso');
  await page.getByLabel('Anfangssaldo').fill('8.500,00');
  await page.getByLabel('Währung', { exact: true }).selectOption('MXN');
  await save(page);
  await expect(page.getByTestId('balance-Peso')).toHaveText(/8[.,]500[.,]00/);
  await expect(page.getByTestId('balance-Peso')).toContainText(/MXN|MX\$/);

  // Two currencies: the overview shows one at a time (euro first), with a switch.
  await page.getByRole('button', { name: 'Monat', exact: true }).click();
  const group = page.getByRole('group', { name: 'Währung' });
  await expect(group.getByRole('button', { name: 'EUR' })).toBeVisible();
  // Euro first: nothing booked and 0 on the euro account, so no head figure of zero (QA 7 E4); the peso never leaks in.
  await expect(page.getByTestId('hero')).toHaveCount(0);
  await group.getByRole('button', { name: 'MXN' }).click();
  await expect(page.getByTestId('hero')).toHaveText(/8[.,]500[.,]00/);
  await expect(page.getByTestId('hero')).toContainText(/MXN|MX\$/);
});

test('an invoice can be in another currency; the open total lists each currency', async ({
  page,
}) => {
  await ready(page, '/invoices?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Empfänger').fill('Hotel Cancún');
  await dialog.getByLabel('Betrag').fill('1.200,00');
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await dialog.getByLabel('Währung', { exact: true }).selectOption('USD');
  await save(page);
  await expect(page.getByTestId('open-total')).toContainText(/USD|\$/);
  await expect(page.getByRole('list').getByText(/1[.,]200[.,]00/)).toBeVisible();
});

test('a subscription in another currency gets its own total next to the euro one', async ({
  page,
}) => {
  await ready(page, '/subscriptions?new=1');
  let dialog = page.getByRole('dialog', { name: 'Abo eintragen' });
  await dialog.getByLabel('Name').fill('Streaming');
  await dialog.getByLabel('Betrag').fill('12,99');
  await dialog.getByLabel('Abbuchung am').fill('2026-10-15');
  await save(page);

  await ready(page, '/subscriptions?new=1');
  dialog = page.getByRole('dialog', { name: 'Abo eintragen' });
  await dialog.getByLabel('Name').fill('Gym Cancún');
  await dialog.getByLabel('Betrag').fill('600,00');
  await dialog.getByLabel('Abbuchung am').fill('2026-10-01');
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await dialog.getByLabel('Währung', { exact: true }).selectOption('MXN');
  await save(page);

  // Euro in the head's figure, pesos in the line below it; the two are never added together.
  await expect(page.getByTestId('total-month')).toHaveText(/12,99\s€/);
  await expect(page.getByTestId('total-month')).not.toContainText(/MXN|MX\$/);
  await expect(page.getByTestId('total-month-other')).toContainText(/MXN|MX\$/);
  await expect(page.getByTestId('total-month-other')).toHaveText(/600[.,]00/);
});
