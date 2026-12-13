import { expect, test, type Locator, type Page } from '@playwright/test';
import { ready } from './helpers';

/**
 * QA 8 K2: on the phone a sideways swipe over the month grid or the week strip turns the period; the title opens
 * „Monat wählen“. Real touch through CDP, so the pointer events carry `pointerType: touch` and the browser applies
 * `touch-action` as on a device.
 */

/** A touch drag from (x, y) by (dx, dy) in eight steps. */
async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', px: number, py: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }],
    });
  await touch('touchStart', x, y);
  for (let i = 1; i <= 8; i += 1) await touch('touchMove', x + (dx * i) / 8, y + (dy * i) / 8);
  await touch('touchEnd', 0, 0);
  await cdp.detach();
}

/** A swipe to the left that starts on `target` (at its centre, or at `x` if given). */
async function swipeLeftOn(page: Page, target: Locator, x?: number) {
  const box = (await target.boundingBox())!;
  await drag(page, x ?? box.x + box.width / 2, box.y + box.height / 2, -150, 6);
}

/** One timed entry on Tuesday 3 Nov 2026, straight into IndexedDB. */
async function oneEntry(page: Page) {
  await ready(page, '/calendar');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['calendar_event'], 'readwrite');
          tx.objectStore('calendar_event').put({
            id: 'swipe-row',
            title: 'Zahnarzt',
            allDay: false,
            startDate: '2026-11-03',
            startTime: '10:00',
            endTime: '11:00',
            createdAt: 1,
            updatedAt: 1,
            deviceId: 'e2e',
            deletedAt: null,
            _f: {},
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

const title = (page: Page) => page.locator('main h2[aria-live]');

for (const vp of [
  { width: 412, height: 915 },
  { width: 360, height: 640 },
]) {
  test.describe(`Calendar on the phone: swipe and month picker (QA 8 K2) · ${vp.width} × ${vp.height}`, () => {
    test.use({ viewport: vp, hasTouch: true, isMobile: true });

    test('a swipe to the left on a day cell shows the next month and does not open the day', async ({
      page,
    }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await ready(page, '/calendar?view=month&date=2026-11-03');
      await expect(title(page)).toContainText('November 2026');
      const cell = page.getByRole('button', { name: /^Mittwoch, 11\. November/ });
      await swipeLeftOn(page, cell);
      await expect(title(page)).toContainText('Dezember 2026');
      await expect(page).toHaveURL(/view=month&date=2026-12-01/);
      await expect(page.getByTestId('swipe-month')).toBeVisible();
      // To the right: back.
      const area = page.getByTestId('swipe-month');
      const box = (await area.boundingBox())!;
      await drag(page, box.x + box.width * 0.3, box.y + box.height / 2, 150, -4);
      await expect(title(page)).toContainText('November 2026');
    });

    test('a swipe to the left on the week strip shows the next week', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await ready(page, '/calendar?view=week&date=2026-11-03');
      await expect(title(page)).toContainText('KW 45');
      await swipeLeftOn(page, page.getByTestId('strip-day').nth(3));
      await expect(title(page)).toContainText('KW 46');
      await expect(page).toHaveURL(/view=week&date=2026-11-10/);
    });

    test('a swipe from the screen edge, a slanted drag and a short one change nothing', async ({
      page,
    }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await ready(page, '/calendar?view=month&date=2026-11-03');
      const area = page.getByTestId('swipe-month');
      const box = (await area.boundingBox())!;
      const y = box.y + box.height / 2;
      // The outer 24 px belong to Android's back gesture.
      await drag(page, vp.width - 10, y, -150, 0);
      await drag(page, box.x + box.width * 0.7, y, -100, 60);
      await drag(page, box.x + box.width * 0.7, y, -40, 0);
      // eslint-disable-next-line no-restricted-syntax -- absence: a swipe that counted would have navigated
      await page.waitForTimeout(200);
      await expect(title(page)).toContainText('November 2026');
      await expect(page).toHaveURL(/date=2026-11-03/);
    });

    test('a vertical drag on the strip scrolls; a swipe over a row of the day list changes no week', async ({
      page,
    }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await oneEntry(page);
      await page.goto('/calendar?view=week&date=2026-11-03');
      const row = page.locator('main li', { hasText: 'Zahnarzt' });
      await expect(row).toBeVisible();
      await swipeLeftOn(page, row);
      // eslint-disable-next-line no-restricted-syntax -- absence: a swipe that counted would have navigated
      await page.waitForTimeout(300);
      await expect(page).toHaveURL(/date=2026-11-03/);
      await expect(title(page)).toContainText('KW 45');

      // A long page, so there is something to scroll.
      await page.evaluate(() => {
        const pad = document.createElement('div');
        pad.style.height = '2000px';
        document.querySelector('main')!.append(pad);
      });
      const strip = page.getByTestId('strip-day').nth(3);
      const before = (await strip.boundingBox())!.y;
      await drag(page, vp.width / 2, before + 20, 4, -200);
      await expect.poll(async () => (await strip.boundingBox())!.y).toBeLessThan(before - 50);
      await expect(page).toHaveURL(/date=2026-11-03/);
    });

    test('„Monat wählen“: two taps from September to March, one more for another year', async ({
      page,
    }) => {
      await page.clock.install({ time: new Date('2026-09-29T10:00:00') });
      await ready(page, '/calendar?view=month&date=2026-09-29');
      const open = page.getByRole('button', { name: /September 2026/ });
      const box = (await open.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      // Tap 1: the title; tap 2: „März“.
      await open.click();
      const sheet = page.getByRole('dialog', { name: 'Monat wählen' });
      await expect(sheet.getByTestId('pick-month')).toHaveCount(12);
      await expect(sheet.getByRole('button', { name: 'September', pressed: true })).toBeVisible();
      // The current month is told by aria-current (and an underline), not by colour alone.
      await expect(sheet.locator('[aria-current="date"]')).toHaveText('September');
      await sheet.getByRole('button', { name: 'März' }).click();
      await expect(sheet).toHaveCount(0);
      await expect(title(page)).toContainText('März 2026');
      await expect(page).toHaveURL(/view=month&date=2026-03-01/);

      // Another year: title, ›, month.
      await page.getByRole('button', { name: /März 2026/ }).click();
      await sheet.getByRole('button', { name: 'Nächstes Jahr' }).click();
      await expect(sheet).toContainText('2027');
      await sheet.getByRole('button', { name: 'Januar' }).click();
      await expect(page).toHaveURL(/date=2027-01-01/);

      // „Heute“ returns to today.
      await page.getByRole('button', { name: /Januar 2027/ }).click();
      await sheet.getByRole('button', { name: 'Heute' }).click();
      await expect(page).toHaveURL(/date=2026-09-29/);
    });

    test('`?view=year` shows the month on the phone; the page menu has no „Jahr“', async ({
      page,
    }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await ready(page, '/calendar?view=year&date=2026-11-03');
      await expect(title(page)).toContainText('November 2026');
      await expect(page.getByTestId('month-day').first()).toBeVisible();
      await page.getByRole('button', { name: 'Weitere Aktionen', exact: true }).first().click();
      await expect(
        page.getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
      ).toBeVisible();
      await expect(page.getByRole('menuitem', { name: 'Jahr' })).toHaveCount(0);
    });
  });
}
