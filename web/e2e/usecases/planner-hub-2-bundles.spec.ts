import { expect, test, type Page } from '@playwright/test';
import { planEnter } from '../helpers';
import type { Task } from './planner-hub-2.fixture';
import {
  Hand,
  TODAY,
  closeField,
  onDay,
  openField,
  planner,
  plannerRows,
  prepare,
  record,
  rows,
} from './planner-hub-2.fixture';

/**
 * Planner hub 2, C: a household bundle (C1) and an errand (C2).
 * Scene, bounds and the shared table: ./planner-hub-2.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-2-bundles.spec.ts --trace off
 */

test.beforeEach(() => {
  test.setTimeout(240_000);
});

// ---------------------------------------------------------------------------------------------------------------
// C  Bündel und Besorgung

const HOUSEHOLD = [
  'Wäsche anstellen',
  'Spülmaschine ausräumen',
  'Bad wischen',
  'Müll rausbringen',
  'Wäsche aufhängen',
];

/** The minutes a row of today's sheet shows („~30 Min“, „30 Min“). */
async function minutesOf(page: Page, title: string): Promise<number> {
  const row = page
    .getByTestId(`day-${TODAY}`)
    .locator('li')
    .filter({ has: page.getByRole('checkbox', { name: `Erledigt: ${title}`, exact: true }) })
    .first();
  const m = /(\d+) Min/.exec(await row.innerText());
  return m ? Number(m[1]) : 0;
}

test('C1 Bündel Haushalt', async ({ page, isMobile }, info) => {
  const name = 'C1 Bündel Haushalt';
  await prepare(page, isMobile);
  await planner(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  // Package 3: the thing with steps is typed as one line – „Haushalt: a, b, c, d, e“ is an Aufgabe mit Schritten (K1),
  // one ToDo with its checklist on today's sheet. Making a thing names no thing (FIGURES §1).
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  await openField(hand, page, isMobile);
  await hand.fill(field, `Haushalt: ${HOUSEHOLD.join(', ')}`, 'Haushalt: fünf Schritte');
  await expect(page.getByTestId('planner-kind')).toContainText('Aufgabe mit Schritten');
  await field.press('Enter');
  await expect(
    page.getByTestId(`day-${TODAY}`).locator('li').filter({ hasText: 'Haushalt' }).first(),
  ).toBeVisible();
  await closeField(hand, page, isMobile);
  const created = await plannerRows(page);
  const createTaps = hand.taps;
  const createSwitches = hand.moduleSwitches;
  // Working through it (5a): the row opens, „Los“ shows only the next step; five times the filled button – the last
  // one, „Fertig“, ticks the ToDo and returns to the plan.
  const row = page
    .getByTestId(`day-${TODAY}`)
    .locator('li')
    .filter({ hasText: 'Haushalt' })
    .first();
  await expect(row).toBeVisible();
  // Package 1b: the next step's „Los“ stands under it in the room – no „Aufklappen“ first (one tap fewer).
  await hand.tap(
    page.getByTestId('room-start').getByRole('button', { name: 'Los', exact: true }),
    'Los',
    'Haushalt',
  );
  await expect(page.getByRole('heading', { level: 3, name: HOUSEHOLD[0] })).toBeVisible();
  // Only the next step on the stage: how many of the five are shown at once.
  const stepsShown = (
    await Promise.all(HOUSEHOLD.map((step) => page.getByText(step, { exact: true }).count()))
  ).filter((n) => n > 0).length;
  for (const [i, step] of HOUSEHOLD.entries()) {
    const last = i === HOUSEHOLD.length - 1;
    await expect(page.getByRole('heading', { level: 3, name: step })).toBeVisible();
    // Package 8 measures: the first step („Wäsche anstellen“) takes 8 minutes, the others no time (not recorded).
    if (i === 0) await page.clock.setFixedTime(new Date(`${TODAY}T09:08:00`));
    await hand.tap(
      page.getByRole('button', { name: last ? 'Fertig' : 'Fertig · weiter', exact: true }),
      last ? 'Fertig' : 'Fertig · weiter',
      'Haushalt',
    );
  }
  // „Fertig“ returns to the plan: today's room since package 1a.
  await expect(page).toHaveURL(new RegExp(`/planner(\\?day=${TODAY})?$`));
  await expect.poll(() => onDay(page, TODAY), { timeout: 20_000 }).toBe(0);
  await page.clock.setFixedTime(new Date(`${TODAY}T09:00:00`));
  const workTaps = hand.taps - createTaps;
  // The duration the planner proposes for a new thing, and whether one round with „Fokus starten“ (12 minutes,
  // „Fertig“) changes the next proposal for the same thing. Not counted in the figures above. With package 8 the
  // „Los“ step above (8 minutes) and this round are the two records: the second proposal is their median, 10.
  await planEnter(page, 'Wäsche anstellen');
  await expect(
    page.getByRole('checkbox', { name: 'Erledigt: Wäsche anstellen', exact: true }),
  ).toBeVisible();
  const proposed = await minutesOf(page, 'Wäsche anstellen');
  await page.getByRole('button', { name: 'Aktionen für Wäsche anstellen', exact: true }).click();
  // Behind „Mehr …“ (QA 7 P14); the next step's row says „Anfangen“ under it instead.
  await page.getByRole('menuitem', { name: 'Mehr …' }).click();
  const focus = page.getByRole('menuitem', { name: 'Fokus starten' });
  if (await focus.count()) await focus.click();
  else {
    await page.keyboard.press('Escape');
    await page.getByTestId('room-start').getByRole('button').click();
  }
  await expect(page.getByRole('timer')).toBeVisible();
  await page.clock.setFixedTime(new Date(`${TODAY}T09:12:00`));
  await page.getByRole('button', { name: 'Fertig', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/planner(\\?day=${TODAY})?$`));
  await expect
    .poll(
      async () =>
        (await rows<Task>(page, 'todos_task')).filter(
          (x) => x.done && x.title === 'Wäsche anstellen',
        ).length,
    )
    .toBe(1);
  await planEnter(page, 'Wäsche anstellen');
  await expect(
    page.getByRole('checkbox', { name: 'Erledigt: Wäsche anstellen', exact: true }),
  ).toBeVisible();
  const second = await minutesOf(page, 'Wäsche anstellen');
  const tasks = await rows<Task>(page, 'todos_task');
  record(
    info,
    name,
    {
      rows: created.all,
      createTaps,
      workTaps,
      taps: hand.taps,
      perThing: hand.perThing,
      moduleSwitches: hand.moduleSwitches,
      nextStepOnly: stepsShown <= 1 ? 'ja' : 'nein',
      savedAsRoutine: 'ja',
      durationProposed: proposed,
      learned: second !== proposed ? 'ja' : 'nein',
    },
    {
      created,
      createSwitches,
      stepsShown,
      second,
      estimates: tasks.map((x) => [x.title, x.done, x.estimateMin ?? null]),
      places: hand.places,
      path: hand.path,
    },
  );
});

const ERRANDS = ['Paket abholen (Post)', 'Altglas wegbringen'];
const DRUGSTORE = ['Zahnpasta', 'Duschgel', 'Taschentücher'];

test('C2 Besorgung', async ({ page, isMobile }, info) => {
  const name = 'C2 Besorgung';
  await prepare(page, isMobile, {
    todos_task: ERRANDS.map((title, i) => ({
      id: `e${i}`,
      listId: 'inbox',
      title,
      done: false,
      priority: 0,
      order: i,
      estimateMin: 20,
      plannedFor: TODAY,
      planMark: { date: TODAY, order: i },
    })),
    planner_assignment: ERRANDS.map((_, i) => ({
      id: `todos:e${i}#0`,
      itemKey: `todos:e${i}`,
      k: 0,
      of: 1,
      date: TODAY,
      minutes: 20,
      order: i,
      reason: 'new',
    })),
    lists_list: [{ id: 'drog', name: 'Drogerie', kind: 'shopping', order: 0 }],
    lists_item: DRUGSTORE.map((n, i) => ({
      id: `d${i}`,
      listId: 'drog',
      name: n,
      done: false,
      order: i,
    })),
  });
  await planner(page);
  const before = await plannerRows(page);
  // One row for the round? The row menu offers no bundling and no place on a map (read, not counted).
  await page.getByRole('button', { name: `Aktionen für ${ERRANDS[0]}`, exact: true }).click();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  const hand = new Hand(page, isMobile);
  hand.start();
  // V1 (after planner hub 2; 5b stays parked): the list is asked into the plan from the field by its name – „Drogerie“
  // reads as „Liste im Plan“ (K1), Enter does what „In den Plan“ in Listen does: its one row on today. No trip to Listen.
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  await openField(hand, page, isMobile);
  await hand.fill(field, 'Drogerie', 'Feld: Drogerie');
  await expect(page.getByTestId('planner-kind')).toContainText('Liste im Plan');
  await field.press('Enter');
  await expect(page.getByText('Im Plan: Einkaufen · 3 Dinge · Mo')).toBeVisible();
  await closeField(hand, page, isMobile);
  const created = await plannerRows(page);
  const createTaps = hand.taps;
  // Working the round on today's sheet: the list's row opens, its three entries are ticked in the compartment, then
  // the two errands.
  // The list's row is „Einkaufen · 3 Dinge“ (the source's title for a shopping list).
  const opener = page
    .getByTestId(`day-${TODAY}`)
    .getByRole('button', { name: /^Einkaufen · 3 Dinge.*Aufklappen$/ })
    .first();
  await hand.tap(opener, 'Aufklappen: Drogerie', 'Drogerie');
  // One compartment is open at a time: the list's.
  const panel = page.getByTestId('row-compartment');
  for (const item of DRUGSTORE)
    await hand.tap(panel.getByRole('checkbox', { name: `„${item}“ abhaken` }), item, item);
  await expect
    .poll(
      async () => (await rows<{ done: boolean }>(page, 'lists_item')).filter((x) => x.done).length,
    )
    .toBe(3);
  for (const title of ERRANDS)
    await hand.tap(
      page.getByRole('checkbox', { name: `Erledigt: ${title}`, exact: true }),
      `Erledigt: ${title}`,
      title,
    );
  await expect.poll(() => onDay(page, TODAY), { timeout: 20_000 }).toBe(0);
  record(
    info,
    name,
    {
      // Rows once the round is in the plan (as C1 reads `created`): the two errands and the list.
      rows: created.all,
      createTaps,
      workTaps: hand.taps - createTaps,
      perThing: hand.perThing,
      moduleSwitches: hand.moduleSwitches,
      oneRow: menu.some((m) => /bündel|zusammen/i.test(m)) ? 'ja' : 'nein',
      mapShown: menu.some((m) => /Karte/i.test(m)) ? 'ja' : 'nicht möglich',
    },
    { before, created, menu, places: hand.places, path: hand.path },
  );
});
