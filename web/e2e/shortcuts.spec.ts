import { expect, test, type Page } from '@playwright/test';
import { dismissNotices, ready } from './helpers';

test.beforeEach(({ page }) => dismissNotices(page));

const SHORTCUTS = '/settings/general#shortcuts';

/** Records `key` on the button of one action (click, then press). */
async function record(page: Page, testId: string, key: string) {
  const button = page.getByTestId(testId);
  await button.click();
  await expect(button).toHaveAttribute('data-hotkey-recording', 'true');
  await page.keyboard.press(key);
}

// @desktop: keys are a desktop feature
test.describe('desktop', { tag: '@desktop' }, () => {
  test('T then T opens the timer, T then R the calculator', async ({ page }) => {
    await ready(page, '/');
    // Right after load the list of active tools is still being read: a chord that early finds no tool and
    // does nothing (no person types that fast). Repeat the chord until the shortcuts are armed.
    await expect(async () => {
      await page.keyboard.press('t');
      await page.keyboard.press('t');
      await expect(page.getByRole('dialog', { name: 'Timer & Stoppuhr' })).toBeVisible({
        timeout: 1000,
      });
    }).toPass({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.press('t');
    await page.keyboard.press('r');
    await expect(page.getByRole('dialog', { name: 'Rechner' })).toBeVisible();
  });

  test('a tool that is off has no chord', async ({ page }) => {
    await ready(page, '/');
    await page.keyboard.press('t');
    await page.keyboard.press('w'); // Würfel & Zufall is off by default
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('the T chord is not taken while typing', async ({ page }) => {
    await ready(page, '/settings/general');
    const name = page.getByRole('textbox').first();
    await name.focus();
    await page.keyboard.type('tt');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('an F-key works inside a text field and types nothing', async ({ page }) => {
    await ready(page, '/settings/general');
    const field = page.getByRole('textbox').first();
    await field.focus();
    await page.keyboard.press('F10'); // Cockpit
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('cockpit-grid')).toBeVisible();
    await page.keyboard.press('F10'); // and back
    await expect(page.getByTestId('cockpit-grid')).toHaveCount(0);
    await ready(page, '/settings/general');
    await page.getByRole('textbox').first().focus();
    await page.keyboard.press('F2'); // Neu erfassen
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('F3 opens the palette, which shows the key behind an action', async ({ page }) => {
    await ready(page, '/');
    await page.keyboard.press('F3');
    const palette = page.getByRole('dialog', { name: 'Suchen' });
    await expect(palette).toBeVisible();
    await page.getByRole('combobox').fill('Timer');
    const option = palette.getByRole('option', { name: /Werkzeug: Timer/ }).first();
    await expect(option).toContainText('F8');
    await expect(option).toContainText('T T');
  });

  test('rebind a key in the settings; afterwards it works and the sheet lists it', async ({
    page,
  }) => {
    await ready(page, SHORTCUTS);
    // F9 belongs to the calculator: refused with a text, nothing moves.
    await record(page, 'shortcut-today', 'F9');
    await expect(page.getByTestId('shortcut-message')).toContainText('gehört schon');
    await expect(page.getByTestId('shortcut-today')).toContainText('Keine Taste'); // F6/F7 start free
    // A key of the browser is refused too.
    await record(page, 'shortcut-today', 'F5');
    await expect(page.getByTestId('shortcut-message')).toContainText('Browser');
    // Free the key, then take it.
    await page.getByRole('button', { name: /^Entfernen: .*Rechner/ }).click();
    await record(page, 'shortcut-today', 'F9');
    await expect(page.getByTestId('shortcut-today')).toContainText('F9');

    await ready(page, '/settings');
    await page.keyboard.press('F6');
    await expect(page).toHaveURL(/\/settings/); // F6 is not taken by default
    await page.keyboard.press('F9');
    await expect(page).toHaveURL(/\/$/);

    await page.keyboard.press('?');
    const sheet = page.getByRole('dialog', { name: 'Tastenkürzel' });
    await expect(sheet).toContainText('Funktionstasten');
    await expect(sheet).toContainText('Zur Übersicht (Heute)');
    await expect(sheet.locator('kbd', { hasText: /^F9$/ })).toBeVisible();
    await expect(sheet).toContainText('dann R'); // chords of the tools that are on
  });

  test('Alt+L switches the reading aid, but never inside a text field', async ({ page }) => {
    await ready(page, '/settings/general');
    const html = page.locator('html');
    await page.getByRole('textbox').first().focus();
    await page.keyboard.press('Alt+KeyL');
    await expect(html).not.toHaveAttribute('data-read-aid', /.*/);
    await page.locator('main').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('Alt+KeyL');
    await expect(html).toHaveAttribute('data-read-aid', /.+/);
    await page.keyboard.press('Alt+KeyL');
    await expect(html).not.toHaveAttribute('data-read-aid', /.*/);
  });

  test('single-key shortcuts can be switched off; F-keys stay', async ({ page }) => {
    await ready(page, SHORTCUTS);
    const toggle = page.getByRole('switch', { name: 'Einbuchstaben-Kürzel' });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await ready(page, '/');
    await page.keyboard.press('n');
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.press('F2');
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('a key recorder keeps the key to itself while it records', async ({ page }) => {
    await ready(page, SHORTCUTS);
    await page.getByTestId('shortcut-today').click();
    await page.keyboard.press('F10'); // would toggle the cockpit; the recorder takes it
    await expect(page.getByTestId('shortcut-message')).toContainText('gehört schon');
  });
});

test('the section works without keys: remove and restore a key by tapping', async ({ page }) => {
  await ready(page, SHORTCUTS);
  // The section is a lazy chunk: wait for its rows first, `count()` below does not wait.
  const timer = page.getByTestId('shortcut-tool-timer');
  await expect(timer).toContainText('F8');
  // On the phone the keys wait behind one line.
  const fold = page.getByTestId('shortcuts-group-keys');
  if (await fold.count()) await fold.locator('summary').click();
  await page.getByRole('button', { name: /^Entfernen: .*Timer/ }).click();
  await expect(timer).toContainText('Keine Taste');
  await page.getByRole('button', { name: /^Standard: .*Timer/ }).click();
  await expect(timer).toContainText('F8');
  await expect(page.getByTestId('shortcut-voice')).toContainText('F4');
  await expect(page.getByTestId('shortcut-chords')).toContainText('Rechner');
});
