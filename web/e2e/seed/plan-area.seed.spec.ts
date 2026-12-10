import { expect } from '@playwright/test';
import { test } from './helpers';
import { DESKTOP, openPage, PHONE, startSeeded } from './guards';
import { checkPlanPage, visibleFields, type PageRule } from './planArea';

/**
 * The plan area after package 0b-4 of UI audit 2026-11, first half (Kalender, ToDos): see `planArea.ts` for what a
 * page has to hold. The stimulus measurement reads only the entry route of a module, so the other tabs and views of
 * the two pages are listed here.
 *
 * Colour above the fold: ToDos holds the area's limit of ten (the list dots of T1 and the due rows of QA 8 H1 raise it). The calendar's month names every entry of a named
 * calendar by a mark in that calendar's colour (the colour is the calendar, always beside its title), so its limit is
 * its own and only says "not more than today"; every other mark, line and badge is neutral.
 */
const PAGES: PageRule[] = [
  // 27 (maintainer, 2026-12-02, #1268): QA round 7 Ü14 – a ToDo the plan put off past its deadline stands on its plan
  // day, so the month shows a few more marks. 28 (2026-12-10): one more since QA 8 H1 (#1441, due ToDos on their day).
  { path: '/calendar', colouredMax: 28, tabsMin: 2, figure: false, action: true },
  { path: '/calendar?view=week', colouredMax: 24, tabsMin: 2, figure: false, action: true },
  { path: '/calendar?view=agenda', colouredMax: 24, tabsMin: 2, figure: false, action: true },
  { path: '/calendar?tab=reminders', colouredMax: 10, tabsMin: 2, figure: false, action: true },
  // No figure on the seed's day: the seeded planner laid every thing of today on a later day, and what is left in the
  // Heute view waits with a passed date – never part of today's number (QA 7 Ü6/T3); an empty day shows no zero.
  // T1 (CONCEPT ui-ideas-2026-12): „Alle“ and the board's cards show their list as a hue dot (a name for a screen reader,
  // a word under „Bilder: Aufgeräumt“); the adopted design goes before the limit (decision 2026-12-08). QA 8 H1 (#1441):
  // what is due today or overdue stands in „Heute“, so the seed's rows (and their dots) fill the fold: 15, 15 and 22 as
  // measured in CI (the board's phone width is the larger). The board is 23 since 2026-12-10: one more mark above the fold
  // on the desktop width, measured on `develop` after #1441.
  { path: '/todos', colouredMax: 15, tabsMin: 2, figure: false, action: true },
  { path: '/todos?view=today', colouredMax: 15, tabsMin: 2, figure: false, action: true },
  { path: '/todos?view=board', colouredMax: 23, tabsMin: 2, figure: false, action: true },
];

for (const theme of process.env.PLAN_SHOTS ? (['light', 'dark'] as const) : (['light'] as const)) {
  test.describe(`plan area on tone steps (Identity 4.0, package 0b-4), ${theme}`, () => {
    test.use({ colorScheme: theme });
    test.setTimeout(180_000);

    test.describe('desktop', () => {
      test.use({ viewport: DESKTOP, seeded: { scale: 'medium', desktop: true, preview: true } });
      test('Kalender and ToDos: no frames, tabs, one action, nothing cut', async ({ page }) => {
        await startSeeded(page);
        const seen: Record<string, unknown> = {};
        for (const rule of PAGES)
          seen[rule.path] = await checkPlanPage(page, rule, { phone: false, theme });
        console.log(`plan area desktop ${theme}: ${JSON.stringify(seen)}`);
      });
    });

    test.describe('phone', () => {
      test.use({
        viewport: PHONE,
        isMobile: true,
        hasTouch: true,
        seeded: { scale: 'medium', preview: true },
      });
      test('Kalender and ToDos: content from y ≤ 220 px, plus is the action, nothing cut', async ({
        page,
      }) => {
        await startSeeded(page, { phone: true });
        const seen: Record<string, unknown> = {};
        for (const rule of PAGES)
          seen[rule.path] = await checkPlanPage(page, rule, { phone: true, theme });
        console.log(`plan area phone ${theme}: ${JSON.stringify(seen)}`);
      });
    });
  });
}

/**
 * The two click paths of the package: "Aufgabe eintragen" and "Termin eintragen" are the head's action (or the plus)
 * + typing + Enter. The appointment dialog shows at most five fields, the rest is folded with its values named.
 */
test.describe('click paths: one click, a title, Enter', () => {
  test.describe('desktop', () => {
    test.use({ viewport: DESKTOP, seeded: { scale: 'small', desktop: true, preview: true } });

    test('"Aufgabe eintragen" in the head, a title, Enter: the task is in the list', async ({
      page,
    }) => {
      await startSeeded(page);
      await openPage(page, '/todos');
      // The page has no field of its own any more: the head's action is the entry.
      await expect(page.locator('main form')).toHaveCount(0);
      // Click 1 of at most 2.
      await page.locator('[data-page-action]').click();
      const dialog = page.getByRole('dialog', { name: 'Aufgabe eintragen' });
      await expect(dialog).toBeVisible();
      expect(await visibleFields(page), 'visible fields of a new task').toBe(1);
      // The title has the focus: typing and Enter is all that is left.
      await page.keyboard.type('Wächter-Aufgabe 0b-4');
      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole('listitem').filter({ hasText: 'Wächter-Aufgabe 0b-4' }).first(),
      ).toBeVisible();
    });

    test('ToDos is master–detail on a wide page: a row shows the task in the panel, "Bearbeiten" opens its dialog', async ({
      page,
    }) => {
      await startSeeded(page);
      await openPage(page, '/todos');
      // The first row is shown from the start, and marked in the list.
      const panel = page.getByTestId('task-detail');
      await expect(panel).toBeVisible();
      await expect(page.locator('main [data-row][aria-current="true"]')).toHaveCount(1);
      // Another row: the panel follows, no dialog opens (a visible one: „Wartet noch“ starts folded below „Heute“).
      const second = page.locator('main [data-row]:visible').nth(1);
      const title = (await second.locator('span').first().innerText()).trim();
      await second.click();
      await expect(panel.getByRole('heading', { level: 2 })).toHaveText(title);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await panel.getByRole('button', { name: 'Bearbeiten' }).click();
      await expect(page.getByRole('dialog', { name: 'Aufgabe bearbeiten' })).toBeVisible();
      await page.keyboard.press('Escape');
      // The board has no panel: its four columns take the page.
      await openPage(page, '/todos?view=board');
      await expect(page.getByTestId('task-detail')).toHaveCount(0);
    });

    test('"Termin eintragen" in the head, a title, Enter: the appointment is in the month', async ({
      page,
    }) => {
      await startSeeded(page);
      await openPage(page, '/calendar?view=day');
      await page.locator('[data-page-action]').click();
      const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
      await expect(dialog).toBeVisible();
      expect(await visibleFields(page), 'visible fields of a new appointment').toBeLessThanOrEqual(
        5,
      );
      // What the folded fields will save stands beside "Mehr Felder".
      await expect(dialog.getByTestId('more-fields-summary')).toContainText('Einmalig');
      await page.keyboard.type('Wächter-Termin 0b-4');
      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Wächter-Termin 0b-4/ }).first()).toBeVisible();
    });
  });

  test.describe('phone', () => {
    test.use({
      viewport: PHONE,
      isMobile: true,
      hasTouch: true,
      seeded: { scale: 'small', preview: true },
    });

    test('the plus opens the task sheet; a title and Enter save it', async ({ page }) => {
      await startSeeded(page, { phone: true });
      await openPage(page, '/todos');
      await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Aufgabe');
      await page.getByTestId('bottom-plus').tap();
      const dialog = page.getByRole('dialog', { name: 'Aufgabe eintragen' });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel('Titel').fill('Wächter-Aufgabe am Handy');
      await page.keyboard.press('Enter');
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole('listitem').filter({ hasText: 'Wächter-Aufgabe am Handy' }).first(),
      ).toBeVisible();
    });

    test('"Auf morgen" is the first entry of a task\'s menu (QA 7 T10)', async ({ page }) => {
      await startSeeded(page, { phone: true });
      await openPage(page, '/todos');
      await page.locator('main').getByRole('button', { name: 'Weitere Aktionen' }).first().tap();
      await expect(page.getByRole('menuitem').first()).toHaveText('Auf morgen');
    });

    test('the plus opens the appointment sheet; its foot with "Speichern" stays on screen while the fields scroll', async ({
      page,
    }) => {
      await startSeeded(page, { phone: true });
      await openPage(page, '/calendar');
      await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Termin');
      await page.getByTestId('bottom-plus').tap();
      const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
      await expect(dialog).toBeVisible();
      expect(await visibleFields(page), 'visible fields of a new appointment').toBeLessThanOrEqual(
        5,
      );
      // The day is written in the app's format and has a row of its own: nothing of it is cut.
      const dayField = dialog.getByLabel('Datum', { exact: true });
      await expect(dayField).toHaveValue('29.09.2026');
      expect(
        await dayField.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth),
        'the date fits its field',
      ).toBe(true);
      // Every field open: the sheet is longer than the screen now.
      await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).tap();
      await expect(dialog.getByRole('textbox', { name: 'Ort' })).toBeVisible();
      const foot = dialog.locator('[data-form-actions]');
      await expect(foot).toHaveCSS('position', 'sticky');
      const save = dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ });
      for (const top of [0, 9999]) {
        await dialog.evaluate((el, y) => el.scrollTo(0, y), top);
        const box = (await save.boundingBox())!;
        expect(box.y, `"Speichern" on screen at scroll ${top}`).toBeGreaterThan(0);
        expect(box.y + box.height, `"Speichern" on screen at scroll ${top}`).toBeLessThanOrEqual(
          PHONE.height,
        );
      }
    });
  });
});
