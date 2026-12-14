import { expect, test, type Page } from '@playwright/test';
import { closePlanField } from '../helpers';
import type { Place, Task } from './planner-hub-2.fixture';
import {
  Hand,
  INVOICES,
  NEXT_MONDAY,
  SHOPPING,
  SUBSCRIPTIONS,
  TODAY,
  WEDNESDAY,
  appears,
  go,
  inRoom,
  onDay,
  openNoDay,
  openWhole,
  planner,
  prepare,
  record,
  rows,
  settled,
  toWeek,
  unfold,
} from './planner-hub-2.fixture';

/**
 * Planner hub 2, D: is it in the plan and when (D1), a shared link (D2), before an appointment (D3), a topic (D4), waiting for an answer (D5).
 * Scene, bounds and the shared table: ./planner-hub-2.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-2-plan.spec.ts --trace off
 */

test.beforeEach(() => {
  test.setTimeout(240_000);
});

// ---------------------------------------------------------------------------------------------------------------
// D  Spuren des Plans in den Modulen, Teilen, Termine, Themen, Warten

/** A thing laid on a day by the planner (the row „Verschieben …“ writes: `<itemKey>#0`, whole). */
const laid = (itemKey: string, date: string, minutes: number, order: number) => ({
  id: `${itemKey}#0`,
  itemKey,
  k: 0,
  of: 1,
  date,
  minutes,
  order,
  reason: 'new',
});

const task = (id: string, title: string, order: number, extra: Record<string, unknown> = {}) => ({
  id,
  listId: 'inbox',
  title,
  done: false,
  priority: 0,
  order,
  estimateMin: 20,
  ...extra,
});

/** The planner on a picked day of the week band (one tap when it is not the shown day). */
async function showDay(hand: Hand, page: Page, date: string) {
  // From today's room the band is one control away (package 1a, CONCEPT §1): „Zur Woche“, counted.
  await expect(
    page
      .getByTestId('to-week')
      .or(page.getByTestId(`week-${TODAY}`))
      .first(),
  ).toBeVisible();
  if (await inRoom(page)) await toWeek(hand, page);
  const tile = page.getByTestId(`week-${date}`);
  if ((await tile.getAttribute('aria-pressed')) !== 'true') await hand.tap(tile, `Tag ${date}`);
  await expect(page.getByTestId(`day-${date}`)).toBeVisible();
}

/**
 * A later day's room from today's room (package 1a): its row opens there (the overview's rows are links into the room).
 * The shortest way to a day this close is „Nächster Tag“ in the room's head, one handle per day.
 */
async function roomDay(hand: Hand, page: Page, date: string) {
  const room = page.locator('[data-room][data-testid^="day-"]');
  // The room the page shows first (today's, or – later the same day – the one shown last in this run).
  await expect(room).toBeVisible();
  for (let i = 0; i < 7; i++) {
    const shown = ((await room.getAttribute('data-testid')) ?? '').slice(4);
    if (shown >= date) break;
    await hand.tap(page.getByRole('button', { name: 'Nächster Tag', exact: true }), 'Nächster Tag');
    await expect(room).not.toHaveAttribute('data-testid', `day-${shown}`);
  }
  await expect(page.getByTestId(`day-${date}`)).toBeVisible();
  await expect(page.getByTestId('room-nav')).toBeVisible();
}

/** What the open page (and its dialogs) says about the plan: every „im Plan“ with a little of its context. */
async function planMarks(page: Page): Promise<string[]> {
  // The plan's rows load a moment after the page: read again (up to ~6 s) until a mark names a day; what is there
  // then is the answer (a page without a day mark is a finding, not a failure).
  let marks: string[] = [];
  const read = async () => {
    const text = [
      await page.locator('main').innerText(),
      ...(await page.getByRole('dialog').allInnerTexts()),
    ]
      .join(' ')
      .replace(/\s+/g, ' ');
    marks = [...new Set(text.match(/.{0,30}\b(im|Im) Plan\b.{0,30}/g) ?? [])];
    return marks.some((l) => DAY_MARK.test(l));
  };
  await expect
    .poll(read, { timeout: 6_000 })
    .toBe(true)
    .catch(() => undefined);
  return marks;
}

/** A plan mark that names a day („Im Plan · Mi“, „im Plan: 2. Dez.“). */
const DAY_MARK =
  /\b(Im|im) Plan\s*[·:]?\s*(Mo|Di|Mi|Do|Fr|Sa|So|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|heute|morgen|\d)/;
const WED_MARK = /\b(Im|im) Plan\s*[·:]?\s*(Mi\b|Mittwoch|2\.)/;

const D1_THINGS: { key: string; title: string; module: Place; id: string }[] = [
  { key: 'invoices:i3', title: 'Musikschule Beispiel bezahlen', module: 'invoices', id: 'i3' },
  {
    key: 'lists:shopping-default',
    title: 'Einkaufen · 3 Dinge',
    module: 'lists',
    id: 'shopping-default',
  },
  { key: 'todos:nt', title: 'Regal im Flur', module: 'notes', id: 'n1' },
  {
    key: 'subscriptions:s1:2026-12-03',
    title: 'Streamingdienst Beispiel kündigen',
    module: 'subscriptions',
    id: 's1',
  },
  { key: 'bookmarks:bm1', title: 'Ausprobieren: Fahrradträger', module: 'bookmarks', id: 'bm1' },
];

test('D1 Steht es im Plan, und wann', async ({ page, isMobile }, info) => {
  const name = 'D1 Steht es im Plan, und wann';
  // Five things the planner laid on Wednesday (stored placement rows, as „Verschieben …“ in the planner writes them):
  // an invoice, the shopping list (asked into the plan), a note through its plan ToDo, a subscription's deadline and
  // a Merkliste entry – the subscription and the entry placed from the planner, not from their modules.
  await prepare(page, isMobile, {
    invoices_invoice: [INVOICES[2]!].map((i) => ({ ...i, status: 'open' })),
    subscriptions_subscription: [SUBSCRIPTIONS[0]!].map((s) => ({
      ...s,
      recurrence: { freq: 'monthly', interval: 1 },
      cancelNoticeDays: 7,
      active: true,
    })),
    lists_list: [{ id: 'shopping-default', name: 'Einkauf', kind: 'shopping', order: 0 }],
    lists_item: SHOPPING.map((n, i) => ({
      id: `s${i}`,
      listId: 'shopping-default',
      name: n,
      done: false,
      order: i,
    })),
    notes_note: [{ id: 'n1', title: 'Regal im Flur', body: 'Maße nehmen.', pinned: false }],
    todos_task: [
      task('nt', 'Regal im Flur', 0, {
        links: [{ kind: 'note', id: 'n1', label: 'Regal im Flur' }],
      }),
    ],
    bookmarks_item: [
      {
        id: 'bm1',
        title: 'Fahrradträger',
        url: 'https://example.org/fahrradtraeger',
        kind: 'try',
        tags: [],
        done: false,
        started: false,
        inPlan: true,
      },
    ],
    planner_item: [
      {
        id: 'lists:shopping-default',
        source: { module: 'lists', id: 'shopping-default' },
        order: 0,
      },
    ],
    planner_assignment: D1_THINGS.map((x, i) => laid(x.key, WEDNESDAY, 20, i)),
  });
  await planner(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  const marks: Record<string, string[]> = {};
  let markVisible = 0;
  let markAgrees = 0;
  for (const thing of D1_THINGS) {
    // The row's way into its module opens in its day's room (package 1a): Wednesday is two „Nächster Tag“ away.
    await roomDay(hand, page, WEDNESDAY);
    const row = page
      .getByTestId(`day-${WEDNESDAY}`)
      .locator('li')
      .filter({ hasText: thing.title })
      .first();
    const then = page.getByTestId(`day-${WEDNESDAY}`).getByRole('button', { name: /^Danach/ });
    if (!(await appears(row, 1500)) && (await then.count()))
      await hand.tap(then, 'Danach aufklappen');
    await expect(row).toBeVisible();
    // The note is reached through its ToDo's chip („Zur Notiz“), everything else through the row: since package 4a
    // its title opens the compartment and „Ganz öffnen“ there is the jump.
    if (thing.module === 'notes')
      await hand.tap(
        row.getByRole('button', { name: /Notiz/ }).first(),
        `Öffnen: ${thing.title}`,
        thing.title,
      );
    else await openWhole(hand, row, thing.title);
    await expect(page).toHaveURL(new RegExp(`/${thing.module}`));
    await expect(page.locator('main h1')).toBeVisible();
    const said = await planMarks(page);
    marks[thing.title] = said;
    const day = said.some((l) => DAY_MARK.test(l));
    if (day) markVisible += 1;
    // Agrees with the plan: a mark that names Wednesday, or one that says „im Plan“ without naming another day.
    if (said.some((l) => WED_MARK.test(l)) || (said.length > 0 && !day)) markAgrees += 1;
    await page.keyboard.press('Escape');
    // Planner day room 4 (L6): closing what „Ganz öffnen“ opened returns to its day's room by itself; a page without
    // an exit of its own (a list, a note reached by its chip) still needs the way through the navigation.
    const returned = await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 1500 })
      .toBe('/planner')
      .then(() => true)
      .catch(() => false);
    if (!returned) await go(hand, page, isMobile, 'planner');
  }
  // The other way round: starting on the thing in its own module, on which day is it planned? Readable there: no trip;
  // else to the planner, find its row (Wednesday), and back to the module (route changes counted).
  const first = {
    taps: hand.taps,
    perThing: hand.perThing,
    moduleSwitches: hand.moduleSwitches,
    places: [...hand.places],
  };
  let tripsToPlanner = 0;
  const trips: Record<string, string[]> = {};
  for (const thing of D1_THINGS) {
    await page.goto(`/${thing.module}?open=${encodeURIComponent(thing.id)}`);
    await expect(page.locator('main h1')).toBeVisible();
    const trip = new Hand(page, isMobile);
    trip.start();
    if ((await planMarks(page)).some((l) => DAY_MARK.test(l))) {
      trips[thing.title] = [];
      continue;
    }
    await page.keyboard.press('Escape');
    await go(trip, page, isMobile, 'planner');
    await showDay(trip, page, WEDNESDAY);
    await expect(
      page.getByTestId(`day-${WEDNESDAY}`).getByText(thing.title, { exact: true }).first(),
    ).toBeAttached();
    await go(trip, page, isMobile, thing.module);
    tripsToPlanner += trip.moduleSwitches;
    trips[thing.title] = trip.path;
  }
  record(
    info,
    name,
    {
      taps: first.taps,
      perThing: first.perThing,
      moduleSwitches: first.moduleSwitches,
      markVisible,
      markAgrees,
      tripsToPlanner,
    },
    { marks, trips, places: first.places, path: hand.path },
  );
});

test('D2 Geteilter Link in den Planer', async ({ page, isMobile }, info) => {
  const name = 'D2 Geteilter Link in den Planer';
  await prepare(page, isMobile);
  // The PWA's share target, opened directly. With the planner on its form starts with the kind `plan` (package 1);
  // before, it suggested the Merkliste and „ToDo“ made a thing under „Noch ohne Tag“.
  await page.goto(
    '/share?title=Fahrradtr%C3%A4ger&text=https%3A%2F%2Fexample.org%2Ffahrradtraeger',
  );
  await expect(page.getByRole('button', { name: 'Speichern', exact: true })).toBeVisible();
  const hand = new Hand(page, isMobile);
  hand.start();
  const forms = 1;
  // A build without the planner preselected (before package 1): „ToDo“ first, as the path was then.
  const lands = page.getByText('Landet im Planer unter „Noch ohne Tag“.');
  const preselected = await lands
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (!preselected) await hand.tap(page.getByRole('radio', { name: 'ToDo' }), 'Ziel ToDo');
  await hand.tap(page.getByRole('button', { name: 'Speichern', exact: true }), 'Speichern');
  await expect.poll(async () => (await rows<Task>(page, 'todos_task')).length).toBe(1);
  const [saved] = await rows<Task & { note?: string }>(page, 'todos_task');
  // „Ansehen“ on the page after „Speichern“ (package 1) leads to the row; else the way through the planner.
  const view = page.getByRole('link', { name: 'Ansehen', exact: true });
  const viewShown = await view
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (viewShown) await hand.tap(view, 'Ansehen');
  else {
    await expect(page).not.toHaveURL(/\/share/);
    await go(hand, page, isMobile, 'planner');
    await openNoDay(hand, page);
  }
  await expect(page).toHaveURL(/\/planner/);
  const row = page.locator('main li').filter({ hasText: 'Fahrradträger' }).first();
  const inPlanner = (await appears(row)) ? 'ja' : 'nein';
  // A way back to the address from the row: a link to the shared host, or a control whose accessible name holds it
  // (package 1; before, only `href` and the `aria-label` attribute were read), or an entry of its ⋯ (read, not counted).
  let wayBack = 'nein';
  let menu: string[] = [];
  if (inPlanner === 'ja') {
    const host = /example\.org/;
    const named =
      (await row.getByRole('link', { name: host }).count()) +
      (await row.getByRole('button', { name: host }).count()) +
      (await row.locator('a[href^="https://example.org"]').count());
    if (named > 0) wayBack = 'ja';
    await row.getByRole('button', { name: /^Aktionen für / }).click();
    menu = await page.getByRole('menuitem').allInnerTexts();
    await page.keyboard.press('Escape');
    if (menu.some((m) => /example\.org|Browser|Link/.test(m))) wayBack = 'ja';
  }
  record(
    info,
    name,
    { taps: hand.taps, moduleSwitches: hand.moduleSwitches, forms, inPlanner, wayBack },
    { saved, menu, places: hand.places, path: hand.path },
  );
});

test('D3 Vor einem Termin', async ({ page, isMobile }, info) => {
  const name = 'D3 Vor einem Termin';
  await prepare(page, isMobile, {
    calendar_event: [
      {
        id: 'ev1',
        title: 'Friseur',
        allDay: false,
        startDate: WEDNESDAY,
        startTime: '15:00',
        endTime: '16:00',
      },
    ],
  });
  await planner(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  // Package 9: Wednesday's tile, the appointment's blocker row opens, „Vorbereiten …“ puts the lead chip „vor Friseur,
  // Mi“ before the field, the typed line becomes a ToDo on Wednesday linked `before` to the appointment.
  await showDay(hand, page, WEDNESDAY);
  const sheet = page.getByTestId(`day-${WEDNESDAY}`);
  await hand.tap(sheet.getByRole('button', { name: /^Friseur/ }).first(), 'Aufklappen: Friseur');
  await hand.tap(
    sheet.getByTestId('row-compartment').getByRole('button', { name: 'Vorbereiten …' }),
    'Vorbereiten …',
  );
  await expect(page.getByTestId('planner-lead')).toBeVisible();
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  await hand.fill(field, 'Bargeld holen', 'Bargeld holen');
  await field.press('Enter');
  await expect.poll(async () => (await rows<Task>(page, 'todos_task')).length).toBe(1);
  await expect
    .poll(async () => (await rows<{ date: string }>(page, 'planner_assignment')).length)
    .toBeGreaterThan(0);
  // As in A1: the path ends with the entry.
  await closePlanField(page);
  const placed = await rows<{ itemKey: string; date: string }>(page, 'planner_assignment');
  const [todo] = await rows<Task & { dueDate?: string; plannedFor?: string }>(page, 'todos_task');
  // Linked (package 9 reads the link store): `before` from the ToDo to the appointment; `todo.links[]` stays empty.
  const links = await rows<{
    from: { module: string; id: string };
    to: { module: string; id: string };
    rel: string;
  }>(page, '_links');
  const linkedBefore = links.some(
    (l) =>
      l.rel === 'before' &&
      l.from.module === 'todos' &&
      l.from.id === todo?.id &&
      l.to.module === 'calendar' &&
      l.to.id === 'ev1',
  );
  record(
    info,
    name,
    {
      taps: hand.taps,
      perThing: hand.perThing,
      moduleSwitches: hand.moduleSwitches,
      linked: linkedBefore && !todo?.links?.length ? 'ja' : 'nein',
      onWednesday: placed.some((a) => a.date === WEDNESDAY) ? 'ja' : 'nein',
    },
    { todo, placed, links, places: hand.places, path: hand.path },
  );
});

const MOVE = [
  'Umzugskartons holen',
  'Nachsendeauftrag stellen',
  'Strom ummelden',
  'Helfer fragen',
  'Transporter buchen',
];
const OTHER = [
  'Wäsche',
  'Bad putzen',
  'Steuerordner sortieren',
  'Pflanzen gießen',
  'Fahrrad aufpumpen',
  'Mail an Kollegin',
  'Altpapier runterbringen',
  'Geschenk bestellen',
  'Schrank ausmisten',
  'Fenster putzen',
  'Paket abholen',
  'Arzttermin bestätigen',
  'Bericht lesen',
];
const WEEK = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];

test('D4 Ein Thema', async ({ page, isMobile }, info) => {
  const name = 'D4 Ein Thema';
  // This week: 18 ToDos laid on Monday to Friday (5 of them for the move), an invoice for the move laid on Thursday and
  // the appointment „Wohnungsübergabe“ on Friday – 20 things, 7 of „Umzug“.
  const todos = [...MOVE, ...OTHER].map((title, i) => task(`w${i}`, title, i));
  await prepare(page, isMobile, {
    todos_task: todos,
    invoices_invoice: [
      {
        id: 'mv',
        payee: 'Umzugsfirma Beispiel',
        amountMinor: 45000,
        dueDate: '2026-12-10',
        status: 'open',
      },
    ],
    calendar_event: [
      {
        id: 'ev-move',
        title: 'Wohnungsübergabe Umzug',
        allDay: false,
        startDate: '2026-12-04',
        startTime: '10:00',
        endTime: '11:00',
      },
    ],
    planner_assignment: [
      ...todos.map((x, i) => laid(`todos:${x.id}`, WEEK[i % WEEK.length]!, 20, i)),
      laid('invoices:mv', '2026-12-03', 10, 30),
    ],
  });
  await planner(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  // Package 11: a topic is a bracket in the planner itself. Monday: the ToDo's ⋯, „Thema …“, „Umzug“ typed + Enter. From
  // then on every row's ⋯ (a blocker's too) offers „Thema: Umzug“ directly. Last, the page's ⋯ shows only that topic.
  const menuOf = (title: string) =>
    page.getByRole('button', { name: `Aktionen für ${title}`, exact: true }).first();
  const give = async (title: string, thing: string, first = false) => {
    await hand.tap(menuOf(title), `⋯ ${title}`, thing);
    // The topic stands behind „Mehr …“ since QA 7 P14 (a blocker's ⋯ has no second level).
    const more = page.getByRole('menuitem', { name: 'Mehr …' });
    if (await more.count()) await hand.tap(more, 'Mehr …', thing);
    if (first) {
      await hand.tap(
        page.getByRole('menuitem', { name: 'Thema …', exact: true }),
        'Thema …',
        thing,
      );
      const chooser = page.getByRole('dialog', { name: 'Thema wählen oder neu eintippen' });
      const field = chooser.getByRole('combobox', { name: 'Thema' });
      await hand.fill(field, 'Umzug', 'Thema Umzug', { thing });
      await field.press('Enter');
      await expect(chooser).toHaveCount(0);
    } else
      await hand.tap(
        page.getByRole('menuitem', { name: 'Thema: Umzug', exact: true }),
        'Thema: Umzug',
        thing,
      );
    await expect(page.getByText(/gehört jetzt zu „Umzug“/).last()).toBeVisible();
  };
  for (const [i, date] of WEEK.entries()) {
    await showDay(hand, page, date);
    await give(MOVE[i]!, MOVE[i]!, i === 0);
    if (date === '2026-12-03') {
      // The invoice is Thursday's last row: on the phone it waits under the folded „Danach“ (the named price).
      const invoice = menuOf('Umzugsfirma Beispiel bezahlen');
      if (!(await invoice.isVisible()))
        await hand.tap(
          page.getByTestId(`day-${date}`).locator('button[aria-controls$="-then"]').first(),
          'Danach aufklappen',
        );
      await give('Umzugsfirma Beispiel bezahlen', 'Umzugsfirma');
    }
    if (date === '2026-12-04') await give('Wohnungsübergabe Umzug', 'Wohnungsübergabe');
  }
  await hand.tap(
    page.getByRole('button', { name: 'Weitere Optionen', exact: true }).first(),
    'Seite ⋯',
  );
  await hand.tap(
    page.getByRole('menuitem', { name: 'Nur ein Thema zeigen …', exact: true }),
    'Nur ein Thema zeigen …',
  );
  await hand.tap(
    page.getByRole('dialog').getByRole('option', { name: /Umzug/ }).first(),
    'Umzug wählen',
  );
  await expect(page.getByTestId('planner-topic-head')).toBeVisible();
  // What the planner shows now: the things on the days (the tiles) and the appointments beside them.
  let onDays = 0;
  for (const date of WEEK) onDays += await settled(() => onDay(page, date));
  const appointments = await page.getByTestId('planner-appointments').locator('li').count();
  const filtered = await page.getByTestId('planner-topic-head').count();
  const links = (await rows<{ rel: string; to: { module: string } }>(page, '_links')).filter(
    (l) => l.rel === 'topic',
  );
  record(
    info,
    name,
    {
      rows: onDays + appointments,
      taps: hand.taps,
      perThing: hand.perThing,
      moduleSwitches: hand.moduleSwitches,
      planFilter: filtered > 0 ? 'ja' : 'nein',
    },
    { onDays, appointments, links: links.length, places: hand.places, path: hand.path },
  );
  expect(links.length).toBe(7);
});

const WAITING = ['Antwort Vermieter abwarten', 'Rückmeldung Werkstatt', 'Angebot Maler abwarten'];

test('D5 Warte auf Antwort', async ({ page, isMobile }, info) => {
  const name = 'D5 Warte auf Antwort';
  const today = [...WAITING, 'Wäsche', 'Bad putzen'].map((title, i) =>
    task(`a${i}`, title, i, { plannedFor: TODAY, planMark: { date: TODAY, order: i } }),
  );
  await prepare(page, isMobile, {
    todos_task: today,
    planner_assignment: today.map((x, i) => laid(`todos:${x.id}`, TODAY, 20, i)),
  });
  await planner(page);
  const before = await settled(() => onDay(page, TODAY));
  const hand = new Hand(page, isMobile);
  hand.start();
  // The day's „Auswählen“: tick the three, „Auf einen Tag …“, Monday 7. (the planner's days reach two weeks).
  const sheet = page.getByTestId(`day-${TODAY}`);
  await hand.tap(
    page.getByRole('button', { name: 'Weitere Optionen', exact: true }).first(),
    'Tag ⋯',
  );
  await hand.tap(page.getByRole('menuitem', { name: 'Auswählen' }), 'Auswählen');
  for (const title of WAITING) {
    await hand.tick(
      sheet
        .getByRole('checkbox', { name: `„${title}“ auswählen` })
        .or(
          sheet
            .locator('li')
            .filter({
              has: page.getByRole('button', { name: `Aktionen für ${title}`, exact: true }),
            })
            .getByRole('checkbox'),
        )
        .first(),
      `auswählen: ${title}`,
      title,
    );
  }
  await hand.tap(page.getByRole('button', { name: 'Auf einen Tag …' }), 'Auf einen Tag …');
  const dialog = page.getByRole('dialog', { name: /^Verschieben: \d+ Dinge?$/ });
  // The sheet shows one week from today (QA 7 P31): Monday the 7th is on the next page.
  await hand.tap(dialog.getByRole('button', { name: 'Woche danach', exact: true }), 'Woche danach');
  await hand.tap(dialog.getByRole('button', { name: 'Mo 7.', exact: true }), 'Mo 7.');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => onDay(page, TODAY), { timeout: 20_000 }).toBe(before - WAITING.length);
  const after = await settled(() => onDay(page, TODAY));
  // Monday 7 December: are they on today's sheet by themselves?
  await page.clock.setFixedTime(new Date(`${NEXT_MONDAY}T09:00:00`));
  // The planner opens in that Monday's room (package 1a): only that day, the whole of it.
  await page.goto('/planner');
  await expect(page.getByTestId(`day-${NEXT_MONDAY}`)).toBeVisible();
  await unfold(page);
  const back = (
    await Promise.all(
      WAITING.map((title) =>
        page.getByTestId(`day-${NEXT_MONDAY}`).getByText(title, { exact: true }).count(),
      ),
    )
  ).filter((n) => n > 0).length;
  record(
    info,
    name,
    {
      taps: hand.taps,
      perThing: hand.perThing,
      moduleSwitches: hand.moduleSwitches,
      rowsOffSheet: before - after,
      comesBackByItself: back === WAITING.length ? 'ja' : 'nein',
    },
    { before, after, back, places: hand.places, path: hand.path },
  );
});
