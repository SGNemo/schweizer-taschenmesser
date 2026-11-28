import { expect, test } from '@playwright/test';
import { mockWeather, pickWeatherPlace } from './weather-mock';

/**
 * "Bilder" (living scenes, package 0): "Aufgeräumt" chosen in the setup assistant applies at once, gives the
 * overview's weather card its plain variant (the porthole beside the figures) and survives a reload.
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

test('"Aufgeräumt" in the setup: the weather card is plain, and a reload keeps it', async ({
  page,
}) => {
  await mockWeather(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Einrichtung' });
  // A fresh installation sees it among the first questions, right after the basics.
  await expect(dialog.getByText('Frage 1 von 5')).toBeVisible();
  await dialog.getByRole('button', { name: 'Weiter' }).click(); // basics
  await expect(dialog.getByText('Frage 2 von 5')).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();
  // The current value is preselected; a choice applies at once.
  await expect(dialog.getByRole('radio', { name: 'Verspielt' })).toBeChecked();
  await dialog.getByRole('radio', { name: 'Aufgeräumt' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-pictures', 'tidy');
  await dialog.getByRole('button', { name: 'Weiter' }).click();
  await expect(dialog.getByText('Frage 3 von 5')).toBeVisible();
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Später fortsetzen' }).click();
  await expect(dialog).toHaveCount(0);

  expect(await pickWeatherPlace(page)).toBe(true);
  await page.goto('/');
  // "Ruhig" shows only the first cards; "Ausführlich" brings the weather card onto a fresh overview.
  await page.getByRole('button', { name: 'Ausführlich' }).click();
  const card = page.getByTestId('widget-weather:today').getByTestId('weather-widget');
  await expect(card).toHaveAttribute('data-variant', 'porthole');
  await expect(card.getByTestId('weather-scene')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-pictures', 'tidy');
  await expect(card).toHaveAttribute('data-variant', 'porthole');
  await page.goto('/settings/darstellung#appearance--pictures');
  await expect(page.getByRole('radio', { name: 'Aufgeräumt' })).toBeChecked();
});
