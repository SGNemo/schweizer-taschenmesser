import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { showPreview } from './helpers';

// Planner day room, package 1b: the focus round runs at the next step of the room. Monday 2026-11-09, invented data.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-09T10:00:00'));
  await showPreview(page);
});

async function enable(page: Page) {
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

async function enter(page: Page, text: string) {
  const field = page.getByRole('textbox', { name: 'Eintragen oder sagen', exact: true });
  await expect(field).toBeVisible();
  await field.focus();
  await page.keyboard.insertText(text);
  await page.keyboard.press('Enter');
  await expect(field).toHaveValue('');
}

async function axe(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const)
  test(`the round at the next step: start, fold with Esc, back, „Fertig“ (${scheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await enable(page);
    await page.goto('/planner');
    await enter(page, 'Steuer sortieren');
    await enter(page, 'Blumen gießen');
    const next = page.getByRole('region', { name: 'Als Nächstes' });
    const later = page.getByRole('region', { name: /^Heute noch/ });
    await expect(later.getByRole('checkbox')).toHaveCount(1);
    // A fresh page: the field's own refocus after storing a thing cannot race the round's focus.
    await page.reload();
    await expect(later.getByRole('checkbox')).toHaveCount(1);
    const things = ['Steuer sortieren', 'Blumen gießen'];
    const first = (await next.textContent())?.includes(things[0]!) ? things[0]! : things[1]!;
    const second = things.find((x) => x !== first)!;
    // One tap starts the minimum round in place.
    await page.getByRole('button', { name: `Anfangen · 5 Min: ${first}`, exact: true }).click();
    await expect(next.getByRole('timer')).toHaveText(/05:00|04:5\d/);
    await expect(next.getByRole('button', { name: 'Fertig', exact: true })).toBeFocused();
    if (process.env.ROUND_SHOTS)
      await page.screenshot({
        path: `${process.env.ROUND_SHOTS}/round-${test.info().project.name}-${scheme}.png`,
      });
    await axe(page);
    // Esc folds the view, the round runs on: one line leads back.
    await page.keyboard.press('Escape');
    await expect(next.getByRole('timer')).toHaveCount(0);
    const back = page.getByRole('button', { name: 'Zur Runde', exact: true });
    await expect(back).toBeVisible();
    await axe(page);
    await back.click();
    await next.getByRole('button', { name: 'Fertig', exact: true }).click();
    // Done through its source; the next row moves up.
    await expect(next).toContainText(second);
    await expect(next.getByRole('timer')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Zur Runde', exact: true })).toHaveCount(0);
  });
