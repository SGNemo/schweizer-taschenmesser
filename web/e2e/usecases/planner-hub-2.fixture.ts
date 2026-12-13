import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { dismissNotices, settled as settledRead } from '../helpers';

/**
 * Use case „Planer als Ablage, kurze Wege“ (planner hub, round 2): one person dumps everything into the planner and
 * wants short ways. Monday 2026-11-30 is „today“; every row is invented and goes straight into IndexedDB. Four
 * flows (A–D), each on the best path the app offers today (a new control is used as soon as it is there):
 *  - A „12 gemischte Dinge abladen“: A1 all twelve into the planner's one field; A2 each one made the right kind
 *    (the global quick capture, then the modules' own „In den Plan“) and visible in the planner.
 *  - B „Finanzen checken, E-Mails durchgehen“: 3 open invoices (one late), 2 cancellation deadlines within 14 days,
 *    1 budget over its limit, 4 mails waiting for an answer – seen in the planner, then worked off.
 *  - C „Bündel und Besorgung“: C1 a thing „Haushalt“ with five steps (and the duration the planner proposes);
 *    C2 an errand of two things and a shopping list of three.
 *  - D five short ones: D1 is a thing in the plan, and when (seen from its module); D2 a shared link into the planner;
 *    D3 a thing before an appointment; D4 one topic among twenty things; D5 waiting for an answer.
 * Per path the script counts:
 *  - `taps`: handles (a tap, a typed line, a paste each count one; unfolding a group to reach a thing counts),
 *  - `perThing`: handles that act on one single thing beyond typing its own line (the „Einzelgriff je Ding“),
 *  - `moduleSwitches`: changes of the module route (leaving the planner for another module or the home screen, and
 *    coming back; an area page passed on the way is no stop of its own),
 *  - `rows`: thing rows the planner shows for the flow: today's sheet + „Noch ohne Tag“ + „Frist vorbei“ (counted
 *    from what the page names: the week tile's „· n Dinge“ and the groups' counts),
 *  - flow figures: `rightKind`, `linkedToPlan` (A), `forms`, `fields` (A2), `rowsBefore`, `rowsAfter`,
 *    `doneInPlanner`, `replySwitches` (B: route changes from the planner to the reply of one
 *    planned mail, desktop), `nextStepOnly`, `savedAsRoutine`, `durationProposed`, `learned` (C1), `oneRow`, `mapShown`
 *    (C2), `markVisible`, `markAgrees`, `tripsToPlanner` (D1: route changes to read the planned day starting in the
 *    thing's own module) and the D figures. A thing that cannot be done today is the word „nicht möglich“.
 *
 * `IST` is the measured state per path and project. `TARGET` is the figure the designed path reaches after the last
 * package that touches the flow, derived handle by handle with this script's counting (design round 3, 2026-11-23;
 * paths, stages and acceptance figures: docs/design/planner-hub-2/FIGURES.md; summary: ANALYSIS.md §3). Every build PR
 * re-measures `IST` (never loosened: write into `IST` only figures that improved, and what a `PRICE` entry names as its
 * `until` key – a figure with a named price keeps its `IST`); a figure is asserted against the better of its `IST` and – once reached – its
 * `TARGET` (lower is better, except `HIGHER`); a word equals its `IST`. Named prices – a figure above its IST on
 * purpose, reaching it is no regression, more fails:
 *  - lasting (the bound is the TARGET): C1 `perThing` 6 → 7 (4a: the row expands first, then „Ganz öffnen“, from 5a
 *    „Los“); C2 `rows` 2 → 3, `createTaps` 0 → 1 and `perThing` 5 → 6 (V1: the list is typed into the field by its
 *    name and stands as its own row, which opens to tick its entries – buys `moduleSwitches` 2 → 0 and `workTaps`
 *    9 / 8 → 6); D1 `taps` 11 → 15 and `perThing` 5 → 9 (4a:
 *    the jump into a module is expand + „Ganz öffnen“; the note keeps its one-handle chip); D4 phone `taps` 22 → 23
 *    (11: Thursday's invoice waits under the phone's folded „Danach“ – one unfold; buys rows 20 → 7, switches 2 → 0);
 *  - for a while (the bound is `PRICE`, valid while the named IST word or figure still reads as before the package
 *    that ends it): (ended with 2: B `taps` 27 → 28 / phone 14 → 16 and `perThing` 17 → 21 / phone 9 → 13 from 4b;
 *    ended with 5a:) C1 `workTaps` 7 → 8 and
 *    `taps` 19 → 20 from 4a until 5a (expand, „Ganz öffnen“, the routine's run as today).
 * Re-measured by the packages: 10b: D1 · 4a: D1, C1 · 4b/2: B · 4c: B `replySwitches` · 5a: C1 · 8: C1 `learned` · 1: D2 (done) · 3: A1, C1 (done) · 9: D3 (done) · 11: D4 (done) · M: every path re-measured, all at TARGET (C2 not built), docs/design/planner-hub-2/ANALYSIS.md §6 · V1: C2.
 * `MEASURE=1` only measures. Facts (the click path, the module routes passed) land beside the table in
 * `test-results/usecase-planner-hub-2/`.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-2-*.spec.ts --trace off
 */

export const OUT = 'test-results/usecase-planner-hub-2';
export const TODAY = '2026-11-30'; // Monday
export const WEDNESDAY = '2026-12-02';
export const NEXT_MONDAY = '2026-12-07';

export type Figures = Record<string, number | string>;

/** Higher is better for these; every other count is better lower. */
export const HIGHER = ['rightKind', 'linkedToPlan', 'doneInPlanner', 'markVisible', 'markAgrees'];

/**
 * The measured state: 2026-11-23 on `develop` (design/planner-hub-2), keyed `<path> · <project>`. The phone differs
 * where its navigation does (area in the bottom bar, the module used last there) and where a module is desktop-only
 * (mail). B `replySwitches` (added 2026-11-23, round 3): the demo mailbox loads no message body offline, so there is
 * no „Antworten“ to press today – its IST counts the way to the open thread (row chip „Aus Mail“ → /mail: 1).
 * B after 4b (2026-11-25): invoices and cancellations are worked off in their rows – `moduleSwitches` 3, `doneInPlanner`
 * 5, `rowsAfter` 0; `taps` and `perThing` keep their IST (measured 28 / 21, phone 16 / 13: the named PRICE until 2).
 * B after 4c (2026-11-25): `replySwitches` 0 – the planned mail's row expands and „Antworten“ opens mail's compose
 * window over the planner (the demo threads carry one cached message each; the figure counts once that window is open).
 * C1 after 5a (2026-11-25): the thing with steps is a ToDo with a checklist made from the field and filled in ToDos
 * (create 10 – „Ganz öffnen“ opens its editor at once, so no „Bearbeiten“ – switches 2); worked off with „Los“: the
 * next step only, the last „Fertig“ ticks the ToDo (work 7, taps 17, `nextStepOnly` ja). `perThing` keeps its IST 6
 * (measured 7: the lasting price of 4a). The C1 prices end here.
 * C2 after V1 (2026-11-27): „Drogerie“ typed into the field asks the list into the plan as „In den Plan“ in Listen does
 * (K1 „Liste im Plan“; its row on today), the row opens and its three entries are ticked there, then the two errands
 * (create 1, work 6 – the opener, five ticks – switches 0, rows 3 read after the list is in, as C1 reads `created`).
 * D4 after 11 (2026-11-26): a topic in the planner itself – Monday's ⋯ „Thema …“ „Umzug“, then „Thema: Umzug“ in each
 * row's ⋯ (Thursday's invoice, Friday's appointment too), the page's ⋯ „Nur ein Thema zeigen …“ (rows 7, taps 22,
 * perThing 15, switches 0, planFilter ja). `rows` and `planFilter` are read after the filter is on. The phone measured
 * 22: Thursday's invoice was reachable without unfolding „Danach“, so TARGET's named price (23) did not fall due.
 * D3 after 9 (2026-11-26): Wednesday's tile, the appointment's blocker row opens, „Vorbereiten …“, the typed line –
 * taps 4, switches 0. `linked` now reads the link store (`before` from the ToDo to `calendar:ev1`, `todo.links[]` empty).
 * A1 and C1 after 3 (2026-11-26): the field reads sure kinds (K1) – the two invoices and the list wait under „Noch ohne
 * Tag“, the appointment is in the calendar, note and link get no row (rows 7, rightKind 12, linkedToPlan 10); A1 now
 * waits for any stored thing, not a ToDo. C1's round is typed as one line „Haushalt: a, b, c, d, e“ (create 1, taps 8,
 * switches 0); `perThing` keeps its IST 6 (measured 7, the price of 4a).
 * B after 2 (2026-11-25): the ten things stand in two piles („Finanzen checken“, „E-Mails durchgehen“; phone: one) –
 * the pile switches are set before `rowsBefore` is read, expanding a pile is no `touch`, the budget is a read-only line;
 * the mails enter through the mail pile's P15 and are ticked as member lines. The B prices end here.
 * C1 after day room 1b (2026-11-29): the next step's „Los“ stands under it in the room, so no „Aufklappen“ first
 * (work 6, taps 7).
 */
// prettier-ignore
export const IST: Record<string, Figures> = {
  'A1 Alles ins Planer-Feld · desktop-chrome': { rows: 7, moduleSwitches: 0, taps: 12, perThing: 0, rightKind: 12, linkedToPlan: 10 },
  'A1 Alles ins Planer-Feld · pixel-7': { rows: 7, moduleSwitches: 0, taps: 12, perThing: 0, rightKind: 12, linkedToPlan: 10 },
  'A2 Jedes Ding als richtige Art · desktop-chrome': { rows: 8, moduleSwitches: 3, taps: 33, perThing: 13, forms: 2, fields: 5, rightKind: 12, linkedToPlan: 11 },
  'A2 Jedes Ding als richtige Art · pixel-7': { rows: 8, moduleSwitches: 5, taps: 34, perThing: 14, forms: 2, fields: 5, rightKind: 12, linkedToPlan: 11 },
  'B Finanzen und Mails abarbeiten · desktop-chrome': { rowsBefore: 2, taps: 17, perThing: 12, moduleSwitches: 0, doneInPlanner: 9, rowsAfter: 0, mails: 4, replySwitches: 0 },
  'B Finanzen und Mails abarbeiten · pixel-7': { rowsBefore: 1, taps: 10, perThing: 8, moduleSwitches: 0, doneInPlanner: 5, rowsAfter: 0, mails: 'nicht möglich', replySwitches: 'nicht möglich' },
  'C1 Bündel Haushalt · desktop-chrome': { rows: 1, createTaps: 1, workTaps: 6, taps: 7, perThing: 6, moduleSwitches: 0, nextStepOnly: 'ja', savedAsRoutine: 'ja', durationProposed: 30, learned: 'ja' },
  'C1 Bündel Haushalt · pixel-7': { rows: 1, createTaps: 1, workTaps: 6, taps: 7, perThing: 6, moduleSwitches: 0, nextStepOnly: 'ja', savedAsRoutine: 'ja', durationProposed: 30, learned: 'ja' },
  'C2 Besorgung · desktop-chrome': { rows: 2, createTaps: 0, workTaps: 6, perThing: 5, moduleSwitches: 0, oneRow: 'nein', mapShown: 'nicht möglich' },
  'C2 Besorgung · pixel-7': { rows: 2, createTaps: 0, workTaps: 6, perThing: 5, moduleSwitches: 0, oneRow: 'nein', mapShown: 'nicht möglich' },
  'D1 Steht es im Plan, und wann · desktop-chrome': { taps: 11, perThing: 5, moduleSwitches: 10, markVisible: 5, markAgrees: 5, tripsToPlanner: 0 },
  'D1 Steht es im Plan, und wann · pixel-7': { taps: 11, perThing: 5, moduleSwitches: 10, markVisible: 5, markAgrees: 5, tripsToPlanner: 0 },
  'D2 Geteilter Link in den Planer · desktop-chrome': { taps: 2, moduleSwitches: 1, forms: 1, inPlanner: 'ja', wayBack: 'ja' },
  'D2 Geteilter Link in den Planer · pixel-7': { taps: 2, moduleSwitches: 1, forms: 1, inPlanner: 'ja', wayBack: 'ja' },
  'D3 Vor einem Termin · desktop-chrome': { taps: 4, perThing: 0, moduleSwitches: 0, linked: 'ja', onWednesday: 'ja' },
  'D3 Vor einem Termin · pixel-7': { taps: 4, perThing: 0, moduleSwitches: 0, linked: 'ja', onWednesday: 'ja' },
  'D4 Ein Thema · desktop-chrome': { rows: 7, taps: 22, perThing: 15, moduleSwitches: 0, planFilter: 'ja' },
  'D4 Ein Thema · pixel-7': { rows: 7, taps: 22, perThing: 15, moduleSwitches: 0, planFilter: 'ja' },
  'D5 Warte auf Antwort · desktop-chrome': { taps: 7, perThing: 3, moduleSwitches: 0, rowsOffSheet: 3, comesBackByItself: 'ja' },
  'D5 Warte auf Antwort · pixel-7': { taps: 7, perThing: 3, moduleSwitches: 0, rowsOffSheet: 3, comesBackByItself: 'ja' },
};

// TARGET: the designed path after the last package of the flow, counted as this script counts (header). A2 is no longer
// needed (A1 does it) and D5 is struck: both keep their IST. C2's TARGET is V1's measured path (the list asked into the
// plan from the field by its name, 2026-11-27): its rows, create and per-thing figures are lasting prices (header), not
// design figures. 5b stays parked – its figures (rows 1, create 14 / 13, work 6, per thing 7, switches 2) are in
// docs/design/planner-hub-2/FIGURES.md for the day it is built.
// QA 7 W2 (2026-12-03), lasting prices of the phone, named for the maintainer: the field is in the plus's sheet only –
// the plus is a handle (A1 12 → 13), and where the path goes on in the page „Fertig“ is one too (C1 create 1 → 3,
// C2 create 1 → 3).
// prettier-ignore
export const TARGET: Record<string, Figures> = {
  'A1 Alles ins Planer-Feld · desktop-chrome': { rows: 7, moduleSwitches: 0, taps: 12, perThing: 0, rightKind: 12, linkedToPlan: 10 },
  'A1 Alles ins Planer-Feld · pixel-7': { rows: 7, moduleSwitches: 0, taps: 13, perThing: 0, rightKind: 12, linkedToPlan: 10 },
  'A2 Jedes Ding als richtige Art · desktop-chrome': { rows: 8, moduleSwitches: 3, taps: 33, perThing: 13, forms: 2, fields: 5, rightKind: 12, linkedToPlan: 11 },
  'A2 Jedes Ding als richtige Art · pixel-7': { rows: 8, moduleSwitches: 5, taps: 34, perThing: 14, forms: 2, fields: 5, rightKind: 12, linkedToPlan: 11 },
  'B Finanzen und Mails abarbeiten · desktop-chrome': { rowsBefore: 2, taps: 17, perThing: 12, moduleSwitches: 0, doneInPlanner: 9, rowsAfter: 0, mails: 4, replySwitches: 0 },
  'B Finanzen und Mails abarbeiten · pixel-7': { rowsBefore: 1, taps: 10, perThing: 8, moduleSwitches: 0, doneInPlanner: 5, rowsAfter: 0, mails: 'nicht möglich', replySwitches: 'nicht möglich' },
  'C1 Bündel Haushalt · desktop-chrome': { rows: 1, createTaps: 1, workTaps: 7, taps: 8, perThing: 7, moduleSwitches: 0, nextStepOnly: 'ja', savedAsRoutine: 'ja', durationProposed: 30, learned: 'ja' },
  'C1 Bündel Haushalt · pixel-7': { rows: 1, createTaps: 3, workTaps: 7, taps: 9, perThing: 7, moduleSwitches: 0, nextStepOnly: 'ja', savedAsRoutine: 'ja', durationProposed: 30, learned: 'ja' },
  'C2 Besorgung · desktop-chrome': { rows: 3, createTaps: 1, workTaps: 6, perThing: 6, moduleSwitches: 0, oneRow: 'nein', mapShown: 'nicht möglich' },
  'C2 Besorgung · pixel-7': { rows: 3, createTaps: 3, workTaps: 6, perThing: 6, moduleSwitches: 0, oneRow: 'nein', mapShown: 'nicht möglich' },
  'D1 Steht es im Plan, und wann · desktop-chrome': { taps: 15, perThing: 9, moduleSwitches: 10, markVisible: 5, markAgrees: 5, tripsToPlanner: 0 },
  'D1 Steht es im Plan, und wann · pixel-7': { taps: 15, perThing: 9, moduleSwitches: 10, markVisible: 5, markAgrees: 5, tripsToPlanner: 0 },
  'D2 Geteilter Link in den Planer · desktop-chrome': { taps: 2, moduleSwitches: 1, forms: 1, inPlanner: 'ja', wayBack: 'ja' },
  'D2 Geteilter Link in den Planer · pixel-7': { taps: 2, moduleSwitches: 1, forms: 1, inPlanner: 'ja', wayBack: 'ja' },
  'D3 Vor einem Termin · desktop-chrome': { taps: 4, perThing: 0, moduleSwitches: 0, linked: 'ja', onWednesday: 'ja' },
  'D3 Vor einem Termin · pixel-7': { taps: 4, perThing: 0, moduleSwitches: 0, linked: 'ja', onWednesday: 'ja' },
  'D4 Ein Thema · desktop-chrome': { rows: 7, taps: 22, perThing: 15, moduleSwitches: 0, planFilter: 'ja' },
  'D4 Ein Thema · pixel-7': { rows: 7, taps: 23, perThing: 15, moduleSwitches: 0, planFilter: 'ja' },
  'D5 Warte auf Antwort · desktop-chrome': { taps: 7, perThing: 3, moduleSwitches: 0, rowsOffSheet: 3, comesBackByItself: 'ja' },
  'D5 Warte auf Antwort · pixel-7': { taps: 7, perThing: 3, moduleSwitches: 0, rowsOffSheet: 3, comesBackByItself: 'ja' },
};

/**
 * Named prices for a while (header): `figure` may reach `max`, never more, as long as `IST[path][until[0]]` still
 * equals `until[1]` – the package that ends the price re-measures that IST (B ended with package 2; C1: 5a
 * moves `nextStepOnly`), and from then on the usual bound holds again.
 */
export type Price = { figure: string; max: number; until: [string, number | string] };
// Planner day room, package 1a (B ended with package 2, C1 with 5a): the planner opens in today's room – the band,
// „Noch ohne Tag“ and „Frist vorbei“ are the overview's, one control away („Zur Woche“, CONCEPT §1: B, D3, D4 +1);
// the overview's rows on today and later are links into their day's room, where a row opens (CONCEPT §2) – D1 reaches
// Wednesday's room from today's with two „Nächster Tag“ once: the way back through the navigation returns to the room
// shown last today in this run (`room.ts` `lastRoom`, memory only), so the other four things cost nothing more. The prices end when a later package re-measures the named IST (package 3's pass, package 4's way
// back into the plan from a module). Package 4 re-measured D1: closing what „Ganz öffnen“ opened returns to the room by
// itself (L6), so the way through the navigation is left for the list and the note only – 17 → 14 (desktop), 16 → 13
// (phone); the price is tightened to that.
// QA 7 W3 (P14): D4's topic entries moved behind „Mehr …“ (desktop 23 → 29, phone 23 → 30), named for the maintainer.
export const PRICE: Record<string, Price[]> = {
  'B Finanzen und Mails abarbeiten · desktop-chrome': [
    { figure: 'taps', max: 18, until: ['taps', 17] },
  ],
  'B Finanzen und Mails abarbeiten · pixel-7': [{ figure: 'taps', max: 11, until: ['taps', 10] }],
  'D1 Steht es im Plan, und wann · desktop-chrome': [
    { figure: 'taps', max: 14, until: ['taps', 11] },
  ],
  'D1 Steht es im Plan, und wann · pixel-7': [{ figure: 'taps', max: 13, until: ['taps', 11] }],
  // QA 7 HD4: on the phone the module tabs of the head are the title's switch – the note reached from the Merkliste costs
  // „Modul wechseln“ and the module, one tap more on that thing.
  'A2 Jedes Ding als richtige Art · pixel-7': [
    { figure: 'perThing', max: 15, until: ['perThing', 14] },
  ],
  // QA 7 P31: the move sheet shows one week from today and pages by a week – Monday 7th is one „Woche danach“ away.
  'D5 Warte auf Antwort · desktop-chrome': [{ figure: 'taps', max: 8, until: ['taps', 7] }],
  'D5 Warte auf Antwort · pixel-7': [{ figure: 'taps', max: 8, until: ['taps', 7] }],
  'D3 Vor einem Termin · desktop-chrome': [{ figure: 'taps', max: 5, until: ['taps', 4] }],
  'D3 Vor einem Termin · pixel-7': [{ figure: 'taps', max: 5, until: ['taps', 4] }],
  'D4 Ein Thema · desktop-chrome': [
    { figure: 'taps', max: 29, until: ['taps', 22] },
    { figure: 'perThing', max: 21, until: ['taps', 22] },
  ],
  // QA 7 W3 (P14), maintainer to confirm: „Thema …“ / „Thema: Umzug“ stand behind „Mehr …“ – one tap more per thing.
  'D4 Ein Thema · pixel-7': [
    { figure: 'taps', max: 30, until: ['taps', 22] },
    { figure: 'perThing', max: 21, until: ['taps', 22] },
  ],
};

export const base = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

/** The modules the person has on (the library's switches write the same rows). */
export const MODULES = [
  'todos',
  'planner',
  'invoices',
  'subscriptions',
  'finance',
  'budgets',
  'lists',
  'notes',
  'calendar',
  'bookmarks',
  'mail',
  'routines',
  'maps',
];

/** Where a module lives in the navigation: its route and its area (sidebar group / phone area page). */
export const PLACES = {
  planner: { path: '/planner', area: 'Planen', areaPath: '/planen' },
  calendar: { path: '/calendar', area: 'Planen', areaPath: '/planen' },
  todos: { path: '/todos', area: 'Planen', areaPath: '/planen' },
  invoices: { path: '/invoices', area: 'Geld', areaPath: '/geld' },
  subscriptions: { path: '/subscriptions', area: 'Geld', areaPath: '/geld' },
  budgets: { path: '/budgets', area: 'Geld', areaPath: '/geld' },
  lists: { path: '/lists', area: 'Haushalt', areaPath: '/haushalt' },
  routines: { path: '/routines', area: 'Haushalt', areaPath: '/haushalt' },
  notes: { path: '/notes', area: 'Wissen', areaPath: '/wissen' },
  mail: { path: '/mail', area: 'Wissen', areaPath: '/wissen' },
  bookmarks: { path: '/bookmarks', area: 'Wissen', areaPath: '/wissen' },
} as const;
export type Place = keyof typeof PLACES;

/** Area pages (phone) are passed on the way to a module: no stop of their own. */
export const AREA_PAGES = ['planen', 'geld', 'haushalt', 'wissen'];

export async function put(page: Page, rowsByStore: Record<string, Record<string, unknown>[]>) {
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

export async function rows<T>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(
    (store) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(new Error('IndexedDB taschenmesser'));
        open.onsuccess = () => {
          let req: IDBRequest;
          try {
            req = open.result.transaction(store).objectStore(store).getAll();
          } catch {
            open.result.close();
            return resolve([]);
          }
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

/**
 * An install with the person's modules on and today fixed; the desktop project poses as the desktop app (mail is a
 * desktop module), the phone stays a phone. `extra`: the flow's own rows.
 */
export async function prepare(
  page: Page,
  isMobile: boolean,
  extra: Record<string, Record<string, unknown>[]> = {},
) {
  if (!isMobile)
    await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
  await page.clock.setFixedTime(new Date(`${TODAY}T09:00:00`));
  await dismissNotices(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await put(page, {
    _modules: MODULES.map((id) => ({ id, enabled: true, dataPolicy: null })),
    todos_list: [{ id: 'inbox', name: 'Eingang', order: 0 }],
    ...extra,
  });
}

/**
 * The planner, the place every flow starts and ends. Planner day room (package 1a): it opens in today's room – only
 * today; the band, „Noch ohne Tag“ and „Frist vorbei“ are the overview's, one control away (`toWeek`).
 */
export async function planner(page: Page) {
  await page.goto('/planner');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`[?&]day=${TODAY}`));
  await expect(page.getByTestId(`day-${TODAY}`)).toBeVisible();
}

/**
 * A reading of the overview from wherever the page is (the script's own, not counted): from a day's room it opens this
 * week's overview, reads, and returns to the room as it was. The person's handles are never part of it.
 */
export async function readOverview<T>(page: Page, read: () => Promise<T>): Promise<T> {
  await expect(
    page
      .getByTestId('to-week')
      .or(page.getByTestId(`week-${TODAY}`))
      .first(),
  ).toBeVisible();
  if (await page.getByTestId(`week-${TODAY}`).isVisible()) return read();
  // Never leave the page while an action still writes (a move of several things writes them one by one).
  let last = '';
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(
          await Promise.all(
            ['planner_assignment', 'todos_task', 'lists_item'].map((t) => rows(page, t)),
          ),
        );
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [400], timeout: 20_000 },
    )
    .toBe(true);
  const back = page.url();
  await overview(page);
  const out = await read();
  await page.goto(back);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId('to-week')).toBeVisible();
  return out;
}

/** This week's overview, for the script's own reading (not counted: the person sees it, nothing is tapped). */
export async function overview(page: Page) {
  if (
    !(await page
      .getByTestId(`week-${TODAY}`)
      .isVisible()
      .catch(() => false))
  ) {
    await page.goto(`/planner?week=${TODAY}`);
    await expect(page.locator('main h1')).toBeVisible();
  }
  await expect(page.getByTestId(`week-${TODAY}`)).toBeVisible();
}

export class Hand {
  taps = 0;
  perThing = 0;
  forms = 0;
  fields = 0;
  /** The module routes in the order the person passed them (`home` = the home screen). */
  places: string[] = [];
  /** Per thing: where its handles were made. */
  where = new Map<string, Set<string>>();
  /** The click path as words, for the facts. */
  path: string[] = [];
  constructor(
    private page: Page,
    private mobile: boolean,
  ) {
    page.on('framenavigated', (frame) => {
      if (frame !== page.mainFrame()) return;
      const place = placeOf(frame.url());
      if (place && this.places.at(-1) !== place) this.places.push(place);
    });
  }
  start() {
    this.places = [placeOf(this.page.url()) ?? 'home'];
  }
  get moduleSwitches() {
    return Math.max(0, this.places.length - 1);
  }
  private mark(thing: string | undefined, what: string) {
    const here = placeOf(this.page.url()) ?? 'area';
    this.path.push(`${here}: ${what}`);
    if (!thing) return;
    this.perThing += 1;
    const set = this.where.get(thing) ?? new Set<string>();
    set.add(here);
    this.where.set(thing, set);
  }
  /**
   * A selection box: one handle like a tap. On the phone the third box of a short room failed Playwright's touch
   * hit-test (it named the row's frame although `elementFromPoint` at the box's middle is the box, and a plain tap on
   * the same layout passes in isolation): the box is scrolled to the middle and clicked by its own event.
   */
  async tick(target: Locator, what: string, thing?: string) {
    this.taps += 1;
    this.mark(thing, what);
    if (!this.mobile) return target.check();
    await target.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await target.dispatchEvent('click');
    await expect(target).toBeChecked();
  }
  async tap(target: Locator, what: string, thing?: string) {
    this.taps += 1;
    this.mark(thing, what);
    if (this.mobile) await target.tap();
    else await target.click();
  }
  /** A typed line or a paste: one handle (`lines`: several typed lines in one field). */
  async fill(
    target: Locator,
    text: string,
    what: string,
    opts: { thing?: string; lines?: number } = {},
  ) {
    this.taps += opts.lines ?? 1;
    this.mark(opts.thing, what);
    await target.fill(text);
  }
  /** A choice in a select: one handle. */
  async choose(target: Locator, label: string, what: string, thing?: string) {
    this.taps += 1;
    this.mark(thing, what);
    await target.selectOption({ label });
  }
  /** A handle that acts on several things at once (no „Einzelgriff“): where it was made, for each of them. */
  touch(things: readonly string[]) {
    const here = placeOf(this.page.url()) ?? 'area';
    for (const thing of things) {
      const set = this.where.get(thing) ?? new Set<string>();
      set.add(here);
      this.where.set(thing, set);
    }
  }
  /** Things whose every handle was made on the planner's route. */
  onlyInPlanner(things: readonly string[]) {
    return things.filter((x) => {
      const at = this.where.get(x);
      return !!at && [...at].every((p) => p === 'planner');
    }).length;
  }
}

/** The module route of a URL (`home` for the home screen); undefined for an area page passed on the way. */
export function placeOf(url: string): string | undefined {
  const seg = new URL(url).pathname.split('/')[1] ?? '';
  if (AREA_PAGES.includes(seg)) return undefined;
  return seg === '' ? 'home' : seg;
}

/**
 * To a module through the navigation, as the person does: the sidebar link (unfolding its area first when it is
 * folded) on the desktop; on the phone the area in the bottom bar (or under „Mehr“) and the module's tile there.
 */
export async function go(hand: Hand, page: Page, isMobile: boolean, to: Place, thing?: string) {
  const place = PLACES[to];
  if (!isMobile) {
    const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
    const link = nav.locator(`a[href="${place.path}"]:visible`).first();
    if (!(await link.count()))
      await hand.tap(
        nav.getByRole('button', { name: `${place.area} auf- oder zuklappen` }),
        `Bereich ${place.area} aufklappen`,
        thing,
      );
    await hand.tap(link, `Navigation ${to}`, thing);
  } else if (
    PLACES[placeOf(page.url()) as Place]?.area === place.area &&
    (await appears(page.getByTestId('module-switch'), 1000))
  ) {
    // A module of the same area: the title is the module switch (QA 7 HD4) – the head's button opens the area's
    // modules, one more tap than the tab row it replaces.
    await hand.tap(page.getByTestId('module-switch'), `Modul wechseln → ${to}`, thing);
    await hand.tap(
      page.getByTestId('module-switch-sheet').locator(`a[href="${place.path}"]`),
      `Modul ${to}`,
      thing,
    );
  } else {
    const before = page.url();
    const bar = page.getByRole('navigation', { name: 'Hauptnavigation' }).last();
    const areaLink = bar.locator(`a[href="${place.areaPath}"]`);
    if (await areaLink.count()) await hand.tap(areaLink, `Leiste ${place.area}`, thing);
    else {
      await hand.tap(bar.getByRole('button', { name: /^Mehr/ }), 'Mehr', thing);
      const sheet = page.getByRole('dialog');
      await hand.tap(
        sheet
          .getByRole('link', { name: place.area, exact: true })
          .or(sheet.getByRole('button', { name: place.area, exact: true }))
          .first(),
        `Mehr · ${place.area}`,
        thing,
      );
    }
    // The area opens the module used last there (`AreaRedirect`), else its page of tiles: wait until it stays.
    await expect.poll(() => page.url()).not.toBe(before);
    let last = '';
    await expect
      .poll(
        () => {
          const same = page.url() === last;
          last = page.url();
          return same;
        },
        { intervals: [400] },
      )
      .toBe(true);
    if (!new URL(page.url()).pathname.startsWith(place.path)) {
      // The area stays on the module used last there: the title is its switch (QA 7 HD4); a page of tiles has the link.
      if (await appears(page.getByTestId('module-switch'), 1000)) {
        await hand.tap(page.getByTestId('module-switch'), `Modul wechseln → ${to}`, thing);
        await hand.tap(
          page.getByTestId('module-switch-sheet').locator(`a[href="${place.path}"]`),
          `Zu ${to}`,
          thing,
        );
      } else
        await hand.tap(page.locator(`a[href="${place.path}"]:visible`).first(), `Zu ${to}`, thing);
    }
  }
  await expect(page).toHaveURL(new RegExp(`${place.path}(\\?|$)`));
  await expect(page.locator('main h1')).toBeVisible();
}

/**
 * „Zur Woche“ from today's room (package 1a): one handle – the named price of CONCEPT §1 („the overview is one
 * control away“), counted where a flow needs the band, „Noch ohne Tag“ or „Frist vorbei“.
 */
export async function toWeek(hand: Hand, page: Page) {
  await hand.tap(page.getByTestId('to-week'), 'Zur Woche');
  await expect(page.getByTestId(`week-${TODAY}`)).toBeVisible();
}

/** Whether a control shows up within a short while (a page that is still rendering decides nothing). */
export const appears = (target: Locator, timeout = 2500) =>
  target
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);

/** A count that has settled: two reads 400 ms apart agree. */
export async function settled(read: () => Promise<number>): Promise<number> {
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await read();
        const same = now === last;
        last = now;
        return same;
      },
      // Each read of a room goes through the overview and back: on a busy machine three of them need more than 20 s.
      { intervals: [400], timeout: 60_000 },
    )
    .toBe(true);
  return last;
}

/** Things on a day's sheet, as its week tile names them („… · 11 Dinge“); read from a room through `readOverview`. */
export async function onDay(page: Page, date: string): Promise<number> {
  if (
    !(await page
      .getByTestId(`week-${date}`)
      .isVisible()
      .catch(() => false))
  )
    return readOverview(page, () => onDay(page, date));
  const tile = page.getByTestId(`week-${date}`);
  const label = (await tile.getAttribute('aria-label')) ?? (await tile.innerText());
  const m = /· (\d+) Dinge?/.exec(label.replace(/\s+/g, ' '));
  return m ? Number(m[1]) : 0;
}

/** „Noch ohne Tag“: the count its head shows (0 without the group). */
export async function noDay(page: Page): Promise<number> {
  const head = page.getByRole('button', { name: /^Noch ohne Tag (aus|ein)klappen$/ });
  if (!(await head.count())) return 0;
  // The count stands beside the group's title (its head row), not in the button.
  const text = await head.evaluate((el) => {
    let at: HTMLElement | null = el as HTMLElement;
    for (let i = 0; i < 4 && at; i++, at = at.parentElement) {
      const m = /Noch ohne Tag\s+(\d+)/.exec(at.innerText);
      if (m) return m[1]!;
    }
    return '';
  });
  const m = /(\d+)/.exec(text);
  return m ? Number(m[1]) : 0;
}

/** „Frist vorbei“: its rows (desktop) or the count of its folded row (phone). */
export async function late(page: Page): Promise<number> {
  const fold = page.getByTestId('planner-late-row');
  if (await fold.count()) {
    const m = /· (\d+)/.exec(await fold.innerText());
    return m ? Number(m[1]) : 0;
  }
  return page.getByTestId('planner-late').locator('li').count();
}

/** The planner's thing rows for a flow: today's sheet, „Noch ohne Tag“ and „Frist vorbei“. */
export async function plannerRows(page: Page) {
  return readOverview(page, async () => {
    const today = await settled(() => onDay(page, TODAY));
    const waiting = await settled(() => noDay(page));
    const overdue = await settled(() => late(page));
    return { today, noDay: waiting, late: overdue, all: today + waiting + overdue };
  });
}

/** Every row of the planner in reach of the text (not counted: the script reads what the person sees). */
export async function unfold(page: Page) {
  const head = page.getByRole('button', { name: /^Noch ohne Tag ausklappen$/ });
  if (await head.count()) await head.click();
  const then = page.getByTestId(`day-${TODAY}`).getByRole('button', { name: /^Danach/ });
  if ((await then.count()) && (await then.getAttribute('aria-expanded')) === 'false') {
    await then.click();
    await expect(then).toHaveAttribute('aria-expanded', 'true');
  }
  const more = page.getByTestId('planner-more');
  if (await more.count()) {
    await more.first().click();
    await expect(more).toHaveCount(0);
  }
  const fold = page.getByTestId('planner-late-row');
  if ((await fold.count()) && (await fold.getAttribute('aria-expanded')) !== 'true')
    await fold.click();
}

/** The planner's text with every group open. */
export async function plannerText(page: Page): Promise<string> {
  await unfold(page);
  return (await settledRead(() => page.locator('main').innerText())).replace(/[ \t]+/g, ' ');
}

export function record(info: TestInfo, name: string, figures: Figures, facts: unknown) {
  mkdirSync(OUT, { recursive: true });
  const project = info.project.name;
  const key = `${name.split(' ')[0]}-${project}`;
  writeFileSync(`${OUT}/${key}.json`, JSON.stringify({ name, project, figures }));
  writeFileSync(`${OUT}/${key}-facts.json`, JSON.stringify(facts, null, 1));
  const lines = readdirSync(OUT)
    .filter((f) => /^[ABC]\d?-.+\.json$/.test(f) && !f.endsWith('-facts.json'))
    .sort()
    .flatMap((f) => {
      const row = JSON.parse(readFileSync(`${OUT}/${f}`, 'utf8')) as {
        name: string;
        project: string;
        figures: Figures;
      };
      const id = `${row.name} · ${row.project}`;
      return Object.entries(row.figures).map(
        ([k, v]) =>
          `| ${row.name} | ${row.project} | ${k} | ${v} | ${IST[id]?.[k] ?? '–'} | ${TARGET[id]?.[k] ?? '–'} |`,
      );
    });
  writeFileSync(
    `${OUT}.md`,
    [
      '| Pfad | Projekt | Messgröße | gemessen | IST | Ziel |',
      '| --- | --- | --- | --- | --- | --- |',
      ...lines,
      '',
    ].join('\n'),
  );
  info.annotations.push({ type: 'usecase', description: `${name}: ${JSON.stringify(figures)}` });
  console.log(name, project, JSON.stringify(figures));
  if (process.env.MEASURE !== '1') reached(`${name} · ${project}`, figures);
}

/**
 * A count may not get worse than the better of its `IST` and its `TARGET` – the target only binds once it is reached
 * (a build PR moves `IST` there); lower is better except for `HIGHER`; a named price lifts the bound to its `TARGET`
 * (lasting) or to its `PRICE` (while it holds). A word equals its `IST`.
 */
export function reached(id: string, figures: Figures) {
  const ist = IST[id];
  expect(ist, `no IST for „${id}“`).toBeTruthy();
  const target = TARGET[id] ?? {};
  for (const k of Object.keys(ist!)) {
    const was = ist![k]!;
    const want = target[k];
    const got = figures[k];
    if (typeof was === 'string') {
      expect(got, `${id}: ${k}`).toBe(was);
      continue;
    }
    if (HIGHER.includes(k)) {
      const bound = typeof want === 'number' && want <= was ? want : was;
      expect(got, `${id}: ${k} ≥ ${bound}`).toBeGreaterThanOrEqual(bound);
    } else {
      const price = PRICE[id]?.find((p) => p.figure === k && ist![p.until[0]] === p.until[1]);
      const bound = Math.max(
        typeof want === 'number' && was <= want ? want : was,
        price?.max ?? -Infinity,
      );
      expect(got, `${id}: ${k} ≤ ${bound}`).toBeLessThanOrEqual(bound);
    }
  }
}

export interface Task {
  id: string;
  title: string;
  done: boolean;
  someday?: boolean;
  estimateMin?: number;
  links?: { kind: string; id: string }[];
}

/** „Noch ohne Tag“ unfolded by the person (one tap while it is folded); waits for the board first. */
export async function openNoDay(hand: Hand, page: Page) {
  // From today's room „Noch ohne Tag“ is one control away (package 1a, CONCEPT §1): „Zur Woche“, counted.
  await expect(
    page
      .getByTestId('to-week')
      .or(page.getByTestId(`week-${TODAY}`))
      .first(),
  ).toBeVisible();
  if (await inRoom(page)) await toWeek(hand, page);
  await settled(() => noDay(page));
  const head = page.getByRole('button', { name: /^Noch ohne Tag (aus|ein)klappen$/ });
  if (!(await head.count())) return;
  if ((await head.getAttribute('aria-expanded')) === 'true') return;
  await hand.tap(head, 'Noch ohne Tag aufklappen');
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}

/** QA 7 P6: the phone's field is in the plus's sheet – opening it and „Fertig“ are handles of their own. */
export async function openField(hand: Hand, page: Page, isMobile: boolean) {
  if (isMobile) await hand.tap(page.getByTestId('bottom-plus'), 'Plus: Feld');
}
export async function closeField(hand: Hand, page: Page, isMobile: boolean) {
  if (!isMobile) return;
  const sheet = page.getByRole('dialog', { name: 'Was steht an?' });
  await hand.tap(sheet.getByRole('button', { name: 'Fertig' }), 'Fertig');
  await expect(sheet).toBeHidden();
}

// ---------------------------------------------------------------------------------------------------------------
// B  Finanzen checken, E-Mails durchgehen

export const INVOICES = [
  // Late: due last Wednesday.
  { id: 'i1', payee: 'Stadtwerke Beispiel', amountMinor: 8000, dueDate: '2026-11-25' },
  { id: 'i2', payee: 'Zahnarzt Dr. Muster', amountMinor: 12000, dueDate: '2026-12-03' },
  { id: 'i3', payee: 'Musikschule Beispiel', amountMinor: 4500, dueDate: '2026-12-09' },
];
/** Monthly, seven days' notice: the last days to cancel are Thu 3.12. and Tue 8.12. (within 14 days). */
export const SUBSCRIPTIONS = [
  { id: 's1', name: 'Streamingdienst Beispiel', amountMinor: 1299, startDate: '2026-01-10' },
  { id: 's2', name: 'Fitnessstudio Muster', amountMinor: 2990, startDate: '2026-01-15' },
];
export const SHOPPING = ['Milch', 'Spülmittel', 'Batterien AA'];

/**
 * A row's way into its module (package 4a): the title opens the compartment (one handle), „Ganz öffnen“ in it is the old
 * jump (one more) – both act on that one thing. Before 4a the title itself was the jump; the fallback keeps the script
 * readable on such a build.
 */
export async function openWhole(hand: Hand, row: Locator, title: string) {
  const head = row.locator('button[data-row]').first();
  const expands = (await head.getAttribute('aria-expanded')) !== null;
  await hand.tap(head, expands ? `Aufklappen: ${title}` : `Öffnen: ${title}`, title);
  if (expands)
    await hand.tap(
      row.getByTestId('row-compartment').getByRole('button', { name: 'Ganz öffnen' }),
      `Ganz öffnen: ${title}`,
      title,
    );
}

/** The view switch is in both levels: a room is where „Woche“ is not lit yet. */
export async function inRoom(page: Page) {
  const control = page.getByTestId('to-week');
  return (await control.isVisible()) && (await control.getAttribute('aria-pressed')) !== 'true';
}
