import { expect, test, type Page } from '@playwright/test';
import { openEditor } from './money-helpers';
import { enable, ready } from './helpers';

/** UI round 6 (docs/qa/round-6), branch fix/ui6-modules-plan: the findings that only a real layout shows. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

async function addTodo(page: Page, title: string) {
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  await page.getByRole('dialog').getByLabel('Titel').fill(title);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
    .click();
  await expect(page.getByRole('checkbox', { name: title })).toBeVisible();
}

async function editTodo(
  page: Page,
  title: string,
  edit: (dialog: ReturnType<Page['getByRole']>) => Promise<void>,
) {
  await openEditor(page, page.getByRole('button', { name: new RegExp(`^${title}`) }));
  const dialog = page.getByRole('dialog');
  await edit(dialog);
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Opens a view of the page: on a narrow phone a view that does not fit the row is behind „Weitere ▾“ (QA 7 HD4). */
async function openView(page: Page, name: string) {
  const tab = page.getByRole('button', { name, exact: true });
  if (!(await tab.isVisible())) {
    await page.getByTestId('tabs-more').click();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
    return;
  }
  await tab.click();
}

/** Text decoration and colour of a row title next to the given checkbox. */
const titleLook = (page: Page, name: string) =>
  page
    .getByRole('checkbox', { name, exact: true })
    .locator('xpath=ancestor::li[1]')
    .locator('[data-row]')
    .first()
    .locator(':scope > :first-child')
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { line: s.textDecorationLine };
    });

test('U02: an open subtask under a done parent is not struck through', async ({ page }) => {
  await ready(page, '/todos');
  await addTodo(page, 'Vorräte prüfen');
  await editTodo(page, 'Vorräte prüfen', async (dialog) => {
    await dialog.getByLabel('Unteraufgabe hinzufügen').fill('Schritt 2');
    await dialog.getByLabel('Unteraufgabe hinzufügen').press('Enter');
    await expect(dialog.getByRole('checkbox', { name: 'Schritt 2' })).toBeVisible();
  });
  await page.getByRole('checkbox', { name: 'Vorräte prüfen', exact: true }).click();
  await openView(page, 'Erledigt');
  await expect(page.getByRole('checkbox', { name: 'Schritt 2' })).not.toBeChecked();
  expect((await titleLook(page, 'Vorräte prüfen')).line).toBe('line-through');
  expect((await titleLook(page, 'Schritt 2')).line).toBe('none');
});

// @phone: phone layout
test(
  'U21: on the phone an overdue row (in „Heute“) gives its width to the title; "Auf heute" is in the menu',
  { tag: '@phone' },
  async ({ page }) => {
    await ready(page, '/todos');
    await addTodo(page, 'Alte Sache mit einem langen Titel');
    await editTodo(page, 'Alte Sache', (dialog) =>
      dialog.getByLabel('Fällig am').fill('2026-09-01'),
    );
    // QA 8 H1: an overdue ToDo is today's matter – no „Wartet noch“ group, it stands in „Heute“.
    await expect(page.locator('[data-group="overdue"]')).toHaveCount(0);
    const group = page.locator('[data-group="today"]');
    await expect(group).toHaveCount(1);
    await expect(group.getByRole('button', { name: 'Auf heute', exact: true })).toBeHidden();
    const width = await group
      .getByRole('button', { name: /^Alte Sache/ })
      .evaluate((el) => el.getBoundingClientRect().width);
    // 256: the shared DoneTick is drawn at 26 px (the old ToDos tick at 24), so the title gives up those 2 px.
    expect(width).toBeGreaterThanOrEqual(256);

    await group.getByRole('button', { name: 'Weitere Aktionen' }).click();
    // „Auf heute“ without the planner; with it „Heute“ among the due dates (T9) – both set only the date.
    await page.getByRole('menuitem', { name: /^(Auf heute|Heute)$/ }).click();
    await expect(group.getByRole('listitem').filter({ hasText: 'Alte Sache' })).not.toContainText(
      'fällig',
    );
  },
);

test('U09: the habits page has one filled button', async ({ page }) => {
  await enable(page, 'habits');
  await ready(page, '/habits?new=1');
  const dialog = page.getByRole('dialog', { name: 'Gewohnheit eintragen' });
  await dialog.getByRole('button', { name: 'Wasser trinken' }).click();
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('habit-card')).toHaveCount(1);
  const filled = await page
    .locator('main button:visible')
    .evaluateAll((els) => els.filter((el) => /_primary_/.test(el.className)).length);
  expect(filled).toBeLessThanOrEqual(1);
});
