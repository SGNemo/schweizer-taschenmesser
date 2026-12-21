import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { dismissNotices, ready, settled, showPreview } from '../helpers';
import { suggestWeek } from '../suggestWeek';

/**
 * Use case „Wochenende retten“ (docs/design/usecases/wochenende/ANALYSIS.md): Saturday morning, first use of the
 * app; the person wants to lay out Saturday, Sunday and the next days – about a dozen things at once, a break for
 * gaming, work time to log, mails with invoices, the rest moved on in the evening, a Sunday deadline and a
 * Monday-morning thing, and a bedtime the plan respects. Each path counts taps, typed characters, screens,
 * dialogs and detours (an action that did not do what the person meant) and estimates the seconds a person needs
 * (same model as kopf-leer: tap 1 s, character 0,25 s keyboard / 0,4 s phone, screen 2 s, dialog 3 s, detour 5 s).
 * `MAX` holds the measured state after the packages of PACKAGES.md (ANALYSIS §5): no path may get longer. The
 * table lands in `test-results/usecase-wochenende.md`.
 *
 * Starting point is an empty install (no seed, no test data): path A goes through the welcome card and the setup
 * questions; the other paths switch on only the modules the path needs (todos, planner; timetrack in D) the way
 * the library would, so each path is measured on its own. Facts the docs quote (where the dump lines landed,
 * what the planner holds on Saturday and Sunday) go to `test-results/usecase-wochenende/*-facts.json`.
 *
 * The mail path needs the demo mails of the seed, which only the Dev-Preview flavour has (as in kopf-leer):
 *   npm run build:e2e-seed && npm run preview:e2e-seed   (port 4174)
 *   USECASE_SEED_URL=http://localhost:4174 npx playwright test e2e/usecases/wochenende.spec.ts --project=desktop-chrome
 * Without the variable path E is skipped. Connecting Gmail itself needs an own Google OAuth client and a browser
 * login; it cannot run here and is counted by hand in ANALYSIS §2.
 */

const OUT = 'test-results/usecase-wochenende';
const SATURDAY = '2026-11-14';
const SUNDAY = '2026-11-15';
const MONDAY = '2026-11-16';

type Metric = 'taps' | 'keys' | 'screens' | 'dialogs' | 'detours';
type Row = { name: string; project: string } & Record<Metric, number> & {
    seconds: number;
    ms: number;
  };

/**
 * The measured state after all packages (re-measured in package 8 on `develop` d79b9d4, 2026-11-15: three runs in
 * a row, light and dark, same figures). Never raise a value. Where a row differs from TARGET §4 („Revised“):
 * - A, F: equal to the revised rows (1 · 0 · 2 · 1 · 0 · 8 and 2 · 0 · 1 · 1 · 0 · 7); lowered here from the
 *   baseline, which packages 2 and 3 had left standing.
 * - B, G: 2 taps more than the target (the row pick „Termin“ → „Erinnerung“, package 5a, REVIEW-FABLE R6); the
 *   pick replaced one detour each compared with the state before 5a. B keeps the one detour of the bare
 *   „Zocken“; G: 35 s instead of 33.
 * - C: 7 taps (the revised row allows 11), but 18 keys and one screen the first target did not have: the break
 *   is the typed line „Pause 2 Std Zocken“ (package 4a) and the planner is opened; day parts (4b) are checked
 *   without being counted.
 * - D, E, H: as the target says.
 */
/**
 * Planner day room, package 1a: the planner opens in today's room; „Tage einteilen“ and the evening „Rest verteilen“ of
 * a day that is not overbooked are the overview's, one control away („Zur Woche“, CONCEPT §1) – the named price of
 * one tap (≈ 1 s) on paths C and F. `MAX` keeps the figures before; `ROOM_PRICE` is added to their bound only.
 */
const ROOM_PRICE: Record<string, Partial<Record<Metric | 'seconds', number>>> = {
  'C Wochenende einteilen · desktop-chrome': { taps: 1, seconds: 1 },
  'C Wochenende einteilen · pixel-7': { taps: 1, seconds: 1 },
  'F Abend: Rest auf andere Tage · desktop-chrome': { taps: 1, seconds: 1 },
  'F Abend: Rest auf andere Tage · pixel-7': { taps: 1, seconds: 1 },
};

const MAX: Record<string, Record<Metric | 'seconds', number>> = {
  // prettier-ignore
  'A Erster Start bis Planer · desktop-chrome': { taps: 1, keys: 0, screens: 2, dialogs: 1, detours: 0, seconds: 8 },
  // prettier-ignore
  'A Erster Start bis Planer · pixel-7': { taps: 1, keys: 0, screens: 2, dialogs: 1, detours: 0, seconds: 8 },
  // prettier-ignore
  'B Kopf leeren: zwölf Dinge auf einmal · desktop-chrome': { taps: 4, keys: 280, screens: 0, dialogs: 1, detours: 1, seconds: 82 },
  // prettier-ignore
  'B Kopf leeren: zwölf Dinge auf einmal · pixel-7': { taps: 4, keys: 280, screens: 0, dialogs: 1, detours: 1, seconds: 124 },
  // prettier-ignore
  'C Wochenende einteilen · desktop-chrome': { taps: 7, keys: 18, screens: 1, dialogs: 1, detours: 0, seconds: 17 },
  // prettier-ignore
  'C Wochenende einteilen · pixel-7': { taps: 7, keys: 18, screens: 1, dialogs: 1, detours: 0, seconds: 19 },
  // prettier-ignore
  'D Arbeitszeit nachtragen · desktop-chrome': { taps: 6, keys: 20, screens: 2, dialogs: 1, detours: 0, seconds: 18 },
  // Package 7 (F5 b) adds one tap on purpose: „Erledigt“ under „Beantwortet?“ ticks off an answered reply (with undo),
  // which before meant opening ToDos and finding it there.
  // prettier-ignore
  'E Mail: Persönlich, Suche, Rechnung, Antwort in den Plan · desktop-chrome': { taps: 5, keys: 9, screens: 1, dialogs: 0, detours: 0, seconds: 9 },
  // prettier-ignore
  'F Abend: Rest auf andere Tage · desktop-chrome': { taps: 2, keys: 0, screens: 1, dialogs: 1, detours: 0, seconds: 7 },
  // prettier-ignore
  'F Abend: Rest auf andere Tage · pixel-7': { taps: 2, keys: 0, screens: 1, dialogs: 1, detours: 0, seconds: 7 },
  // prettier-ignore
  'G Sonntag-Frist und Montag früh · desktop-chrome': { taps: 4, keys: 102, screens: 1, dialogs: 1, detours: 0, seconds: 35 },
  // prettier-ignore
  'H Schlaf: Abendgrenze für den Plan · desktop-chrome': { taps: 2, keys: 0, screens: 0, dialogs: 0, detours: 0, seconds: 2 },
};

class Meter {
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
  /** Picking an entry of an open choice (a native select) is one more tap. */
  async pick(target: Locator, label: string) {
    this.taps += 1;
    await target.selectOption({ label });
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
  /** A new screen reached through a navigation tap (counted as tap + screen). */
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

/** „Zur Woche“ of today's room (package 1a): counted when a meter is given. */
async function toWeek(page: Page, m?: Meter) {
  const control = page.getByTestId('to-week');
  if (m) await m.tap(control);
  else await control.click();
  await expect(page).toHaveURL(/[?&]week=/);
}

function writeTable() {
  const rows: Row[] = readdirSync(OUT)
    .filter((f) => f.endsWith('.json') && !f.includes('facts'))
    .sort()
    .map((f) => JSON.parse(readFileSync(`${OUT}/${f}`, 'utf8')));
  const table = [
    '| Path | Project | Taps | Keys | Screens | Dialogs | Detours | ≈ s (person) | ms (machine) |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.name} | ${r.project} | ${r.taps} | ${r.keys} | ${r.screens} | ${r.dialogs} | ${r.detours} | ${r.seconds} | ${r.ms} |`,
    ),
  ].join('\n');
  // Temp file + rename: workers run in parallel and a half-written file must never be read.
  const tmp = `${OUT}/table.${process.pid}.tmp`;
  writeFileSync(tmp, `${table}\n`);
  renameSync(tmp, 'test-results/usecase-wochenende.md');
}

function facts(info: TestInfo, key: string, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${key}-${info.project.name}-facts.json`, JSON.stringify(data, null, 1));
  info.annotations.push({ type: 'facts', description: `${key}: ${JSON.stringify(data)}` });
}

async function record(info: TestInfo, meter: Meter, name: string) {
  const project = info.project.name;
  const row = meter.row(name, project);
  mkdirSync(OUT, { recursive: true });
  const file = `${OUT}/${name.slice(0, 1)}-${project}.json`;
  writeFileSync(`${file}.tmp`, JSON.stringify(row));
  renameSync(`${file}.tmp`, file);
  writeTable();
  await info.attach('usecase-wochenende', { path: 'test-results/usecase-wochenende.md' });
  const max = MAX[`${name} · ${project}`];
  expect(max, `no baseline for „${name}“ on ${project}`).toBeTruthy();
  const price = ROOM_PRICE[`${name} · ${project}`] ?? {};
  for (const k of ['taps', 'keys', 'screens', 'dialogs', 'detours', 'seconds'] as const) {
    const bound = max![k] + (price[k] ?? 0);
    expect(row[k], `${name}: ${k} (bound ${bound})`).toBeLessThanOrEqual(bound);
  }
  info.annotations.push({
    type: 'usecase',
    description: `${name}: ${row.taps} taps · ${row.keys} keys · ${row.screens} screens · ${row.dialogs} dialogs · ${row.detours} detours · ≈ ${row.seconds} s`,
  });
}

const meta = (id: string) => ({
  id,
  createdAt: 1,
  updatedAt: 1,
  deviceId: 'e2e',
  deletedAt: null,
  _f: {},
});

/**
 * An empty install with only the named modules switched on (what one switch in the library writes) and,
 * optionally, open ToDos – nothing else: no seed, no settings, no planner days. `laidOn` is the day the person
 * laid the thing on (its stored placement row, as „Verschieben …“ writes it): since the planner rethink, package 1,
 * nothing is spread unasked, so a path that starts from a laid-out day says where its things lie.
 */
async function prepare(
  page: Page,
  modules: string[],
  tasks: { title: string; plannedFor?: string; dueDate?: string; laidOn?: string }[] = [],
) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    ({ modules, tasks, base }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            ['_modules', 'todos_list', 'todos_task', 'planner_assignment'],
            'readwrite',
          );
          for (const id of modules)
            tx.objectStore('_modules').put({ ...base, id, enabled: true, dataPolicy: null });
          if (tasks.length) {
            tx.objectStore('todos_list').put({ ...base, id: 'inbox', name: 'Eingang', order: 0 });
            tasks.forEach(({ laidOn, ...t }, i) => {
              tx.objectStore('todos_task').put({
                ...base,
                id: `w${i}`,
                listId: 'inbox',
                done: false,
                priority: 0,
                order: i,
                ...t,
              });
              // A ToDo without an estimate counts 30 minutes in the plan.
              if (laidOn)
                tx.objectStore('planner_assignment').put({
                  ...base,
                  id: `todos:w${i}#0`,
                  itemKey: `todos:w${i}`,
                  k: 0,
                  of: 1,
                  date: laidOn,
                  minutes: 30,
                  order: i,
                  reason: 'new',
                });
            });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { modules, tasks, base: meta('x') },
  );
}

/** Rows of one store (not deleted), read the way the e2e helpers of kopf-leer read them. */
async function rows<T>(page: Page, store: string): Promise<T[]> {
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

/** What the planner shows per day (titles of the plan rows) and how many wait, read from the page. */
async function planOf(page: Page) {
  return page.evaluate(() => {
    const titles = (sel: string) =>
      // The row's title (planner hub R1: the row leads with its tick, so the first line is not the title any more).
      Array.from(document.querySelectorAll(`${sel} li`))
        .map((li) =>
          (
            (li.querySelector('[data-row] > span') as HTMLElement | null)?.innerText ??
            (li as HTMLElement).innerText
          )
            .split('\n')[0]!
            .trim(),
        )
        .filter(Boolean);
    const shownDay = document
      .querySelector('main [data-testid^="day-"]')
      ?.getAttribute('data-testid');
    return {
      shownDay,
      head: (
        document.querySelector('[data-testid="planner-head"]') as HTMLElement | null
      )?.innerText
        .replace(/\s+/g, ' ')
        .trim(),
      waitingHead: Array.from(document.querySelectorAll('main *'))
        .map((e) => (e as HTMLElement).innerText ?? '')
        .find((s) => /^Noch ohne Tag/.test(s))
        ?.split('\n')[0],
      shown: titles('main [data-testid^="day-"]'),
      // One tile per day, read by its name („Heute, Samstag, 14. November: 1 h 42 frei von 3 h 12 · 3 Dinge“).
      week: Array.from(document.querySelectorAll('main [aria-label="Woche"] button .sr-only')).map(
        (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim(),
      ),
    };
  });
}

/**
 * The number of rows a locator finds once the planner run has settled: two reads 400 ms apart agree (a run
 * may still add or move rows after the page shows them; a fixed wait would be flaky under load). 400 ms covers
 * the run's debounce (50 ms) and a run on this small plan; a run that has not started yet reads as settled too,
 * so a path whose target is „rows appear“ should wait for them (`toHaveCount`) instead of counting 0 as final.
 */
async function settledCount(loc: Locator): Promise<number> {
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

/**
 * W06 (package 5a): „erinnere mich“ is the only trigger word, so „Mo 7:30 krankmelden falls nötig“ is read as a
 * Termin; the person switches that preview row to „Erinnerung“ – a tap on the row's target and a tap on the
 * entry. Honest count: two taps, no detour, because it leads to what was meant.
 */
async function rowToReminder(page: Page, m: Meter, line: RegExp) {
  const row = page.getByTestId('capture-row').filter({ hasText: line });
  await expect(row.getByTestId('capture-row-target')).toHaveAttribute('data-type', 'event');
  await m.tap(row.getByTestId('capture-row-target'));
  await m.pick(row.getByTestId('capture-row-type'), 'Erinnerung');
  await expect(row.getByTestId('capture-row-target')).toHaveAttribute('data-type', 'reminder');
}

/** A module link in the sidebar; a folded area group is opened first (one more tap). */
async function sideLink(page: Page, m: Meter, name: string, group: string) {
  const link = page.getByRole('link', { name, exact: true });
  if (!(await link.isVisible().catch(() => false)))
    await m.tap(page.getByRole('button', { name: `${group} auf- oder zuklappen` }));
  return link;
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${SATURDAY}T08:30:00`));
  await dismissNotices(page);
});

test('A Erster Start bis Planer', async ({ page, isMobile }, info) => {
  const name = 'A Erster Start bis Planer';
  const m = new Meter(page, isMobile);
  await m.go('/');
  // Package 2 (TARGET F1): the welcome card's secondary „Tage einteilen“ switches on the planner (and the ToDos it
  // needs), ends the offer and opens the planner with its three-step sheet – one tap. Honest count: the planner
  // behind the sheet is a new screen (tap + screen), the sheet a dialog.
  await m.nav(
    page.getByTestId('setup-welcome').getByRole('button', { name: 'Tage einteilen' }),
    /Planer/,
  );
  const sheet = page.getByRole('dialog', { name: 'Tage einteilen' });
  await expect(sheet).toBeVisible();
  m.dialog();
  await expect(page.getByRole('group', { name: 'Woche' })).toBeVisible();
  // W13: an empty board with time today never says „Heute ist frei“ beside „… frei heute“ – since planner hub R1 a
  // board without things has no head figure at all.
  await expect(page.getByTestId('planner-head')).toHaveCount(0);
  // W03: the planner is in the navigation right away (desktop: its „Planen“ group is open; phone: the „Mehr“ sheet).
  const plannerInNav = isMobile
    ? true
    : await page
        .getByRole('navigation', { name: 'Hauptnavigation' })
        .getByRole('link', { name: 'Planer', exact: true })
        .isVisible();
  if (!plannerInNav) m.detour();
  // The offer is gone like after „Später“.
  await expect(page.getByTestId('setup-welcome')).toHaveCount(0);
  facts(info, 'A', { plannerInNavAfterTap: plannerInNav, ...(await planOf(page)) });
  await record(info, m, name);
});

/** The person's morning, one line each, as typed (gaming is meant as a break, not a task). */
const DUMP = [
  'Arbeitszeit eintragen',
  'WhatsApp antworten',
  'Mails checken und beantworten',
  'Rechnungen aus den Mails übernehmen',
  'Zocken',
  'Bude aufräumen',
  'Duschen',
  'Pfand zusammenräumen',
  'Team-Sachen lesen bis So 18:00',
  'So 19 Uhr kurz schauen wie es mir geht',
  'Mo 7:30 krankmelden falls nötig',
  'Schlafrhythmus fixen',
];

test('B Kopf leeren: zwölf Dinge auf einmal', async ({ page, isMobile }, info) => {
  const name = 'B Kopf leeren: zwölf Dinge auf einmal';
  await prepare(page, ['todos', 'planner']);
  const m = new Meter(page, isMobile);
  await ready(page, '/');
  await m.tap(page.getByRole('button', { name: /Neu: etwas eintragen|Neu eintragen/ }));
  m.dialog();
  const input = page.getByRole('textbox', { name: 'Was möchtest du festhalten?' }).last();
  await m.type(input, DUMP.join('\n'));
  await expect(page.getByTestId('capture-rows')).toContainText('Schlafrhythmus fixen');
  // W07: the lines go to more than one place – said above the rows, in the order the kinds first appear.
  await expect(page.getByTestId('capture-kinds')).toHaveText(/^ToDo \d+ · Termin \d+$/);
  await rowToReminder(page, m, /krankmelden/i);
  // The kinds line shows the result of the pick.
  await expect(page.getByTestId('capture-kinds')).toHaveText(
    /^ToDo \d+ · Termin \d+ · Erinnerung 1$/,
  );
  const kinds = await page
    .getByTestId('capture-rows')
    .evaluate((list) => (list as HTMLElement).innerText.split('\n').filter(Boolean));
  await m.tap(page.getByRole('button', { name: `Alle speichern (${DUMP.length})` }).first());
  await expect(page.getByText(`${DUMP.length} Dinge gespeichert`)).toBeVisible();
  // Where did the lines land? Each one that does not become what was meant is a detour the person has to fix.
  const tasks = await rows<{ title: string; dueDate?: string; dueTime?: string; note?: string }>(
    page,
    'todos_task',
  );
  const events = await rows<{
    title: string;
    startDate?: string;
    startTime?: string;
    kind?: string;
    once?: boolean;
  }>(page, 'calendar_event');
  const task = (t: RegExp) => tasks.find((x) => t.test(x.title));
  const event = (t: RegExp) => events.find((x) => t.test(x.title));
  // (1) „bis So 18:00“ is a deadline for a thing to do, not an appointment at 18:00.
  const teamDeadline = task(/Team-Sachen/)?.dueDate === SUNDAY;
  if (!teamDeadline) m.detour();
  // Package 5b: the 18:00 is the deadline's hour on the ToDo, never a note line „Uhrzeit: …“.
  const teamDueTime = task(/Team-Sachen/)?.dueTime;
  expect(teamDueTime).toBe('18:00');
  expect(task(/Team-Sachen/)?.note ?? '').not.toMatch(/Uhrzeit/);
  // (2) „Zocken“ is the break, not a ToDo the planner fills the day with.
  const gamingTask = !!task(/^Zocken/);
  if (gamingTask) m.detour();
  // (3) „Mo 7:30 krankmelden“ is a thing to do at a time with a reminder; an appointment blocks an hour instead.
  const kindOf = (t: RegExp) => {
    const ev = event(t);
    return task(t) ? 'todo' : ev ? (ev.kind ?? 'event') : 'none';
  };
  const mondayKind = kindOf(/krankmelden/i);
  if (mondayKind !== 'reminder') m.detour();
  // A reminder from the capture fires once at its time (`once`), never repeated.
  const mondayOnce = event(/krankmelden/i)?.once === true;
  expect(mondayOnce).toBe(true);
  // The Sunday-evening line: a reminder is what was meant.
  const sundayKind = kindOf(/kurz schauen/i);
  // What the plan makes of it: nothing by itself (planner rethink, package 1) – the captured things are on no
  // day, they sit under „Noch ohne Tag“ (the overview's, package 1a) and the head has no figure.
  await ready(page, `/planner?week=${SATURDAY}`);
  await expect(page.locator('[data-group="wait"] h2')).toContainText('Noch ohne Tag');
  await expect(page.getByTestId('planner-head')).toHaveCount(0);
  // eslint-disable-next-line no-restricted-syntax -- absence: nothing is laid on a day by itself
  await page.waitForTimeout(1500);
  const plan = await planOf(page);
  expect(plan.shown).toEqual([]);
  facts(info, 'B', {
    kinds,
    teamDeadline,
    teamDueTime,
    gamingTask,
    mondayKind,
    mondayOnce,
    sundayKind,
    tasks: tasks.length,
    events: events.length,
    plan,
  });
  await record(info, m, name);
  // Package 4a, checked but not counted (the one detour of this path, fixed by hand): the bare „Zocken“ became a
  // ToDo; ⋯ → „Als Pause …“ → „Heute“ → „2 h“ on its plan row turns it into today's break (W24) – no open ToDo
  // „Zocken“ afterwards. Finding the row's day stays; the facts name both days.
  const gaming = tasks.find((x) => /^Zocken/.test(x.title)) as { id: string } | undefined;
  expect(gaming).toBeTruthy();
  // The row needs a day first: the person takes the page's proposal (⋯ → „Woche vorschlagen“ → „Übernehmen“; not
  // counted like the rest of this check – what Saturday (2 h) and the next days make of it).
  // QA 7 P15: „Vorschlag ansehen“ at „Noch ohne Tag“ (on the phone inside the group).
  await suggestWeek(page);
  await page.getByTestId('plan-preview').getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.getByTestId('plan-preview')).toHaveCount(0);
  await expect(page.getByTestId('planner-head')).toBeVisible();
  const placed = (await rows<{ itemKey: string; date: string }>(page, 'planner_assignment')).find(
    (a) => a.itemKey === `todos:${gaming!.id}`,
  );
  expect(placed, '„Zocken“ is planned on a day').toBeTruthy();
  // The day's tile in the week band (planner hub R1); on the phone the row may lie in the folded „Danach“.
  await page.getByTestId(`week-${placed!.date}`).click();
  const placedDay = page.locator(`[data-testid="day-${placed!.date}"]`);
  const gamingMenu = placedDay.getByRole('button', { name: 'Aktionen für Zocken', exact: true });
  await expect(placedDay.locator('li').first()).toBeVisible();
  if (!(await gamingMenu.isVisible()))
    await placedDay.getByRole('button', { name: /^Danach/ }).click();
  await gamingMenu.click();
  await page.getByRole('menuitem', { name: 'Mehr …' }).click();
  await page.getByRole('menuitem', { name: 'Als Pause …' }).click();
  const asBreakSheet = page.getByRole('dialog', { name: 'Zocken als Pause' });
  // W24 (fixed): the plan put „Zocken“ on another day; the small sheet offers „Heute“ beside the row's day, and
  // the person means now. On a row of today there is no choice to make.
  if (placed!.date !== SATURDAY)
    await asBreakSheet.getByRole('button', { name: 'Heute', exact: true }).click();
  await expect(asBreakSheet.getByText('Wird am Sa zur Pause.', { exact: false })).toBeVisible();
  await asBreakSheet.getByRole('button', { name: '2 h', exact: true }).click();
  await expect
    .poll(async () =>
      (await rows<{ title: string; done: boolean }>(page, 'todos_task')).filter(
        (x) => !x.done && /^Zocken/.test(x.title),
      ),
    )
    .toEqual([]);
  // The break is written after the ToDo is gone: wait for it.
  const breakOf = async () =>
    (
      await rows<{ date: string; blockers: { label: string; min: number }[] }>(page, 'planner_day')
    ).find((d) => d.blockers.some((b) => b.label === 'Zocken'));
  await expect
    .poll(async () => (await breakOf())?.blockers.map((b) => [b.label, b.min]))
    .toEqual([['Zocken', 120]]);
  const breakDay = await breakOf();
  expect(breakDay?.date).toBe(SATURDAY);
  facts(info, 'B-break', { gamingPlannedOn: placed!.date, breakOn: breakDay?.date });
});

/** W23: the lines that the sheet once turned into ToDos on Saturday (ANALYSIS §7). */
const W23_LINES = [
  'Team-Sachen lesen bis So 18:00',
  'So 19 Uhr erinnere mich: kurz schauen',
  'Mo 7:30 krankmelden falls nötig',
  'Pause 1 Std Zocken',
];

const OPEN = [
  'Arbeitszeit eintragen',
  'WhatsApp antworten',
  'Mails checken und beantworten',
  'Rechnungen aus den Mails übernehmen',
  'Bude aufräumen',
  'Duschen',
  'Pfand zusammenräumen',
  'Schlafrhythmus fixen',
];

test('C Wochenende einteilen', async ({ page, isMobile }, info) => {
  const name = 'C Wochenende einteilen';
  await prepare(
    page,
    ['todos', 'planner'],
    OPEN.map((title) => ({ title })),
  );
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  // Today's room first (package 1a); „Tage einteilen“ is the overview's (`ROOM_PRICE`).
  await toWeek(page, m);
  // The eight open ToDos are on no day yet (nothing is spread unasked): they wait under „Noch ohne Tag“.
  await expect(page.locator('[data-group="wait"] h2')).toContainText('Noch ohne Tag');
  await expect(page.getByTestId('planner-head')).toHaveCount(0);
  // Package 2: „Tage einteilen“ from the planner ⋯ – the things are already there (step 1 „Weiter“), time for
  // Saturday and Sunday as chips (step 2), the preview (step 3) and „Übernehmen“. Time comes before the
  // distribution, so Sunday takes things (W10).
  // QA 7 P15: „Tage einteilen“ is the first start's only (empty state, welcome card); the welcome card's address
  // opens the sheet here, counted as that card's one tap.
  m.taps += 1;
  await page.goto('/planner?start=1');
  const setup = page.getByRole('dialog', { name: 'Tage einteilen' });
  await expect(setup).toBeVisible();
  m.dialog();
  // Package 4a: the break is one typed line in step 1 – a 2-h blocker of today, never a ToDo (TARGET F2, REVIEW R3).
  await m.type(setup.getByLabel('Eine Zeile je Ding'), 'Pause 2 Std Zocken');
  await m.tap(setup.getByRole('button', { name: 'Weiter' }));
  await m.tap(
    setup.getByRole('group', { name: 'Zeit am Samstag' }).getByRole('button', { name: '6 h' }),
  );
  await m.tap(
    setup.getByRole('group', { name: 'Zeit am Sonntag' }).getByRole('button', { name: '4 h' }),
  );
  await m.tap(setup.getByRole('button', { name: 'Weiter' }));
  await expect(setup.getByTestId('plan-preview')).toBeVisible();
  await expect(setup.getByText('Pause Sa: Zocken · 2 h')).toBeVisible();
  await m.tap(setup.getByRole('button', { name: 'Übernehmen' }));
  await expect(setup).toHaveCount(0);
  await expect(page.getByText('Eingeplant: Sa, So, Mo')).toBeVisible();
  // No open ToDo „Zocken“ (leisure never waits as a task); the blocker sits on Saturday with its own length.
  const openTasks = await rows<{ title: string; done: boolean }>(page, 'todos_task');
  expect(openTasks.filter((x) => !x.done && /Zocken/.test(x.title))).toEqual([]);
  const days = await rows<{ date: string; blockers: { label: string; min: number }[] }>(
    page,
    'planner_day',
  );
  expect(days.find((d) => d.date === SATURDAY)?.blockers.map((b) => [b.label, b.min])).toEqual([
    ['Zocken', 120],
  ]);
  // The order of the day is the typed one (package 2: line order = order inside the day).
  await settledCount(page.locator(`[data-testid="day-${SATURDAY}"] li`));
  const saturday = (await planOf(page)).shown.filter((title) => OPEN.includes(title));
  expect(saturday.length).toBeGreaterThan(0);
  expect(saturday).toEqual(OPEN.filter((title) => saturday.includes(title)));
  // W10: Sunday got its time before the distribution: what Saturday cannot hold goes there. The script looks at
  // Sunday to read it (not counted: the facts only).
  await page.getByTestId(`week-${SUNDAY}`).click();
  const sundayRows = await settledCount(page.locator(`[data-testid="day-${SUNDAY}"] li`));
  if (sundayRows === 0) m.detour();
  const plan = await planOf(page);
  facts(info, 'C', { ...plan, sundayRows });
  await record(info, m, name);
  // Package 4b, checked but not counted: ⋯ → „Tagesabschnitt …“ → „Abend“ adds 3 taps to the 7 of package 4a,
  // so the path without a part stays the measured one. One thing gets „Abend“ and then stands after the things
  // without a part, on the same day.
  await page.getByTestId(`week-${SATURDAY}`).click();
  const sat = page.locator(`[data-testid="day-${SATURDAY}"]`);
  await settledCount(sat.locator('li'));
  const onSaturday = async () => (await planOf(page)).shown.filter((t) => OPEN.includes(t));
  const before = await onSaturday();
  expect(before.length).toBeGreaterThan(1);
  const first = before[0]!;
  await sat.getByRole('button', { name: `Aktionen für ${first}`, exact: true }).click();
  await page.getByRole('menuitem', { name: 'Mehr …' }).click();
  await page.getByRole('menuitem', { name: 'Tagesabschnitt …' }).click();
  await page
    .getByRole('dialog', { name: `Tagesabschnitt: ${first}` })
    .getByRole('button', { name: 'Abend', exact: true })
    .click();
  await expect(page.getByText(`${first}: abends`)).toBeVisible();
  await expect.poll(onSaturday).toEqual([...before.slice(1), first]);
  await expect(sat.getByText('abends')).toBeVisible();
  // W23 (fixed), checked but not counted: the sheet reads a line exactly as the quick capture's many lines do – a
  // ToDo with its deadline and hour, a reminder (`once`), a Termin and a break, each on the day typed. The preview
  // says what becomes what with the capture's kinds line.
  // QA 7 P15: „Tage einteilen“ is the first start's only (empty state, welcome card); the welcome card's address
  // opens the sheet here (not counted).
  await page.goto('/planner?start=1');
  await expect(setup).toBeVisible();
  await setup.getByLabel('Eine Zeile je Ding').fill(W23_LINES.join('\n'));
  await setup.getByRole('button', { name: 'Weiter' }).click();
  await setup.getByRole('button', { name: 'Weiter' }).click();
  await expect(setup.getByText('ToDo 1 · Erinnerung 1 · Termin 1')).toBeVisible();
  await setup.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(setup).toHaveCount(0);
  await expect
    .poll(async () =>
      (
        await rows<{ title: string; dueDate?: string; dueTime?: string; note?: string }>(
          page,
          'todos_task',
        )
      )
        .filter((x) => /Team-Sachen/.test(x.title))
        .map((x) => [x.dueDate, x.dueTime, x.note ?? '']),
    )
    .toEqual([[SUNDAY, '18:00', '']]);
  const sheetEvents = (
    await rows<{
      title: string;
      kind?: string;
      startDate?: string;
      startTime?: string;
      once?: boolean;
    }>(page, 'calendar_event')
  )
    .map((e) => [e.title, e.kind ?? 'event', e.startDate, e.startTime, e.once === true])
    .sort();
  expect(sheetEvents).toEqual([
    ['Krankmelden falls nötig', 'event', MONDAY, '07:30', false],
    ['Kurz schauen', 'reminder', SUNDAY, '19:00', true],
  ]);
  facts(info, 'C-sheet-lines', { sheetEvents });
});

// @desktop: measured on the PC (the phone path is the same dialog)
test('D Arbeitszeit nachtragen', { tag: '@desktop' }, async ({ page }, info) => {
  const name = 'D Arbeitszeit nachtragen';
  await prepare(page, []);
  const m = new Meter(page, false);
  // Zeiterfassung is off on a new install: library, switch, then the module.
  await m.nav(page.getByRole('link', { name: 'Modul-Bibliothek' }), /Modul-Bibliothek/);
  await m.tap(page.getByRole('switch', { name: 'Zeiterfassung', exact: true }));
  await m.nav(await sideLink(page, m, 'Zeiterfassung', 'Planen'), /Zeiterfassung/);
  await m.tap(page.getByRole('button', { name: 'Zeit eintragen', exact: true }).first());
  m.dialog();
  const dialog = page.getByRole('dialog');
  // Friday 09:00–17:00 (yesterday): date, start, end.
  await m.type(dialog.getByRole('textbox', { name: 'Datum' }), '13.11.2026');
  await m.type(dialog.getByRole('textbox', { name: 'Beginn' }), '09:00');
  await m.type(dialog.getByRole('textbox', { name: 'Ende' }), '17:00');
  await m.tap(dialog.getByRole('button', { name: 'Zeit eintragen', exact: true }));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const sessions = await rows<{ date?: string; start?: string; end?: string }>(
    page,
    'timetrack_session',
  );
  facts(info, 'D', { sessions: sessions.length });
  expect(sessions.length).toBe(1);
  await record(info, m, name);
});

// @desktop: mail is a desktop-only module
test(
  'E Mail: Persönlich, Suche, Rechnung, Antwort in den Plan',
  { tag: '@desktop' },
  async ({ page }, info) => {
    const name = 'E Mail: Persönlich, Suche, Rechnung, Antwort in den Plan';
    const seed = process.env.USECASE_SEED_URL;
    test.skip(
      !seed,
      'needs the demo mails of a seeded Dev-Preview: USECASE_SEED_URL=http://localhost:4174',
    );
    test.setTimeout(180_000);
    await page.clock.setFixedTime(new Date('2026-09-29T10:00:00')); // the seed's clock
    await page.addInitScript(() => {
      localStorage.setItem('__tmPlatformKind', 'desktop');
      localStorage.setItem('tm-seed-autofilled', '1');
    });
    await showPreview(page);
    await page.goto(`${seed}/settings/developer`);
    await expect(page.locator('main h1')).toBeVisible();
    const section = page.locator('section[aria-labelledby="developer"]');
    await section.getByLabel('Umfang').selectOption('medium');
    await section.getByTestId('seed-load').click();
    await expect(section.getByTestId('seed-status')).toContainText('2026-09-29', {
      timeout: 90_000,
    });
    await page.evaluate(
      (base) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('taschenmesser');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('_modules', 'readwrite');
            for (const id of ['mail', 'planner'])
              tx.objectStore('_modules').put({ ...base, id, enabled: true, dataPolicy: null });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      meta('x'),
    );
    const m = new Meter(page, false);
    m.screens += 1;
    await page.goto(`${seed}/mail`);
    await expect(page.getByText('Beispiel-Mails (Testdaten)')).toBeVisible();
    // „die wichtigen finden“: „Persönlich“ in the choice „Welche Mails zeigen“ (one tap each way, like the old chip).
    const show = page.getByRole('combobox', { name: 'Welche Mails zeigen' });
    const hasPersonal = (await show.count()) > 0;
    if (hasPersonal) {
      m.taps += 1;
      await show.selectOption({ label: 'Persönlich' });
      await settled(() => page.locator('main').innerText());
      m.taps += 1;
      await show.selectOption({ label: 'Alle Mails' }); // back to all mails for the search
    } else m.detour();
    // „nach einer bestimmten Mail suchen“: the search field.
    const search = page.getByRole('search').getByRole('combobox', { name: 'Suchen' });
    await m.type(search, 'Rechnung');
    await m.enter(search);
    // The demo account never searches (useMailbox: searches go to Gmail only), so the result is recorded, not
    // asserted; with a real account the search runs on Gmail's side.
    const afterSearch = await settled(() => page.locator('main').innerText());
    // The invoice from the mail, one tap (kopf-leer 3b).
    await page.goto(`${seed}/mail`);
    const invoice = page.getByRole('button', { name: /^Rechnung anlegen: Stadtwerke Musterstadt/ });
    await expect(invoice).toBeVisible({ timeout: 10_000 });
    await m.tap(invoice);
    await expect(page.getByText('Rechnung angelegt')).toBeVisible();
    // A reply as a plan thing, one tap (kopf-leer 3a).
    const reply = page.getByRole('button', { name: /^In den Plan: Anna Beispiel/ });
    await expect(reply).toBeVisible({ timeout: 10_000 });
    await m.tap(reply);
    await expect(page.getByText(/^Im Plan/).first()).toBeVisible();
    // „Beantwortet? · Erledigt“ (TARGET F5 b): a reply the person planned earlier and has since answered (the seed
    // thread's newest message is their own). Planning it is the set-up of an earlier day, so it is not counted;
    // the path counts the one tap that ticks the ToDo off, and the toast offers the undo.
    await page.getByRole('button', { name: /^In den Plan: Umzugshilfe am Sonntag\?/ }).click();
    const answered = page.getByRole('button', { name: /^Erledigt: Umzugshilfe am Sonntag\?/ });
    await expect(answered).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('mail-answered')).toContainText('Beantwortet?');
    await m.tap(answered);
    const toast = page
      .getByRole('status')
      .locator('div')
      .filter({ has: page.getByText('Erledigt', { exact: true }) })
      .last();
    await expect(toast.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
    await expect(answered).toBeHidden();
    // Not counted: „Rückgängig“ reopens the ToDo and the row asks again.
    await toast.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(answered).toBeVisible({ timeout: 10_000 });
    facts(info, 'E', {
      hasPersonal,
      searchFound: /Stadtwerke|Rechnung/.test(afterSearch),
      answeredUndo: true,
    });
    await record(info, m, name);
  },
);

test('F Abend: Rest auf andere Tage', async ({ page, isMobile }, info) => {
  const name = 'F Abend: Rest auf andere Tage';
  // Saturday 21:00: four open things on an empty install; three lie on today and one on Monday (laid by the
  // person: nothing is spread unasked; before the planner rethink the run put them there). Sunday has its
  // default 0.
  await page.clock.setFixedTime(new Date(`${SATURDAY}T21:00:00`));
  await prepare(
    page,
    ['todos', 'planner'],
    ['Bude aufräumen', 'Duschen', 'Pfand zusammenräumen', 'WhatsApp antworten'].map((title, i) => ({
      title,
      laidOn: i < 3 ? SATURDAY : MONDAY,
    })),
  );
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  await expect(page.getByTestId('planner-head')).toBeVisible();
  expect(await settledCount(page.locator(`[data-testid="day-${SATURDAY}"] li`))).toBe(3);
  const before = await planOf(page);
  // Package 3 (TARGET F3): after 17:00 the head offers one quiet link „Rest verteilen“ – the ops of „alles von heute
  // auf morgen“; the preview shows the moves, „Übernehmen“ takes them, nothing moved before.
  // Today's room shows „Rest verteilen“ only while the day is overbooked (package 1a); the evening's link at the foot
  // of the day is the overview's (`ROOM_PRICE`).
  await expect(page.getByTestId('rest-link')).toHaveCount(0);
  await toWeek(page, m);
  await m.tap(page.getByTestId('rest-link').getByRole('button', { name: 'Vorschlag ansehen' }));
  const apply = page.getByRole('button', { name: 'Übernehmen' });
  await expect(page.getByTestId('plan-preview')).toContainText(
    'Was heute offen ist, geht auf die nächsten Tage.',
  );
  m.dialog();
  // Nothing has moved yet: today still holds its rows while the preview is open.
  await expect(page.locator(`[data-testid="day-${SATURDAY}"] li`)).not.toHaveCount(0);
  await m.tap(apply);
  await expect(apply).toBeHidden();
  await expect(page.getByText('Auf die nächsten Tage verteilt.')).toBeVisible();
  const today = page.locator(`[data-testid="day-${SATURDAY}"] li`);
  const stuck = await settledCount(today);
  const afterRun = await planOf(page);
  // Anything still on today would be a detour (the person would move it by hand).
  if (stuck > 0) m.detour();
  await expect(page.locator(`[data-testid="day-${SATURDAY}"] li`)).toHaveCount(0);
  facts(info, 'F', { before, afterRun, stuckOnToday: stuck });
  await record(info, m, name);
});

// @desktop: measured on the PC
test('G Sonntag-Frist und Montag früh', { tag: '@desktop' }, async ({ page }, info) => {
  const name = 'G Sonntag-Frist und Montag früh';
  await prepare(page, ['todos', 'planner']);
  const m = new Meter(page, false);
  await m.go('/planner');
  // The planner's own field: „bis So 18:00“ makes a hard due with its hour (package 5b).
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  await m.type(field, 'Team-Sachen lesen bis So 18:00');
  await m.enter(field);
  await expect(page.getByText(/Eingetragen/).first()).toBeVisible();
  const team = (
    await rows<{
      title: string;
      dueDate?: string;
      dueTime?: string;
      plannedFor?: string;
      note?: string;
    }>(page, 'todos_task')
  ).find((t) => /Team-Sachen/.test(t.title));
  // „bis So“ must give Sunday as the hard due; any other day is a detour the person has to find and fix.
  const dueRight = team?.dueDate === SUNDAY;
  if (!dueRight) m.detour();
  // The 18:00 is the ToDo's `dueTime` (package 5b), no note line „Uhrzeit: …“ any more; the row says the hour.
  expect(team?.dueTime).toBe('18:00');
  expect(team?.note ?? '').not.toMatch(/Uhrzeit/);
  await expect(page.getByText(/Frist So 18:00/).first()).toBeVisible();
  // Sunday evening and Monday morning through the quick capture (one sheet, two lines).
  await m.tap(page.getByRole('button', { name: /Neu: etwas eintragen|Neu eintragen/ }));
  m.dialog();
  const input = page.getByRole('textbox', { name: 'Was möchtest du festhalten?' }).last();
  await m.type(input, 'So 19 Uhr erinnere mich kurz zu schauen\nMo 7:30 krankmelden falls nötig');
  await rowToReminder(page, m, /krankmelden/i);
  await m.tap(page.getByRole('button', { name: 'Alle speichern (2)' }).first());
  await expect(page.getByText('2 Dinge gespeichert')).toBeVisible();
  const items = await rows<{
    title: string;
    kind?: string;
    startDate?: string;
    startTime?: string;
    once?: boolean;
  }>(page, 'calendar_event');
  const sunday = items.find((i) => /schauen/i.test(i.title));
  const monday = items.find((i) => /krankmelden/i.test(i.title));
  // Monday's line becomes an appointment (it blocks an hour of the plan and reminds like a meeting).
  if ((monday?.kind ?? 'event') !== 'reminder') m.detour();
  // Both reminders come from the capture: each fires once at its time, never repeated.
  expect(sunday?.once).toBe(true);
  expect(monday?.once).toBe(true);
  facts(info, 'G', {
    team: {
      title: team?.title,
      dueDate: team?.dueDate,
      dueTime: team?.dueTime,
      plannedFor: team?.plannedFor,
      note: team?.note,
    },
    dueRight,
    sunday: sunday && {
      kind: sunday.kind,
      once: sunday.once,
      startDate: sunday.startDate,
      startTime: sunday.startTime,
    },
    monday: monday && {
      kind: monday.kind,
      once: monday.once,
      startDate: monday.startDate,
      startTime: monday.startTime,
    },
  });
  await record(info, m, name);
});

// @desktop: measured on the PC
test('H Schlaf: Abendgrenze für den Plan', { tag: '@desktop' }, async ({ page }, info) => {
  const name = 'H Schlaf: Abendgrenze für den Plan';
  // „Duschen“ lies on today (laid by the person; nothing is spread unasked).
  await prepare(page, ['todos', 'planner'], [{ title: 'Duschen', laidOn: SATURDAY }]);
  const m = new Meter(page, false);
  await page.goto('/planner');
  await expect(page.getByTestId('planner-head')).toBeVisible();
  // „Tage einteilen“ is the overview's (package 1a; not counted, as the sheet's opening is path C's).
  await toWeek(page);
  // Package 6 (TARGET F6, REVIEW-FABLE R4): the day end rides on path C's sheet – „Tage einteilen“ is open anyway in
  // the morning, so only what the day end adds is counted: „Tagesende festlegen“ and the chip. Opening the sheet,
  // „Weiter“ and „Übernehmen“ are path C's taps.
  // QA 7 P15: „Tage einteilen“ is the first start's only (empty state, welcome card); the welcome card's address
  // opens the sheet here (not counted).
  await page.goto('/planner?start=1');
  const setup = page.getByRole('dialog', { name: 'Tage einteilen' });
  await setup.getByRole('button', { name: 'Weiter' }).click();
  await m.tap(setup.getByRole('button', { name: 'Tagesende festlegen' }));
  await m.tap(
    setup.getByRole('group', { name: 'Tagesende' }).getByRole('button', { name: '23:00' }),
  );
  await expect(setup.getByText('Gilt für jeden Tag.')).toBeVisible();
  await setup.getByRole('button', { name: 'Weiter' }).click();
  await expect(setup.getByText('Tagesende 23:00, für jeden Tag')).toBeVisible();
  await setup.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(setup).toHaveCount(0);
  const stored = (await rows<{ id: string; dayEnd?: string }>(page, '_settings')).find(
    (r) => r.id === 'module.planner',
  );
  // The setting must hold the day end for every day; anything else is a detour to the settings page.
  const dayEnd = stored?.dayEnd;
  if (dayEnd !== '23:00') m.detour();
  // 22:30, half an hour before: today's room offers „Tag abschließen?“ (planner day room 5: the hint replaces the
  // head's sentence „Bald ist Tagesende.“). The overview keeps „Rest verteilen“ at the foot of today's sheet.
  await page.clock.setFixedTime(new Date(`${SATURDAY}T22:30:00`));
  await page.reload();
  await expect(
    page.getByTestId('rest-link').getByRole('button', { name: 'Vorschlag ansehen' }),
  ).toHaveCount(1);
  await page.goto(`/planner?day=${SATURDAY}`);
  const line = page.getByTestId('close-offer');
  await expect(line).toContainText('Tag abschließen?');
  await expect(line.getByRole('button', { name: 'Tag abschließen' })).toHaveCount(1);
  const said = (await line.innerText()).replace(/\s+/g, ' ').trim();
  // The switch `focus.eveningWrapUp` off: no evening line at all (not counted, the switch is set once).
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_settings', 'readwrite');
          const store = tx.objectStore('_settings');
          const get = store.get('focus');
          get.onsuccess = () =>
            store.put({
              createdAt: 1,
              deviceId: 'e2e',
              deletedAt: null,
              _f: {},
              ...get.result,
              id: 'focus',
              updatedAt: Date.now(),
              eveningWrapUp: false,
            });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await expect(page.getByTestId('room-next')).toBeVisible();
  await expect(page.getByTestId('close-offer')).toHaveCount(0);
  // The link at the overview sheet's foot is a standing step of the day, no evening line: it stays.
  await page.goto(`/planner?week=${SATURDAY}`);
  await expect(page.getByTestId('rest-link')).toHaveCount(1);
  facts(info, 'H', { dayEnd, line: said });
  await record(info, m, name);
});
