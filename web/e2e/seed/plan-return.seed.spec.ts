import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { DESKTOP, openPage, PHONE, startSeeded } from './guards';

/**
 * Planner day room 4 (CONCEPT-LINKS L6): „Ganz öffnen“ in a plan row's fan carries `from=plan&day=<d>`; the module page
 * opens the thing, the parameters leave the URL, and its existing exit – the dialog's close, „Zur Liste“, „Alle
 * Personen“ – returns to that day's room once. Seeded data: the first record of each module.
 */
const DAY = '2026-11-12';

async function firstId(page: Page, store: string): Promise<string> {
  return page.evaluate(
    (store) =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction(store).objectStore(store).getAll();
          req.onsuccess = () => {
            open.result.close();
            const row = (
              req.result as { id: string; deletedAt?: number | null; done?: boolean }[]
            ).find((r) => !r.deletedAt && !r.done);
            if (!row) reject(new Error(`no ${store}`));
            else resolve(row.id);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    store,
  );
}

/** Module, its store, and how its page closes what it opened. */
const DIALOG_PAGES: [string, string][] = [
  ['todos', 'todos_task'],
  ['invoices', 'invoices_invoice'],
  ['subscriptions', 'subscriptions_subscription'],
  ['vault', 'vault_document'],
  ['bookmarks', 'bookmarks_item'],
  ['calendar', 'calendar_event'],
];

test.describe('the way back into the plan (L6)', () => {
  test.use({ viewport: DESKTOP, seeded: { scale: 'small', desktop: true, preview: true } });
  test.setTimeout(180_000);

  test('a dialog opened from the plan closes back into that day’s room; `from` and `day` leave the URL', async ({
    page,
  }) => {
    await startSeeded(page);
    for (const [module, store] of DIALOG_PAGES) {
      const id = await firstId(page, store);
      await openPage(page, `/${module}?open=${encodeURIComponent(id)}&from=plan&day=${DAY}`);
      const dialog = page.getByRole('dialog').first();
      await expect(dialog, module).toBeVisible();
      await expect(page, module).not.toHaveURL(/[?&]from=/);
      await dialog.getByRole('button', { name: 'Schließen' }).first().click();
      // A dialog with a draft may ask first: nothing was changed here, so it closes at once.
      await expect(page, module).toHaveURL(new RegExp(`/planner\\?day=${DAY}`));
    }
  });

  test('without `from` the dialog closes on its page, as before', async ({ page }) => {
    await startSeeded(page);
    const id = await firstId(page, 'todos_task');
    await openPage(page, `/todos?open=${encodeURIComponent(id)}`);
    await page
      .getByRole('dialog')
      .first()
      .getByRole('button', { name: 'Schließen' })
      .first()
      .click();
    await expect(page).toHaveURL(/\/todos/);
  });
});

test.describe('the way back on the phone (L6)', () => {
  test.use({ viewport: PHONE, seeded: { scale: 'small', preview: true } });
  test.setTimeout(180_000);

  test('a person opened from the plan: its back control says „Zurück zum Plan“ and returns to that day’s room', async ({
    page,
  }) => {
    await startSeeded(page, { phone: true });
    const id = await firstId(page, 'people_person');
    await openPage(page, `/people?open=${encodeURIComponent(id)}&from=plan&day=${DAY}`);
    await page.getByRole('button', { name: 'Zurück zum Plan' }).click();
    await expect(page).toHaveURL(new RegExp(`/planner\\?day=${DAY}`));
  });
});
