import { expect, test, type Page } from '@playwright/test';
import { moreFields, ready, showAllWidgets } from './helpers';
import { primaryActions } from './primaries';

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

async function addAccount(page: Page, name: string, opening: string) {
  await ready(page, '/finance?tab=accounts');
  await page.getByRole('button', { name: 'Konto eintragen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Kontoname').fill(name);
  await dialog.getByLabel('Anfangssaldo').fill(opening);
  await save(page);
}

test.describe('Finance: transfers, splits, year, outlook', () => {
  test('a transfer moves money between accounts and is neither income nor expense', async ({
    page,
  }) => {
    await addAccount(page, 'Sparkonto', '1000,00');

    // C23: the empty bookings page offers one verb; transfers live on "Konten".
    await ready(page, '/finance?tab=accounts');
    // One primary on "Konten": the head's "Buchung eintragen"; "Konto eintragen" is secondary (round 6, U13).
    await expect(page.getByRole('button', { name: 'Konto eintragen' })).toBeVisible();
    // Identity 4.0: on the phone the page's one action is the plus of the bottom bar, no filled button in the page.
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      expect(await primaryActions(page)).toEqual([]);
      await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Buchung eintragen');
    } else expect(await primaryActions(page)).toEqual(['Buchung eintragen']);
    await page.getByRole('button', { name: 'Umbuchung', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Umbuchung' });
    await dialog.getByLabel('Von Konto').selectOption({ label: 'Girokonto' });
    await dialog.getByLabel('Auf Konto').selectOption({ label: 'Sparkonto' });
    await dialog.getByLabel('Betrag').fill('250,00');
    await save(page);

    await ready(page, '/finance?tab=accounts');
    await expect(page.getByTestId('balance-Girokonto')).toHaveText(/\u2212250,00\s€/);
    await expect(page.getByTestId('balance-Sparkonto')).toHaveText(/1\.250,00\s€/);

    await ready(page, '/finance?tab=overview');
    await expect(page.getByTestId('kpi-expense')).toHaveText(/0,00\s€/);
    await expect(page.getByTestId('kpi-income')).toHaveText(/0,00\s€/);
  });

  test('the history tab shows a calm empty state without enough data', async ({ page }) => {
    await ready(page, '/finance?tab=trend');
    await expect(page.getByTestId('net-worth-empty')).toContainText('Noch zu wenig Verlauf');
    // One primary per view: the empty state holds the filled step, the head's action steps back (round 6).
    // On the phone the plus of the bottom bar is the one action, no filled button in the page.
    const phone = (page.viewportSize()?.width ?? 1280) < 900;
    await expect.poll(() => primaryActions(page)).toEqual(phone ? [] : ['Buchung eintragen']);
    await page.getByTestId('net-worth-empty').getByRole('button').click();
    await expect(page.getByRole('dialog', { name: 'Buchung eintragen' })).toBeVisible();
  });

  test('a booking can be split over two categories', async ({ page }) => {
    await ready(page, '/finance?new=1');
    const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
    await dialog.getByLabel('Betrag').fill('50,00');
    await dialog.getByLabel('Empfänger / Titel').fill('Drogerie');
    await moreFields(page);
    await dialog.getByRole('button', { name: 'Auf mehrere Kategorien aufteilen' }).click();
    await dialog.getByLabel('Teil 1').selectOption({ label: 'Lebensmittel' });
    await dialog.getByLabel('Betrag').nth(1).fill('32,00');
    await dialog.getByLabel('Teil 2').selectOption({ label: 'Sonstiges' });
    await dialog.getByLabel('Betrag').nth(2).fill('18,00');
    await expect(dialog.getByRole('status')).toContainText('genau den Betrag');
    await save(page);

    await ready(page, '/finance?tab=transactions');
    await expect(page.getByRole('listitem').filter({ hasText: /^Drogerie/ })).toContainText(
      '2 Kategorien',
    );
    await ready(page, '/finance?tab=overview');
    await expect(page.getByTestId('kpi-expense')).toHaveText(/50,00\s€/);
  });

  test('a split that does not add up is not saved', async ({ page }) => {
    await ready(page, '/finance?new=1');
    const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
    await dialog.getByLabel('Betrag').fill('50,00');
    await moreFields(page);
    await dialog.getByRole('button', { name: 'Auf mehrere Kategorien aufteilen' }).click();
    await dialog.getByLabel('Betrag').nth(1).fill('10,00');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toContainText('zu verteilen');
  });

  test('the year view sums twelve months', async ({ page }) => {
    await ready(page, '/finance?tab=overview&period=year&year=2026');
    await expect(page.getByTestId('year-label')).toHaveText('2026');
    // The first tab names what it shows: "Jahr" here, never "Monat" above the year (follow-up of the polish round).
    const tabs = page.getByRole('navigation', { name: 'Bereich' });
    await expect(tabs.getByRole('button', { name: 'Jahr', exact: true })).toBeVisible();
    await expect(tabs.getByRole('button', { name: 'Monat', exact: true })).toHaveCount(0);
    await expect(page.getByTestId('year-income')).toBeVisible();
    // Amounts in the month table stand right-aligned in tabular figures (polish p1: the class never matched).
    const cell = page.getByTestId('year-months').locator('tbody td').first();
    await expect(cell).toHaveCSS('text-align', 'right');
    await expect(cell).toHaveCSS('font-variant-numeric', 'tabular-nums');
    // December has not come yet (fixed clock: September): a dash, not 0,00 € (polish p2).
    await expect(page.getByTestId('year-months').locator('tbody tr').last()).not.toContainText(
      '0,00',
    );
    await page.getByRole('button', { name: 'Vorheriges Jahr' }).click();
    await expect(page.getByTestId('year-label')).toHaveText('2025');
  });

  test('the outlook lists a repeating booking and a horizon switch', async ({ page }) => {
    await ready(page, '/finance?new=1');
    const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
    await dialog.getByLabel('Betrag').fill('800,00');
    await dialog.getByLabel('Empfänger / Titel').fill('Miete');
    await moreFields(page);
    await dialog.getByLabel('Datum').fill('2026-09-01');
    await moreFields(page);
    await dialog.getByLabel('Wiederholen').selectOption({ label: 'Monatlich' });
    await save(page);

    await ready(page, '/finance?tab=overview');
    // "Ausblick" is a folded block under "Was noch kommt" (package 6): no sentence of its own; open, it holds the
    // horizon switch, the curve and the list.
    const toggle = page.getByTestId('forecast-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await page.getByRole('button', { name: '30 Tage' }).click();
    const outlook = page.getByTestId('forecast');
    await expect(outlook.getByRole('listitem').filter({ hasText: 'Miete' })).toContainText(
      '01.10.2026',
    );
  });
});
