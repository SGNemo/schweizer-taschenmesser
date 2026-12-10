import { expect, test, type Page } from '@playwright/test';
import { audit, enable, fake } from './exchangeHelpers';

/**
 * Device exchange package 3, against the fake shell: files another app shared go to the PC from the share page
 * (Teilen → Nemo → „An deinen PC senden“, three taps), a shared link goes the same way, and „An dein Handy
 * senden“ from the notes, the bookmarks and the browser lays an outgoing card.
 */

const card = (page: Page, text: string) =>
  page.getByTestId('exchange-file').filter({ hasText: text });

/** Navigates inside the running app (as the share target does), keeping the fake shell's state. */
async function inApp(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function pcOn(page: Page, also: string[]) {
  await enable(page, 'desktop', also);
  await page.goto('/exchange');
  await page.getByRole('button', { name: 'Austausch einschalten' }).click();
  await expect(page.getByTestId('exchange-device')).toContainText('erreichbar');
}

test('phone: three shared photos go to the PC in one tap from the share page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enable(page, 'android');
  // the shell holds the shared files while the app runs: the share page opens without a reload
  await fake(page, 'shareFiles', 3);
  await inApp(page, '/share?files=3&left=0');
  await expect(page.getByTestId('shared-files')).toHaveText('3 Dateien');
  await audit(page, 'share files');
  await page.getByRole('button', { name: 'An deinen PC senden' }).click();
  await expect(page.getByTestId('share-files-note')).toContainText('3 Dateien gehen an deinen PC.');
  await expect(page.getByRole('button', { name: 'An deinen PC senden' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Austausch öffnen' }).click();
  for (const n of ['Foto-1.jpg', 'Foto-2.jpg', 'Foto-3.jpg'])
    await expect(card(page, n)).toContainText('Angekommen', { timeout: 10_000 });
});

test('phone: a shared link goes to the PC first of the ways, as a link card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enable(page, 'android');
  await inApp(
    page,
    `/share?${new URLSearchParams({ title: 'Rezept', text: 'https://example.org/r' })}`,
  );
  await page.getByRole('button', { name: 'An deinen PC senden' }).click();
  await expect(page.getByTestId('share-device-note')).toContainText('Liegt für deinen PC bereit.');
  await page.goto('/exchange');
  await expect(page.getByText('example.org', { exact: true })).toBeVisible();
});

test('PC: „An Pixel 7 senden“ from a note, a bookmark and the browser lays a card each', async ({
  page,
}) => {
  // a PC window also in the touch project (the phone layout has no page action), like the phone tests set theirs
  await page.setViewportSize({ width: 1280, height: 900 });
  await pcOn(page, ['notes', 'bookmarks', 'browser']);

  // the fake shell lives in the page: every step navigates inside the app (a reload starts it afresh)
  // notes: the page's „⋯“
  await inApp(page, '/notes');
  await page.locator('[data-page-action]').click();
  await expect(page.getByRole('textbox', { name: 'Text der Seite' })).toBeVisible();
  await page.getByLabel('Titel der Seite').fill('Einkauf');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Milch und Brot');
  await page
    .getByTestId('note-row')
    .filter({ hasText: 'Einkauf' })
    .getByRole('button', { name: 'Seite: weitere Aktionen' })
    .click();
  await page.getByRole('menuitem', { name: 'An Pixel 7 senden' }).click();
  await expect(page.getByText(/Liegt für dein Handy bereit/).first()).toBeVisible();

  // bookmarks: the item's „⋯“
  await inApp(page, '/bookmarks?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Fahrplan');
  await dialog.getByLabel('Adresse (Link)').fill('https://example.org/fahrplan');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole('group', { name: 'Merkliste' })
    .getByRole('listitem')
    .filter({ has: page.getByText('Fahrplan', { exact: true }) })
    .getByRole('button', { name: 'Weitere Aktionen' })
    .click();
  await page.getByRole('menuitem', { name: 'An Pixel 7 senden' }).click();

  // browser: the page menu, for a normal tab
  await inApp(page, '/browser');
  const address = page.getByLabel('Adresse oder Suchbegriff');
  await address.fill('example.com');
  await address.press('Enter');
  await page.locator('main').getByRole('button', { name: 'Weitere Aktionen' }).click();
  await page.getByRole('button', { name: 'An Pixel 7 senden' }).click();

  await inApp(page, '/exchange');
  await expect(page.getByText(/^Einkauf/)).toBeVisible();
  await expect(page.getByText('example.org/fahrplan')).toBeVisible();
  await expect(page.getByText('https://example.com/')).toBeVisible();
  await audit(page, 'cards from modules');
});
