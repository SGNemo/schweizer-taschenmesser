import { expect, test } from '@playwright/test';
import { dismissNotices, ready } from '../helpers';
import {
  DESKTOP,
  INVOICES,
  MONDAY,
  Meter,
  PHONE,
  SUNDAY,
  TODOS,
  WEDNESDAY,
  boardOf,
  day,
  facts,
  lateGroup,
  prepare,
  record,
  rows,
  settledCount,
  things,
  toMonday,
  toWeek,
} from './planner-hub.fixture';

/**
 * Planner hub, click paths on the day: A tick off, B another day, D the rest, E the planner field, F an overdue invoice.
 * Scene, bounds and the shared table: ./planner-hub.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-paths.spec.ts --trace off
 */

test.beforeEach(async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? PHONE : DESKTOP);
  await page.clock.setFixedTime(new Date(`${SUNDAY}T10:00:00`));
  await dismissNotices(page);
});

test('A Ding abhaken', async ({ page, isMobile }, info) => {
  const name = 'A Ding abhaken';
  await prepare(page, 'week');
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  await expect(page.getByTestId('planner-head')).toBeVisible();
  // The page opens in today's room (package 1a): Sunday, free – R10, no row. Monday is „Nächster Tag“ (counted, a
  // named price); its room lists the day's things, seven in sight, the late invoices not among them (R2).
  await expect(day(page, SUNDAY)).toContainText('Noch nichts geplant. Eine Sache reicht.');
  const onLanding = await settledCount(page.locator('main [data-testid^="day-"] li'));
  expect(onLanding).toBe(0);
  await toMonday(page, m);
  const before = await settledCount(things(page, MONDAY));
  expect(before).toBe(7);
  // „Danach“ is folded on the phone: its rows are one tap away there (counted).
  const tick = day(page, MONDAY).getByRole('checkbox', {
    name: 'Erledigt: Wohnung saugen',
    exact: true,
  });
  if (!(await tick.isVisible()))
    await m.tap(day(page, MONDAY).getByRole('button', { name: /^Danach/ }));
  await m.tap(tick);
  await expect(day(page, MONDAY).getByText('Wohnung saugen')).toHaveCount(0);
  // Said for screen readers too (the status line), next to the undo toast.
  await expect(page.getByTestId('planner-status')).toHaveText('Erledigt: Wohnung saugen');
  const done = (await rows<{ title: string; done: boolean }>(page, 'todos_task')).find(
    (t) => t.title === 'Wohnung saugen',
  )?.done;
  expect(done).toBe(true);
  facts(info, 'A', { thingsOnLanding: onLanding, mondayBefore: before, ...(await boardOf(page)) });
  await record(info, m, name);
});

test('B Ding auf einen anderen Tag', async ({ page, isMobile }, info) => {
  const name = 'B Ding auf einen anderen Tag';
  // The person wants „Wohnung saugen“ on Wednesday instead of Monday.
  await prepare(page, 'week');
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  await toMonday(page, m);
  await settledCount(things(page, MONDAY));
  // (Were the thing folded into „Danach“ on the phone, that tap would count; since R2 it is one of „Zuerst“.)
  const actions = day(page, MONDAY).getByRole('button', {
    name: 'Aktionen für Wohnung saugen',
    exact: true,
  });
  if (!(await actions.isVisible()))
    await m.tap(day(page, MONDAY).getByRole('button', { name: /^Danach/ }));
  // First look: the row's ⋯. Since R2 it leads with „Verschieben …“; the days of the week are one tap behind it.
  await m.tap(actions);
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  const menuMoves = menu.some((item) => /\b(Mi|Mittwoch|Verschieben|Anderer Tag)\b/.test(item));
  expect(menuMoves, '⋯ offers „Verschieben …“').toBe(true);
  // „Festnageln“ is said in one place only: no second entry that does the same.
  expect(menu.filter((item) => /Festnageln auf/.test(item))).toEqual([]);
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  // The phone has no field in the page (QA 7 P6).
  const fieldBox = isMobile ? null : await field.boundingBox();
  await m.tap(page.getByRole('menuitem', { name: 'Verschieben …', exact: true }));
  const choice = page.getByRole('dialog', { name: 'Verschieben: Wohnung saugen' });
  await expect(choice).toBeVisible();
  m.dialog();
  const previewText = (await choice.innerText()).replace(/\s+/g, ' ').trim();
  await m.tap(choice.getByRole('button', { name: 'Mi 18.', exact: true }));
  await expect(choice).toHaveCount(0);
  // One toast says where it went and carries the undo.
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
  // Where is it now? Looking at Wednesday is not counted; a thing that did not move is a detour.
  await settledCount(things(page, MONDAY));
  const stillMonday = await day(page, MONDAY).getByText('Wohnung saugen').count();
  await page.goto(`/planner?day=${WEDNESDAY}`);
  await expect(day(page, WEDNESDAY)).toBeVisible();
  await settledCount(things(page, WEDNESDAY));
  const onWednesday = await day(page, WEDNESDAY).getByText('Wohnung saugen').count();
  if (onWednesday === 0) m.detour();
  // The thing lies on Wednesday now (its stored row); it is not „fest“ by that, and no pin is written.
  const laid = (
    await rows<{ itemKey: string; date: string; locked?: boolean }>(page, 'planner_assignment')
  ).filter((r) => r.itemKey === 'todos:p1');
  expect(laid.map((r) => [r.date, r.locked === true])).toEqual([[WEDNESDAY, false]]);
  const pinned = (await rows<{ pinned?: string }>(page, 'planner_item')).filter((r) => r.pinned);
  expect(pinned).toEqual([]);
  // Nothing else moved: the other eight are still on Monday.
  const others = (await rows<{ itemKey: string; date: string }>(page, 'planner_assignment')).filter(
    (r) => r.itemKey.startsWith('todos:') && r.itemKey !== 'todos:p1',
  );
  expect(others.map((r) => r.date)).toEqual(TODOS.slice(1).map(() => MONDAY));
  // „Später“ on a thing of tomorrow (the taps are not counted): a thing that stays is a detour.
  await page.goto(`/planner?day=${MONDAY}`);
  await settledCount(things(page, MONDAY));
  let laterMoved: boolean | null = null;
  const other = day(page, MONDAY).getByRole('button', {
    name: 'Aktionen für Steuerunterlagen sortieren',
    exact: true,
  });
  if (await other.count()) {
    await other.click();
    await page.getByRole('menuitem', { name: 'Später' }).click();
    await settledCount(things(page, MONDAY));
    laterMoved = (await day(page, MONDAY).getByText('Steuerunterlagen sortieren').count()) === 0;
    if (!laterMoved) m.detour();
  }
  facts(info, 'B', {
    menu,
    menuMoves,
    fieldY: fieldBox?.y,
    fieldOnScreen:
      !!fieldBox && fieldBox.y + fieldBox.height <= (isMobile ? PHONE : DESKTOP).height,
    previewText,
    stillOnMonday: stillMonday > 0,
    onWednesday: onWednesday > 0,
    laidOn: laid.map((r) => r.date),
    laterMovedAThingOfTomorrow: laterMoved,
  });
  await record(info, m, name);
});

test('D Rest verteilen', async ({ page, isMobile }, info) => {
  const name = 'D Rest verteilen';
  await prepare(page, 'week');
  // Monday morning: today holds the nine ToDos (the six late invoices are „Frist vorbei“, on no day); since R1
  // the link stands at the sheet's foot at any hour (recorded, not counted).
  await page.clock.setFixedTime(new Date(`${MONDAY}T10:00:00`));
  // Read in the overview (the room shows „Rest verteilen“ only while the day is overbooked, package 1a).
  await ready(page, `/planner?week=${MONDAY}`);
  await expect(things(page, MONDAY)).not.toHaveCount(0);
  await settledCount(things(page, MONDAY));
  const morning = await boardOf(page);
  const linkInTheMorning = await page.getByTestId('rest-link').count();
  // Monday 18:00: the same link at the foot of today's sheet.
  await page.clock.setFixedTime(new Date(`${MONDAY}T18:00:00`));
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  // Today's room, not overbooked: no „Rest verteilen“ in it; the overview's day section has it (counted, a price).
  await expect(things(page, MONDAY)).not.toHaveCount(0);
  await expect(page.getByTestId('rest-link')).toHaveCount(0);
  await toWeek(page, m);
  await settledCount(things(page, MONDAY));
  const before = await boardOf(page);
  // QA 7 P15: the same link and price under the one word „Vorschlag ansehen“.
  await m.tap(page.getByTestId('rest-link').getByRole('button', { name: 'Vorschlag ansehen' }));
  const preview = page.getByTestId('plan-preview');
  await expect(preview).toBeVisible();
  m.dialog();
  const moves = (await preview.innerText()).split('\n').filter((l) => /→/.test(l));
  // „Rest verteilen“ never touches what is „Frist vorbei“ (P72, P73): no invoice among the moves …
  expect(moves.filter((l) => /bezahlen/.test(l))).toEqual([]);
  await m.tap(preview.getByRole('button', { name: 'Übernehmen' }));
  await expect(preview).toHaveCount(0);
  await expect(page.getByText('Auf die nächsten Tage verteilt.')).toBeVisible();
  const stuck = await settledCount(things(page, MONDAY));
  if (stuck > 0) m.detour();
  // … and the six are still in their group afterwards, on no day.
  // eslint-disable-next-line no-restricted-syntax -- stability window: a late move would show here
  await page.waitForTimeout(1500);
  expect(await settledCount((await lateGroup(page)).locator('li'))).toBe(6);
  // (The three upcoming invoices keep the days they were moved to.)
  const lateKeys = INVOICES.map((_, i) => `invoices:inv${i}`);
  const placedInvoices = (await rows<{ itemKey: string }>(page, 'planner_assignment')).filter((a) =>
    lateKeys.includes(a.itemKey),
  );
  expect(placedInvoices).toEqual([]);
  facts(info, 'D', {
    linkInTheMorning,
    morningHead: [morning.head, morning.headDetail],
    eveningHead: [before.head, before.headDetail],
    moves,
    stuckOnToday: stuck,
    after: await boardOf(page),
  });
  await record(info, m, name);
});

test('E Ding über das Planer-Feld', async ({ page, isMobile }, info) => {
  const name = 'E Ding über das Planer-Feld';
  await prepare(page, 'week');
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  // The phone: the plus („Ding“) opens the field as a sheet (QA 7 P6, D3's price: one tap, one sheet).
  if (isMobile) {
    await expect(page.getByTestId('day-' + SUNDAY)).toBeVisible();
    await m.tap(page.getByTestId('bottom-plus'));
    m.dialog();
  }
  const sheet = page.getByRole('dialog', { name: 'Was steht an?' });
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  await expect(field).toBeVisible();
  // First visit with things waiting: until the first run has placed them the page shows its empty state, and the
  // field stands lower; both are read as the page arrives and again once the plan is there (not counted).
  const emptyAtFirst = await page.getByTestId('planner-empty').count();
  const firstBox = await field.boundingBox();
  await expect(page.getByTestId('planner-empty')).toHaveCount(0);
  const box = await field.boundingBox();
  const focused = await field.evaluate((el) => el === document.activeElement);
  await m.type(field, 'Paket abholen');
  await m.enter(field);
  // The field lays on the room's day (package 1a: the planner opens in today's room – Sunday; R1's sheet showed
  // Monday, the first day with things) and says so – Sunday is a day off, the thing lies there anyway: the toast on
  // the desktop, the line in the sheet on the phone (a toast would lie behind it).
  const line = isMobile
    ? sheet.getByTestId('capture-log').getByRole('listitem').first()
    : page
        .getByRole('status')
        .filter({ hasText: /^So ist frei gehalten\. Liegt trotzdem dort\./ })
        .last();
  await expect(line).toContainText('So ist frei gehalten. Liegt trotzdem dort.');
  const said = await line.innerText();
  const saved = (await rows<{ title: string }>(page, 'todos_task')).some(
    (t) => t.title === 'Paket abholen',
  );
  if (!saved) m.detour();
  // … and it does lie there (its stored row, shown in the room), while the nine others stayed on Monday.
  const laid = (await rows<{ itemKey: string; date: string }>(page, 'planner_assignment')).filter(
    (r) => r.itemKey.startsWith('todos:'),
  );
  expect(laid.map((r) => r.date).sort()).toEqual([...TODOS.map(() => MONDAY), SUNDAY].sort());
  await expect(day(page, SUNDAY)).toContainText('Paket abholen');
  facts(info, 'E', {
    emptyStateOnArrival: emptyAtFirst > 0,
    fieldYOnArrival: firstBox?.y,
    fieldY: box?.y,
    fieldWidth: box?.width,
    // `fill` focuses the field for the script; a person taps or tabs into it when it is not focused on arrival.
    focusedOnArrival: focused,
    toast: said,
    saved,
  });
  await record(info, m, name);
});

test('F Überfällige Rechnung begleichen', async ({ page, isMobile }, info) => {
  const name = 'F Überfällige Rechnung begleichen';
  await prepare(page, 'week');
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  await toWeek(page, m);
  // Since R2 the late invoice stands in „Frist vorbei“, not among Monday's things (phone: the group's row is one
  // tap to unfold – counted).
  const group = await lateGroup(page, m);
  const row = group.locator('li').filter({ hasText: 'Stadtwerke Musterstadt bezahlen' });
  await expect(row).toHaveCount(1);
  // K1b: the lead slot holds „Bezahlt …“ (an outlined glyph, its word in the name and the tooltip) – no tick to
  // look for in vain. It is a route: the planner writes nothing, the invoice's own pay step asks once.
  const tick = await row.getByRole('checkbox').count();
  // The ⋯ names the same step first (read, not counted).
  await row
    .getByRole('button', { name: 'Aktionen für Stadtwerke Musterstadt bezahlen', exact: true })
    .click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  const payInMenu = menu.some((item) => /bezahl|Erledigt/i.test(item));
  expect(menu[0]).toBe('Bezahlt …');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await m.nav(
    row.getByRole('button', { name: 'Bezahlt …: Stadtwerke Musterstadt bezahlen', exact: true }),
    /Rechnungen/,
  );
  const dialog = page.getByRole('dialog', { name: 'Stadtwerke Musterstadt bezahlt?' });
  await expect(dialog).toBeVisible();
  m.dialog();
  await m.tap(dialog.getByRole('button', { name: 'Bezahlt', exact: true }));
  await expect(dialog).toHaveCount(0);
  // M-1: „Bezahlt“ hands the person back to the plan by itself (`&from=plan`); the toast with the undo stays. The way
  // back is bare `/planner`, so it lands in today's room (package 1a), not in the overview it left (recorded).
  await m.arrive(/Planer/);
  await expect(page.getByText('Als bezahlt markiert.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
  const backTo = new URL(page.url()).search;
  // Five are left in the group; the paid one is gone from it (read in the overview, not counted).
  if (
    !(await page.getByTestId('planner-late').count()) &&
    !(await page.getByTestId('planner-late-row').count())
  )
    await toWeek(page);
  const left = await lateGroup(page);
  await expect(left.locator('li')).toHaveCount(5);
  await expect(left.getByText('Stadtwerke Musterstadt bezahlen')).toHaveCount(0);
  const paid = (await rows<{ payee: string; status: string }>(page, 'invoices_invoice')).find(
    (i) => i.payee === 'Stadtwerke Musterstadt',
  )?.status;
  expect(paid).toBe('paid');
  facts(info, 'F', { tickOnInvoiceRow: tick, menu, payInMenu, paid, backTo });
  await record(info, m, name);
});
