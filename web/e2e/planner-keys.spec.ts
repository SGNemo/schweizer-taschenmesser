import { expect, test, type Page } from '@playwright/test';
import { planEnter, ready, showPreview } from './helpers';

/**
 * QA 7 package 9 (P16, P17): the planner by keyboard. `M` opens „Verschieben …“ with the focus on today, Space ticks
 * the focused row, `[` / `]` page the week in the overview, and `?` lists the planner's keys.
 */

/** Deterministic "today": Wednesday 2026-12-02, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T10:00:00'));
  await showPreview(page);
});

async function enablePlanner(
  page: Page,
  opts: { appointment?: boolean; tasks?: readonly string[] } = {},
) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    ({ appointment, tasks }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const stamp = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          const tx = db.transaction(
            ['_modules', 'calendar_event', 'todos_list', 'todos_task'],
            'readwrite',
          );
          // Open ToDos without a date: the planner holds them under „Noch ohne Tag“ (QA 7 P18).
          if (tasks.length)
            tx.objectStore('todos_list').put({ id: 'inbox', name: 'Eingang', order: 0, ...stamp });
          for (const title of tasks)
            tx.objectStore('todos_task').put({
              id: `e2e-${title}`,
              listId: 'inbox',
              title,
              done: false,
              priority: 0,
              order: 0,
              estimateMin: 30,
              ...stamp,
            });
          for (const id of ['todos', 'planner', ...(appointment ? ['calendar'] : [])])
            tx.objectStore('_modules').put({ id, enabled: true, dataPolicy: null, ...stamp });
          // One appointment today, 15–16 h (QA 7 P28).
          if (appointment)
            tx.objectStore('calendar_event').put({
              id: 'e2e-friseur',
              title: 'Friseur',
              allDay: false,
              startDate: '2026-12-02',
              startTime: '15:00',
              endTime: '16:00',
              ...stamp,
            });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { appointment: !!opts.appointment, tasks: opts.tasks ?? [] },
  );
}

async function enter(page: Page, text: string) {
  const field = page.getByRole('textbox', { name: 'Was steht an?', exact: true });
  await field.fill(text);
  await field.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Liegt auf' })).toBeVisible();
  await expect(field).toHaveValue('');
}

const rowOf = (page: Page, title: string) =>
  page.getByTestId('day-2026-12-02').locator('li').filter({ hasText: title }).first();

test.describe('Planer: Tastatur (QA 7 P16, P17)', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'keyboard: desktop');
  });

  test('in the day: Space ticks the focused row, ←/→ leave it closed', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    await enter(page, 'Keller 30min');
    const row = page.locator('main li').filter({ hasText: 'Keller' }).first();
    const main = row.locator('[data-row]');
    await main.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    await expect(main).not.toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press(' ');
    await expect(row.getByRole('checkbox')).toBeChecked();
  });

  test('in the overview and „Noch ohne Tag“: Space ticks the focused row instead of opening it', async ({
    page,
  }) => {
    await enablePlanner(page, { tasks: ['Steuer'] });
    await ready(page, '/planner?week=2026-11-30');
    await enter(page, 'Keller 30min');
    await rowOf(page, 'Keller').locator('[data-row]').focus();
    await page.keyboard.press(' ');
    await expect(page.getByRole('status').filter({ hasText: 'Erledigt' }).first()).toBeVisible();
    await expect(rowOf(page, 'Keller')).toHaveCount(0);
    const toggle = page.locator('[data-group="wait"] h2').getByRole('button');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    const steuer = page.locator('[data-group="wait"] li').filter({ hasText: 'Steuer' }).first();
    const main = steuer.locator('[data-row]');
    await main.focus();
    await page.keyboard.press(' ');
    await expect(steuer).toHaveCount(0);
  });

  test('M on a row: the move sheet opens with the focus on today', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-11-30');
    await enter(page, 'Keller 30min');
    await rowOf(page, 'Keller').locator('[data-row]').focus();
    await page.keyboard.press('m');
    const dialog = page.getByRole('dialog', { name: 'Verschieben: Keller' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Heute', exact: true })).toBeFocused();
  });

  test('`]` and `[` page the week in the overview, never before this week', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-11-30');
    const label = page.getByTestId('band-row');
    await expect(label).toContainText('KW 49');
    await page.locator('main h1').click();
    await page.keyboard.press(']');
    await expect(label).toContainText('KW 50');
    await page.keyboard.press('[');
    await expect(label).toContainText('KW 49');
    await page.keyboard.press('[');
    await expect(label).toContainText('KW 49');
    // The four weeks name their months (P21).
    await page.getByTestId('grid-switch').getByRole('button', { name: '4 Wochen' }).click();
    await expect(label).toContainText('30. Nov. – 27. Dez.');
  });

  test('`?` lists the planner keys', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner');
    // Bare `/planner` redirects into today's room, and the arrival puts the focus into the field: wait for it, so the
    // click below is not undone by it (a `?` would then be typed into the field).
    await expect(page.getByRole('textbox', { name: 'Was steht an?', exact: true })).toBeFocused();
    await page.locator('main h1').click();
    await page.keyboard.press('?');
    const sheet = page.getByRole('dialog', { name: 'Tastenkürzel' });
    await expect(
      sheet.getByRole('heading', { name: 'Planer (auf der Planer-Seite)' }),
    ).toBeVisible();
    await expect(sheet).toContainText('Zeile abhaken (Erledigt)');
    await expect(sheet).toContainText('Nächster Tag; in der Übersicht: nächste Woche');
  });
});

test.describe('Planer: Auswahl und Termine (QA 7 P18, P28)', () => {
  test('„Auswählen“ in „Noch ohne Tag“: several things onto one day, one undo', async ({
    page,
  }) => {
    await enablePlanner(page, { tasks: ['Keller', 'Fenster', 'Steuer'] });
    await ready(page, '/planner?week=2026-11-30');
    const toggle = page.locator('[data-group="wait"] h2').getByRole('button');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    await page.getByTestId('wait-select').click();
    await page.getByRole('checkbox', { name: /Keller/ }).check();
    await page.getByRole('checkbox', { name: /Fenster/ }).check();
    await expect(page.getByRole('region', { name: 'Auswahl' })).toContainText('2');
    await page.getByRole('button', { name: 'Auf einen Tag …' }).click();
    const dialog = page.getByRole('dialog', { name: 'Verschieben: 2 Dinge' });
    await expect(dialog.getByRole('button', { name: 'Heute', exact: true })).toBeFocused();
    await dialog.getByRole('button', { name: 'Fr 4.', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: '2 Dinge liegen auf Fr' }),
    ).toBeVisible();
  });

  test('an appointment’s ⋯ has „Verschieben …“; the calendar moves it, the undo brings it back', async ({
    page,
  }) => {
    await enablePlanner(page, { appointment: true });
    await ready(page, '/planner?day=2026-12-02');
    await page.getByRole('button', { name: /Aktionen für Friseur/ }).click();
    await page.getByRole('menuitem', { name: 'Verschieben …' }).click();
    const dialog = page.getByRole('dialog', { name: 'Verschieben: Friseur' });
    await dialog.getByRole('button', { name: 'Morgen', exact: true }).click();
    const toast = page.getByRole('status').filter({ hasText: 'Friseur liegt auf Do' });
    await expect(toast).toBeVisible();
    const startOf = () =>
      page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const open = indexedDB.open('taschenmesser');
            open.onsuccess = () => {
              const r = open.result
                .transaction('calendar_event')
                .objectStore('calendar_event')
                .get('e2e-friseur');
              r.onsuccess = () => resolve((r.result as { startDate: string }).startDate);
            };
          }),
      );
    await expect.poll(startOf).toBe('2026-12-03');
    await toast.getByRole('button', { name: 'Rückgängig' }).click();
    await expect.poll(startOf).toBe('2026-12-02');
  });
});

/** W5 (QA 7 P9): „Plan einfügen“ – one folding row per target, the first one open. */
test.describe('Plan einfügen: kurz und klar (W5)', () => {
  test('12 lines on 4 targets: at most 8 rows before unfolding; „Übernehmen“ in sight at 1440 × 900', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'the desktop measure');
    await page.setViewportSize({ width: 1440, height: 900 });
    await enablePlanner(page);
    await ready(page, '/planner');
    await enter(page, 'Altes Ding 30min');
    const text = [
      'Mittwoch',
      '- Pfand wegbringen',
      '- Wäsche waschen',
      '- Küche aufräumen',
      'Donnerstag',
      '- Flur saugen',
      '- Fenster putzen',
      '- Keller',
      'Freitag',
      '- Steuer',
      '- Blogpost',
      '- Einkaufen',
      'Nächste Wochen',
      '- Garage',
      '- Dachboden',
      '- Fahrrad',
    ].join('\n');
    const field = page.getByRole('textbox', { name: 'Was steht an?', exact: true });
    await field.click();
    await field.evaluate((el, text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    }, text);
    const dialog = page.getByRole('dialog', { name: 'Plan einfügen' });
    const folds = dialog.locator('button[aria-expanded]');
    await expect(folds.first()).toHaveText(/Heute · Mi 2\. · 3 Dinge/);
    await expect(folds.first()).toHaveAttribute('aria-expanded', 'true');
    await expect(folds).toHaveCount(5);
    const missing = dialog.getByTestId('paste-missing');
    await expect(missing.getByRole('button')).toHaveText(
      'Steht nicht im Text · 1 Ding · bleibt, wie es ist',
    );
    await expect(missing.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await expect(missing).toContainText('Was nicht im Text steht, auf später legen');
    await expect(missing).toContainText('1 Ding wandert zu „Nächste Wochen“');
    const rows = (await folds.count()) + (await dialog.locator('li:visible').count());
    expect(rows).toBeLessThanOrEqual(8);
    const apply = dialog.getByRole('button', { name: 'Übernehmen', exact: true });
    await expect(apply).toBeEnabled();
    await expect(apply).toBeInViewport({ ratio: 1 });
    // Unfolding shows the lines of that target.
    await folds.nth(1).click();
    await expect(folds.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByRole('checkbox', { name: /Keller/ })).toBeVisible();
    await apply.click();
    await expect(dialog).toHaveCount(0);
  });

  test('a disabled „Übernehmen“ says why', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop');
    await enablePlanner(page);
    await ready(page, '/planner');
    await page.getByRole('button', { name: 'Weitere Optionen', exact: true }).first().click();
    await page.getByRole('menuitem', { name: 'Plan einfügen …' }).click();
    const dialog = page.getByRole('dialog', { name: 'Plan einfügen' });
    await expect(dialog.getByRole('button', { name: 'Übernehmen', exact: true })).toBeDisabled();
    await expect(dialog.getByTestId('paste-why')).toHaveText('Noch nichts zu legen.');
  });
});

/** QA 7 P29: on the phone no empty band between the day's date line and the line under it. */
test.describe('Planer am Handy: kein leeres Band (P29)', () => {
  test('the over-line follows the date line closely', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone');
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    for (const line of ['Keller 2h heute', 'Steuer 3h heute', 'Fenster 3h heute'])
      await planEnter(page, line);
    const head = page.getByRole('heading', { name: 'Mittwoch, 2. Dezember', level: 2 });
    const over = page.getByTestId('planner-over-line');
    await expect(over).toBeVisible();
    const a = (await head.boundingBox())!;
    const b = (await over.boundingBox())!;
    expect(b.y - (a.y + a.height)).toBeLessThan(40);
  });
});

/** Day and week are two levels with at most two history entries; Esc and `W` switch, back equals the visible control. */
test.describe('Planer: Tag und Woche als zwei Ebenen', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'keyboard: desktop');
  });

  test('„Woche“ and „Tag öffnen“ pop instead of piling up history', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    await expect(page.getByTestId('room-nav')).toBeVisible();
    await page.getByTestId('to-week').click();
    await expect(page).toHaveURL(/[?&]week=/);
    await expect(page.getByTestId('band-row')).toBeVisible();
    await page.getByTestId('open-day').click();
    await expect(page).toHaveURL(/[?&]day=2026-12-02/);
    await page.getByTestId('to-week').click();
    await expect(page).toHaveURL(/[?&]week=/);
    await page.goBack();
    await expect(page).toHaveURL(/[?&]day=2026-12-02/);
    await expect(page.getByTestId('room-nav')).toBeVisible();
    await page.goBack();
    await expect(page).not.toHaveURL(/\/planner/);
  });

  test('Esc: room to week, and in the week back to the room', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    await page.locator('main h1').click();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/[?&]week=/);
    await expect(page.getByTestId('band-row')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/[?&]day=2026-12-02/);
    await expect(page.getByTestId('room-nav')).toBeVisible();
  });

  test('a day opened from „4 Wochen“: Esc goes back to the four weeks, not to a new week entry', async ({
    page,
  }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-11-30&span=4');
    await expect(
      page.getByTestId('grid-switch').getByRole('button', { name: '4 Wochen' }),
    ).toHaveAttribute('aria-pressed', 'true');
    const gridUrl = page.url();
    await page.getByTestId('open-day').click();
    await expect(page).toHaveURL(/[?&]day=2026-12-02/);
    await expect(page.getByTestId('room-nav')).toBeVisible();
    await page.locator('main h1').click();
    await page.keyboard.press('Escape');
    // History back (the room's entry popped): the same four weeks, and the planner was one entry.
    await expect(page).toHaveURL(gridUrl);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/planner/);
  });

  test('W switches between day and week, but not while typing', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    const field = page.getByRole('textbox', { name: 'Was steht an?', exact: true });
    await field.click();
    await page.keyboard.type('Wasser w');
    await expect(field).toHaveValue('Wasser w');
    await expect(page).toHaveURL(/[?&]day=/);
    await page.locator('main h1').click();
    await page.keyboard.press('w');
    await expect(page).toHaveURL(/[?&]week=/);
    await expect(page.getByTestId('band-row')).toBeVisible();
    await page.keyboard.press('w');
    await expect(page).toHaveURL(/[?&]day=/);
    await expect(page.getByTestId('room-nav')).toBeVisible();
  });

  test('overview first: a row link opens the day, „Woche“ pops back, history does not grow', async ({
    page,
    context,
  }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-11-30');
    await enter(page, 'Keller 30min');
    const weekUrl = page.url();
    const link = page.getByRole('link', { name: /Keller.*Öffnet den Tag\.$/ }).first();
    await expect(link).toBeVisible();
    // Ctrl+click opens a new tab at most; this page stays on the overview.
    const popup = context.waitForEvent('page', { timeout: 3000 }).catch(() => undefined);
    await link.click({ modifiers: ['Control'] });
    await popup;
    await expect(page).toHaveURL(weekUrl);
    await link.click();
    await expect(page).toHaveURL(/[?&]day=2026-12-02/);
    await page.getByTestId('to-week').click();
    await expect(page).toHaveURL(weekUrl);
    // The overview was one entry: back leaves the planner for the page before it.
    await page.goBack();
    await expect(page).not.toHaveURL(/\/planner/);
  });

  test('`?` lists the level switch', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner');
    // Bare `/planner` redirects into today's room, and the arrival puts the focus into the field: wait for it, so the
    // click below is not undone by it (a `?` would then be typed into the field).
    await expect(page.getByRole('textbox', { name: 'Was steht an?', exact: true })).toBeFocused();
    await page.locator('main h1').click();
    await page.keyboard.press('?');
    const sheet = page.getByRole('dialog', { name: 'Tastenkürzel' });
    await expect(sheet).toContainText('Zwischen Tag und Woche wechseln');
    await expect(sheet).toContainText('in der Woche: zurück zum Tag, von dem sie kam');
  });
});

test.describe('Planer: Ansichtsleiste und „Heute“', () => {
  test.beforeEach(({ isMobile }) => {
    test.skip(isMobile, 'keyboard and layout: desktop');
  });

  test('the level bar sits at the same spot in the room and in the overview', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    const bar = page.getByTestId('level-bar');
    await expect(bar).toBeVisible();
    const inRoom = (await bar.boundingBox())!;
    await page.getByTestId('to-week').click();
    await expect(page).toHaveURL(/[?&]week=/);
    await expect(page.getByTestId('band-row')).toBeVisible();
    const inWeek = (await bar.boundingBox())!;
    expect(Math.abs(inRoom.y - inWeek.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(inRoom.x - inWeek.x)).toBeLessThanOrEqual(2);
  });

  // QA 8 H8: „Heute“ keeps the view – from a later week it goes to this week, still a week.
  test('„Heute“ from a later week shows this week, still the week view', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-12-14');
    await page.getByTestId('go-today').click();
    await expect(page).toHaveURL(/[?&]week=2026-11-30/);
    await expect(page).toHaveURL(/[?&]at=2026-12-02/);
    await expect(page).not.toHaveURL(/[?&]day=/);
    await expect(page.getByTestId('band-row')).toBeVisible();
  });

  test("H: in the week to this week; in another day's room to today", async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner?week=2026-12-14');
    await page.locator('main h1').click();
    await page.keyboard.press('h');
    await expect(page).toHaveURL(/[?&]week=2026-11-30/);
    await expect(page).not.toHaveURL(/[?&]day=/);
    await ready(page, '/planner?day=2026-12-05');
    await page.locator('main h1').click();
    await page.keyboard.press('h');
    await expect(page).toHaveURL(/[?&]day=2026-12-02/);
    await expect(page.getByTestId('go-today')).toHaveAttribute('aria-current', 'date');
  });

  test('`?` lists „Heute“', async ({ page }) => {
    await enablePlanner(page);
    await ready(page, '/planner');
    // Bare `/planner` redirects into today's room, and the arrival puts the focus into the field: wait for it, so the
    // click below is not undone by it (a `?` would then be typed into the field).
    await expect(page.getByRole('textbox', { name: 'Was steht an?', exact: true })).toBeFocused();
    await page.locator('main h1').click();
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Tastenkürzel' })).toContainText(
      'Heute: in der Ansicht zu heute',
    );
  });
});

test.describe('Planer am Handy: Ansichtsleiste', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });

  test('switch and „Heute“ are in view and big enough; „Woche“ opens the week with its title', async ({
    page,
  }) => {
    await enablePlanner(page);
    await ready(page, '/planner?day=2026-12-02');
    const toWeek = page.getByTestId('to-week');
    const controls = [
      toWeek,
      page.getByTestId('to-day'),
      page.getByTestId('grid-switch').getByRole('button', { name: '4 Wochen' }),
      page.getByTestId('go-today'),
    ];
    for (const c of controls) {
      await expect(c).toBeInViewport({ ratio: 1 });
      const box = (await c.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await toWeek.tap();
    await expect(page).toHaveURL(/[?&]week=/);
    await expect(page.getByTestId('band-row')).toBeVisible();
    await expect(page.getByTestId('band-row')).toHaveText(/KW \d+ · /);
  });
});
