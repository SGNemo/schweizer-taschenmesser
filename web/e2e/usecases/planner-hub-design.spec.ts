import { expect, test } from '@playwright/test';
import { dismissNotices, pageSettled, ready } from '../helpers';
import {
  DESKTOP,
  INVOICES,
  MONDAY,
  PHONE,
  SUNDAY,
  TARGET,
  TODOS,
  UPCOMING,
  WEEK_MONDAY,
  boardOf,
  day,
  dayPick,
  design,
  facts,
  prepare,
  rows,
  settledCount,
  things,
} from './planner-hub.fixture';

/**
 * Planner hub, design measures of the first screen: the week as it opens (M), the empty page (N), test data (S).
 * Scene, bounds and the shared table: ./planner-hub.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-design.spec.ts --trace off
 */

test.beforeEach(async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? PHONE : DESKTOP);
  await page.clock.setFixedTime(new Date(`${SUNDAY}T10:00:00`));
  await dismissNotices(page);
});

test('M Designmaße: die Woche des Sonntags, wie sie öffnet, und heute', async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(120_000);
  // (0) Since the planner day room (package 1a) the planner opens in today's room: Sunday, free – R10 and the field,
  // nothing of another day (recorded; its look is the design chat's).
  await prepare(page, 'week');
  await ready(page, '/planner');
  await expect(day(page, SUNDAY)).toContainText('Noch nichts geplant. Eine Sache reicht.');
  await pageSettled(page);
  const room = await design(page, info, 'M0 Sonntag, wie der Planer öffnet (Raum)', 'dark');
  await design(page, info, 'M0 Sonntag, wie der Planer öffnet (Raum)', 'light');
  expect(room.rows.all, 'the room holds only its day').toBe(0);
  expect(room.targets.unnamed, 'controls without a name').toEqual([]);
  expect(room.targets.small, 'targets under 44 px in the room').toHaveLength(TARGET.smallTargets);
  // QA 7 P6: the field is first in the room's column too (the PC), and not in the phone's page.
  if (isMobile) expect(room.field, 'no field in the phone’s room').toBeNull();
  else expect(room.field?.y, 'field y at 1920 in the room').toBeLessThanOrEqual(TARGET.fieldY);
  // (1) Sunday's week as R1 opened it – the overview with Monday, the first day that holds things, below the band
  // („Zur Woche“ and its tile): its nine things are on the screen, the six late invoices in „Frist vorbei“ (R2:
  // beside the day at 1920, one folded row on the phone). R1's targets hold for this screen.
  await ready(page, WEEK_MONDAY);
  await expect(things(page, MONDAY)).not.toHaveCount(0);
  await expect(dayPick(page, MONDAY)).toHaveAttribute('aria-pressed', 'true');
  await settledCount(things(page, MONDAY));
  await pageSettled(page);
  const landing = await design(page, info, 'M1 Sonntag, wie die Seite öffnet', 'dark');
  const landingLight = await design(page, info, 'M1 Sonntag, wie die Seite öffnet', 'light');
  const board = await boardOf(page);
  // R2 (PACKAGES acceptance): the six late invoices sit in the group, on no day, and Monday's sum is without
  // them – 155 of 192 minutes planned, so 37 min free (with their 60 minutes the day would be 23 min over); the
  // head stays on today (QA 7 P3): Sunday holds no to-dos.
  if (!isMobile) expect(board.shown).toHaveLength(9);
  expect(board.shown.join(' ')).not.toMatch(/bezahlen/);
  await expect(day(page, MONDAY)).toContainText('37 Min frei von 3 h 12');
  expect(board.head).toBe('0 ToDos');
  expect(board.week[1]).toMatch(/37 Min frei von 3 h 12 · 9 Dinge$/);
  const placed = (await rows<{ itemKey: string; date: string }>(page, 'planner_assignment')).map(
    (a) => `${a.itemKey} ${a.date}`,
  );
  // The nine ToDos on Monday; the three upcoming invoices on the days they were moved to.
  expect(placed.sort()).toEqual(
    [
      ...TODOS.map((_, i) => `todos:p${i} ${MONDAY}`),
      ...UPCOMING.map((u, i) => `invoices:inv${INVOICES.length + i} ${u.laidOn}`),
    ].sort(),
  );
  if (isMobile) {
    await expect(page.getByTestId('planner-late-row')).toHaveText('Frist vorbei · 6 Rechnungen');
    expect(landing.overdue.rows).toBe(0);
  } else {
    const group = page.getByTestId('planner-late');
    await expect(group.getByRole('heading', { level: 2 })).toContainText('Frist vorbei');
    await expect(group.getByRole('heading', { level: 2 })).toContainText('6 Rechnungen');
    await expect(group.locator('li')).toHaveCount(6);
    expect(landing.overdue.rows).toBe(6);
    expect(landing.overdue.days).toEqual(['group']);
    // R2: „Nächste Fristen“ – the three upcoming invoices, nearest first, none of the late ones.
    const next = page.getByTestId('planner-deadlines');
    await expect(next.getByRole('heading', { level: 2 })).toHaveText('Nächste Fristen');
    await expect(next.locator('li')).toHaveCount(3);
    await expect(next.locator('li').first()).toContainText('Hausverwaltung Muster');
    await expect(next.locator('li').first()).toContainText('Rechnung');
    await expect(next).not.toContainText('Stadtwerke');
  }
  expect(landing.overdue.ownGroup).toBe(true);
  // The targets of R1 (HANDOFF §9), on the screen the page opens on, in both themes.
  for (const m of [landing, landingLight]) {
    expect(m.fonts.sizes.length, 'font sizes').toBeLessThanOrEqual(TARGET.fontSizes);
    expect(m.targets.unnamed, 'controls without a name').toEqual([]);
    // QA 7 P6: the phone has no field in the page; the desktop's is never cut by the fold on arrival (M-3).
    if (isMobile) expect(m.field, 'no field in the phone’s page').toBeNull();
    else expect(m.field?.cut, 'field cut on arrival').toBe(false);
    if (isMobile) {
      expect(m.targets.small, 'targets under 44 px on the phone').toHaveLength(TARGET.smallTargets);
      // The seven tiles stand in two rows on the phone (QA 8 H8: four and three, the fact whole instead of broken word
      // by word); the sheet's first two things are on the first screen, the third begins under the tab bar.
      expect(m.rows.onScreen).toBeGreaterThanOrEqual(2);
    } else {
      // With a context column the target holds for the whole content area again (R2); without one, for the main
      // column alone (R1 interim). Both figures are recorded.
      expect(
        m.coverage.context ? m.coverage.empty : m.coverage.emptyColumns,
        'empty share at 1920',
      ).toBeLessThanOrEqual(TARGET.emptyShare);
      expect(m.rows.onScreen, 'thing rows in full at 1920').toBeGreaterThanOrEqual(
        TARGET.rowsOnScreen,
      );
      expect(m.rows.begun, 'thing rows begun at 1920').toBeGreaterThanOrEqual(TARGET.rowsBegun);
      expect(m.field?.y, 'field y at 1920').toBeLessThanOrEqual(TARGET.fieldY);
      expect(m.field?.underWeek, 'field above the week').toBe(false);
      // M-5: the example chips' hit boxes no longer cover the field's lower edge (1 of 62 before).
      expect(m.targets.small, 'targets under 44 px at 1920').toHaveLength(TARGET.smallTargets);
    }
  }
  // The field has the focus on arrival on the desktop; the phone has none in the page.
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  if (isMobile) await expect(field).toHaveCount(0);
  else await expect(field).toBeFocused();
  // (2) Today picked (Sunday, free): one calm line that says where the things are.
  await dayPick(page, SUNDAY).click();
  await expect(day(page, SUNDAY)).toContainText(
    'Heute sind keine ToDos geplant. Die nächsten liegen auf Montag.',
  );
  const today = await design(page, info, 'M2 Sonntag, heute gewählt', 'dark');
  await design(page, info, 'M2 Sonntag, heute gewählt', 'light');
  expect(landing.rows.all).toBeGreaterThan(0);
  // The Sunday sheet holds no thing: the only rows counted are those of „Frist vorbei“ (open beside it at 1920).
  expect(today.rows.all).toBe(today.overdue.rows);
  facts(info, 'M', {
    head: [board.head, board.headDetail],
    week: board.week,
    thingsOnLanding: landing.rows.all,
    thingsOnToday: today.rows.all,
    rows: landing.rows,
    overdue: landing.overdue,
    smallTargets: landing.targets.small,
    fonts: landing.fonts,
    colours: landing.stimulus.colours,
    field: landing.field,
    headBox: landing.head,
    coverage: landing.coverage,
  });
});

test('N Designmaße: leere Seite', async ({ page, isMobile }, info) => {
  await prepare(page, 'empty');
  await ready(page, '/planner');
  await expect(page.getByTestId('planner-empty')).toBeVisible();
  // Nothing planned: no figure in the head (head rule 4), the sheet says the next step.
  await expect(page.getByTestId('planner-head')).toHaveCount(0);
  await pageSettled(page);
  const empty = await design(page, info, 'N Leer', 'dark');
  await design(page, info, 'N Leer', 'light');
  // M-5 and M-3 on the empty page too: every control named, all of them ≥ 44 px, the field whole on arrival.
  expect(empty.targets.unnamed, 'controls without a name').toEqual([]);
  expect(empty.targets.small, 'targets under 44 px').toHaveLength(TARGET.smallTargets);
  if (isMobile) expect(empty.field, 'no field in the phone’s page').toBeNull();
  else expect(empty.field?.cut, 'field cut on arrival').toBe(false);
  const board = await boardOf(page);
  facts(info, 'N', {
    head: [board.head, board.headDetail],
    emptyState: (await page.getByTestId('planner-empty').innerText()).replace(/\s+/g, ' ').trim(),
    field: empty.field,
    smallTargets: empty.targets.small,
  });
});

// @desktop: the seeded tour is measured on the PC
test('S Designmaße: Testdaten (Dev-Preview)', { tag: '@desktop' }, async ({ page }, info) => {
  const seed = process.env.USECASE_SEED_URL;
  test.skip(!seed, 'needs the test data of a Dev-Preview: USECASE_SEED_URL=http://localhost:4174');
  test.setTimeout(180_000);
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00')); // the seed's clock
  await page.addInitScript(() => localStorage.setItem('tm-seed-autofilled', '1'));
  await page.goto(`${seed}/settings/developer`);
  await expect(page.locator('main h1')).toBeVisible();
  const section = page.locator('section[aria-labelledby="developer"]');
  await section.getByLabel('Umfang').selectOption('medium');
  await section.getByTestId('seed-load').click();
  await expect(section.getByTestId('seed-status')).toContainText('2026-09-29', {
    timeout: 90_000,
  });
  await page.goto(`${seed}/planner`);
  await expect(page.getByTestId('planner-head')).toBeVisible();
  await expect(page.locator('main [data-testid^="day-"] li').first()).toBeVisible();
  await settledCount(page.locator('main [data-testid^="day-"] li'));
  const seeded = await design(page, info, 'S Testdaten (medium), heute', 'dark');
  await design(page, info, 'S Testdaten (medium), heute', 'light');
  const board = await boardOf(page);
  facts(info, 'S', {
    head: [board.head, board.headDetail],
    week: board.week,
    shown: board.shown,
    overdue: seeded.overdue,
    withTick: seeded.rows.withTick,
    things: seeded.rows.all,
  });
});
