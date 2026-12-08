import { expect } from '@playwright/test';
import { test } from './helpers';
import { DESKTOP, openPage, PHONE, startSeeded } from './guards';
import { checkPlanPage, type PageRule } from './planArea';

/**
 * The plan area after package 0b-4 of UI audit 2026-11, second part (0b-4b, list pages: Personen, Gewohnheiten,
 * Zeiterfassung, Uhr): see `planArea.ts` for what a page has to hold. Personen, Gewohnheiten and Zeiterfassung are
 * master–detail on a wide page (the maintainer's answer after 0b-4a: no reading column that leaves the window empty).
 * Zeiterfassung: "Start" in the page is its one filled button (C29), so the head's entry is not filled (`action: false`
 * skips the filled-button and plus checks of the helper; the plus is checked below).
 */
const PAGES: PageRule[] = [
  // P1 (ui-ideas-2026-12): the year strip's dots in the module's hue (a birthday within 30 days, with the chip „… in
  // den nächsten 30 Tagen“ as their legend) and the tiles' countdown rings are pictures of data.
  { path: '/people', colouredMax: 34, tabsMin: 2, figure: true, action: true },
  { path: '/habits', colouredMax: 10, tabsMin: 3, figure: true, action: true },
  // The year grid is a picture of data: a cell per day in the goal's colour, with a legend in words.
  { path: '/habits?view=history', colouredMax: 130, tabsMin: 3, figure: true, action: true },
  // Z1: the day bar's blocks, the week bars and the project plates are pictures of data, each in its project's colour
  // with the name beside it (tiles, list, sentence); "Bilder: Aufgeräumt" drops the bar and the week bars.
  { path: '/timetrack', colouredMax: 11, tabsMin: 3, figure: true, action: false },
  { path: '/timetrack?view=report', colouredMax: 10, tabsMin: 3, figure: true, action: false },
  { path: '/timetrack?view=jobs', colouredMax: 10, tabsMin: 3, figure: true, action: false },
  { path: '/clock', colouredMax: 10, tabsMin: 0, figure: true, action: true },
];

for (const theme of process.env.PLAN_SHOTS ? (['light', 'dark'] as const) : (['light'] as const)) {
  test.describe(`plan area, list pages on tone steps (package 0b-4b), ${theme}`, () => {
    test.use({ colorScheme: theme });
    test.setTimeout(180_000);

    test.describe('desktop', () => {
      test.use({ viewport: DESKTOP, seeded: { scale: 'medium', desktop: true, preview: true } });
      test('four pages: no frames, tabs, one action, nothing cut', async ({ page }) => {
        await startSeeded(page);
        const seen: Record<string, unknown> = {};
        for (const rule of PAGES)
          seen[rule.path] = await checkPlanPage(page, rule, { phone: false, theme });
        console.log(`plan lists desktop ${theme}: ${JSON.stringify(seen)}`);
      });

      test('master–detail: a row shows its entry in the panel beside the list', async ({
        page,
      }) => {
        await startSeeded(page);
        for (const [path, panel] of [
          ['/people', 'person-detail'],
          ['/habits', 'habit-detail'],
          ['/timetrack', 'session-detail'],
        ] as const) {
          await openPage(page, path);
          // The habits panel starts closed (QA 7 M3) and opens with a click on a row; the others show the first row.
          if (path === '/habits') {
            await expect(page.getByTestId(panel), path).toHaveCount(0);
            await expect(page.locator('main [aria-current="true"]'), path).toHaveCount(0);
            await page.locator('main [data-row]').first().click();
          }
          // The shown row is marked in the list; no dialog opens.
          await expect(page.getByTestId(panel), path).toBeVisible();
          await expect(page.locator('main [aria-current="true"]'), path).toHaveCount(1);
          await expect(page.getByRole('dialog'), path).toHaveCount(0);
          // "Bearbeiten" in the panel is the way into the entry's dialog.
          await page.getByTestId(panel).getByRole('button', { name: 'Bearbeiten' }).click();
          await expect(page.getByRole('dialog'), path).toBeVisible();
          await page.keyboard.press('Escape');
        }
        // A row of "Offene Geschenke" leads to its person: the list of people with that person's panel.
        await openPage(page, '/people');
        await page
          .getByRole('link', { name: 'Offene Geschenke' })
          .or(page.getByRole('button', { name: 'Offene Geschenke' }))
          .first()
          .click();
        await page.locator('main li [data-row]').first().click();
        await expect(page.getByTestId('person-detail')).toBeVisible();
      });
    });

    test.describe('phone', () => {
      test.use({
        viewport: PHONE,
        isMobile: true,
        hasTouch: true,
        seeded: { scale: 'medium', preview: true },
      });
      test('four pages: content from y ≤ 220 px, plus is the action, nothing cut', async ({
        page,
      }) => {
        await startSeeded(page, { phone: true });
        const seen: Record<string, unknown> = {};
        for (const rule of PAGES)
          seen[rule.path] = await checkPlanPage(page, rule, { phone: true, theme });
        console.log(`plan lists phone ${theme}: ${JSON.stringify(seen)}`);
        // Zeiterfassung: the plus adds a past entry, "Start" stays the page's own button.
        await openPage(page, '/timetrack');
        await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Zeit');
        // One entry per view: on "Projekte" the plus adds a project.
        await openPage(page, '/timetrack?view=jobs');
        await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Projekt');
      });
    });
  });
}
