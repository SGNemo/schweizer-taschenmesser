import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers';

/** The calendar's phone layout applies below a 40 rem page (QA 8 K1); the pixel-7 project is a phone. */
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;

/** Opens the page menu "⋯" and picks `entry`. */
async function pageMenu(page: Page, entry: string) {
  await page.getByRole('button', { name: 'Weitere Aktionen', exact: true }).first().click();
  await page.getByRole('menuitem', { name: entry }).click();
}

test.describe('Calendar: year, agenda and week numbers (plan group)', () => {
  test('the year view lists twelve months and jumps to a day', async ({ page }) => {
    // QA 8 K2: the phone has no year view; its month picker is tested in calendar-swipe.spec.ts.
    test.skip(isPhone(page), 'the year view is a PC view');
    await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
    await ready(page, '/calendar?view=year&date=2026-11-03');
    await expect(page.getByRole('region', { name: 'Dezember' })).toBeVisible();
    await page
      .getByRole('region', { name: 'Dezember' })
      .getByRole('button', { name: /24\. Dezember/ })
      .click();
    await expect(page).toHaveURL(/view=day&date=2026-12-24/);
  });

  test('the month view shows the week number column (PC); the phone names the week in its title', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
    await ready(page, '/calendar?view=month&date=2026-11-03');
    if (!isPhone(page)) {
      await expect(page.getByRole('rowheader', { name: '45' }).first()).toBeVisible();
      return;
    }
    await expect(page.locator('main table')).toBeVisible();
    await expect(page.getByRole('rowheader')).toHaveCount(0);
    await page.getByRole('button', { name: 'Woche', exact: true }).click();
    await expect(page.locator('main h2')).toHaveText('KW 45 · 2.11.–8.11.');
  });

  test('the agenda view opens', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
    await ready(page, '/calendar?view=agenda&date=2026-11-03');
    await expect(page.getByRole('button', { name: 'Agenda', pressed: true })).toBeVisible();
  });
});

/** Six untimed entries on Thursday 5 Nov, timed blocks at 08:00 (today) and 07:30 (Wednesday), straight into IndexedDB. */
async function busyWeek(page: Page) {
  await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
  await ready(page, '/calendar');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const env = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          const tx = db.transaction(['calendar_event'], 'readwrite');
          const store = tx.objectStore('calendar_event');
          for (let i = 0; i < 6; i++)
            store.put({
              id: `allday${i}`,
              title: `Ganztags ${i + 1}`,
              allDay: true,
              startDate: '2026-11-05',
              ...env,
            });
          // A daily entry in another week: written quietly, without the own-event surface.
          for (let d = 16; d <= 20; d++)
            store.put({
              id: `daily${d}`,
              title: 'Täglich',
              allDay: true,
              startDate: `2026-11-${d}`,
              ...env,
            });
          // Next week has a timed entry too, so its entries are still loaded when coming back.
          store.put({
            id: 'nextweek',
            title: 'Nächste Woche',
            allDay: false,
            startDate: '2026-11-11',
            startTime: '12:00',
            endTime: '13:00',
            ...env,
          });
          store.put({
            id: 'early',
            title: 'Frühstart',
            allDay: false,
            startDate: '2026-11-03',
            startTime: '08:00',
            endTime: '09:00',
            ...env,
          });
          store.put({
            id: 'earlier',
            title: 'Halb acht',
            allDay: false,
            startDate: '2026-11-04',
            startTime: '07:30',
            endTime: '08:30',
            ...env,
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

const thursdayCell = (page: Page) =>
  page.locator('main td', { has: page.getByRole('button', { name: /^Donnerstag, 5\. November/ }) });

test.describe('Calendar: month lines, all-day pane, phone toolbar (UI round 6: S03, S04, U25)', () => {
  test.describe('desktop', () => {
    test.use({ viewport: { width: 1600, height: 1000 } });
    test.skip(({ isMobile }) => isMobile, 'month lines and the hour grid are desktop layouts');

    test('a month cell names three entries as lines, the rest as "+n weitere" that opens the day', async ({
      page,
    }) => {
      await busyWeek(page);
      await page.goto('/calendar?view=month&date=2026-11-03');
      const cell = thursdayCell(page);
      await expect(cell.getByRole('button', { name: /^Ganztags/ })).toHaveCount(3);
      // Lines, not pills: no entry has a pill edge. One-off own events keep a soft surface; a daily repeat has none.
      const borderWidths = await cell
        .getByRole('button', { name: /^Ganztags/ })
        .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopWidth));
      expect(borderWidths.every((w) => w === '0px')).toBe(true);
      const daily = page
        .locator('main td', { has: page.getByRole('button', { name: /^Dienstag, 17\. November/ }) })
        .getByRole('button', { name: 'Täglich' });
      await expect(daily).toBeVisible();
      expect(await daily.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
        'rgba(0, 0, 0, 0)',
      );
      await cell.getByRole('button', { name: '+3 weitere' }).click();
      await expect(page).toHaveURL(/view=day&date=2026-11-05/);
    });

    test('the all-day pane holds three entries per day, and no timed block hides under it', async ({
      page,
    }) => {
      await busyWeek(page);
      await page.goto('/calendar?view=week&date=2026-11-03');
      const grid = page.getByRole('group', { name: 'Zeitraster' });
      const pane = grid.getByRole('group', { name: 'Ganztägig und ohne Uhrzeit' });
      await expect(pane.getByRole('button', { name: /^Ganztags/ })).toHaveCount(3);
      await expect(pane.getByRole('button', { name: /^\+3 weitere, Donnerstag/ })).toBeVisible();
      const early = grid.getByRole('button', { name: /Frühstart/ });
      const earlier = grid.getByRole('button', { name: /Halb acht/ });
      await expect(early).toBeVisible();
      const paneBox = (await pane.boundingBox())!;
      // The grid opens on the full hour before a block that crosses its top edge (07:30–08:30 → 07:00).
      await expect
        .poll(async () => (await earlier.boundingBox())!.y)
        .toBeGreaterThanOrEqual(paneBox.y + paneBox.height - 1);
      expect((await early.boundingBox())!.y).toBeGreaterThanOrEqual(paneBox.y + paneBox.height - 1);
      // Eight full hours stay visible inside the grid.
      const body = grid.locator('div[class*="tgBody"]');
      const { height, hour } = await body.evaluate((el) => ({
        height: el.clientHeight,
        hour: el.scrollHeight / 24,
      }));
      expect(height).toBeGreaterThanOrEqual(8 * hour - 1);
      // After next week and back via "Heute" the grid opens the same way (the new range's entries load late).
      await page.locator('main').getByRole('button', { name: 'Weiter', exact: true }).click();
      await expect(page).toHaveURL(/date=2026-11-10/);
      await page.getByRole('button', { name: 'Heute', exact: true }).click();
      await expect(earlier).toBeVisible();
      await expect
        .poll(async () => {
          const top = (await pane.boundingBox())!;
          return (await earlier.boundingBox())!.y - (top.y + top.height);
        })
        .toBeGreaterThanOrEqual(-1);
      await pane.getByRole('button', { name: /^\+3 weitere, Donnerstag/ }).click();
      await expect(page).toHaveURL(/view=day&date=2026-11-05/);
      // The day view shows every untimed entry of the day.
      await expect(
        page
          .getByRole('group', { name: 'Ganztägig und ohne Uhrzeit' })
          .getByRole('button', { name: /^Ganztags/ }),
      ).toHaveCount(6);
    });
  });

  test.describe('narrow day columns (UI audit 2026-11, AE4)', () => {
    test.use({ viewport: { width: 1440, height: 900 } });
    test.skip(({ isMobile }) => isMobile, 'the hour grid is a desktop layout');

    test('overlapping entries fold into a stack with "+n" that opens the day', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await ready(page, '/calendar');
      await page.evaluate(
        () =>
          new Promise<void>((resolve, reject) => {
            const open = indexedDB.open('taschenmesser');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
              const db = open.result;
              const env = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
              const tx = db.transaction(['calendar_event'], 'readwrite');
              const store = tx.objectStore('calendar_event');
              ['Elternsprechtag', 'Zahnreinigung', 'Geburtstagsfeier', 'Schwimmtraining'].forEach(
                (title, i) =>
                  store.put({
                    id: `overlap${i}`,
                    title,
                    allDay: false,
                    startDate: '2026-11-04',
                    startTime: '12:00',
                    endTime: '13:00',
                    ...env,
                  }),
              );
              store.put({
                id: 'alone',
                title: 'Einzeltermin Werkstatt',
                allDay: false,
                startDate: '2026-11-05',
                startTime: '12:00',
                endTime: '13:00',
                ...env,
              });
              tx.oncomplete = () => {
                db.close();
                resolve();
              };
              tx.onerror = () => reject(tx.error);
            };
          }),
      );
      await page.goto('/calendar?view=week&date=2026-11-03');
      const grid = page.getByRole('group', { name: 'Zeitraster' });
      const stack = grid.locator('[data-date="2026-11-04"] [data-stack]');
      await expect(stack).toHaveAttribute('data-stack', '4');
      // One hour holds two rows: two entries are named, the other two are "+2".
      const rows = stack.getByRole('button', { name: /12:00/ });
      await expect(rows).toHaveCount(2);
      await expect(rows.first()).toHaveAttribute('title', /12:00–13:00 Elternsprechtag/);
      const stackBox = (await stack.boundingBox())!;
      for (const row of await rows.all()) {
        const box = (await row.boundingBox())!;
        expect(box.y + box.height).toBeLessThanOrEqual(stackBox.y + stackBox.height + 0.5);
      }
      // A block on its own shows whole lines only: the title's height is a multiple of its line height.
      const title = grid
        .getByRole('button', { name: /Einzeltermin Werkstatt/ })
        .locator('span[class*="tgTitle"]');
      const lines = await title.evaluate(
        (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
      );
      expect(Math.abs(lines - Math.round(lines))).toBeLessThan(0.05);
      await stack.getByRole('button', { name: /^\+2 weitere, Mittwoch/ }).click();
      await expect(page).toHaveURL(/view=day&date=2026-11-04/);
      // The day's column is wide: every entry is a block of its own again.
      const day = page.getByRole('group', { name: 'Zeitraster' });
      await expect(day.locator('[data-stack]')).toHaveCount(0);
      await expect(day.getByRole('button', { name: /12:00/ })).toHaveCount(4);
    });
  });

  test.describe('phone', () => {
    test.use({ viewport: { width: 412, height: 915 } });

    test('a month cell never shows a cut text fragment', async ({ page }) => {
      await busyWeek(page);
      await page.goto('/calendar?view=month&date=2026-11-03');
      await expect(thursdayCell(page)).toBeVisible();
      const cut = await page.locator('main table td').evaluateAll((cells) =>
        cells.flatMap((td) =>
          [...td.querySelectorAll<HTMLElement>('span, button')]
            .filter(
              (el) =>
                el.children.length === 0 &&
                (el.textContent ?? '').trim() !== '' &&
                getComputedStyle(el).visibility !== 'hidden' &&
                el.offsetParent !== null &&
                // only a box that clips its text can cut it (a day number's touch strip overflows on purpose)
                getComputedStyle(el).overflowX === 'hidden' &&
                (el.scrollWidth > el.clientWidth + 1 ||
                  (el.textContent ?? '').trim().endsWith('…')),
            )
            .map((el) => el.textContent),
        ),
      );
      expect(cut).toEqual([]);
      // Thursday (six entries) shows the number alone, no marks and no „+n“ (QA 7 HD5).
      // The number is CSS content of `data-count`, not text in the day's button (WCAG 2.5.3 label in name).
      await expect(
        thursdayCell(page).getByTestId('month-dots').locator('[data-count]'),
      ).toHaveAttribute('data-count', '6');
      await expect(thursdayCell(page)).not.toContainText('+');
    });

    test('QA 8 K1: two rows of 44 px – ‹ title › ⋯, then Monat | Woche | Agenda; „Heute“ only away from today', async ({
      page,
    }) => {
      await busyWeek(page);
      await page.goto('/calendar?view=month&date=2026-11-03');
      const main = page.locator('main');
      const views = main.getByRole('group', { name: 'Ansicht' });
      // "Mehr Felder anzeigen" moved into the "⋯" menu.
      await expect(main.getByRole('switch', { name: 'Mehr Felder anzeigen' })).toHaveCount(0);
      // Identity 4.0: the phone has no "Termin eintragen" button in the page; the plus of the bottom bar adds one.
      await expect(main.getByRole('button', { name: 'Termin eintragen' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Neu: Termin', exact: true })).toBeVisible();
      // Three views, no Tag, Jahr or Plan; today is on the screen, so no „Heute“.
      await expect(views.getByRole('button')).toHaveText(['Monat', 'Woche', 'Agenda']);
      await expect(main.getByRole('button', { name: 'Heute', exact: true })).toHaveCount(0);
      expect(await views.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const prev = (await main.getByRole('button', { name: 'Zurück', exact: true }).boundingBox())!;
      const title = (await main.locator('h2').boundingBox())!;
      const row2 = (await views.boundingBox())!;
      expect(Math.abs(prev.y + prev.height / 2 - (title.y + title.height / 2))).toBeLessThan(4);
      expect(row2.height).toBeGreaterThanOrEqual(44);
      expect(row2.y).toBeGreaterThan(prev.y + prev.height - 1);
      const table = (await main.locator('table').boundingBox())!;
      // Two rows of 44 px plus their gaps, no more.
      expect(table.y - prev.y).toBeLessThan(2 * 44 + 2 * 16 + 8);
      // Next month: „Heute“ comes back at the end of the second row, on one line with the views.
      await main.getByRole('button', { name: 'Weiter', exact: true }).click();
      const back = main.getByRole('button', { name: 'Heute', exact: true });
      await expect(back).toBeVisible();
      expect(Math.abs((await back.boundingBox())!.y - row2.y)).toBeLessThan(4);
      await back.click();
      await expect(page).toHaveURL(/date=2026-11-03/);
    });

    test('QA 8 K1: a day opens „Woche“ with that day; the strip keeps the weekday when paging', async ({
      page,
    }) => {
      await busyWeek(page);
      await page.goto('/calendar?view=month&date=2026-11-03');
      await thursdayCell(page).getByRole('button').click();
      await expect(page).toHaveURL(/view=day&date=2026-11-05/);
      await expect(page.getByRole('button', { name: 'Woche', pressed: true })).toBeVisible();
      const strip = page.getByRole('group', { name: 'Tage der Woche' });
      await expect(strip.getByRole('button')).toHaveCount(7);
      await expect(strip.getByRole('button', { pressed: true })).toHaveAccessibleName(
        /^Donnerstag, 5\. November, 6 Einträge/,
      );
      await expect(page.locator('main h3').first()).toContainText('6 Einträge');
      await expect(page.locator('main').getByText('Ganztags 1')).toBeVisible();
      // No seven-day list on the phone: Monday's entries are not on the page.
      await expect(page.locator('main').getByText('Frühstart')).toHaveCount(0);
      await page.locator('main').getByRole('button', { name: 'Weiter', exact: true }).click();
      await expect(page).toHaveURL(/date=2026-11-12/);
      await strip.getByRole('button').first().click();
      await expect(page).toHaveURL(/date=2026-11-09/);
    });

    test('QA 8 K1: „Plan“ and the calendars live in the page menu', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-11-03T10:00:00') });
      await ready(page, '/calendar?view=month&date=2026-11-03');
      await page.getByRole('button', { name: 'Weitere Aktionen', exact: true }).first().click();
      // K2: the year is the month picker behind the title, no menu entry.
      await expect(
        page.getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
      ).toBeVisible();
      await expect(page.getByRole('menuitem', { name: 'Jahr' })).toHaveCount(0);
      // No calendar yet and „Mehr Felder“ off: no „Kalender …“.
      await expect(page.getByRole('menuitem', { name: 'Kalender …' })).toHaveCount(0);
      await page.getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }).click();
      await pageMenu(page, 'Kalender …');
      // The dialog's title follows its step („Kalender verwalten“, „Kalender hinzufügen“).
      const dialog = page.getByRole('dialog');
      await expect(dialog).toHaveAccessibleName('Kalender verwalten');
      await dialog.getByRole('button', { name: 'Kalender hinzufügen' }).click();
      await dialog.getByLabel('Name').fill('Arbeit');
      await dialog.getByRole('button', { name: 'Speichern' }).click();
      const show = dialog.getByRole('switch', { name: 'Arbeit zeigen' });
      await expect(show).toHaveAttribute('aria-checked', 'true');
      await show.click();
      await expect(show).toHaveAttribute('aria-checked', 'false');
      await page.keyboard.press('Escape');
      // A hidden calendar is named under the grid; „Zeigen“ brings it back.
      const line = page.getByTestId('hidden-calendars');
      await expect(line).toContainText('1 Kalender ausgeblendet');
      await line.getByRole('button', { name: 'Zeigen' }).click();
      await expect(line).toHaveCount(0);
      // The PC's chip row is not on the phone.
      await expect(page.locator('main').getByRole('group', { name: 'Kalender' })).toHaveCount(0);
    });
  });
});
