import { expect, test, type Page } from '@playwright/test';
import { audit, enable, fake } from './exchangeHelpers';

/**
 * Device exchange package 4, against the fake shell: „Zwischenablage senden“ on the phone (read only on the tap; an
 * app's „vertraulich“ mark asks first), several files as one group line, and a dropped folder said with its way out.
 * Always navigated inside the app (the fake lives in the page).
 */

/** Navigates inside the running app, keeping the fake shell's state. */
async function inApp(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function phone(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await enable(page, 'android');
  await inApp(page, '/exchange');
  await expect(page.getByRole('button', { name: 'Zwischenablage senden' })).toBeVisible();
}

test('phone: the clipboard goes as a clipboard card; a confidential one only after „Senden“', async ({
  page,
}) => {
  await phone(page);
  await fake(page, 'setClipboard', 'Milch, Brot, Kaffee');
  await page.getByRole('button', { name: 'Zwischenablage senden' }).click();
  const list = page.getByRole('log');
  await expect(list.getByText('Milch, Brot, Kaffee')).toBeVisible();
  await expect(list.getByText(/von dir · Zwischenablage/)).toBeVisible();
  await expect(list.getByText('Angekommen')).toBeVisible({ timeout: 10_000 });

  // marked confidential by its app: asked first, the text is never shown
  await fake(page, 'setClipboard', 'PIN 4711', true);
  await page.getByRole('button', { name: 'Zwischenablage senden' }).click();
  await expect(page.getByText('Die App hat das als vertraulich markiert. Senden?')).toBeVisible();
  await expect(page.getByText('PIN 4711')).toHaveCount(0);
  await audit(page, 'clipboard confidential');
  await page.getByRole('button', { name: 'Nicht senden' }).click();
  await expect(page.getByTestId('exchange-clip-note')).toHaveText('Nichts gesendet.');
  await expect(page.getByText('PIN 4711')).toHaveCount(0);

  await page.getByRole('button', { name: 'Zwischenablage senden' }).click();
  await page
    .getByRole('group', { name: 'Die App hat das als vertraulich markiert. Senden?' })
    .getByRole('button', { name: 'Senden', exact: true })
    .click();
  await expect(list.getByText('PIN 4711')).toBeVisible();

  // nothing on the clipboard: said calmly
  await fake(page, 'setClipboard', null);
  await page.getByRole('button', { name: 'Zwischenablage senden' }).click();
  await expect(page.getByTestId('exchange-clip-note')).toHaveText(
    'In der Zwischenablage ist gerade kein Text.',
  );
});

test('phone: five photos at once get one group line, not a line per file', async ({ page }) => {
  await phone(page);
  const photos = ['IMG_1.jpg', 'IMG_2.jpg', 'IMG_3.jpg', 'IMG_4.jpg', 'huge-video.mp4'];
  await fake(page, 'pickNext', photos);
  // the phone's plus in the bottom bar (QA 7), named after what it adds
  await page.getByTestId('bottom-plus').click();
  await expect(page.getByTestId('exchange-file-note')).toHaveText(
    '4 Dateien gehen an deinen PC. Eine Datei passt gerade nicht mehr hinein – auf dem Handy warten höchstens 2 GB auf einmal.',
  );
  await expect(page.getByTestId('exchange-file')).toHaveCount(4);
  await audit(page, 'group line');

  // the share target says the same in one line
  await fake(page, 'shareFiles', 5);
  await inApp(page, '/share?files=5&left=0');
  await page.getByRole('button', { name: 'An deinen PC senden' }).click();
  await expect(page.getByTestId('share-files-note')).toContainText('5 Dateien gehen an deinen PC.');
});

test('PC: several dropped files get one group line', async ({ page }) => {
  await enable(page, 'desktop');
  await inApp(page, '/exchange');
  await page.getByRole('button', { name: 'Austausch einschalten' }).click();
  await expect(page.getByTestId('exchange-device')).toContainText('erreichbar');
  await page.getByTestId('exchange-drop').evaluate((el) => {
    const data = new DataTransfer();
    for (const n of ['a.pdf', 'b.pdf', 'c.pdf']) data.items.add(new File(['x'], n));
    el.dispatchEvent(
      new DragEvent('dragover', { dataTransfer: data, bubbles: true, cancelable: true }),
    );
    el.dispatchEvent(
      new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByTestId('exchange-file-note')).toHaveText('3 Dateien gehen an dein Handy.');
});
