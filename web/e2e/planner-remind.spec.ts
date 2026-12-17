import { expect, test, type Page } from '@playwright/test';
import { planEnter, ready, showPreview } from './helpers';

/**
 * Planner „Erinnern um …“: ⋯ → „Erinnern um …“ → a time → the row shows the bell with the time and lies „fest“ on its
 * day; „Keine Erinnerung“ takes it away again. The notification itself is covered by unit tests (`remind.test.ts`).
 */

/** Deterministic "today": Monday 2026-11-09, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-09T10:00:00'));
  await showPreview(page);
});

async function enablePlanner(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          for (const id of ['todos', 'planner'])
            tx.objectStore('_modules').put({
              id,
              enabled: true,
              dataPolicy: null,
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

const rowOf = (page: Page, title: string) =>
  page.getByTestId('day-2026-11-09').locator('li').filter({ hasText: title }).first();

test.describe('Planer: Erinnern um', { tag: '@desktop' }, () => {
  test('⋯ → „Erinnern um …“ → a time: the row shows it; „Keine Erinnerung“ takes it away', async ({
    page,
  }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-11-09');
    await planEnter(page, 'Pfand 15min');
    await expect(rowOf(page, 'Pfand')).toBeVisible();

    await rowOf(page, 'Pfand').getByRole('button', { name: 'Aktionen für Pfand' }).click();
    await page.getByRole('menuitem', { name: 'Erinnern um …' }).click();
    const dialog = page.getByRole('dialog', { name: 'Erinnern an „Pfand“' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Uhrzeit').fill('16:30');
    await dialog.getByRole('button', { name: 'Erinnern', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Erinnerung um 16:30.' }),
    ).toBeVisible();
    await expect(rowOf(page, 'Pfand').getByLabel('Erinnerung um 16:30')).toBeVisible();

    await rowOf(page, 'Pfand').getByRole('button', { name: 'Aktionen für Pfand' }).click();
    await page.getByRole('menuitem', { name: 'Erinnern um …' }).click();
    await expect(dialog.getByLabel('Uhrzeit')).toHaveValue('16:30');
    await dialog.getByRole('button', { name: 'Keine Erinnerung' }).click();
    await expect(rowOf(page, 'Pfand').getByLabel('Erinnerung um 16:30')).toHaveCount(0);
  });
});
