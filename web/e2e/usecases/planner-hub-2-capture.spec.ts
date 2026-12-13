import { expect, test, type Page } from '@playwright/test';
import { closePlanField } from '../helpers';
import type { Task } from './planner-hub-2.fixture';
import {
  Hand,
  MODULES,
  SHOPPING,
  WEDNESDAY,
  appears,
  go,
  openField,
  overview,
  planner,
  plannerRows,
  plannerText,
  prepare,
  record,
  rows,
} from './planner-hub-2.fixture';

/**
 * Planner hub 2, A: twelve mixed things into the planner field (A1) and each as its right kind (A2).
 * Scene, bounds and the shared table: ./planner-hub-2.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-2-capture.spec.ts --trace off
 */

test.beforeEach(() => {
  test.setTimeout(240_000);
});

// ---------------------------------------------------------------------------------------------------------------
// A  12 gemischte Dinge abladen

const DUMP = [
  'Rechnung Stadtwerke 80 € bis Fr',
  'Rechnung Zahnarzt 120 € bis 10.12.',
  'Milch',
  'Spülmittel',
  'Batterien AA',
  'Vermieter antworten wegen Nebenkosten',
  'Mi 15:00 Friseur',
  'Idee: Regal im Flur',
  'https://example.org/fahrradtraeger',
  'Wäsche',
  'Altglas wegbringen',
  'Paket abholen',
] as const;
const TASKS = [
  'Vermieter antworten wegen Nebenkosten',
  'Wäsche',
  'Altglas wegbringen',
  'Paket abholen',
];
/**
 * A person who shops regularly: the three shopping words are things the pantry holds (in stock, no minimum, no date –
 * nothing for any plan or list). The pantry is what the field's local name lookup (package 3) reads; `kinds()` never
 * reads it, so the A1 figures of today stay as measured.
 */
const KNOWN_NAMES = {
  _modules: [...MODULES, 'pantry'].map((id) => ({ id, enabled: true, dataPolicy: null })),
  pantry_item: SHOPPING.map((name, i) => ({ id: `p${i}`, name, place: 'pantry', count: 1 })),
};

/**
 * Which of the twelve exist as the right kind in the right module, and which of those the planner shows: an invoice
 * in Rechnungen with amount and due day (its row „… bezahlen“), a list entry in a list (the list's one row
 * „Einkaufen · n Dinge“), the appointment in the calendar (the „Termine“ card), the note in Notizen (a ToDo that links
 * it), the link in the Merkliste (its own row), the four plain things as ToDos (their rows).
 */
async function kinds(page: Page) {
  const [tasks, invoices, items, events, notes, marks] = await Promise.all([
    rows<Task>(page, 'todos_task'),
    rows<{ payee: string; amountMinor: number; dueDate: string }>(page, 'invoices_invoice'),
    rows<{ name: string; listId: string }>(page, 'lists_item'),
    rows<{ title: string; startDate: string; startTime?: string }>(page, 'calendar_event'),
    rows<{ id: string; title: string }>(page, 'notes_note'),
    rows<{ id: string; title: string; url?: string; kind: string; inPlan?: boolean }>(
      page,
      'bookmarks_item',
    ),
  ]);
  await overview(page);
  const text = await plannerText(page);
  const shows = (line: string) => text.split('\n').some((l) => l.trim() === line);
  const open = tasks.filter((x) => !x.done && !x.someday);
  const right: Record<string, boolean> = {};
  const linked: Record<string, boolean> = {};
  for (const [payee, cents, due] of [
    ['Stadtwerke', 8000, '2026-12-04'],
    ['Zahnarzt', 12000, '2026-12-10'],
  ] as const) {
    const key = `Rechnung ${payee}`;
    right[key] = invoices.some(
      (i) => i.payee === payee && i.amountMinor === cents && i.dueDate === due,
    );
    linked[key] = right[key] && shows(`${payee} bezahlen`);
  }
  const listRow = /^Einkaufen · \d+ Dinge?$/m.test(text);
  for (const item of SHOPPING) {
    right[item] = items.some((i) => i.name === item);
    linked[item] = right[item] && listRow;
  }
  right.Friseur = events.some(
    (e) => e.title === 'Friseur' && e.startDate === WEDNESDAY && e.startTime === '15:00',
  );
  linked.Friseur = right.Friseur && shows('Friseur');
  const note = notes.find((n) => /Regal im Flur/.test(n.title));
  right.Notiz = !!note;
  linked.Notiz =
    !!note && open.some((x) => x.links?.some((l) => l.kind === 'note' && l.id === note.id));
  const mark = marks.find((m) => m.url === 'https://example.org/fahrradtraeger');
  right.Link = !!mark;
  linked.Link = !!mark && !!mark.inPlan && mark.kind !== 'link';
  for (const title of TASKS) {
    right[title] = open.some((x) => x.title === title);
    linked[title] = right[title] && shows(title);
  }
  return {
    rightKind: Object.values(right).filter(Boolean).length,
    linkedToPlan: Object.values(linked).filter(Boolean).length,
    right,
    linked,
    stored: {
      todos: tasks.map((x) => x.title),
      invoices: invoices.length,
      listItems: items.length,
      events: events.length,
      notes: notes.length,
      bookmarks: marks.map((m) => `${m.kind}${m.inPlan ? ' · im Plan' : ''}`),
    },
  };
}

test('A1 Alles ins Planer-Feld', async ({ page, isMobile }, info) => {
  const name = 'A1 Alles ins Planer-Feld';
  await prepare(page, isMobile, KNOWN_NAMES);
  await planner(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  const field = page.getByRole('textbox', { name: 'Was steht an?' });
  // Package 3: a line can land as another kind, so the wait is for any stored thing, not a ToDo.
  const stored = async () =>
    (
      await Promise.all(
        [
          'todos_task',
          'invoices_invoice',
          'lists_item',
          'calendar_event',
          'notes_note',
          'bookmarks_item',
        ].map((table) => rows(page, table)),
      )
    ).reduce((n, r) => n + r.length, 0);
  await openField(hand, page, isMobile);
  for (const [i, line] of DUMP.entries()) {
    await hand.fill(field, line, `Feld: ${line}`);
    await field.press('Enter');
    await expect(field).toHaveValue('');
    await expect.poll(stored).toBe(i + 1);
  }
  // The path ends with the last line: closing the sheet to read the figures is the script's own, not counted.
  await closePlanField(page);
  const after = await plannerRows(page);
  const switches = hand.moduleSwitches;
  const k = await kinds(page);
  record(
    info,
    name,
    {
      rows: after.all,
      moduleSwitches: switches,
      taps: hand.taps,
      perThing: hand.perThing,
      rightKind: k.rightKind,
      linkedToPlan: k.linkedToPlan,
    },
    { rows: after, places: hand.places, path: hand.path, ...k },
  );
});

test('A2 Jedes Ding als richtige Art', async ({ page, isMobile }, info) => {
  const name = 'A2 Jedes Ding als richtige Art';
  await prepare(page, isMobile);
  await planner(page);
  const hand = new Hand(page, isMobile);
  hand.start();
  // The global quick capture: the top bar's „Neu“ on the desktop (over the planner); on the phone the planner's plus
  // is the planner's own field, so the capture is the plus of the home screen.
  if (isMobile) {
    await hand.tap(
      page.getByRole('navigation', { name: 'Hauptnavigation' }).last().locator('a[href="/"]'),
      'Leiste Übersicht',
    );
    await expect(page).toHaveURL(/\/$/);
  }
  await hand.tap(
    page.getByRole('button', { name: /^(Neu: etwas eintragen|Neu eintragen)$/ }).first(),
    'Neu eintragen',
  );
  hand.forms += 1;
  const input = page.getByRole('textbox', { name: 'Was möchtest du festhalten?' });
  hand.fields += 1;
  await hand.fill(input, DUMP.join('\n'), '12 Zeilen getippt', { lines: DUMP.length });
  await expect(page.getByTestId('capture-row')).toHaveCount(DUMP.length);
  const guessed = await page
    .getByTestId('capture-row-target')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-type') ?? ''));
  // Each line whose guessed target is not its kind: the target, then the right one (two handles, one field).
  const want: Record<string, string> = {
    Milch: 'Einkauf',
    Spülmittel: 'Einkauf',
    'Batterien AA': 'Einkauf',
    'Idee: Regal im Flur': 'Notiz',
  };
  const typeOf: Record<string, string> = { Einkauf: 'list', Notiz: 'note' };
  for (const [i, line] of DUMP.entries()) {
    const label = want[line];
    if (!label || guessed[i] === typeOf[label]) continue;
    await hand.tap(page.getByTestId('capture-row-target').nth(i), `Ziel von „${line}“`, line);
    hand.fields += 1;
    await hand.choose(page.getByTestId('capture-row-type'), label, `Ziel ${label}`, line);
    await expect(page.getByTestId('capture-row-target').nth(i)).toHaveAttribute(
      'data-type',
      typeOf[label]!,
    );
  }
  await hand.tap(page.getByRole('button', { name: /^Alle speichern/ }), 'Alle speichern');
  await expect(page.getByText(/Dinge gespeichert/)).toBeVisible();
  // The shopping list into the plan: Listen · „In den Plan“ in the list's first line (P23; one row for the list).
  await go(hand, page, isMobile, 'lists');
  await expect(page.getByText('Milch', { exact: true }).first()).toBeVisible();
  await hand.tap(page.getByTestId('lists-to-plan'), 'In den Plan');
  await expect(page.getByTestId('lists-to-plan')).toHaveCount(0);
  // The note into the plan: Notizen · the page's ⋯ · „In den Plan“ · its dialog (a ToDo that links the note).
  const note = 'Idee: Regal im Flur';
  await go(hand, page, isMobile, 'notes', note);
  const pageRow = page
    .locator('main')
    .getByRole('button', { name: note, exact: true })
    .or(page.locator('main').getByRole('link', { name: note, exact: true }))
    .first();
  await expect(pageRow).toBeVisible();
  const pageMenu = page.locator('main').getByRole('button', { name: 'Seite: weitere Aktionen' });
  if (!(await appears(pageMenu.first()))) await hand.tap(pageRow, 'Seite öffnen', note);
  await hand.tap(pageMenu.first(), 'Seite ⋯', note);
  await hand.tap(page.getByRole('menuitem', { name: /^In den Plan/ }), 'In den Plan', note);
  const planDialog = page.getByRole('dialog', { name: 'In den Plan' });
  await expect(planDialog).toBeVisible();
  hand.forms += 1;
  await hand.tap(
    planDialog.getByRole('button', { name: /^In den Plan/ }).last(),
    'In den Plan (Dialog)',
    note,
  );
  await expect(planDialog).toHaveCount(0);
  // The link: the Merkliste offers „In den Plan“ only for what is no plain link (`bookmarks/plannable.ts`).
  await go(hand, page, isMobile, 'planner');
  const after = await plannerRows(page);
  const switches = hand.moduleSwitches;
  const k = await kinds(page);
  record(
    info,
    name,
    {
      rows: after.all,
      moduleSwitches: switches,
      taps: hand.taps,
      perThing: hand.perThing,
      forms: hand.forms,
      fields: hand.fields,
      rightKind: k.rightKind,
      linkedToPlan: k.linkedToPlan,
    },
    { rows: after, guessed, places: hand.places, path: hand.path, ...k },
  );
});
