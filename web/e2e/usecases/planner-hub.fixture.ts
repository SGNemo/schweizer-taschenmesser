import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { backSettled, ready } from '../helpers';

/**
 * The planner page in numbers: the baseline before the „Planer als Steckenpferd“ redesign
 * (docs/design/planner-hub/ANALYSIS-MEASURE.md) and, since package R1 „Der Tag als Blatt“
 * (HANDOFF.md §9 of the round, removed, in the git history), its targets as assertions. Two kinds of numbers,
 * both written to `test-results/usecase-planner-hub.md` (facts as JSON in `test-results/usecase-planner-hub/`):
 *
 * 1. **Click paths** (the house pattern of `wochenende.spec.ts`): taps, typed characters, screens, dialogs and
 *    detours (an action that did not do what the person meant, or a control the person looks for and that is not
 *    there) with the same seconds model (tap 1 s, character 0,25 s keyboard / 0,4 s phone, screen 2 s, dialog 3 s,
 *    detour 5 s). `MAX` held what `develop` 6ef3a2cb measured on 2026-11-15; R1 lowered it to what it measures
 *    (the baseline stands in the comment of each line); the next packages lower it, nobody raises it.
 * 2. **Design measures** of the first screen at 1920 × 1080 and 412 × 915, light and dark. The R1 targets are
 *    asserted on the screen the page opens on (`TARGET`); everything else is recorded with loose sanity checks.
 *
 * The scene is the maintainer's Sunday (CONCEPT-DESIGN: „Monday nine things, 37 min free of 3 h 12; six invoices
 * past their deadline“): 2026-11-15, an empty install with ToDos, Rechnungen and Planer on, nine ToDos (35 + 30 +
 * 30 and six of 10 min) and six open invoices that were due on the Sunday, Tuesday and Thursday before. The
 * nine ToDos lie on Monday (stored placement rows: since the planner rethink, package 1, nothing is spread unasked –
 * before it the engine put them there by itself); the planner's defaults (Sunday 0 min, weekday 4 h less 20 %
 * buffer) leave 37 min free there; the six invoices are „Frist vorbei“ since R2 – a group of their own, on no day
 * and in no day's sum.
 * (Before R2 the scene had three ToDos and the six invoices were Monday's other six rows; R2 took them off the day,
 * so six short ToDos fill their places: Monday is nine rows and 37 min free as before, and the measures compare.)
 * Since R2 also three invoices due later in the week, moved by the person to Tuesday, Thursday and Friday (stored
 * placement rows): „Nächste Fristen“ in the context column; Monday is untouched by them.
 * Since R1 the page opens on that Monday (the first day that holds things). Made-up data only; rows go straight
 * into IndexedDB, as in `wochenende.spec.ts`.
 *
 * How the design measures are taken (`measure`, in the page):
 * - **Content area** = the part of the first screen that belongs to the page: `main`'s box, below the module head
 *   (`module-frame`) and above the phone's bottom bar. Sidebar, top bar and head are not part of it.
 * - **Ink** = the area covered by visible text (the line boxes of every text node) and by controls and graphics
 *   (`input`, `select`, `textarea`, `svg`, `img`, progress bars). **Painted** = ink plus every element with a
 *   background of its own (cards, chips, fields, buttons). **Empty** = 1 − painted. All three are counted on a
 *   4-px grid, clipped to the content area, so overlapping boxes count once. `inkRight` is the same ink share for
 *   the right half of the area alone.
 * - **Used width** = from the leftmost to the rightmost ink in the content area, against the window width.
 * - **Font sizes** = `getComputedStyle(parent).fontSize` of every visible text node in `main` (head included).
 * - **Stimulus** = distinct text colours, distinct background colours and how many of all of them are chromatic
 *   (channel spread > 40), plus the number of controls and icons on the first screen.
 * - **Targets** = visible controls in the content area whose hit box (probed with `elementFromPoint`, so an
 *   enlarged pseudo-element counts) is narrower or lower than 44 px. A control the fold cuts is not counted (R1:
 *   its box is whole, the screen ends in it).
 * - **Thing rows** = the rows of the shown day plus the rows of „Frist vorbei“ where the group is open (the
 *   context column at 1920; folded to one row on the phone).
 * - **Overdue rows** = rows saying „Frist war …“: the day they sit on (`group` = „Frist vorbei“), their colour,
 *   its contrast on the row.
 *
 * Run (from `web/`; the app build is served on 4173):
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-{paths,sources,design}.spec.ts --trace off
 * With `PLANNER_HUB_SHOTS=1` every measured screen is saved as a JPEG to `.screens/planner-hub/` (gitignored).
 * The test „S“ needs the demo data of the Dev-Preview flavour (as in wochenende path E):
 *   npm run build:e2e-seed && npm run preview:e2e-seed   (port 4174)
 *   USECASE_SEED_URL=http://localhost:4174 … --project=desktop-chrome
 * Without the variable it is skipped.
 */

export const OUT = 'test-results/usecase-planner-hub';
export const TABLE = 'test-results/usecase-planner-hub.md';
export const SHOTS = '.screens/planner-hub';
export const SUNDAY = '2026-11-15';
export const MONDAY = '2026-11-16';
export const WEDNESDAY = '2026-11-18';
export const DESKTOP = { width: 1920, height: 1080 };
export const PHONE = { width: 412, height: 915 };

export type Metric = 'taps' | 'keys' | 'screens' | 'dialogs' | 'detours';
export type Row = { name: string; project: string } & Record<Metric, number> & {
    seconds: number;
    ms: number;
  };

/**
 * Upper bounds per path. Measured on `develop` 6ef3a2cb (2026-11-15) and lowered by R1 to what the sheet measures
 * (the page opens on the day with things: no tap on a day; the title opens the source: no ⋯ → „Öffnen“). The
 * trailing comment is the baseline before R1. The redesign packages lower these; never raise them – except the two
 * phone bounds R2 raised with the maintainer's word pending (C2, F on pixel-7: the folded „Frist vorbei“ row).
 */
export const MAX: Record<string, Record<Metric | 'seconds', number>> = {
  // before R1: 2 taps, 4 s
  // prettier-ignore
  'A Ding abhaken · desktop-chrome': { taps: 1, keys: 0, screens: 1, dialogs: 0, detours: 0, seconds: 3 },
  // R2: the invoices left Monday, the three first ToDos are „Zuerst“ – no fold to open (R1: 2 taps, 4 s)
  // prettier-ignore
  'A Ding abhaken · pixel-7': { taps: 1, keys: 0, screens: 1, dialogs: 0, detours: 0, seconds: 3 },
  // B since R2: ⋯ → „Verschieben …“ → „Mi“ – three taps, nothing typed, no detour (R1: 3 taps, 29 keys, 1 detour,
  // 20 s on the desktop; 4 taps and 26 s on the phone; before R1: 4 taps, 21 s).
  // prettier-ignore
  'B Ding auf einen anderen Tag · desktop-chrome': { taps: 3, keys: 0, screens: 1, dialogs: 1, detours: 0, seconds: 8 },
  // prettier-ignore
  'B Ding auf einen anderen Tag · pixel-7': { taps: 3, keys: 0, screens: 1, dialogs: 1, detours: 0, seconds: 8 },
  // before R1: 3 taps, 10 s
  // RAISED in 4a (+1 tap, +1 s): the title expands the row, „Ganz öffnen“ jumps (decisions/plan-hub-2.md).
  // prettier-ignore
  'C1 Quelle öffnen: ToDo · desktop-chrome': { taps: 2, keys: 0, screens: 2, dialogs: 1, detours: 0, seconds: 9 },
  // R2: the thing is one of „Zuerst“ since the invoices left the day – no fold to open (R1: 2 taps, 9 s; before
  // R1: 3 taps, 10 s)
  // RAISED in 4a (+1 tap, +1 s): the title expands the row, „Ganz öffnen“ jumps (decisions/plan-hub-2.md).
  // prettier-ignore
  'C1 Quelle öffnen: ToDo · pixel-7': { taps: 2, keys: 0, screens: 2, dialogs: 1, detours: 0, seconds: 9 },
  // before R1: 3 taps, 10 s
  // RAISED in 4a (+1 tap, +1 s): the title expands the row, „Ganz öffnen“ jumps (decisions/plan-hub-2.md).
  // prettier-ignore
  'C2 Quelle öffnen: Rechnung · desktop-chrome': { taps: 2, keys: 0, screens: 2, dialogs: 1, detours: 0, seconds: 9 },
  // before R1: 3 taps, 10 s. RAISED in R2 (1 tap, 8 s → 2 taps, 9 s; maintainer to confirm): a late invoice stands
  // in „Frist vorbei“, which is one folded row above the day on the phone (mockup a-412) – one tap to unfold it.
  // RAISED in 4a (+1 tap, +1 s): the title expands the row, „Ganz öffnen“ jumps (decisions/plan-hub-2.md).
  // prettier-ignore
  'C2 Quelle öffnen: Rechnung · pixel-7': { taps: 3, keys: 0, screens: 2, dialogs: 1, detours: 0, seconds: 10 },
  // K1b: the chip „Aus Mail“ under the title – one tap (R1: ⋯ → „Zur Mail“, 2 taps, 6 s; before R1: 3 taps, 7 s)
  // prettier-ignore
  'C3 Quelle öffnen: Mail · desktop-chrome': { taps: 1, keys: 0, screens: 2, dialogs: 0, detours: 0, seconds: 5 },
  // as before R1
  // prettier-ignore
  'D Rest verteilen · desktop-chrome': { taps: 2, keys: 0, screens: 1, dialogs: 1, detours: 0, seconds: 7 },
  // as before R1
  // prettier-ignore
  'D Rest verteilen · pixel-7': { taps: 2, keys: 0, screens: 1, dialogs: 1, detours: 0, seconds: 7 },
  // as before R1
  // prettier-ignore
  'E Ding über das Planer-Feld · desktop-chrome': { taps: 0, keys: 14, screens: 1, dialogs: 0, detours: 0, seconds: 6 },
  // RAISED in QA 7 W2 (0 taps, 0 dialogs, 8 s → 1, 1, 12 s; the price D3 named, approved by the maintainer on
  // 2026-12-02): the phone has no field in the flow, the plus opens the sheet (decisions/plan-hub.md).
  // prettier-ignore
  'E Ding über das Planer-Feld · pixel-7': { taps: 1, keys: 14, screens: 1, dialogs: 1, detours: 0, seconds: 12 },
  // M-1: „Bezahlt …“ in the lead slot → the invoice's pay step → „Bezahlt“, which returns to the plan by itself
  // (K1b: 3 taps, 12 s – a back tap; R1: 4 taps, 1 detour, 18 s; before R1: 6 taps, 20 s)
  // prettier-ignore
  'F Überfällige Rechnung begleichen · desktop-chrome': { taps: 2, keys: 0, screens: 3, dialogs: 1, detours: 0, seconds: 11 },
  // M-1: as on the desktop plus the unfolding tap of „Frist vorbei“ (K1b: 4 taps, 13 s; R2: 5 taps, 1 detour, 19 s;
  // before R1: 6 taps, 20 s)
  // prettier-ignore
  'F Überfällige Rechnung begleichen · pixel-7': { taps: 3, keys: 0, screens: 3, dialogs: 1, detours: 0, seconds: 12 },
};

/**
 * Named prices of the planner day room (package 1a; docs/design/planner-day-room): a path may exceed its `MAX` by
 * these, never more. Bare `/planner` opens today's room (CONCEPT §1, the maintainer's answer of 2026-11-28) – the scene's
 * Sunday holds nothing, so a thing on Monday is one tap away („Nächster Tag“; R1 opened on the first day with things).
 * „Frist vorbei“ and „Rest verteilen“ of a day that is not overbooked are the overview's, one control away („Zur
 * Woche“, CONCEPT §1). Each tap costs a second in the seconds model.
 */
export const ROOM_PRICE: Record<string, { taps: number; seconds: number; why: string }> = {
  'A Ding abhaken · desktop-chrome': {
    taps: 1,
    seconds: 1,
    why: '„Nächster Tag“: Monday from Sunday’s room',
  },
  'A Ding abhaken · pixel-7': {
    taps: 1,
    seconds: 1,
    why: '„Nächster Tag“: Monday from Sunday’s room',
  },
  'B Ding auf einen anderen Tag · desktop-chrome': { taps: 1, seconds: 1, why: '„Nächster Tag“' },
  'B Ding auf einen anderen Tag · pixel-7': { taps: 1, seconds: 1, why: '„Nächster Tag“' },
  'C1 Quelle öffnen: ToDo · desktop-chrome': { taps: 1, seconds: 1, why: '„Nächster Tag“' },
  'C1 Quelle öffnen: ToDo · pixel-7': { taps: 1, seconds: 1, why: '„Nächster Tag“' },
  'C2 Quelle öffnen: Rechnung · desktop-chrome': {
    taps: 1,
    seconds: 1,
    why: '„Zur Woche“: „Frist vorbei“ is the overview’s',
  },
  'C2 Quelle öffnen: Rechnung · pixel-7': {
    taps: 1,
    seconds: 1,
    why: '„Zur Woche“: „Frist vorbei“ is the overview’s',
  },
  'C3 Quelle öffnen: Mail · desktop-chrome': { taps: 1, seconds: 1, why: '„Nächster Tag“' },
  'D Rest verteilen · desktop-chrome': {
    taps: 1,
    seconds: 1,
    why: '„Zur Woche“: the room shows „Rest verteilen“ only on an overbooked day',
  },
  'D Rest verteilen · pixel-7': {
    taps: 1,
    seconds: 1,
    why: '„Zur Woche“: the room shows „Rest verteilen“ only on an overbooked day',
  },
  'F Überfällige Rechnung begleichen · desktop-chrome': {
    taps: 1,
    seconds: 1,
    why: '„Zur Woche“: „Frist vorbei“ is the overview’s',
  },
  'F Überfällige Rechnung begleichen · pixel-7': {
    taps: 1,
    seconds: 1,
    why: '„Zur Woche“: „Frist vorbei“ is the overview’s',
  },
};

/** The targets of R1 (HANDOFF §9) on the screen the page opens on, per window. */
export const TARGET = {
  /**
   * 1920: at most a quarter is unpainted (71 % of the content area before) – of the whole content area while a
   * context column stands beside the main one (R2: „Frist vorbei“ and „Nächste Fristen“ fill it), of the main column
   * alone while nothing does (`coverage.emptyColumns`, the R1 interim). Both figures are recorded.
   */
  emptyShare: 0.25,
  /** 1920: thing rows in full on the first screen (0 before) … */
  rowsOnScreen: 8,
  /** … and thing rows that at least begin on it (3 „Zuerst“ + 6 „Danach“). */
  rowsBegun: 9,
  /** 1920: the field's top edge, in the week and in the room (567 before). */
  fieldY: 260,
  /** Controls with a hit box under 44 px: 412 (12 of 20 before), since M-5 also 1920 (1 of 62 before). */
  smallTargets: 0,
  /** Both: distinct font sizes in `main` (HANDOFF §10 Q4: 8 with the unchanged shared parts). */
  fontSizes: 8,
};

export class Meter {
  taps = 0;
  keys = 0;
  screens = 0;
  dialogs = 0;
  detours = 0;
  private readonly started = Date.now();
  constructor(
    private page: Page,
    private mobile: boolean,
  ) {}
  async tap(target: Locator) {
    this.taps += 1;
    if (this.mobile) await target.tap();
    else await target.click();
  }
  /** Typing counts every character; `fill` keeps the test fast, the person types them. */
  async type(target: Locator, text: string) {
    this.keys += text.length;
    await target.fill(text);
  }
  async enter(target: Locator) {
    this.keys += 1;
    await target.press('Enter');
  }
  /** A new screen reached through a tap (counted as tap + screen). */
  async nav(target: Locator, h1: RegExp) {
    await this.tap(target);
    this.screens += 1;
    await expect(this.page.locator('main h1')).toContainText(h1);
  }
  /** A screen opened without a visible way (address or first load). */
  async go(url: string) {
    this.screens += 1;
    await ready(this.page, url);
  }
  /** The browser's or the phone's Back: one tap, one screen. */
  async back(h1: RegExp) {
    this.taps += 1;
    this.screens += 1;
    await backSettled(this.page);
    await this.page.goBack();
    await expect(this.page.locator('main h1')).toContainText(h1);
  }
  /** A screen the app returns to by itself after a tap (no tap of its own, one screen). */
  async arrive(h1: RegExp) {
    this.screens += 1;
    await expect(this.page.locator('main h1')).toContainText(h1);
  }
  /** Putting an open menu away without picking from it: one tap (beside it, or Escape). */
  async closeMenu() {
    this.taps += 1;
    await this.page.keyboard.press('Escape');
    await expect(this.page.getByRole('menuitem')).toHaveCount(0);
  }
  dialog() {
    this.dialogs += 1;
  }
  detour() {
    this.detours += 1;
  }
  row(name: string, project: string): Row {
    const perKey = this.mobile ? 0.4 : 0.25;
    const seconds =
      this.taps * 1 + this.keys * perKey + this.screens * 2 + this.dialogs * 3 + this.detours * 5;
    return {
      name,
      project,
      taps: this.taps,
      keys: this.keys,
      screens: this.screens,
      dialogs: this.dialogs,
      detours: this.detours,
      seconds: Math.round(seconds),
      ms: Date.now() - this.started,
    };
  }
}

export type Measure = Awaited<ReturnType<typeof measure>>;
export type DesignRow = { screen: string; project: string; scheme: string; m: Measure };

export const pct = (share: number) => `${Math.round(share * 100)} %`;
export const px = (n: number | null) => (n === null ? '–' : `${Math.round(n)}`);

export function readRows<T>(prefix: string): T[] {
  return readdirSync(OUT)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(`${OUT}/${f}`, 'utf8')) as T);
}

export function writeTable() {
  const paths = readRows<Row>('path-');
  const designs = readRows<DesignRow>('design-');
  const out = [
    '## Click paths',
    '',
    '| Path | Project | Taps | Keys | Screens | Dialogs | Detours | ≈ s (person) | ms (machine) |',
    '|---|---|---|---|---|---|---|---|---|',
    ...paths.map(
      (r) =>
        `| ${r.name} | ${r.project} | ${r.taps} | ${r.keys} | ${r.screens} | ${r.dialogs} | ${r.detours} | ${r.seconds} | ${r.ms} |`,
    ),
    '',
    '## Design measures (first screen)',
    '',
    '| Screen | Project | Scheme | Window | Ink | Painted | Empty | Ink right half | Used width | Empty below (px) | First thing y | Things on screen / all | Thing row h | Field y · w × h | Font sizes | Title / meta / head px | Text / bg colours (chromatic) | Controls · icons | Targets < 44 px | Overdue rows: day · colour · contrast |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...designs.map(({ screen, project, scheme, m }) =>
      [
        `| ${screen}`,
        project,
        scheme,
        `${m.window.w} × ${m.window.h}`,
        pct(m.coverage.ink),
        pct(m.coverage.painted),
        pct(m.coverage.empty),
        pct(m.coverage.inkRight),
        `${px(m.width.used)} (${pct(m.width.used / m.window.w)})`,
        px(m.coverage.emptyBelow),
        px(m.rows.firstY),
        `${m.rows.onScreen} / ${m.rows.all}`,
        px(m.rows.height),
        m.field ? `${px(m.field.y)} · ${px(m.field.w)} × ${px(m.field.h)}` : '–',
        `${m.fonts.sizes.length}: ${m.fonts.sizes.map((s) => s.px).join(', ')}`,
        `${px(m.fonts.rowTitle)} / ${px(m.fonts.rowMeta)} / ${px(m.fonts.head)}`,
        `${m.stimulus.textColours} / ${m.stimulus.bgColours} (${m.stimulus.chromatic})`,
        `${m.stimulus.controls} · ${m.stimulus.icons}`,
        `${m.targets.small.length} of ${m.targets.all}`,
        m.overdue.rows
          ? `${m.overdue.rows} on ${m.overdue.days.join(', ')} · ${m.overdue.colour} · ${m.overdue.contrast}:1 |`
          : '– |',
      ].join(' | '),
    ),
  ].join('\n');
  // Temp file + rename: workers run in parallel and a half-written file must never be read.
  const tmp = `${OUT}/table.${process.pid}.tmp`;
  writeFileSync(tmp, `${out}\n`);
  renameSync(tmp, TABLE);
}

export function save(file: string, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 1));
  renameSync(`${file}.tmp`, file);
}

export function facts(info: TestInfo, key: string, data: unknown) {
  save(`${OUT}/${key}-${info.project.name}-facts.json`, data);
  info.annotations.push({ type: 'facts', description: `${key}: ${JSON.stringify(data)}` });
}

export async function record(info: TestInfo, meter: Meter, name: string) {
  const project = info.project.name;
  const row = meter.row(name, project);
  save(`${OUT}/path-${name.split(' ')[0]}-${project}.json`, row);
  writeTable();
  await info.attach('usecase-planner-hub', { path: TABLE });
  info.annotations.push({
    type: 'usecase',
    description: `${name}: ${row.taps} taps · ${row.keys} keys · ${row.screens} screens · ${row.dialogs} dialogs · ${row.detours} detours · ≈ ${row.seconds} s`,
  });
  const max = MAX[`${name} · ${project}`];
  expect(max, `no baseline for „${name}“ on ${project}`).toBeTruthy();
  const price = ROOM_PRICE[`${name} · ${project}`];
  for (const k of ['taps', 'keys', 'screens', 'dialogs', 'detours', 'seconds'] as const) {
    const bound = max![k] + (k === 'taps' || k === 'seconds' ? (price?.[k] ?? 0) : 0);
    expect(row[k], `${name}: ${k} (bound ${bound})`).toBeLessThanOrEqual(bound);
  }
}

export const meta = (id: string) => ({
  id,
  createdAt: 1,
  updatedAt: 1,
  deviceId: 'e2e',
  deletedAt: null,
  _f: {},
});

export const TODOS = [
  { title: 'Steuerunterlagen sortieren', estimateMin: 35 },
  { title: 'Wohnung saugen', estimateMin: 30 },
  { title: 'Angebot Fahrradladen prüfen', estimateMin: 30 },
  // R2: six short things more, so Monday holds nine things beside the six late invoices (the concept's scene).
  { title: 'Antwort an Hausverwaltung Muster', estimateMin: 10 },
  { title: 'Paket zur Post bringen', estimateMin: 10 },
  { title: 'Arzttermin bestätigen', estimateMin: 10 },
  { title: 'Blumen gießen', estimateMin: 10 },
  { title: 'Fahrkarte buchen', estimateMin: 10 },
  { title: 'Leergut wegbringen', estimateMin: 10 },
];
/** Six open invoices: two each were due on the Sunday, the Tuesday and the Thursday before. */
export const INVOICES = [
  { payee: 'Stadtwerke Musterstadt', dueDate: '2026-11-08' },
  { payee: 'Zahnarzt Dr. Beispiel', dueDate: '2026-11-08' },
  { payee: 'Musterversicherung', dueDate: '2026-11-10' },
  { payee: 'Kfz-Werkstatt Muster', dueDate: '2026-11-10' },
  { payee: 'Telefon Beispielnetz', dueDate: '2026-11-12' },
  { payee: 'Schornsteinfeger Muster', dueDate: '2026-11-12' },
];

/**
 * R2 („Nächste Fristen“): three open invoices due later this week, each laid by the person on a day with
 * „Verschieben …“ (its stored placement row) – the context column's second card names them; Monday stays as it is.
 */
export const UPCOMING = [
  { payee: 'Hausverwaltung Muster', dueDate: '2026-11-18', laidOn: '2026-11-17' },
  { payee: 'Musikschule Beispiel', dueDate: '2026-11-19', laidOn: '2026-11-19' },
  { payee: 'Stadtbibliothek Muster', dueDate: '2026-11-20', laidOn: '2026-11-20' },
];

/**
 * An empty install with the planner and its sources switched on (what the switches in the library write).
 * `week`: the nine ToDos, laid on Monday as the person would (`planner_assignment`), and the invoices of the scene;
 * `empty`: nothing. `mail` also switches the mail
 * module on and hangs a mail link on the third ToDo (what „In den Plan“ in the mail list writes).
 */
export async function prepare(page: Page, scene: 'week' | 'empty', opts: { mail?: boolean } = {}) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    ({ scene, mail, todos, invoices, upcoming, monday, base }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            [
              '_modules',
              'todos_list',
              'todos_task',
              'invoices_invoice',
              'planner_assignment',
              '_settings',
              ...(mail ? ['mail_thread'] : []),
            ],
            'readwrite',
          );
          // The scene measures the overview's own layout (M); the pass's offer (planner day room 3) – it would stand
          // for the week's passed days – is measured in `wiedereinstieg`. Switched off here, as a person can.
          tx.objectStore('_settings').put({ ...base, id: 'module.planner', passOffer: false });
          // K1b: the thread is in this device's mail cache (as after „In den Plan“ from the mail list), so the
          // link is alive and its chip leads into the app. A made-up demo row, no account.
          if (mail)
            tx.objectStore('mail_thread').put({
              ...base,
              id: 'demo|demo-thread',
              accountKey: 'demo',
              threadId: 'demo-thread',
              sortKey: 1,
              unread: false,
              inbox: true,
              demo: {
                from: { name: 'Fahrradladen Beispiel', email: 'shop@example.org' },
                subject: 'Angebot',
                snippet: 'Unser Angebot',
                messageCount: 1,
                hasAttachment: false,
                labelIds: ['INBOX'],
              },
            });
          const modules = ['todos', 'planner', ...(scene === 'week' ? ['invoices'] : [])];
          for (const id of [...modules, ...(mail ? ['mail'] : [])])
            tx.objectStore('_modules').put({ ...base, id, enabled: true, dataPolicy: null });
          if (scene === 'week') {
            tx.objectStore('todos_list').put({ ...base, id: 'inbox', name: 'Eingang', order: 0 });
            /** A thing laid on a day: the row „Verschieben …“ writes (`<itemKey>#0`, whole, not „fest“). */
            const lay = (itemKey: string, date: string, minutes: number, order: number) =>
              tx.objectStore('planner_assignment').put({
                ...base,
                id: `${itemKey}#0`,
                itemKey,
                k: 0,
                of: 1,
                date,
                minutes,
                order,
                reason: 'new',
              });
            todos.forEach((t, i) => {
              tx.objectStore('todos_task').put({
                ...base,
                id: `p${i}`,
                listId: 'inbox',
                done: false,
                priority: 0,
                order: i,
                ...t,
                ...(mail && i === 2
                  ? { links: [{ kind: 'mail', id: 'demo-thread', label: 'Angebot' }] }
                  : {}),
              });
              lay(`todos:p${i}`, monday, t.estimateMin, i);
            });
            invoices.forEach((inv, i) =>
              tx.objectStore('invoices_invoice').put({
                ...base,
                id: `inv${i}`,
                amountMinor: 4200 + i * 1375,
                status: 'open',
                ...inv,
              }),
            );
            upcoming.forEach(({ laidOn, ...inv }, i) => {
              const id = `inv${invoices.length + i}`;
              tx.objectStore('invoices_invoice').put({
                ...base,
                id,
                amountMinor: 3100 + i * 900,
                status: 'open',
                ...inv,
              });
              // An invoice counts ten minutes in the plan (the source's default).
              lay(`invoices:${id}`, laidOn, 10, 0);
            });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    {
      scene,
      mail: opts.mail === true,
      todos: TODOS,
      invoices: INVOICES,
      upcoming: UPCOMING,
      monday: MONDAY,
      base: meta('x'),
    },
  );
}

/** Rows of one store (not deleted). */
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
            return resolve([]); // the store does not exist (yet): nothing there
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

/** The number of rows a locator finds once the planner run has settled (two reads 400 ms apart agree). */
export async function settledCount(loc: Locator): Promise<number> {
  let last = -1;
  await expect
    .poll(
      async () => {
        const now = await loc.count();
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [400], timeout: 15_000 },
    )
    .toBe(true);
  return last;
}

export const day = (page: Page, date: string) => page.locator(`[data-testid="day-${date}"]`);
export const things = (page: Page, date: string) => day(page, date).locator('li');

/**
 * „Frist vorbei“ (R2): the card of the context column on the desktop; on the phone one row above the day that
 * unfolds the group – that tap is the person's (counted with `m`).
 */
export async function lateGroup(page: Page, m?: Meter) {
  const fold = page.getByTestId('planner-late-row');
  if ((await fold.count()) && (await fold.getAttribute('aria-expanded')) !== 'true') {
    if (m) await m.tap(fold);
    else await fold.click();
  }
  const group = page.getByTestId('planner-late');
  await expect(group.locator('li')).not.toHaveCount(0);
  return group;
}

/** The overview of the scene's week with Monday below the band (as R1's landing, reached by „Zur Woche“ + a tile). */
export const WEEK_MONDAY = `/planner?week=${SUNDAY}&at=${MONDAY}`;

/** Sunday's room (the planner as it opens, package 1a) → „Nächster Tag“ → Monday's room. */
export async function toMonday(page: Page, m?: Meter) {
  const next = page.getByRole('button', { name: 'Nächster Tag', exact: true });
  if (m) await m.tap(next);
  else await next.click();
  await expect(page).toHaveURL(new RegExp(`[?&]day=${MONDAY}`));
  await expect(things(page, MONDAY)).not.toHaveCount(0);
}

/** A room → „Zur Woche“ → the overview of its week. */
export async function toWeek(page: Page, m?: Meter) {
  const control = page.getByTestId('to-week');
  if (m) await m.tap(control);
  else await control.click();
  await expect(page).toHaveURL(/[?&]week=/);
  await expect(page.getByRole('group', { name: 'Woche' })).toBeVisible();
}

/** The control that shows another day: its tile in the week band (at every width). */
export function dayPick(page: Page, date: string) {
  return page.getByRole('group', { name: 'Woche' }).getByTestId(`week-${date}`);
}

/** What the page says: the head, the week (the tiles' names) and the titles on the shown day. */
export async function boardOf(page: Page) {
  return page.evaluate(() => {
    const text = (e: Element | null) =>
      (e as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').trim();
    const shown = document.querySelector('main [data-testid^="day-"]');
    return {
      head: text(document.querySelector('[data-testid="planner-head"]')),
      headDetail: text(
        document.querySelector('[data-testid="planner-head"]')?.nextElementSibling ?? null,
      ),
      shownDay: shown?.getAttribute('data-testid'),
      shown: Array.from(shown?.querySelectorAll('li') ?? []).map((li) => text(li)),
      week: Array.from(document.querySelectorAll('main [aria-label="Woche"] button .sr-only')).map(
        (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
    };
  });
}

/** The first screen of the planner in numbers; the method is described in the file's head comment. */
export async function measure(page: Page) {
  return page.evaluate(() => {
    const CELL = 4;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const main = document.querySelector('main')!;
    const mainBox = main.getBoundingClientRect();
    const frame = document.querySelector('[data-testid="module-frame"]');
    const frameBox = frame?.getBoundingClientRect();
    // The phone's bottom bar: a navigation across the window's lower edge.
    const bottomBar = Array.from(document.querySelectorAll('nav'))
      .map((n) => n.getBoundingClientRect())
      .find((r) => r.width > vw * 0.9 && r.top > vh / 2 && r.height > 0);
    const area = {
      left: Math.max(0, mainBox.left),
      right: Math.min(vw, mainBox.right),
      top: Math.max(0, frameBox?.bottom ?? mainBox.top),
      bottom: Math.min(vh, bottomBar?.top ?? vh),
    };
    const cols = Math.max(1, Math.ceil((area.right - area.left) / CELL));
    const lines = Math.max(1, Math.ceil((area.bottom - area.top) / CELL));
    const grid = () => new Uint8Array(cols * lines);
    const ink = grid();
    const painted = grid();
    const mark = (
      g: Uint8Array,
      r: { left: number; right: number; top: number; bottom: number },
    ) => {
      const x0 = Math.max(0, Math.floor((r.left - area.left) / CELL));
      const x1 = Math.min(cols, Math.ceil((r.right - area.left) / CELL));
      const y0 = Math.max(0, Math.floor((r.top - area.top) / CELL));
      const y1 = Math.min(lines, Math.ceil((r.bottom - area.top) / CELL));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * cols + x] = 1;
    };
    const share = (g: Uint8Array, fromCol = 0, toCol = cols) => {
      let n = 0;
      for (let y = 0; y < lines; y++) for (let x = fromCol; x < toCol; x++) n += g[y * cols + x]!;
      return n / ((toCol - fromCol) * lines);
    };
    const visible = (el: Element) => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return (
        el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
        r.width > 1 &&
        r.height > 1 &&
        s.clipPath === 'none' &&
        !el.closest('.sr-only')
      );
    };
    const rgb = (value: string): [number, number, number, number] | undefined => {
      const m = /rgba?\(([^)]+)\)/.exec(value);
      if (m) {
        const p = m[1]!.split(/[\s,/]+/).map(Number);
        return [p[0]!, p[1]!, p[2]!, p[3] ?? 1];
      }
      const c = /color\(srgb ([^)]+)\)/.exec(value);
      if (c) {
        const p = c[1]!.split(/[\s/]+/).map(Number);
        return [p[0]! * 255, p[1]! * 255, p[2]! * 255, p[3] ?? 1];
      }
      return undefined;
    };
    const hex = (c: [number, number, number, number]) =>
      `#${c
        .slice(0, 3)
        .map((v) => Math.round(v).toString(16).padStart(2, '0'))
        .join('')}`;
    /** The colour behind an element: the nearest opaque backgrounds, blended from the page up. */
    const backdrop = (el: Element): [number, number, number, number] => {
      const stack: [number, number, number, number][] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor);
        if (c && c[3] > 0) {
          stack.push(c);
          if (c[3] >= 1) break;
        }
      }
      let out: [number, number, number, number] = [255, 255, 255, 1];
      for (const c of stack.reverse())
        out = [
          c[0] * c[3] + out[0] * (1 - c[3]),
          c[1] * c[3] + out[1] * (1 - c[3]),
          c[2] * c[3] + out[2] * (1 - c[3]),
          1,
        ];
      return out;
    };
    const luminance = (c: [number, number, number, number]) => {
      const f = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const contrast = (el: Element) => {
      const fg = rgb(getComputedStyle(el).color);
      if (!fg) return 0;
      const a = luminance(fg);
      const b = luminance(backdrop(el));
      return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10;
    };
    const inArea = (r: DOMRect) =>
      r.right > area.left && r.left < area.right && r.bottom > area.top && r.top < area.bottom;

    // Text: every visible text node of `main`, with the line boxes it paints.
    const sizes = new Map<number, number>();
    const textColours = new Set<string>();
    const bgColours = new Set<string>();
    let inkLeft = Infinity;
    let inkRight = -Infinity;
    let inkBottom = area.top;
    const inkRect = (r: DOMRect) => {
      if (!inArea(r)) return;
      mark(ink, r);
      mark(painted, r);
      inkLeft = Math.min(inkLeft, Math.max(r.left, area.left));
      inkRight = Math.max(inkRight, Math.min(r.right, area.right));
      inkBottom = Math.max(inkBottom, Math.min(r.bottom, area.bottom));
    };
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || !n.textContent?.trim() || !visible(parent)) continue;
      range.selectNodeContents(n);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      if (!rects.some((r) => r.bottom > 0 && r.top < vh)) continue;
      const style = getComputedStyle(parent);
      const size = Math.round(parseFloat(style.fontSize) * 10) / 10;
      sizes.set(size, (sizes.get(size) ?? 0) + 1);
      const colour = rgb(style.color);
      if (colour) textColours.add(hex(colour));
      rects.forEach(inkRect);
    }
    // Controls and graphics count as ink; anything with a background of its own as painted.
    let icons = 0;
    for (const el of Array.from(main.querySelectorAll('*'))) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (!(r.bottom > 0 && r.top < vh)) continue;
      const bg = rgb(getComputedStyle(el).backgroundColor);
      if (el.matches('input, select, textarea, svg, img, [role="progressbar"]')) {
        inkRect(r);
        if (el.matches('svg, img')) icons += 1;
      }
      if (bg && bg[3] > 0.05) {
        bgColours.add(hex(backdrop(el)));
        if (!frame?.contains(el) && inArea(r)) mark(painted, r);
      }
    }
    const chromatic = [...textColours, ...bgColours].filter((h) => {
      const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      return Math.max(...v) - Math.min(...v) > 40;
    }).length;

    // Controls and their hit boxes.
    const hitBox = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const hits = (x: number, y: number) => {
        const at = document.elementFromPoint(x, y);
        return !!at && (at === el || el.contains(at));
      };
      if (!hits(cx, cy)) return { w: Math.round(r.width), h: Math.round(r.height) };
      const reach = (dx: number, dy: number) => {
        let d = 0;
        while (d < 60 && hits(cx + dx * (d + 1), cy + dy * (d + 1))) d += 1;
        return d;
      };
      return { w: reach(-1, 0) + reach(1, 0) + 1, h: reach(0, -1) + reach(0, 1) + 1 };
    };
    const controls = Array.from(
      main.querySelectorAll('button, a[href], input, select, textarea, [role="button"], summary'),
    ).filter((el) => visible(el) && inArea(el.getBoundingClientRect()));
    // The control's name as a screen reader hears it, roughly: aria-labelledby, aria-label, a `<label>`, its text,
    // its title. A placeholder is no name (M-5: the field was listed nameless because its `<label>` was not read).
    const name = (el: Element) =>
      (
        (el.getAttribute('aria-labelledby') ?? '')
          .split(/\s+/)
          .map((id) => (id ? (document.getElementById(id)?.textContent ?? '') : ''))
          .join(' ')
          .trim() ||
        el.getAttribute('aria-label') ||
        Array.from((el as HTMLInputElement).labels ?? [])
          .map((l) => l.textContent ?? '')
          .join(' ')
          .trim() ||
        (el as HTMLElement).innerText ||
        el.getAttribute('title') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
    const targets = controls
      .filter((el) => !frame?.contains(el))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          name: name(el),
          tag: el.tagName.toLowerCase(),
          ...hitBox(el),
          // Cut by the fold (or by the head): its hit box is whole, only not all of it is on this screen.
          cut: r.bottom > area.bottom || r.top < area.top,
        };
      });

    // The things: rows of the shown day and of „Frist vorbei“ (R2; the group's rows exist while it is open).
    const thingRows = Array.from(
      main.querySelectorAll('[data-testid^="day-"] li, [data-testid="planner-late"] li'),
    );
    const boxes = thingRows.map((li) => li.getBoundingClientRect());
    const first = thingRows[0];
    const fontOf = (el: Element | null | undefined) =>
      el ? Math.round(parseFloat(getComputedStyle(el).fontSize) * 10) / 10 : null;
    const title = first?.querySelector('[data-row] > span');
    const metaLine = first?.querySelector('[data-row] > span + span');
    const head = document.querySelector('[data-testid="planner-head"]');
    const headBox = head?.getBoundingClientRect();
    // A tile of the week band; its visible form (wide or compact) carries the day and the state line.
    const weekRow = main.querySelector('[aria-label="Woche"] button');
    const tileForm = Array.from(
      weekRow?.querySelectorAll(':scope > span[aria-hidden="true"]') ?? [],
    ).find((el) => visible(el) && el.querySelector('span'));
    const chip = weekRow;

    // The capture field.
    const form = main.querySelector('form');
    const input = form?.querySelector('input');
    const inputBox = input?.getBoundingClientRect();
    const formBox = form?.getBoundingClientRect();
    const weekBox = main.querySelector('[aria-label="Woche"]')?.getBoundingClientRect();

    // Where the page's columns end: the area's right edge with a context column, else the main column's.
    const column = form?.parentElement?.parentElement;
    const columnsEnd =
      main.querySelector('aside') || !column
        ? cols
        : Math.max(
            1,
            Math.min(cols, Math.ceil((column.getBoundingClientRect().right - area.left) / CELL)),
          );

    // Overdue rows.
    const late = thingRows.filter((li) => /Frist war/.test((li as HTMLElement).innerText));
    const lateWord = late[0]
      ? Array.from(late[0].querySelectorAll('span')).find(
          (s) => /Frist war/.test(s.textContent ?? '') && s.children.length === 0,
        )
      : undefined;
    const lateColour = lateWord ? rgb(getComputedStyle(lateWord).color) : undefined;

    return {
      window: { w: vw, h: vh },
      area: {
        x: Math.round(area.left),
        y: Math.round(area.top),
        w: Math.round(area.right - area.left),
        h: Math.round(area.bottom - area.top),
      },
      coverage: {
        ink: share(ink),
        painted: share(painted),
        empty: 1 - share(painted),
        /**
         * The same for the page's columns that hold something: with a context column beside the main one that is
         * the whole area; without one (no appointment, nothing waits) the main column alone, which keeps the width
         * it has beside the context column (R1 review: rows do not stretch over the page).
         */
        emptyColumns: 1 - share(painted, 0, columnsEnd),
        /** A context column stands beside the main one. */
        context: !!main.querySelector('aside'),
        inkRight: share(ink, Math.floor(cols / 2)),
        paintedRight: share(painted, Math.floor(cols / 2)),
        /** Height of the band under the last ink, down to the end of the content area. */
        emptyBelow: Math.round(area.bottom - inkBottom),
      },
      width: {
        used: inkRight > inkLeft ? Math.round(inkRight - inkLeft) : 0,
        main: Math.round(mainBox.width),
        left: Math.round(inkLeft),
        right: Math.round(inkRight),
      },
      head: {
        text: (head as HTMLElement | null)?.innerText ?? null,
        x: headBox ? Math.round(headBox.left) : null,
        y: headBox ? Math.round(headBox.top) : null,
        w: headBox ? Math.round(headBox.width) : null,
        weight: head ? getComputedStyle(head).fontWeight : null,
        frameHeight: frameBox ? Math.round(frameBox.height) : null,
      },
      rows: {
        all: thingRows.length,
        onScreen: boxes.filter((r) => r.top >= area.top && r.bottom <= area.bottom).length,
        /** Rows whose top edge lies on the first screen (the last one may be cut by the fold). */
        begun: boxes.filter((r) => r.height > 0 && r.top >= area.top && r.top < area.bottom).length,
        firstY: boxes[0] ? Math.round(boxes[0].top) : null,
        height: boxes[0] ? Math.round(boxes[0].height) : null,
        weekRowHeight: weekRow ? Math.round(weekRow.getBoundingClientRect().height) : null,
        chip: chip
          ? {
              w: Math.round(chip.getBoundingClientRect().width),
              h: Math.round(chip.getBoundingClientRect().height),
            }
          : null,
        withTick: thingRows.filter((li) => li.querySelector('input[type="checkbox"]')).length,
        titleContrast: title ? contrast(title) : null,
        metaContrast: metaLine ? contrast(metaLine.querySelector('span span') ?? metaLine) : null,
      },
      field: inputBox
        ? {
            x: Math.round(inputBox.left),
            y: Math.round(inputBox.top),
            w: Math.round(inputBox.width),
            h: Math.round(inputBox.height),
            formY: formBox ? Math.round(formBox.top) : null,
            onScreen: inputBox.bottom <= area.bottom,
            /** Begun on the first screen, ended under the bottom bar or the fold (M-3). */
            cut: inputBox.top < area.bottom && inputBox.bottom > area.bottom,
            underWeek: weekBox ? inputBox.top >= weekBox.bottom : null,
            underThings: boxes.length ? inputBox.top >= boxes[boxes.length - 1]!.bottom : null,
            font: fontOf(input),
            labelFont: fontOf(form?.querySelector('label')),
          }
        : null,
      fonts: {
        sizes: [...sizes.entries()].sort((a, b) => a[0] - b[0]).map(([px, n]) => ({ px, n })),
        rowTitle: fontOf(title),
        rowMeta: fontOf(metaLine?.querySelector('span span') ?? metaLine),
        head: fontOf(head),
        headDetail: fontOf(head?.nextElementSibling),
        h1: fontOf(main.querySelector('h1')),
        weekTitle: fontOf(tileForm?.querySelector('span span') ?? tileForm?.querySelector('span')),
        weekMeta: fontOf(tileForm?.querySelector(':scope > span:last-child')),
        chip: fontOf(chip),
      },
      stimulus: {
        textColours: textColours.size,
        bgColours: bgColours.size,
        chromatic,
        colours: { text: [...textColours].sort(), bg: [...bgColours].sort() },
        controls: controls.length,
        icons,
      },
      targets: {
        all: targets.length,
        small: targets.filter((t) => !t.cut && (t.w < 44 || t.h < 44)),
        /** Controls in the content area without a name (M-5). */
        unnamed: targets.filter((t) => !t.name).map((t) => t.tag),
      },
      overdue: {
        rows: late.length,
        days: [
          ...new Set(
            late.map((li) =>
              li.closest('[data-testid="planner-late"]')
                ? 'group'
                : (li.closest('[data-testid^="day-"]')?.getAttribute('data-testid') ?? '').slice(4),
            ),
          ),
        ],
        firstY: late[0] ? Math.round(late[0].getBoundingClientRect().top) : null,
        colour: lateColour ? hex(lateColour) : null,
        contrast: lateWord ? contrast(lateWord) : null,
        /** A group of its own („Frist vorbei“) anywhere on the page. */
        ownGroup: /Frist vorbei/.test(main.innerText),
      },
    };
  });
}

/** Measures the open page under `scheme`, stores the row and (with `PLANNER_HUB_SHOTS`) a picture. */
export async function design(page: Page, info: TestInfo, screen: string, scheme: 'dark' | 'light') {
  await page.emulateMedia({ colorScheme: scheme });
  // The board is there (a page without things has no head figure: the day's card is what always comes with it – the
  // overview's band, or the room's day alone).
  await expect(page.locator('main [role="group"][data-testid^="day-"]').first()).toBeVisible();
  await page.mouse.move(0, 0); // no hover state in the numbers
  const m = await measure(page);
  const project = info.project.name;
  const slug = `${screen.split(' ')[0]}-${project}-${scheme}`;
  save(`${OUT}/design-${slug}.json`, { screen, project, scheme, m } satisfies DesignRow);
  writeTable();
  if (process.env.PLANNER_HUB_SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({
      path: `${SHOTS}/${slug}.jpg`,
      type: 'jpeg',
      quality: 75,
      scale: 'css',
    });
  }
  // Loose sanity only: the page is there and the numbers are numbers.
  expect(m.coverage.painted).toBeGreaterThan(0.01);
  expect(m.coverage.painted).toBeLessThanOrEqual(1);
  expect(m.fonts.sizes.length).toBeGreaterThan(1);
  expect(m.fonts.sizes.length).toBeLessThan(25);
  expect(m.width.used).toBeGreaterThan(100);
  return m;
}
