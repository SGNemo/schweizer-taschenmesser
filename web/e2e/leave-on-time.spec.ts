import { expect, test } from '@playwright/test';
import { ready } from './helpers';

/**
 * „Losgehen“ (gap review package 3): an appointment with a travel time names when to leave in the editor and, on a
 * wide calendar page, counts down to leaving in the head. Buffer default 10 min.
 */
test('travel time: the editor names the leave time, the head counts down to leaving', async ({
  page,
  isMobile,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-03T13:00:00'));
  await ready(page, '/calendar?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Zahnarzt');
  await dialog.getByLabel('Beginn').fill('14:00');
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await dialog.getByLabel('Wegzeit').selectOption('20');
  await expect(dialog.getByText('Losgehen um 13:30, mit 10 Min Puffer.')).toBeVisible();
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toHaveCount(0);

  if (isMobile) return; // the phone keeps the countdown out of the head (F15)
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId('calendar-next')).toContainText('Losgehen 13:30 · in 30 Min');
});
