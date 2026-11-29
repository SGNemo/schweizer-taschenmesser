import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { backSettled, dismissNotices } from '../helpers';

/**
 * Use case „Geld im Blick“: one invented month of one person – salary 2.400,00 € on the 1st, rent 780,00 €, four
 * subscriptions, three open invoices (one two days overdue), two budgets (Lebensmittel 350 €, Freizeit 120 €), 25
 * bookings on a giro and a cash account, a weekly vegetable box as the one repeating booking still due this month.
 * Thursday 2026-11-12 is „today“; every row goes straight into IndexedDB. Measured on the phone (pixel-7, 412 px) and
 * the desktop (desktop-chrome at 1920 × 1080), each from the overview (home). The overview has two views (the switch
 * in its head; `tm-home-view` in localStorage, `'all'` = „Ausführlich“, absent = „Ruhig“, the view of a fresh install).
 * The design counts its paths from „Ausführlich“ and keeps „Ruhig“ at one card, the money card one tap away behind
 * „Mehr anzeigen“. So A, B and C are measured twice: `taps` from „Ausführlich“ (seeded in localStorage, nothing
 * tapped to get there) and `tapsFromCalm`, the same path from „Ruhig“ with the tap on „Mehr anzeigen“ counted where the
 * path needs it (A today goes through „Neu“, which needs no fold opened). „Mehr anzeigen“ switches the view to
 * „Ausführlich“ and stores it; whether it stays open after a reload is measured in B (`moreStaysOpen`,
 * `MORE_STAYS_OPEN`). D and E start from „Ruhig“:
 *  - A „Ausgabe 12,90 € eintragen“: the shortest way that stores the expense – the amount field of the overview's card
 *    „Geld“ plus Enter once that card exists (the design), else today's global „Neu“,
 *  - B „Was ist heute frei?“: the designed card „Geld“ (label „Noch frei“, switch on „Heute“) counts as „ja“; without it
 *    the word „nicht möglich“, and measured is the nearest figure, „Frei bis Monatsende“ (the month card),
 *  - C „Kann ich mir 60 € leisten?“: the designed entry „Geht das?“ counts as „ja“; without it „nicht möglich“, and
 *    measured is the nearest way, reading „Frei bis Monatsende“ and the rest of the Freizeit budget in euros,
 *  - D „Kontoauszug einlesen“: a CSV of six rows (two of them bookings already stored) through today's import up to
 *    the bookings being saved; `duplicates` = rows the preview names as already there,
 *  - E „Was zählt Frei bis Monatsende?“: the figure the card shows, held against candidate formulas built from the
 *    seed; `FREE_INCLUDES` names what it contains, asserted (a package that changes the formula updates it).
 * Per path the script counts `taps` (and for A–C `tapsFromCalm`): handles (a tap, a typed line, a chosen file each
 * count one; a scroll is not counted), and `moduleSwitches` (module routes passed after the overview, from
 * „Ausführlich“). A thing that cannot be done today is the word „nicht möglich“.
 *
 * `IST` is the measured state per path and project; `TARGET` is the designed path (declared, binding only once a build
 * PR moves `IST` there). A figure is asserted against the better of its `IST` and – once reached – its `TARGET` (lower
 * is better, except `HIGHER`); a word equals its `IST`. `MEASURE=1` only measures. Facts (the click path) land beside
 * the table in `test-results/usecase-geld-im-blick/`.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/geld-im-blick.spec.ts --trace off
 */

const OUT = 'test-results/usecase-geld-im-blick';
const TODAY = '2026-11-12'; // Thursday

type Figures = Record<string, number | string>;

/** Higher is better for these; every other count is better lower. */
const HIGHER = ['duplicates'];

/**
 * The measured state, 2026-11-28 on `develop` (8d1eb56fb). A: the global „Neu“, one typed line „Bäckerei 12,90“ (the
 * field reads it as an expense by itself), „Speichern“, then „Buchen“ (finance entries only after a confirmation); a
 * bare „12,90“ is refused („Der Eintrag ist unvollständig“), and the booking gets no category; „Neu“ is the same from
 * both views. B and C: in „Ausführlich“ the month card shows „Frei bis Monatsende“ at once; in „Ruhig“ the money cards
 * wait behind „Mehr anzeigen“ (one tap more); the budget card shows percent only, the euros left are on the Budgets
 * page (one tap, one module switch). „Mehr anzeigen“ stays open after a reload (`MORE_STAYS_OPEN`). D: Finanzen ·
 * „Weitere Aktionen“ · „Importieren“ · „Kontoauszug importieren“ · „Datei wählen …“ · the file · „6 Einträge
 * importieren“; the two bookings already stored are not recognised (the key holds the purpose, a booking typed by hand
 * has none), so they are stored twice. D since finance & saving package 4a (2026-11-29), counted from the Buchungen
 * tab with the account remembered: the desktop drops the file on the page and taps „Übernehmen“ (2), the phone taps
 * „Datei einlesen“, picks the file and taps „Übernehmen“ (3); both stored bookings are joined with their bank rows,
 * none is stored twice.
 */
// prettier-ignore
const IST: Record<string, Figures> = {
  'A Ausgabe eintragen · desktop-chrome': { taps: 2, tapsFromCalm: 3, amountOnly: 'ja', categorised: 'nein' },
  'A Ausgabe eintragen · pixel-7': { taps: 2, tapsFromCalm: 3, amountOnly: 'ja', categorised: 'nein' },
  'B Heute frei · desktop-chrome': { freeToday: 'ja', taps: 0, tapsFromCalm: 1, moreStaysOpen: 'ja' },
  'B Heute frei · pixel-7': { freeToday: 'ja', taps: 0, tapsFromCalm: 1, moreStaysOpen: 'ja' },
  'C 60 € leistbar · desktop-chrome': { canIAfford: 'nicht möglich', taps: 1, tapsFromCalm: 2, moduleSwitches: 1 },
  'C 60 € leistbar · pixel-7': { canIAfford: 'nicht möglich', taps: 1, tapsFromCalm: 2, moduleSwitches: 1 },
  'D Kontoauszug einlesen · desktop-chrome': { taps: 2, duplicates: 2, doubled: 0 },
  'D Kontoauszug einlesen · pixel-7': { taps: 3, duplicates: 2, doubled: 0 },
};

/**
 * The designed path, counted from „Ausführlich“ (`taps`); from „Ruhig“ (`tapsFromCalm`) the tap on „Mehr anzeigen“
 * comes first, since the calm view keeps one card: A type the amount into the field of the overview's card „Geld“,
 * press Enter (two handles, no dialog, no module); B the card „Geld“ shows „Noch frei“ with „Heute“ chosen, no handle;
 * C open „Geht das?“, type the amount; D both stored bookings recognised, counted per project: the desktop drops the
 * file on the finance page and confirms „Übernehmen“ (two handles), the phone taps „Datei einlesen“, picks the file and
 * confirms „Übernehmen“ (three handles; sharing from the banking app would be two, but the measured path is the picker).
 */
// prettier-ignore
const TARGET: Record<string, Figures> = {
  'A Ausgabe eintragen · desktop-chrome': { taps: 2, tapsFromCalm: 3, amountOnly: 'ja' },
  'A Ausgabe eintragen · pixel-7': { taps: 2, tapsFromCalm: 3, amountOnly: 'ja' },
  'B Heute frei · desktop-chrome': { freeToday: 'ja', taps: 0, tapsFromCalm: 1 },
  'B Heute frei · pixel-7': { freeToday: 'ja', taps: 0, tapsFromCalm: 1 },
  'C 60 € leistbar · desktop-chrome': { canIAfford: 'ja', taps: 2, tapsFromCalm: 3, moduleSwitches: 0 },
  'C 60 € leistbar · pixel-7': { canIAfford: 'ja', taps: 2, tapsFromCalm: 3, moduleSwitches: 0 },
  'D Kontoauszug einlesen · desktop-chrome': { taps: 2, duplicates: 2, doubled: 0 },
  'D Kontoauszug einlesen · pixel-7': { taps: 3, duplicates: 2, doubled: 0 },
};

/**
 * What „Noch frei“ (the overview's card „Geld“, finance & saving package 1) contains, read against the seed (path E),
 * measured 2026-11-28: today's balance of every account that counts, minus the subscription charges, the open invoices
 * (overdue ones too) and the repeating expenses due up to the horizon (the day before the next salary; the month's end
 * with a salary on the 1st). An expected salary never counts: the late variant (due 15 November) counts up to the 14th
 * (1.573,42 € instead of 1.268,64 € to the month's end). Not in it: the budgets' rest. The finance page's head shows
 * the card's „Heute“ (one formula, `modules/finance/free.ts`).
 */
const FREE_INCLUDES: Record<string, 'ja' | 'nein'> = {
  giroBalance: 'ja',
  cashAccount: 'ja',
  subscriptionsDue: 'ja',
  openInvoices: 'ja',
  overdueInvoices: 'ja',
  repeatingBookings: 'ja',
  budgetRest: 'nein',
  pendingSalary: 'nein',
  sameAsAvailable: 'ja',
};

/**
 * Whether „Mehr anzeigen“ stays open after a reload, measured 2026-11-28 (path B): it does – the button sets the view
 * to „Ausführlich“ and stores that (`tm-home-view`), so the calm view comes back only through the switch.
 */
const MORE_STAYS_OPEN: 'ja' | 'nein' = 'ja';

/** The overview's two views: `all` = „Ausführlich“, `calm` = „Ruhig“ (`stores/ui.ts`, localStorage `tm-home-view`). */
type View = 'all' | 'calm';
const HOME_VIEW_KEY = 'tm-home-view';

const base = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

/** The default categories with their fixed ids (`modules/finance/repo.ts`), so the page adds none. */
const CATEGORIES = [
  ['cat-food', 'Lebensmittel', 'expense'],
  ['cat-home', 'Wohnen', 'expense'],
  ['cat-mobility', 'Mobilität', 'expense'],
  ['cat-leisure', 'Freizeit', 'expense'],
  ['cat-health', 'Gesundheit', 'expense'],
  ['cat-subs', 'Abos', 'expense'],
  ['cat-invoices', 'Rechnungen', 'expense'],
  ['cat-other', 'Sonstiges', 'expense'],
  ['cat-salary', 'Gehalt', 'income'],
  ['cat-side-job', 'Nebenjob', 'income'],
  ['cat-grant', 'BAföG / Stipendium', 'income'],
  ['cat-income-other', 'Sonstige Einnahmen', 'income'],
] as const;

const ACCOUNTS = [
  { id: 'acc-main', name: 'Girokonto', openingBalanceMinor: 41235, order: 0, kind: 'checking' },
  { id: 'acc-cash', name: 'Bargeld', openingBalanceMinor: 8000, order: 1, kind: 'cash' },
];

/** The month's 25 bookings (invented): date, payee, category, cents, account, kind, repeat. */
const TX: [string, string, string, number, string, string?, string?][] = [
  ['2026-11-01', 'Musterfirma GmbH', 'cat-salary', 240000, 'acc-main', 'income', 'monthly'],
  ['2026-11-01', 'Hausverwaltung Beispiel', 'cat-home', 78000, 'acc-main', 'expense', 'monthly'],
  ['2026-11-02', 'Frischmarkt Nord', 'cat-food', 3470, 'acc-main'],
  ['2026-11-03', 'Streamly', 'cat-subs', 1299, 'acc-main'],
  ['2026-11-03', 'Bäckerei Kornfeld', 'cat-food', 640, 'acc-cash'],
  ['2026-11-04', 'Tankstelle Am Ring', 'cat-mobility', 5230, 'acc-main'],
  ['2026-11-04', 'Drogerie Blütenweiß', 'cat-other', 1185, 'acc-main'],
  ['2026-11-05', 'Frischmarkt Nord', 'cat-food', 4720, 'acc-main'],
  ['2026-11-05', 'Kino Lichtspiel', 'cat-leisure', 1800, 'acc-main'],
  ['2026-11-06', 'Apotheke Löwenzahn', 'cat-health', 995, 'acc-main'],
  ['2026-11-06', 'Bäckerei Kornfeld', 'cat-food', 480, 'acc-cash'],
  ['2026-11-07', 'Biomarkt Grünhof', 'cat-food', 2860, 'acc-main'],
  ['2026-11-07', 'Café Milchschaum', 'cat-leisure', 720, 'acc-cash'],
  ['2026-11-08', 'Buchladen Seitenweise', 'cat-leisure', 1699, 'acc-main'],
  ['2026-11-08', 'Frischmarkt Nord', 'cat-food', 2215, 'acc-main'],
  // The one repeating booking still due this month: 16., 23. and 30. November.
  ['2026-11-09', 'Gemüsekiste Hofgut', 'cat-food', 1850, 'acc-main', 'expense', 'weekly'],
  ['2026-11-09', 'Kletterhalle Griffig', 'cat-leisure', 1400, 'acc-main'],
  ['2026-11-10', 'Bäckerei Kornfeld', 'cat-food', 560, 'acc-cash'],
  ['2026-11-10', 'Verkehrsbetriebe Musterstadt', 'cat-mobility', 4900, 'acc-main'],
  ['2026-11-10', 'Frischmarkt Nord', 'cat-food', 3945, 'acc-main'],
  ['2026-11-11', 'Pizzeria Da Esempio', 'cat-leisure', 2350, 'acc-main'],
  ['2026-11-11', 'Baumarkt Schraubwerk', 'cat-home', 3180, 'acc-main'],
  ['2026-11-11', 'Wochenmarkt Stand 12', 'cat-food', 830, 'acc-cash'],
  ['2026-11-12', 'Bäckerei Kornfeld', 'cat-food', 390, 'acc-cash'],
  ['2026-11-12', 'Frischmarkt Nord', 'cat-food', 2675, 'acc-main'],
];
const TXS = TX.map(([date, payee, categoryId, amountMinor, accountId, kind, repeat], i) => ({
  id: `tx${String(i + 1).padStart(2, '0')}`,
  date,
  payee,
  categoryId,
  amountMinor,
  accountId,
  kind: kind ?? 'expense',
  ...(repeat ? { repeat } : {}),
}));
const SALARY_ID = 'tx01';
/** The late-salary variant (path E): the salary series' last booked occurrence; the next is due 2026-11-15. */
const LATE_SALARY_DATE = '2026-10-15';

/** Monthly; Streamly was charged on the 3rd, the other three are still due this month. */
const SUBS = (
  [
    ['s1', 'Streamly', 1299, '2026-01-03'],
    ['s2', 'Tonwerk', 999, '2026-01-15'],
    ['s3', 'Wolkenplatz', 299, '2026-01-20'],
    ['s4', 'Fitwerk', 2990, '2026-01-28'],
  ] as const
).map(([id, name, amountMinor, startDate]) => ({
  id,
  name,
  amountMinor,
  startDate,
  recurrence: { freq: 'monthly', interval: 1 },
  active: true,
}));
const INVOICES = [
  { id: 'i1', payee: 'Stadtwerke Musterstadt', amountMinor: 8640, dueDate: '2026-11-17' },
  { id: 'i2', payee: 'Zahnarzt Dr. Beispiel', amountMinor: 12000, dueDate: '2026-11-24' },
  { id: 'i3', payee: 'Radladen Kette & Co', amountMinor: 4500, dueDate: '2026-11-10' },
].map((i) => ({ ...i, status: 'open' }));
const BUDGETS = [
  { id: 'b1', categoryId: 'cat-food', monthlyLimitMinor: 35000 },
  { id: 'b2', categoryId: 'cat-leisure', monthlyLimitMinor: 12000 },
];

/**
 * The bank export (invented; the generic German column set the import reads without asking): six rows, two of them
 * the bookings „Tankstelle Am Ring“ (4.11.) and „Frischmarkt Nord“ (12.11.) that are already stored.
 */
const BANK_CSV = [
  'Buchungstag;Verwendungszweck;Beguenstigter/Zahlungspflichtiger;Betrag;Waehrung',
  '04.11.2026;Kartenzahlung girocard;Tankstelle Am Ring;-52,30;EUR',
  '12.11.2026;Kartenzahlung girocard;Frischmarkt Nord;-26,75;EUR',
  '11.11.2026;Kartenzahlung girocard;Kiosk Ecke Lindenweg;-4,20;EUR',
  '11.11.2026;Lastschrift Ticket;Bergbahn Beispieltal;-19,00;EUR',
  '12.11.2026;Kartenzahlung girocard;Eisdiele Polarstern;-6,50;EUR',
  '12.11.2026;Gutschrift Rueckzahlung;Versandhaus Musterpost;24,99;EUR',
].join('\n');
const BANK_DUPLICATES = 2;
/** `_meta` key of the remembered account per bank layout, and this CSV's layout key (`bankMemory.ts` `accountKeyOf`). */
const BANK_ACCOUNTS_KEY = 'finance.bankAccounts';
const BANK_LAYOUT_KEY = 'csv:5-kk78xd';

async function putMeta(page: Page, key: string, value: unknown) {
  await page.evaluate(
    ([key, value]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(['_meta'], 'readwrite');
          tx.objectStore('_meta').put({ key, value });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [key, value] as const,
  );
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

/**
 * An install in use for a while (the setup card put away) with the money modules on and the month seeded; the desktop
 * at 1920 × 1080. `view` sets the overview's view before the reload (default „Ruhig“, the view a fresh install gets;
 * `all` = „Ausführlich“, stored as the switch stores it). `lateSalary` moves the salary series to the 15th: its last
 * booked occurrence is 2026-10-15, so the next one (2026-11-15) is after today, not yet due and not booked – nothing
 * of the salary is booked in November.
 */
async function prepare(
  page: Page,
  isMobile: boolean,
  opts: { lateSalary?: boolean; view?: View } = {},
) {
  if (!isMobile) await page.setViewportSize({ width: 1920, height: 1080 });
  await page.clock.setFixedTime(new Date(`${TODAY}T09:00:00`));
  await dismissNotices(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await put(page, {
    _modules: ['finance', 'subscriptions', 'invoices', 'budgets'].map((id) => ({
      id,
      enabled: true,
      dataPolicy: null,
    })),
    finance_account: ACCOUNTS,
    finance_category: CATEGORIES.map(([id, name, kind]) => ({ id, name, kind })),
    finance_transaction: TXS.map((x) =>
      opts.lateSalary && x.id === SALARY_ID ? { ...x, date: LATE_SALARY_DATE } : x,
    ),
    subscriptions_subscription: SUBS,
    invoices_invoice: INVOICES,
    budgets_budget: BUDGETS,
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(['_meta'], 'readwrite');
          tx.objectStore('_meta').put({
            key: 'setup.state',
            value: {
              status: 'dismissed',
              doneSteps: [],
              skippedSteps: [],
              version: 1,
              checklistHidden: true,
            },
          });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.evaluate(
    ([key, view]) => {
      if (view === 'all') localStorage.setItem(key, 'all');
      else localStorage.removeItem(key);
    },
    [HOME_VIEW_KEY, opts.view ?? 'calm'] as const,
  );
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator(`[data-view="${opts.view ?? 'calm'}"]`)).toHaveCount(1);
}

class Hand {
  taps = 0;
  /** The module routes in the order the person passed them (`home` = the overview; area pages are passed). */
  places: string[] = [];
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
  async tap(target: Locator, what: string) {
    this.taps += 1;
    this.path.push(what);
    if (this.mobile) await target.tap();
    else await target.click();
  }
  /** A typed line: one handle. */
  async fill(target: Locator, text: string, what: string) {
    this.taps += 1;
    this.path.push(what);
    await target.fill(text);
  }
  /** A key pressed in a control (Enter to submit): one handle. */
  async press(target: Locator, key: string, what: string) {
    this.taps += 1;
    this.path.push(what);
    await target.press(key);
  }
  /** A file dropped on the page (desktop): one handle – the drag and the release are one gesture. */
  async drop(name: string, body: string) {
    this.taps += 1;
    this.path.push(`Datei ${name} ablegen`);
    const transfer = await this.page.evaluateHandle(
      ([name, body]) => {
        const dt = new DataTransfer();
        dt.items.add(new File([body], name, { type: 'text/csv' }));
        return dt;
      },
      [name, body] as const,
    );
    for (const type of ['dragenter', 'dragover', 'drop'])
      await this.page.dispatchEvent('main', type, { dataTransfer: transfer });
  }
  /** The control that opens the system's file picker, then the file chosen there: one handle each. */
  async file(opener: Locator, what: string, name: string, body: string) {
    const chooser = this.page.waitForEvent('filechooser');
    await this.tap(opener, what);
    this.taps += 1;
    this.path.push(`Datei ${name}`);
    await (await chooser).setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(body) });
  }
}

const AREA_PAGES = ['planen', 'geld', 'haushalt', 'wissen'];

/** The module route of a URL (`home` for the overview); undefined for an area page passed on the way. */
function placeOf(url: string): string | undefined {
  const seg = new URL(url).pathname.split('/')[1] ?? '';
  if (AREA_PAGES.includes(seg)) return undefined;
  return seg === '' ? 'home' : seg;
}

/** Whether a control shows up within a short while. */
const appears = (target: Locator, timeout = 2500) =>
  target
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);

/** The global „Neu“: the top bar on the desktop, the middle of the bottom bar on the phone. */
const newButton = (page: Page) =>
  page.getByRole('button', { name: /^Neu(: etwas eintragen| eintragen)$/ }).first();

/** The overview's designed money card: a card titled „Geld“ (the innermost one, should several wrap it). */
const moneyCard = (page: Page) =>
  page
    .locator('main')
    .locator('section, article, [role="region"]')
    .filter({ has: page.getByRole('heading', { name: 'Geld', exact: true }) })
    .last();

/** Whether the designed card is there: „Geld“ with the label „Noch frei“ and the switch on „Heute“. */
async function designedFreeToday(page: Page): Promise<boolean> {
  const card = moneyCard(page);
  const today = card
    .getByRole('button', { name: 'Heute', exact: true, pressed: true })
    .or(card.getByRole('radio', { name: 'Heute', exact: true, checked: true }))
    .or(card.getByRole('tab', { name: 'Heute', exact: true, selected: true }));
  return (
    (await appears(today.first(), 1500)) &&
    (await card.getByText('Noch frei', { exact: true }).count()) > 0
  );
}

/** The designed entry „Geht das?“ (a button or a link). */
const canIAffordEntry = (page: Page) =>
  page
    .getByRole('button', { name: 'Geht das?', exact: true })
    .or(page.getByRole('link', { name: 'Geht das?', exact: true }));

/** The calm overview's fold: one tap shows the other cards (the money cards among them). */
async function unfoldHome(hand: Hand, page: Page) {
  const more = page.getByRole('button', { name: /^Mehr anzeigen/ });
  if (await appears(more)) await hand.tap(more, 'Übersicht: Mehr anzeigen');
}

/** Finanzen through the navigation: the sidebar's link on the desktop, „Geld“ in the bottom bar on the phone. */
async function toFinance(hand: Hand, page: Page, isMobile: boolean) {
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  if (!isMobile) {
    if (!(await nav.locator('a[href="/finance"]:visible').count()))
      await hand.tap(nav.getByRole('button', { name: 'Geld auf- oder zuklappen' }), 'Bereich Geld');
    await hand.tap(nav.locator('a[href="/finance"]:visible').first(), 'Navigation Finanzen');
  } else {
    const before = page.url();
    await hand.tap(nav.last().locator('a[href="/geld"]'), 'Leiste Geld');
    await expect.poll(() => page.url()).not.toBe(before);
    // The area opens the module used last there, else its page of tiles: wait for either.
    const tile = page.locator('main a[href="/finance"]:visible').first();
    const atFinance = () => new URL(page.url()).pathname.startsWith('/finance');
    await expect.poll(async () => atFinance() || (await tile.isVisible())).toBe(true);
    if (!atFinance()) await hand.tap(tile, 'Kachel Finanzen');
  }
  await expect(page).toHaveURL(/\/finance(\?|$)/);
  await expect(page.locator('main h1')).toBeVisible();
}

const cents = (text: string) =>
  Math.round(Number(text.replace(/\./g, '').replace(',', '.').replace('−', '-')) * 100);

/** „Frei bis Monatsende“ as the month card shows it, in cents. */
async function freeShown(page: Page): Promise<number> {
  let value = NaN;
  await expect
    .poll(async () => {
      const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
      // The card "Geld" (package 1): "Gehalt kommt am 1. Dez. · 692,02 € für 19 Tage" – "Noch frei" to the horizon.
      // Before it: "Frei bis Monatsende 692,02 €" on the month card "Diesen Monat".
      const m =
        /· ([-−]?[\d.]+,\d\d) € für \d+ Tag/.exec(text) ??
        /(?:^|\s)([-−]?[\d.]+,\d\d) € für \d+ Tag/.exec(text) ??
        /Frei bis Monatsende ([-−]?[\d.]+,\d\d) €/.exec(text);
      value = m ? cents(m[1]!) : NaN;
      return Number.isFinite(value);
    })
    .toBe(true);
  return value;
}

/** The card's figure with "Heute" chosen (its default), in cents. */
async function cardToday(page: Page): Promise<number> {
  const text = (await moneyCard(page).innerText()).replace(/\s+/g, ' ');
  const m =
    /Noch frei heute: ([-−]?[\d.]+,\d\d) €/.exec(text) ?? /Heute.*?([-−]?[\d.]+,\d\d) €/.exec(text);
  return m ? cents(m[1]!) : NaN;
}

function record(info: TestInfo, name: string, figures: Figures, facts: unknown) {
  mkdirSync(OUT, { recursive: true });
  const project = info.project.name;
  const key = `${name.split(' ')[0]}-${project}`;
  writeFileSync(`${OUT}/${key}.json`, JSON.stringify({ name, project, figures }));
  writeFileSync(`${OUT}/${key}-facts.json`, JSON.stringify(facts, null, 1));
  const lines = readdirSync(OUT)
    .filter((f) => /^[A-E]-.+\.json$/.test(f) && !f.endsWith('-facts.json'))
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
 * (a build PR moves `IST` there); lower is better except for `HIGHER`. A word equals its `IST`.
 */
function reached(id: string, figures: Figures) {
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
      const bound = typeof want === 'number' && was <= want ? want : was;
      expect(got, `${id}: ${k} ≤ ${bound}`).toBeLessThanOrEqual(bound);
    }
  }
}

test.beforeEach(() => {
  test.setTimeout(180_000);
});

/** Path A once, from the given view; `stored` = the new booking. */
async function expensePath(page: Page, isMobile: boolean, view: View) {
  const known = new Set((await rows<{ id: string }>(page, 'finance_transaction')).map((x) => x.id));
  const hand = new Hand(page, isMobile);
  hand.start();
  // The designed way: the amount field of the overview's card „Geld“, then Enter. From „Ruhig“ the card waits behind
  // „Mehr anzeigen“: opened uncounted to look, counted only when the card is behind it (the global „Neu“ needs no fold).
  const cardField = moneyCard(page).getByRole('textbox', { name: 'Betrag' });
  let fromCard = await appears(cardField, 1500);
  if (!fromCard && view === 'calm') {
    const more = page.getByRole('button', { name: /^Mehr anzeigen/ });
    if (await appears(more)) {
      await more.click();
      fromCard = await appears(cardField, 1500);
      if (fromCard) {
        hand.taps += 1;
        hand.path.push('Übersicht: Mehr anzeigen');
      }
    }
  }
  if (fromCard) {
    await hand.fill(cardField, '12,90', 'Karte Geld: Betrag „12,90“');
    await hand.press(cardField, 'Enter', 'Enter');
  } else {
    await hand.tap(newButton(page), 'Neu');
    const dialog = page.getByRole('dialog', { name: 'Neu eintragen' });
    const field = dialog.getByRole('textbox', { name: 'Was möchtest du festhalten?' });
    await hand.fill(field, 'Bäckerei 12,90', 'Zeile „Bäckerei 12,90“');
    // The field reads the line as an expense by itself; the choice is tapped only when it did not.
    await expect(dialog.getByText(/Ausgabe 12,90\s€/).first()).toBeVisible();
    const expense = dialog.getByRole('radio', { name: 'Ausgabe' });
    if (!(await expense.isChecked())) await hand.tap(expense, 'Ausgabe');
    await hand.tap(dialog.getByRole('button', { name: 'Speichern', exact: true }), 'Speichern');
    const confirm = dialog.getByRole('button', { name: 'Buchen', exact: true });
    if (await appears(confirm)) await hand.tap(confirm, 'Buchen');
    await expect(dialog).toHaveCount(0);
  }
  type Booking = { id: string; amountMinor: number; kind: string; categoryId?: string };
  let stored: Booking[] = [];
  await expect
    .poll(async () => {
      stored = (await rows<Booking & { date: string }>(page, 'finance_transaction')).filter(
        (x) => !known.has(x.id) && x.amountMinor === 1290 && x.date === TODAY,
      );
      return stored.length;
    })
    .toBe(1);
  expect(stored[0]!.kind).toBe('expense');
  expect((await rows(page, 'finance_transaction')).length).toBe(known.size + 1);
  return { hand, fromCard, stored: stored[0]!, places: [...hand.places] };
}

test('A Ausgabe eintragen', async ({ page, isMobile }, info) => {
  const name = 'A Ausgabe eintragen';
  await prepare(page, isMobile, { view: 'all' });
  const full = await expensePath(page, isMobile, 'all');
  // The card takes the bare amount by design. Else – not counted, after the path (the dialog keeps the last choice):
  // does the „Neu“ field take the bare amount once „Ausgabe“ is chosen?
  let amountOnly: 'ja' | 'nein' = 'ja';
  if (!full.fromCard) {
    await newButton(page).click();
    const probe = page.getByRole('dialog', { name: 'Neu eintragen' });
    await probe.getByRole('radio', { name: 'Ausgabe' }).click();
    await probe.getByRole('textbox', { name: 'Was möchtest du festhalten?' }).fill('12,90');
    await probe.getByRole('button', { name: 'Speichern', exact: true }).click();
    const refused = await appears(probe.getByRole('alert'), 1500);
    const takes = !refused && (await appears(probe.getByRole('button', { name: 'Buchen' }), 1500));
    amountOnly = takes ? 'ja' : 'nein';
    await probe.getByRole('button', { name: 'Abbrechen', exact: true }).click();
    await expect(probe).toHaveCount(0);
  }
  await backSettled(page);
  await prepare(page, isMobile, { view: 'calm' });
  const calm = await expensePath(page, isMobile, 'calm');

  record(
    info,
    name,
    {
      taps: full.hand.taps,
      tapsFromCalm: calm.hand.taps,
      amountOnly,
      categorised: full.stored.categoryId ? 'ja' : 'nein',
    },
    {
      path: full.hand.path,
      pathFromCalm: calm.hand.path,
      places: full.places,
      fromCard: full.fromCard,
      stored: full.stored,
    },
  );
});

/** Path B once, from the given view. */
async function freeTodayPath(page: Page, isMobile: boolean) {
  const hand = new Hand(page, isMobile);
  hand.start();
  // The designed card: „Geld“ on the overview, „Noch frei“ with „Heute“ chosen – the figure without a handle (from
  // „Ruhig“ behind „Mehr anzeigen“).
  let designed = await designedFreeToday(page);
  if (!designed) {
    await unfoldHome(hand, page);
    designed = hand.taps > 0 && (await designedFreeToday(page));
  }
  if (designed) return { hand, freeToday: 'ja', free: NaN };
  const first = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  if (!/Frei bis Monatsende/.test(first)) await unfoldHome(hand, page);
  const free = await freeShown(page);
  // Else a money figure for today („heute frei“, „je Tag“) on the overview: there is none (the Budgets page's „Noch je
  // Tag“ covers the budget categories only and is not on the overview).
  const home = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  const freeToday = /heute frei|frei heute|je Tag|pro Tag/i.test(home) ? 'ja' : 'nicht möglich';
  return { hand, freeToday, free };
}

test('B Heute frei', async ({ page, isMobile }, info) => {
  const name = 'B Heute frei';
  await prepare(page, isMobile, { view: 'all' });
  const full = await freeTodayPath(page, isMobile);
  await prepare(page, isMobile, { view: 'calm' });
  const calm = await freeTodayPath(page, isMobile);
  expect(calm.freeToday).toBe(full.freeToday);
  // Not counted: does „Mehr anzeigen“ stay open after a reload?
  const opened = calm.hand.path.includes('Übersicht: Mehr anzeigen');
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  const viewAfter = await page.locator('[data-view]').first().getAttribute('data-view');
  const foldBack = await appears(page.getByRole('button', { name: /^Mehr anzeigen/ }));
  const moreStaysOpen = opened && viewAfter === 'all' && !foldBack ? 'ja' : 'nein';
  expect(moreStaysOpen, '„Mehr anzeigen“ after a reload').toBe(MORE_STAYS_OPEN);
  record(
    info,
    name,
    {
      freeToday: full.freeToday,
      taps: full.hand.taps,
      tapsFromCalm: calm.hand.taps,
      moreStaysOpen,
    },
    {
      path: full.hand.path,
      pathFromCalm: calm.hand.path,
      freeUntilMonthEnd: full.free,
      viewAfterReload: viewAfter,
    },
  );
});

/** Path C once, from the given view. */
async function affordPath(page: Page, isMobile: boolean) {
  const hand = new Hand(page, isMobile);
  hand.start();
  // The designed entry „Geht das?“, on the overview as it opens (or behind the fold, checked below).
  let entry = (await canIAffordEntry(page).count()) > 0;
  // The nearest way: „Frei bis Monatsende“ on the month card, then the Freizeit budget's rest in euros (the overview's
  // budget card shows percent only; the rest in euros is on the Budgets page).
  if (!entry) await unfoldHome(hand, page);
  entry ||= (await canIAffordEntry(page).count()) > 0;
  const canIAfford = entry ? 'ja' : 'nicht möglich';
  const free = await freeShown(page);
  const restLine = /Freizeit [\d.,]+ € von [\d.,]+ € · noch ([\d.,]+) €/;
  const home = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  if (!restLine.test(home)) {
    await hand.tap(
      page.getByRole('link', { name: /^Budgets( & Sparziele)?$/ }).first(),
      'Karte Budgets & Sparziele',
    );
    await expect(page).toHaveURL(/\/budgets/);
  }
  let rest = NaN;
  await expect
    .poll(async () => {
      const m = restLine.exec((await page.locator('main').innerText()).replace(/\s+/g, ' '));
      rest = m ? cents(m[1]!) : NaN;
      return Number.isFinite(rest);
    })
    .toBe(true);
  expect(rest).toBe(12000 - (1800 + 720 + 1699 + 1400 + 2350));
  // Read now: the hand keeps listening while the next run prepares the page.
  return {
    hand,
    canIAfford,
    free,
    rest,
    moduleSwitches: hand.moduleSwitches,
    places: [...hand.places],
  };
}

test('C 60 € leistbar', async ({ page, isMobile }, info) => {
  const name = 'C 60 € leistbar';
  await prepare(page, isMobile, { view: 'all' });
  const full = await affordPath(page, isMobile);
  await prepare(page, isMobile, { view: 'calm' });
  const calm = await affordPath(page, isMobile);
  expect(calm.canIAfford).toBe(full.canIAfford);
  record(
    info,
    name,
    {
      canIAfford: full.canIAfford,
      taps: full.hand.taps,
      tapsFromCalm: calm.hand.taps,
      moduleSwitches: full.moduleSwitches,
    },
    {
      path: full.hand.path,
      pathFromCalm: calm.hand.path,
      places: full.places,
      placesFromCalm: calm.places,
      freeUntilMonthEnd: full.free,
      leisureRest: full.rest,
    },
  );
});

test('D Kontoauszug einlesen', async ({ page, isMobile }, info) => {
  const name = 'D Kontoauszug einlesen';
  await prepare(page, isMobile);
  // The account this bank layout goes to was remembered by an earlier import (device-local, package 4a).
  await putMeta(page, BANK_ACCOUNTS_KEY, { [BANK_LAYOUT_KEY]: 'acc-main' });
  const before = (await rows(page, 'finance_transaction')).length;
  // Counted from the finance page's Buchungen: the desktop drops the file, the phone picks it.
  await page.goto('/finance?tab=transactions');
  await expect(page.locator('main h1')).toBeVisible();
  const hand = new Hand(page, isMobile);
  hand.start();
  if (isMobile)
    await hand.file(
      page.getByRole('button', { name: 'Datei einlesen' }),
      'Datei einlesen',
      'umsaetze.csv',
      BANK_CSV,
    );
  else await hand.drop('umsaetze.csv', BANK_CSV);
  const line = page.getByTestId('import-line');
  await expect(line).toHaveAttribute('data-state', 'ready', { timeout: 15_000 });
  const joined = /(\d+) mit eigenen Einträgen zusammengeführt/.exec(await line.innerText());
  const duplicates = joined ? Number(joined[1]) : 0;
  await hand.tap(line.getByRole('button', { name: 'Übernehmen', exact: true }), 'Übernehmen');
  await expect(line).toHaveAttribute('data-state', 'done');
  await expect(line).toContainText('6 Buchungen übernommen.');
  type Booking = { payee?: string; date: string };
  let after: Booking[] = [];
  await expect
    .poll(async () => {
      after = await rows<Booking>(page, 'finance_transaction');
      return after.length - before;
    })
    .toBe(6 - duplicates);
  const stored = (payee: string, date: string) =>
    after.filter((x) => x.payee?.startsWith(payee) && x.date === date).length;
  const doubled = [
    stored('Tankstelle Am Ring', '2026-11-04'),
    stored('Frischmarkt Nord', '2026-11-12'),
  ].filter((n) => n > 1).length;
  expect(doubled).toBe(BANK_DUPLICATES - duplicates);
  record(
    info,
    name,
    { taps: hand.taps, duplicates, doubled },
    { path: hand.path, places: hand.places, saved: after.length - before },
  );
});

test('E Was zählt Frei bis Monatsende', async ({ page, isMobile }, info) => {
  // What the seed gives, in cents, as of today.
  const signed = (x: (typeof TXS)[number]) =>
    x.kind === 'income' ? x.amountMinor : -x.amountMinor;
  // The same in both variants: the salary is booked once before today (1 November, or 15 October when late).
  const balanceOf = (acc: string) =>
    ACCOUNTS.find((a) => a.id === acc)!.openingBalanceMinor +
    TXS.filter((x) => x.accountId === acc && x.date <= TODAY).reduce((n, x) => n + signed(x), 0);
  // What is due from today to `to` ('YYYY-MM-DD'): the card counts up to the day before the next salary (its horizon).
  const subsTo = (to: string) =>
    SUBS.filter((s) => {
      const d = `2026-11-${s.startDate.slice(8)}`;
      return d > TODAY && d <= to;
    }).reduce((n, s) => n + s.amountMinor, 0);
  const invoicesTo = (to: string) =>
    INVOICES.filter((i) => i.dueDate <= to).reduce((n, i) => n + i.amountMinor, 0);
  const notOverdueTo = (to: string) =>
    INVOICES.filter((i) => i.dueDate >= TODAY && i.dueDate <= to).reduce(
      (n, i) => n + i.amountMinor,
      0,
    );
  // The weekly box: 16., 23. and 30. November.
  const repeatingTo = (to: string) =>
    ['2026-11-16', '2026-11-23', '2026-11-30'].filter((d) => d <= to).length * 1850;
  const spent = (cat: string) =>
    TXS.filter((x) => x.categoryId === cat).reduce((n, x) => n + x.amountMinor, 0);
  const budgetRest = BUDGETS.reduce(
    (n, b) => n + Math.max(0, b.monthlyLimitMinor - spent(b.categoryId)),
    0,
  );
  const candidates = (to = '2026-11-30'): Record<string, number> => {
    const giro = balanceOf('acc-main');
    const all = giro + balanceOf('acc-cash');
    const subs = subsTo(to);
    const invoices = invoicesTo(to);
    const notOverdue = notOverdueTo(to);
    const repeating = repeatingTo(to);
    return {
      Kontostand: all,
      'Kontostand − Abos': all - subs,
      'Kontostand − Rechnungen': all - invoices,
      'Kontostand − wiederkehrend': all - repeating,
      'Kontostand − Abos − Rechnungen': all - subs - invoices,
      'Kontostand − Abos − Rechnungen − wiederkehrend': all - subs - invoices - repeating,
      'Kontostand − Abos − nicht überfällige Rechnungen − wiederkehrend':
        all - subs - notOverdue - repeating,
      'Girokonto − Abos − Rechnungen − wiederkehrend': giro - subs - invoices - repeating,
      'Kontostand − Abos − Rechnungen − wiederkehrend − Budgetrest':
        all - subs - invoices - repeating - budgetRest,
      // The late variant's salary due on 15 November, not yet booked.
      'Kontostand + erwartetes Gehalt − Abos − Rechnungen − wiederkehrend':
        all + 240000 - subs - invoices - repeating,
    };
  };
  const match = (shown: number, to?: string) =>
    Object.entries(candidates(to))
      .filter(([, v]) => v === shown)
      .map(([k]) => k);

  await prepare(page, isMobile);
  await unfoldHome(new Hand(page, isMobile), page);
  const shown = await freeShown(page);
  // "the same as available": the finance page's head is the card's "Heute" (one formula, package 1).
  const cardFigure = await cardToday(page);
  await page.goto('/finance');
  const hero = page.getByTestId('hero');
  await expect(hero).toBeVisible();
  const heroText = (await hero.innerText()).replace(/\s+/g, ' ');
  const heroMatch = /([-−]?[\d.]+,\d\d) €/.exec(heroText);
  const available = heroMatch ? cents(heroMatch[1]!) : NaN;
  const matched = match(shown);

  // The variant: a salary that comes later in the month. The series' last booking is 15 October, so the 15 November
  // one is due after today and stays unbooked (the module start books only what is due); nothing of it is booked in
  // November. The same browser context, so the salary row is overwritten.
  const late = await page.context().newPage();
  await prepare(late, isMobile, { lateSalary: true });
  await unfoldHome(new Hand(late, isMobile), late);
  const shownLate = await freeShown(late);
  // The late salary is due on 15 November: the card counts up to the 14th (its horizon), and never the salary.
  const matchedLate = match(shownLate, '2026-11-14');
  type Booking = { id: string; date: string; payee?: string; repeat?: string };
  const salaries = (await rows<Booking>(late, 'finance_transaction')).filter(
    (x) => x.payee === 'Musterfirma GmbH',
  );
  await late.close();
  expect(
    salaries.map((x) => [x.date, x.repeat]),
    'the late salary: only the October booking, still the series head',
  ).toEqual([[LATE_SALARY_DATE, 'monthly']]);

  const has = (part: string) => (matched.some((m) => m.includes(part)) ? 'ja' : 'nein');
  const includes: Record<string, 'ja' | 'nein'> = {
    giroBalance: matched.length > 0 ? 'ja' : 'nein',
    cashAccount: has('Kontostand'),
    subscriptionsDue: has('Abos'),
    openInvoices: has('Rechnungen'),
    overdueInvoices: matched.some((m) => m.includes('Rechnungen') && !m.includes('überfällige'))
      ? 'ja'
      : 'nein',
    repeatingBookings: has('wiederkehrend'),
    budgetRest: has('Budgetrest'),
    pendingSalary: matchedLate.some((m) => m.includes('erwartetes Gehalt')) ? 'ja' : 'nein',
    sameAsAvailable: available === cardFigure ? 'ja' : 'nein',
  };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    `${OUT}/E-${info.project.name}-facts.json`,
    JSON.stringify(
      {
        shown,
        shownLate,
        available,
        cardFigure,
        matched,
        matchedLate,
        candidates: candidates(),
        candidatesLate: candidates('2026-11-14'),
      },
      null,
      1,
    ),
  );
  console.log('E', info.project.name, JSON.stringify({ shown, shownLate, available, includes }));
  expect(matched, 'one formula explains the figure').toHaveLength(1);
  // Up to the 14th nothing but the overdue invoice is due, so several candidates give the same sum: the formula is
  // among them, the expected salary is not.
  expect(matchedLate, 'the formula explains the figure with the salary still to come').toContain(
    'Kontostand − Abos − Rechnungen − wiederkehrend',
  );
  expect(includes).toEqual(FREE_INCLUDES);
});
