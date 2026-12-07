import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { dismissNotices } from '../helpers';

/**
 * Use case „Wiedereinstieg – zehn Tage nicht geöffnet“ (design round „planner day room“,
 * docs/design/planner-day-room/ANALYSIS.md): Monday 2026-12-07 09:00, the app was last opened on Friday 27.11. Every
 * row is invented and goes straight into IndexedDB:
 *  - 41 open ToDos: 12 laid on passed days (27.11.–6.12.), 6 on the coming days (8.–11.12.), 23 without a day;
 *  - 5 open invoices: 3 new ones due in the coming days (Wed, Fri, Sun), 2 due last week („Frist vorbei“);
 *  - 6 new mails in the demo mailbox, held by the planner's pile „E-Mails durchgehen“ (the switch was set before the
 *    break; mail is a desktop module, so the run poses as the desktop app – mail cannot be seeded on the phone);
 *  - 4 routines due today (2 daily, overdue since 28.11.; 2 weekly, one overdue, one due today) and 2 appointments today;
 *  - „done outside the app“: 5 of the ToDos and the 2 late invoices were done in reality; in the app they are open.
 * The goal: today holds at most 5 things (the week tile's „· n Dinge“; appointments are blocks, not things), every
 * other open thing lies on a day or is parked deliberately („Nächste Wochen“), the 7 things done outside are done in
 * their module (ToDo ticked, invoice paid).
 *
 * The run takes the shortest honest path the planner offers today (desktop, 1920×1080; the steps are numbered in the
 * test). Counted:
 *  - `taps`: handles (a tap or click each; the sibling scripts' rule – a typed line or a paste would count one),
 *  - `perThingMax`, `perThingMedian`: handles that name one single thing, per thing, over the 51 things of the scene
 *    (41 ToDos, 5 invoices, 4 routines, the mail pile; a thing moved only by a bulk step counts 0),
 *  - `moduleSwitches`: route changes away from /planner and back (each change counts),
 *  - `rowsViewport…`, `rowsDom…`: thing and block rows (`[data-row]`) in the day view's card of today (sheet, line
 *    on top, „Noch ohne Tag“ below) on the first open – inside the viewport without scrolling, and drawn at all (in
 *    the DOM and not inside a folded group's `hidden` body),
 *  - `rowsDomToday…`: of those, the rows in the DOM that belong to today itself (its things, appointments, routine
 *    turns) – without the „Noch ohne Tag“ foot, the line on top or anything of another day,
 *  - `tapsToFirstDone`: handles until the first thing is done in its module,
 *  - `routinesVisible…`: of the 4 due routines, rows inside the viewport on the first open, without any action,
 *  - `screens`: views passed – the page on arrival, its tabs, the inline proposal, every dialog (menus not counted),
 *  - result figures: `todayThings`, `noDayLeft` (open things still under „Noch ohne Tag“), `parked`, `doneInSource`.
 * What could not be done inside the planner stands in `NOT_IN_PLANNER` (facts, with the place of the limit).
 *
 * `IST` is the measured state. `TARGET` is the figure of the designed pass (CONCEPT.md §4) and room (§1, §3), derived
 * handle by handle with this script's counting; `null` = not set yet. Every build PR re-measures `IST` (never loosened:
 * write into `IST` only figures that improved). A count is asserted against its `IST` (lower is better, except
 * `HIGHER`); a word equals its `IST`. `TARGET` is recorded beside it and not asserted: a reached target is enforced by
 * the build PR moving `IST` to it (the last package asserts `TARGET` itself). A named `PRICE` is a figure whose TARGET
 * lies above its IST on purpose: it is the only thing that lifts the bound – reaching it is no regression, more fails.
 * `MEASURE=1` only measures. Facts (the click path, the views) land in
 * `test-results/usecase-wiedereinstieg/`.
 *
 * Screenshots for the design critique (not part of the measure): `USECASE_SHOTS=<dir>` writes the planner on its first
 * open with this seed – `day` (the page as it opens: today's room; `day-full` at full length), `week` (the overview,
 * full length), `weeks` („4 Wochen“) – and the focus screen, at 1920×1080 and 412×915 in light; day and focus in dark too. Without
 * the variable the test is skipped and nothing is written.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/wiedereinstieg.spec.ts --project=desktop-chrome --trace off
 */

const OUT = 'test-results/usecase-wiedereinstieg';
const SHOTS = process.env.USECASE_SHOTS;
const TODAY = '2026-12-07'; // Monday

type Figures = Record<string, number | string>;

/**
 * The measured state, 2026-11-28 on `develop` (design/planner-day-room); `rowsDomToday…` added the same day. Package 1a
 * (feat/plan-day-room, the planner opens in today's room) re-measured: `rowsDom1920` 33 → 6, `rowsDom412` 32 → 6,
 * `routinesVisible412` 1 → 4; `taps` 38, `screens` 10, `tapsToFirstDone` 3, `rowsViewport412` 6, `rowsDomToday412` 6
 * stand under their `PRICE` (their `IST` stays the old figure, so the price ends when a later package beats it).
 * Package 2a (feat/plan-routines-group, the routines group) re-measured: the four routines stand in one folded line –
 * `rowsDom…`, `rowsViewport…`, `rowsDomToday…` 6 / 3 / 5 → 2 at both sizes, `routinesVisible…` stays 4 (the line names
 * them); „Nur das hier …“ needs no pick for them (they are never moved), so `taps` 38 → 34 (the taps price ends);
 * `todayThings` 5 → 1 counts things only (the four kept routines stand in the group).
 * Package 3 (feat/plan-pass, the pass „Einmal durchgehen“) walks the designed path: `taps` 34 → 15, `perThingMax`
 * 3 → 1, `screens` 8 → 4, `parked` 10 → 0 (no park step: the rest is spread from tomorrow on); `tapsToFirstDone` 10 and
 * `todayThings` 3 stand under their `PRICE` (ticking is bulk; step 2 lays the three picks on today). Two things from
 * before find no room in the horizon and stay on their passed day – the preview names them (P17).
 * Package M (chore/plan-day-room-measure) takes the rows in view from the design chat (planner-day-look/TARGETS.md) as
 * lower bounds and asserts every `TARGET` (reference figures excepted); `todayThings` stays a price named in ANALYSIS
 * §1. The facts carry `growth` (the planner's rows after the pass, for the clean-up question).
 */
// prettier-ignore
const IST: Figures = {
  taps: 15,
  perThingMax: 1,
  perThingMedian: 0,
  moduleSwitches: 0,
  rowsViewport1920: 2,
  rowsDom1920: 2,
  rowsDomToday1920: 2,
  rowsViewport412: 2,
  rowsDom412: 2,
  rowsDomToday412: 2,
  tapsToFirstDone: 2,
  routinesVisible1920: 4,
  routinesVisible412: 4,
  screens: 4,
  todayThings: 1,
  noDayLeft: 0,
  parked: 0,
  doneInSource: 7,
};

/**
 * Set by the design round, docs/design/planner-day-room/ANALYSIS.md: the pass of CONCEPT.md §4 and the day room of §1/§3,
 * counted as this script counts. `null`: not set yet.
 */
// prettier-ignore
const TARGET: Record<string, number | string | null> = {
  // §4 pass: open it 1; step 1 „Alle offenen zeigen“ 1, tick the 7 done ones 7, „abhaken“ 1; step 2 pick up to 5 (the
  // routines lie on the day anyway, so the picks are real things) 5, „Auf heute legen“ 1; step 3 „Übernehmen“ 1 → 17 at
  // five picks, 15 with the three picks the scene needs (the invoice due, the mail pile, one ToDo). 16 is the ceiling.
  taps: 16,
  // §4: every tick and pick names one thing once; nothing is moved one by one.
  perThingMax: 1,
  // Same median rule as IST (51 things; most move by the pass's bulk steps only).
  perThingMedian: 0,
  // §4: the pass stays in the planner.
  moduleSwitches: 0,
  // Layout (design chat, docs/design/planner-day-look/TARGETS.md): 1920 shows every row up to the fold (≤ 8) – here
  // all of today's rows. A lower bound (HIGHER).
  rowsViewport1920: 2,
  // §1/§3: the day room holds only its day – at most today's own rows.
  rowsDom1920: 6,
  // A reference figure of today itself (`REFERENCE`: recorded, not asserted as a target).
  rowsDomToday1920: 2,
  // Layout (TARGETS.md): 412 shows at least four of today's rows on a full day – min(4, today's rows), here 2. HIGHER.
  rowsViewport412: 2,
  // §1/§3: the day room holds only its day – today's own rows. The design round counted 5: one of today's six rows lay
  // behind the phone's folded „Danach“, a fold hand-off 01a removes (the room is the same on every width). Package 1a
  // set it to today's own rows as the room draws them (rowsDom412 = rowsDomToday412 = 6).
  rowsDom412: 6,
  // A reference figure of today itself (`REFERENCE`).
  rowsDomToday412: 2,
  // §4: open the pass 1, „Alle offenen zeigen“ 1, seven ticks 7, „abhaken“ 1 – the first write is the confirm. A named
  // PRICE (IST 2, see `PRICE`).
  tapsToFirstDone: 10,
  // Behaviour: one folded group line names all of today's routines (CONCEPT §3) – all four, at both widths.
  routinesVisible1920: 4,
  routinesVisible412: 4,
  // §4: the page with the offer and the pass's three steps.
  screens: 4,
  // The goal: at most five things today (≤).
  todayThings: 5,
  noDayLeft: 0,
  doneInSource: 7,
  // The rest is laid by the preview or left without a day; no separate park step (package M: none parked).
  parked: 0,
};

/** Higher is better for these; every other count is better lower. */
const HIGHER = [
  'routinesVisible1920',
  'routinesVisible412',
  'doneInSource',
  'rowsViewport1920',
  'rowsViewport412',
];

/** Reference figures of the scene itself: recorded beside the others, not asserted as targets. */
const REFERENCE = ['rowsDomToday1920', 'rowsDomToday412'];

/**
 * Named prices (as in planner-hub-2): `figure` may reach `max`, never more, as long as `IST[until[0]]` still equals
 * `until[1]`; `why` says what the price buys.
 */
type Price = { figure: string; max: number; until: [string, number | string]; why: string };
const PRICE: Price[] = [
  {
    figure: 'tapsToFirstDone',
    max: 10,
    until: ['tapsToFirstDone', 2],
    why: 'ticking is bulk: nothing is done before the confirm at handle 10 (today the first thing is done at 2, the seventh at 14)',
  },
  // Package 3 (CONCEPT §4): step 2 lays what is on today – the three picks the scene needs – so today holds three
  // things where the old path left one (the goal is at most five).
  {
    figure: 'todayThings',
    max: 5,
    until: ['todayThings', 1],
    why: 'step 2 of the pass lays the invoice due, the mail pile and one ToDo on today (CONCEPT §4, goal ≤ 5)',
  },
];

/**
 * What the goal needs and the planner cannot do itself today (facts; the run takes the way the planner offers instead).
 */
const NOT_IN_PLANNER = [
  'The coming days of the horizon hold less than the rest: the pass spreads what fits from tomorrow on and names what stays (P17); two things stay on their passed day (src/core/plan/engine.ts heldBack).',
  'The mails themselves are no rows: the pile „E-Mails durchgehen · 6 warten“ is one thing and needs its switch (src/modules/planner/settings.ts pileMail); without it the planner shows no mail at all.',
];

const base = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Laid on a passed day each (27.11.–6.12.), not done. */
const PAST = [
  'Steuerunterlagen sortieren',
  'Fahrrad zur Werkstatt bringen',
  'Rückmeldung an Nachbarn',
  'Wintersachen aus dem Keller',
  'Kellerregal aufbauen',
  'Paket zurückschicken',
  'Angebot Malerarbeiten vergleichen',
  'Leergut wegbringen',
  'Ablage Papierkram',
  'Geschenk fürs Patenkind besorgen',
  'Zählerstand notieren',
  'Drucker einrichten',
];
/** Laid on the coming days (8.–11.12.). */
const AHEAD = [
  'Werkstatttermin bestätigen',
  'Fenster putzen',
  'Adventskranz binden',
  'Fotobuch bestellen',
  'Bücher zur Bücherei',
  'Weihnachtskarten schreiben',
];
/** Without a day. */
const NODAY = [
  'Regal im Flur anbringen',
  'Fotos sortieren',
  'Kontoauszüge ablegen',
  'Gutschein einlösen',
  'Plätzchenrezept raussuchen',
  'Schuhe zum Schuster',
  'Wasserhahn entkalken',
  'Garderobe ausmisten',
  'Ladekabel sortieren',
  'Balkon winterfest machen',
  'Bettwäsche wechseln',
  'Namensschild Briefkasten erneuern',
  'Glühbirne im Flur tauschen',
  'Vereinsbeitrag prüfen',
  'Zeitschriften aussortieren',
  'Werkzeugkiste aufräumen',
  'Tischdecke waschen',
  'Kalender fürs neue Jahr kaufen',
  'Spielesammlung sortieren',
  'Batterien entsorgen',
  'Nachricht an Hausmeister',
  'Lampe im Bad reparieren',
  'Sockenschublade ausmisten',
];
const TODOS = [...PAST, ...AHEAD, ...NODAY];
/** Done outside the app: two of the passed days, one of the coming days, two without a day. */
const DONE_PAST = ['Paket zurückschicken', 'Leergut wegbringen'];
const DONE_AHEAD = 'Bücher zur Bücherei';
const DONE_NODAY = ['Glühbirne im Flur tauschen', 'Batterien entsorgen'];

const INVOICES = [
  { id: 'i1', payee: 'Stadtwerke Beispiel', amountMinor: 8000, dueDate: addDays(TODAY, 2) },
  { id: 'i2', payee: 'Musikschule Muster', amountMinor: 4500, dueDate: addDays(TODAY, 4) },
  { id: 'i3', payee: 'Sportverein Beispiel', amountMinor: 3000, dueDate: addDays(TODAY, 6) },
  // Paid by bank transfer during the break: open in the app.
  { id: 'i4', payee: 'Internet Muster', amountMinor: 3999, dueDate: addDays(TODAY, -4) },
  { id: 'i5', payee: 'Hausrat Beispiel', amountMinor: 12000, dueDate: addDays(TODAY, -2) },
];
const PAID_OUTSIDE = ['Internet Muster', 'Hausrat Beispiel'];

const ROUTINES = [
  { id: 'r1', name: 'Blumen gießen', freq: 'daily', due: addDays(TODAY, -9) },
  { id: 'r2', name: 'Spülmaschine ausräumen', freq: 'daily', due: addDays(TODAY, -9) },
  { id: 'r3', name: 'Altpapier rausstellen', freq: 'weekly', due: addDays(TODAY, -3) },
  { id: 'r4', name: 'Bad putzen', freq: 'weekly', due: TODAY },
];

const MAILS = [
  'Treffen am Samstag?',
  'Nebenkosten 2025',
  'Fotos vom Ausflug',
  'Helfer gesucht',
  'Rückfrage zur Bestellung',
  'Termin für die Ablesung',
];
const MAIL_PILE = 'E-Mails durchgehen';

/** Step 2 of the pass: what goes on today (TARGET's three picks). */
const TODAY_PICKS = ['Stadtwerke Beispiel bezahlen', MAIL_PILE, 'Steuerunterlagen sortieren'];

/** All things of the scene, for the per-thing figures. */
const THINGS = [
  ...TODOS,
  ...INVOICES.map((i) => `${i.payee} bezahlen`),
  ...ROUTINES.map((r) => r.name),
  MAIL_PILE,
];

function scene(): Record<string, Record<string, unknown>[]> {
  const tasks: Record<string, unknown>[] = [];
  const assignments: Record<string, unknown>[] = [];
  const laid = [
    ...PAST.map((title, i) => ({ title, date: addDays(TODAY, -1 - (i % 10)) })),
    ...AHEAD.map((title, i) => ({ title, date: addDays(TODAY, 1 + (i % 4)) })),
  ];
  laid.forEach(({ title, date }, i) => {
    const id = `t${i}`;
    tasks.push({
      id,
      listId: 'inbox',
      done: false,
      priority: 0,
      order: i,
      estimateMin: 30,
      title,
      plannedFor: date,
      planMark: { date, order: i },
    });
    assignments.push({
      id: `todos:${id}#0`,
      itemKey: `todos:${id}`,
      k: 0,
      of: 1,
      date,
      minutes: 30,
      order: i,
      reason: 'new',
    });
  });
  NODAY.forEach((title, i) =>
    tasks.push({
      id: `t${laid.length + i}`,
      listId: 'inbox',
      done: false,
      priority: 0,
      order: laid.length + i,
      title,
    }),
  );
  return {
    _modules: ['todos', 'planner', 'invoices', 'routines', 'calendar', 'mail'].map((id) => ({
      id,
      enabled: true,
      dataPolicy: null,
    })),
    // The pile „E-Mails durchgehen“ was switched on before the break.
    _settings: [{ id: 'module.planner', pileMail: true }],
    todos_list: [{ id: 'inbox', name: 'Eingang', order: 0 }],
    todos_task: tasks,
    planner_assignment: assignments,
    invoices_invoice: INVOICES.map((i) => ({ ...i, status: 'open', currency: 'EUR' })),
    routines_routine: ROUTINES.map((r) => ({
      id: r.id,
      name: r.name,
      repeat: { freq: r.freq, interval: 1 },
      startDate: '2026-10-01',
      dueDate: r.due,
      people: [],
      turn: 0,
      minutes: 15,
    })),
    calendar_event: [
      { id: 'e1', title: 'Telefonat Hausverwaltung', startTime: '11:00', endTime: '11:30' },
      { id: 'e2', title: 'Treffen Fahrradwerkstatt', startTime: '16:00', endTime: '17:00' },
    ].map((e) => ({ ...e, startDate: TODAY, allDay: false })),
    // The demo mailbox (invented rows, no account): six unread mails of the last week.
    mail_thread: MAILS.map((subject, i) => ({
      id: `demo|t${i}`,
      accountKey: 'demo',
      threadId: `t${i}`,
      sortKey: Date.parse(`${addDays(TODAY, -6 + i)}T09:00:00Z`),
      unread: true,
      inbox: true,
      demo: {
        from: { name: `Absender ${i + 1}`, email: `person${i + 1}@example.org` },
        subject,
        snippet: 'Kannst du mir bitte kurz antworten?',
        messageCount: 1,
        hasAttachment: false,
        labelIds: ['INBOX'],
        personal: true,
      },
    })),
  };
}

async function put(page: Page, rowsByStore: Record<string, Record<string, unknown>[]>) {
  await page.evaluate(
    ({ rowsByStore, base }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(Object.keys(rowsByStore), 'readwrite');
          for (const [store, rows] of Object.entries(rowsByStore))
            for (const r of rows) tx.objectStore(store).put({ ...base, ...r });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { rowsByStore, base },
  );
}

async function rows<T>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(
    (store) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(new Error('IndexedDB taschenmesser'));
        open.onsuccess = () => {
          const req = open.result.transaction(store).objectStore(store).getAll();
          req.onerror = () => reject(new Error(store));
          req.onsuccess = () => {
            open.result.close();
            resolve(
              (req.result as (T & { deletedAt?: number | null })[]).filter((r) => !r.deletedAt),
            );
          };
        };
      }),
    store,
  );
}

interface Task {
  id: string;
  title: string;
  done: boolean;
  someday?: boolean;
}

/**
 * An install as it was left ten days ago, today fixed; the run poses as the desktop app (mail is a desktop module).
 */
async function prepare(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
  await page.clock.setFixedTime(new Date(`${TODAY}T09:00:00`));
  await dismissNotices(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await put(page, scene());
}

/** The planner as it opens (planner day room, package 1a: today's room). */
async function planner(page: Page) {
  await page.goto('/planner');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]day=${TODAY}`));
  await expect(page.getByTestId(`day-${TODAY}`)).toBeVisible();
  // The board is read in steps: the room is complete once the routines group (package 2a: one folded line naming
  // today's routines) and the appointments are drawn.
  await expect(page.getByTestId('routines-toggle')).toContainText(`${ROUTINES.length} offen`);
  await expect(page.getByTestId(`day-${TODAY}`).locator('[data-row]:visible')).toHaveCount(2);
  // „Noch ohne Tag“ (folded) is drawn last: wait for its head, so the figures read the whole room and not one of its
  // steps (before, the count could run before the folded rows arrived and passed only then).
  await expect(
    page.getByRole('button', { name: /^Noch ohne Tag (aus|ein)klappen$/ }),
  ).toBeVisible();
}

/** The overview of this week, as „Zur Woche“ of today's room opens it (complete once „Noch ohne Tag“ is drawn). */
async function overviewReady(page: Page, waiting = true) {
  await expect(page).toHaveURL(/[?&]week=/);
  await expect(page.getByTestId(`day-${TODAY}`)).toBeVisible();
  await expect(page.getByTestId(`week-${TODAY}`)).toBeVisible();
  if (waiting)
    await expect(
      page.getByRole('button', { name: /^Noch ohne Tag (aus|ein)klappen$/ }),
    ).toBeVisible();
}

class Hand {
  taps = 0;
  perThing = new Map<string, number>();
  /** The module routes in the order passed. */
  places: string[] = [];
  /** Views passed (page, tabs, inline proposal, dialogs). */
  views: string[] = [];
  path: string[] = [];
  firstDone: number | undefined;
  constructor(private page: Page) {
    page.on('framenavigated', (frame) => {
      if (frame !== page.mainFrame()) return;
      const place = new URL(frame.url()).pathname.split('/')[1] ?? '';
      if (this.places.at(-1) !== place) this.places.push(place);
    });
  }
  start() {
    this.places = [new URL(this.page.url()).pathname.split('/')[1] ?? ''];
    this.views = ['Planer'];
  }
  get moduleSwitches() {
    return Math.max(0, this.places.length - 1);
  }
  async tap(target: Locator, what: string, thing?: string) {
    this.taps += 1;
    this.path.push(`${this.taps} ${what}`);
    if (thing) this.perThing.set(thing, (this.perThing.get(thing) ?? 0) + 1);
    await target.click();
  }
  view(name: string) {
    this.views.push(name);
  }
  done() {
    this.firstDone ??= this.taps;
  }
  perThingFigures() {
    const counts = THINGS.map((x) => this.perThing.get(x) ?? 0).sort((a, b) => a - b);
    const mid = counts.length / 2;
    const median =
      counts.length % 2 ? counts[Math.floor(mid)]! : (counts[mid - 1]! + counts[mid]!) / 2;
    return { perThingMax: counts.at(-1)!, perThingMedian: median };
  }
}

/**
 * Where the viewport ends for the eye: the window's height, or the top of the phone's bottom bar that lies over the page.
 */
const viewBottom = (page: Page) =>
  page.evaluate(() => {
    const bars = [...document.querySelectorAll('nav[aria-label="Hauptnavigation"]')]
      .map((n) => n.getBoundingClientRect())
      .filter((b) => b.height > 0 && b.top > window.innerHeight / 2);
    return Math.min(window.innerHeight, ...bars.map((b) => b.top));
  });

/** Rows of today's day view (its card): in the DOM, and wholly inside the viewport without scrolling. */
async function dayViewRows(page: Page) {
  const bottom = await viewBottom(page);
  const card = page.getByTestId(`day-${TODAY}`).locator('xpath=..');
  return card.evaluate(
    (el, { bottom, today }) => {
      // Drawn rows: a folded group (`GroupedList`, „Noch ohne Tag“) keeps its rows in a `hidden` body – not drawn.
      const drawn = (r: Element) => r.closest('[hidden]') === null;
      const all = [...el.querySelectorAll<HTMLElement>('[data-row]')].filter(drawn);
      const inView = all.filter((r) => {
        const b = r.getBoundingClientRect();
        return r.offsetParent !== null && b.height > 0 && b.top >= 0 && b.bottom <= bottom;
      });
      // Today itself: the day's own group (its things, appointments, routine turns) – no line on top, no foot.
      const own = [...el.querySelectorAll('[data-testid="day-' + today + '"] [data-row]')].filter(
        drawn,
      ).length;
      return { dom: all.length, viewport: inView.length, today: own };
    },
    { bottom, today: TODAY },
  );
}

/**
 * Of the due routines, those shown wholly inside the viewport: a row of its own, or (planner day room 2a) the folded
 * group's line, which names them with its count („4 offen · 0 erledigt“).
 */
async function routinesInView(page: Page) {
  const bottom = await viewBottom(page);
  const sheet = page.getByTestId(`day-${TODAY}`);
  let n = 0;
  const line = sheet.getByTestId('routines-toggle');
  if (
    (await line.count()) &&
    (await line.getAttribute('aria-expanded')) === 'false' &&
    (await line.evaluate((el, bottom) => {
      const b = el.getBoundingClientRect();
      return b.height > 0 && b.top >= 0 && b.bottom <= bottom;
    }, bottom))
  ) {
    const open = Number(/(\d+) offen/.exec((await line.textContent()) ?? '')?.[1] ?? 0);
    return Math.min(open, ROUTINES.length);
  }
  for (const r of ROUTINES) {
    const row = sheet.locator('[data-row-key]').filter({ hasText: r.name }).first();
    if (!(await row.count())) continue;
    const inView = await row.evaluate((el, bottom) => {
      const b = el.getBoundingClientRect();
      return (
        (el as HTMLElement).offsetParent !== null &&
        b.height > 0 &&
        b.top >= 0 &&
        b.bottom <= bottom
      );
    }, bottom);
    if (inView) n += 1;
  }
  return n;
}

/** Things on a day, as its week tile names them („… · 5 Dinge“). */
async function onDay(page: Page, date: string): Promise<number> {
  const tile = page.getByTestId(`week-${date}`);
  const label = (await tile.getAttribute('aria-label')) ?? (await tile.innerText());
  const m = /· (\d+) Dinge?/.exec(label.replace(/\s+/g, ' '));
  return m ? Number(m[1]) : 0;
}

/** „Noch ohne Tag“: the count beside its head (0 without the group). */
async function noDay(page: Page): Promise<number> {
  const head = page.getByRole('button', { name: /^Noch ohne Tag (aus|ein)klappen$/ });
  if (!(await head.count())) return 0;
  const text = await head.evaluate((el) => {
    let at: HTMLElement | null = el as HTMLElement;
    for (let i = 0; i < 4 && at; i++, at = at.parentElement) {
      const m = /Noch ohne Tag\s+(\d+)/.exec(at.innerText);
      if (m) return m[1]!;
    }
    return '';
  });
  return Number(text || 0);
}

/** A count that has settled: two reads 400 ms apart agree. */
async function settled(read: () => Promise<number>): Promise<number> {
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await read();
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [400], timeout: 20_000 },
    )
    .toBe(true);
  return last;
}

function record(info: TestInfo, figures: Figures, facts: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/W-${info.project.name}.json`, JSON.stringify({ figures }, null, 1));
  writeFileSync(`${OUT}/W-${info.project.name}-facts.json`, JSON.stringify(facts, null, 1));
  writeFileSync(
    `${OUT}.md`,
    [
      '| Messgröße | gemessen | IST | Ziel |',
      '| --- | --- | --- | --- |',
      ...Object.entries(figures).map(
        ([k, v]) => `| ${k} | ${v} | ${IST[k] ?? '–'} | ${TARGET[k] ?? '–'} |`,
      ),
      '',
    ].join('\n'),
  );
  info.annotations.push({ type: 'usecase', description: JSON.stringify(figures) });
  console.log('Wiedereinstieg', JSON.stringify(figures));
  if (process.env.MEASURE !== '1') reached(figures);
}

/**
 * The bound of a count is its `IST`: it may not get worse (lower is better, except `HIGHER`). A named price is the only
 * thing that lifts the bound, to its `max`, while it holds. `TARGET` is not asserted here: a reached target is enforced
 * by the build PR moving `IST` to it (the last package asserts `TARGET` itself). A word equals its `IST`.
 */
function reached(figures: Figures) {
  for (const k of Object.keys(IST)) {
    const was = IST[k]!;
    const got = figures[k];
    if (typeof was === 'string') {
      expect(got, `Wiedereinstieg: ${k}`).toBe(was);
      continue;
    }
    if (HIGHER.includes(k)) {
      expect(got, `Wiedereinstieg: ${k} ≥ ${was}`).toBeGreaterThanOrEqual(was);
    } else {
      const price = PRICE.find((p) => p.figure === k && IST[p.until[0]] === p.until[1]);
      const bound = Math.max(was, price?.max ?? -Infinity);
      expect(got, `Wiedereinstieg: ${k} ≤ ${bound}`).toBeLessThanOrEqual(bound);
    }
  }
}

test.describe('Wiedereinstieg – zehn Tage nicht geöffnet', () => {
  test.skip(
    ({ isMobile }) => isMobile,
    'measured once, on the desktop project (both sizes inside)',
  );
  test.beforeEach(() => {
    test.setTimeout(240_000);
  });

  test('W Wiedereinstieg', async ({ page }, info) => {
    // First open on the phone's size (nothing touched), then the desktop size the run uses.
    await prepare(page, { width: 412, height: 915 });
    await planner(page);
    const phone = await dayViewRows(page);
    const routinesPhone = await routinesInView(page);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await planner(page);
    const desk = await dayViewRows(page);
    const routinesDesk = await routinesInView(page);
    const firstText = await page.locator('main').innerText();

    const hand = new Hand(page);
    hand.start();
    // 0 Today's room offers the pass first (planner day room 3: twelve things lie on passed days, two invoices are
    // late – „Einiges wartet. Einmal durchgehen“).
    const offer = page.getByTestId('pass-offer');
    await expect(offer).toBeVisible();
    await hand.tap(offer.getByRole('button', { name: 'Durchgehen' }), 'Durchgehen');
    const pass = page.getByTestId('planner-pass');
    await expect(pass).toBeVisible();
    await expect(page).toHaveURL(/[?&]pass=1/);
    hand.view('Durchgang: Schritt 1');
    // 1 „Was davon ist schon erledigt?“ – „Alle offenen zeigen“ adds the things on a day and without one; the seven
    // done outside are ticked (the two late invoices are paid as of today by their tick), one confirm.
    await hand.tap(
      pass.getByRole('button', { name: 'Alle offenen zeigen' }),
      'Alle offenen zeigen',
    );
    const doneOutside = [
      ...DONE_PAST,
      ...PAID_OUTSIDE.map((p) => `${p} bezahlen`),
      DONE_AHEAD,
      ...DONE_NODAY,
    ];
    for (const title of doneOutside)
      await hand.tap(
        pass.getByRole('checkbox', { name: title, exact: true }),
        `Erledigt: ${title}`,
        title,
      );
    await hand.tap(
      pass.getByRole('button', { name: `${doneOutside.length} abhaken`, exact: true }),
      `${doneOutside.length} abhaken`,
    );
    await expect(pass.getByRole('heading', { name: /Was ist heute dran\?/ })).toBeVisible();
    await expect
      .poll(async () =>
        (await rows<Task>(page, 'todos_task')).filter(
          (x) => x.done && [...DONE_PAST, DONE_AHEAD, ...DONE_NODAY].includes(x.title),
        ),
      )
      .toHaveLength(DONE_PAST.length + 1 + DONE_NODAY.length);
    hand.done();
    hand.view('Durchgang: Schritt 2');
    // 2 „Was ist heute dran?“ – the three picks the scene needs (TARGET): the invoice due on Wednesday, the mail pile
    // and one ToDo from before go on today (the routines stand on today anyway, in their group); one confirm.
    const picks = TODAY_PICKS;
    for (const title of picks)
      await hand.tap(
        pass.getByRole('checkbox', { name: title, exact: true }),
        `Heute: ${title}`,
        title,
      );
    await hand.tap(
      pass.getByRole('button', { name: 'Auf heute legen', exact: true }),
      'Auf heute legen',
    );
    await expect(pass.getByRole('heading', { name: /Wohin mit dem Rest\?/ })).toBeVisible();
    hand.view('Durchgang: Schritt 3');
    // 3 „Wohin mit dem Rest?“ – the preview spreads the rest from tomorrow on; „Übernehmen“ ends in today's room.
    await expect(pass.getByTestId('pass-preview')).toBeVisible();
    const confirm = pass.getByTestId('pass-confirm');
    await expect(confirm).toBeEnabled();
    await hand.tap(confirm, 'Übernehmen');
    await expect(page).toHaveURL(new RegExp(`[?&]day=${TODAY}`));
    await expect(page.getByTestId(`day-${TODAY}`)).toBeVisible();
    const moves: [string, string][] = [];

    // The state reached, read in this week's overview (its tiles name what lies on each day).
    await page.goto(`/planner?week=${TODAY}`);
    await overviewReady(page, false);
    const todayThings = await settled(() => onDay(page, TODAY));
    const noDayLeft = await settled(() => noDay(page));
    const [tasks, invoices] = await Promise.all([
      rows<Task>(page, 'todos_task'),
      rows<{ payee: string; status: string }>(page, 'invoices_invoice'),
    ]);
    const doneInSource =
      tasks.filter((x) => x.done && [...DONE_PAST, DONE_AHEAD, ...DONE_NODAY].includes(x.title))
        .length +
      invoices.filter((i) => PAID_OUTSIDE.includes(i.payee) && i.status === 'paid').length;
    const parked = tasks.filter((x) => x.someday && !x.done).length;
    // Growth check (package M, hand-off M 3): count how many of the planner's rows belong to things already done at their
    // source after one pass. The tidy step runs once a day (`tidyFinished`), so the things ticked in the pass keep their
    // rows today – the next morning's figures below show them gone.
    const [items, assigned, dayRows] = await Promise.all([
      rows<{ source: { module: string; id: string } }>(page, 'planner_item'),
      rows<{ itemKey: string; date: string }>(page, 'planner_assignment'),
      rows<{ date: string }>(page, 'planner_day'),
    ]);
    const finished = new Set([
      ...tasks.filter((x) => x.done).map((x) => `todos:${(x as Task & { id: string }).id}`),
      ...(invoices as { id?: string; status: string }[])
        .filter((i) => i.status === 'paid')
        .map((i) => `invoices:${i.id}`),
    ]);
    const growth = {
      plannerItem: items.length,
      plannerAssignment: assigned.length,
      plannerDay: dayRows.length,
      itemsOfFinished: items.filter((r) => finished.has(`${r.source.module}:${r.source.id}`))
        .length,
      assignmentsOfFinished: assigned.filter((r) => finished.has(r.itemKey)).length,
      assignmentsOnPassedDays: assigned.filter((r) => r.date < TODAY).length,
    };
    const lastText = await page.locator('main').innerText();
    // The next morning: the first run of the day tidies the passed rows of things finished at their source.
    const NEXT = addDays(TODAY, 1);
    await page.clock.setFixedTime(new Date(`${NEXT}T09:00:00`));
    await page.goto(`/planner?day=${NEXT}`);
    await expect(page.getByTestId(`day-${NEXT}`)).toBeVisible();
    const finishedBefore = (all: { itemKey: string; date: string }[]) =>
      all.filter((r) => finished.has(r.itemKey) && r.date < NEXT).length;
    await expect
      .poll(async () =>
        finishedBefore(await rows<{ itemKey: string; date: string }>(page, 'planner_assignment')),
      )
      .toBe(0);
    const tidied = await rows<{ itemKey: string; date: string }>(page, 'planner_assignment');
    const growthNextMorning = {
      plannerAssignment: tidied.length,
      assignmentsOfFinished: tidied.filter((r) => finished.has(r.itemKey)).length,
      assignmentsOnPassedDays: tidied.filter((r) => r.date < NEXT).length,
    };
    expect(growthNextMorning.plannerAssignment).toBeLessThan(growth.plannerAssignment);
    expect(growthNextMorning.assignmentsOfFinished).toBeLessThan(growth.assignmentsOfFinished);
    const figures: Figures = {
      taps: hand.taps,
      ...hand.perThingFigures(),
      moduleSwitches: hand.moduleSwitches,
      rowsViewport1920: desk.viewport,
      rowsDom1920: desk.dom,
      rowsDomToday1920: desk.today,
      rowsViewport412: phone.viewport,
      rowsDom412: phone.dom,
      rowsDomToday412: phone.today,
      tapsToFirstDone: hand.firstDone ?? -1,
      routinesVisible1920: routinesDesk,
      routinesVisible412: routinesPhone,
      screens: hand.views.length,
      todayThings,
      noDayLeft,
      parked,
      doneInSource,
    };
    record(info, figures, {
      path: hand.path,
      views: hand.views,
      places: hand.places,
      perThing: Object.fromEntries(hand.perThing),
      moves,
      notInPlanner: NOT_IN_PLANNER,
      growth,
      growthNextMorning,
      firstText,
      lastText,
    });
    // Package M asserts every TARGET (ANALYSIS §1): none is left unset.
    if (process.env.MEASURE !== '1')
      for (const [k, target] of Object.entries(TARGET)) {
        expect(target, `Wiedereinstieg TARGET unset: ${k}`).not.toBeNull();
        if (typeof target !== 'number' || REFERENCE.includes(k)) continue;
        if (HIGHER.includes(k))
          expect(figures[k], `Wiedereinstieg TARGET: ${k}`).toBeGreaterThanOrEqual(target);
        else expect(figures[k], `Wiedereinstieg TARGET: ${k}`).toBeLessThanOrEqual(target);
      }
    // The goal itself holds whatever the figures say.
    expect(todayThings).toBeLessThanOrEqual(5);
    expect(noDayLeft).toBe(0);
    expect(doneInSource).toBe(7);
  });

  test('Bildschirmfotos für die Kritik', async ({ page }) => {
    test.skip(!SHOTS, 'USECASE_SHOTS=<dir> writes the screenshots');
    const dir = SHOTS!;
    mkdirSync(dir, { recursive: true });
    const sizes = [
      { name: '1920x1080', width: 1920, height: 1080 },
      { name: '412x915', width: 412, height: 915 },
    ];
    await prepare(page, sizes[0]!);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      for (const size of sizes) {
        await page.setViewportSize(size);
        await planner(page);
        await page.waitForTimeout(500);
        const at = `${dir}/wiedereinstieg-${size.name}-${scheme}`;
        await page.screenshot({ path: `${at}-planner-day.png` });
        if (scheme === 'light') {
          await page.screenshot({ path: `${at}-planner-day-full.png`, fullPage: true });
          await page.getByTestId('to-week').click();
          await overviewReady(page);
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${at}-planner-week.png`, fullPage: true });
          const phone = size.width < 900;
          if (phone) {
            await page
              .getByRole('button', { name: 'Weitere Optionen', exact: true })
              .first()
              .click();
            await page.getByRole('menuitem', { name: '4 Wochen zeigen' }).click();
          } else
            await page
              .getByTestId('grid-switch')
              .getByRole('radio', { name: '4 Wochen' })
              .or(page.getByTestId('grid-switch').getByRole('button', { name: '4 Wochen' }))
              .first()
              .click();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${at}-planner-weeks.png` });
        }
      }
    }
    // The round of the first routine in its room, after every planner shot (a running round shows in the app's head):
    // ⋯ · „Fokus starten“ once; the round keeps running for the other sizes and the dark scheme.
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      for (const size of sizes) {
        await page.setViewportSize(size);
        // Since package 1b the round runs in the day room, at its row; a round already running is one tap away.
        if (!(await page.getByRole('timer').isVisible())) {
          await planner(page);
          const back = page.getByRole('button', { name: 'Zur Runde', exact: true });
          if (await back.isVisible()) await back.click();
          else {
            await page
              .getByRole('button', { name: `Aktionen für ${ROUTINES[0]!.name}`, exact: true })
              .first()
              .click();
            // Behind „Mehr …“ (QA 7 P14); the next step's row says „Anfangen“ under it instead.
            await page.getByRole('menuitem', { name: 'Mehr …' }).click();
            const focus = page.getByRole('menuitem', { name: 'Fokus starten' });
            if (await focus.count()) await focus.click();
            else {
              await page.keyboard.press('Escape');
              await page.getByTestId('room-start').getByRole('button').click();
            }
          }
        }
        await expect(page.getByRole('timer')).toBeVisible();
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${dir}/wiedereinstieg-${size.name}-${scheme}-focus.png` });
      }
    }
  });
});
