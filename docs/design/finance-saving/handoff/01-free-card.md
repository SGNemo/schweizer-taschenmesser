# Handoff 1 – the number, the card "Geld", recording; all contracts

**Scope:** one pure `free.ts` behind every free-money figure, the overview card `finance:free` (direction A) with recording in one grip, the sheet "So entsteht die Zahl", incomes that wait for "Ist da", and every contract of [00-common](00-common.md). Concept [§1–§3, §8, §9](../CONCEPT.md); words COPY §1–§3; A11Y §1–§3; mockups `p2-card` (A states), `p2-formula`, `p3-card-states`.

## Files to touch

| File | Change |
| --- | --- |
| `modules/finance/free.ts` **new** | `computeFree(input: FreeInput): FreeResult` (below); `mainIncomeOf()`, `horizonOf()`, `chargeCovered()`, `isPlannedItem()` (the one "counts once" predicate, CONCEPT §1.2; built on `chargeAlreadyBooked` `subscriptionLink.ts:86` + `sourceRef`) and `paidByBooking(invoice, booking)` – the one "paid by a booking" rule of CONCEPT §1.2 (amount = rest; reference in the purpose or payee word in the text; date from the invoice's date to deadline + 14 days), reused by 4a; `periodRestAt(input)` (CONCEPT §1.1: max(0, the figure just before the settle – Noch frei, or Noch da while waiting)) |
| `modules/finance/capture.ts` **new** | `readCapture(text)` → `{ amountMinor, payee? }` via `parseCapture('$ ' + text, …)` (`quickCapture/parser/index.ts:181`, prefix `$` :45, bare amount allowed); `guessCategory(payee, …)`: `findRule` (`rules.ts:29`, `rulesStore.loadRules`) → `lastUsedFor` (`logic.ts:192`) → `keywordCategory` (`categoryHints.ts:98`); `topCategories(txs, today, 3)` (expenses of the last 30 days; ties: most recently used, then name); an amount in another currency is refused like the quick capture refuses it today, with the same sentence |
| `modules/finance/income.ts` **new** | `mainIncomeRoot(txs)`, `pendingOccurrence(series, today)`, `settleIncome(root, due, { amountMinor, date, bankRef? })` ("Ist da" and 4a's case 3) and `unsettleIncome(root, due)` (its undo, also used by 4a's import undo); the settle stores `periodRestAt(...)` in `_meta` `finance.periodRest` (with the income id); uses `occurrenceDue` (logic.ts) |
| `modules/finance/summary.ts` | `useFree()` (inputs: `useFinanceData`, `listSubscriptionCharges`, `listOpenInvoices`, `collectReserves`, `weekStart`); delete `useAvailability` (:34); `useOpenUntilMonthEnd` (:78) stops reading the two settings |
| `modules/finance/logic.ts` | delete `availability`/`Availability` (:135–154); new `occurrenceDue(tx)` (due date from the id `rep-<root>-<due>`, else `tx.date`); `planRepeats` (:267 `let { date } = head`) and `seriesAnchors` (:225) step from `occurrenceDue(head)`, never from the booking's date |
| `modules/finance/forecast.ts` | the series loop (:66–68) starts at `occurrenceDue(head)`; `buildForecast` (:60) drops income series (an expected salary never raises a figure, [PROPOSAL §1](../PROPOSAL.md) choice 1); stays only for the ForecastCard curve until package 6 |
| `modules/finance/month.ts`, `month.test.ts`, `widgets/MonthWidget.tsx` | delete |
| `modules/finance/widgets/FreeWidget.tsx` + `.module.css` **new** | the card |
| `modules/finance/components/CaptureRow.tsx` **new** | field + "Erfassen" (+ "Geht das?" slot for package 2); reused by package 6 |
| `modules/finance/components/FormulaSheet.tsx` **new** | "So entsteht die Zahl"; when the newest booking on a counting account is older than 14 days, the stale line of COPY §2 ("Stand: ‹account› · letzte Buchung am ‹date›") + "Kontostand anpassen" (opens that account's `AccountEditor`) |
| `modules/finance/components/IncomeNote.tsx` **new** | waiting line with "Ist da" · "Kommt noch" |
| `modules/finance/services.ts` | `bookDueRepeats` (:100): `heads = all.filter((x) => x.repeat && (x.repeatOf ?? x.id) !== mainIncomeRoot(all))` – only the main income stops booking itself; every other income and expense as today |
| `modules/finance/schema.ts` | `accountSchema.counts: z.boolean().optional()`; `transactionSchema.bankRef: z.string().max(200).optional().meta({ internal: true })` (used from 4a; declared here so finance bumps once) |
| `modules/finance/manifest.ts` | version 5; widgets: `free` **first** (`defaultSize: 'm'`, `ALL_WIDGET_SIZES`), `balance`; `month` removed |
| `modules/finance/migrations.ts` | `5: () => Promise.resolve()` ("optional `counts` on accounts (absent = by kind) and `bankRef` on bookings") |
| `modules/finance/settings.ts` | drop `includeOpenInvoices`, `includeSubscriptions` (schema + fields; stored values ignored); `strings.settingsHelp.ts` entries go; declare every finance key the later packages read: `checkOnCard` (default `true`, shown from package 2) |
| `modules/finance/flags.ts` **new** | `CHECK_READY = false` (package 2 sets `true`); `manifest.ts` `contributions.quickAdd` gains `{ id: 'check', label: COPY §4, to: '/finance?check=' }` only when `CHECK_READY` |
| `modules/finance/components/Editors.tsx` | `AccountForm` (:417): `Switch` "Zählt zum Ausgeben", default from kind |
| `modules/finance/widgets/BalanceWidget.tsx` | drop "Ausgabe +" (:97–105) and "davon … verfügbar" (:58–66); figure in the secondary size (new `KpiWidget` prop `figure?: 'secondary'` → `--text-xl` 600) |
| `modules/finance/routes/FinancePage.tsx` | head `HeroFigure` (:80–87) = `todayMinor` ("Noch frei" today; the switch comes with 6), never `tone: 'danger'`; `components/OverviewTab.tsx` breakdown line (:105–118) goes |
| `modules/finance/aiComputed.ts` | lines from `freeToSpend()`; name stays `balance` |
| `modules/finance/public.ts` | **implements** `freeToSpend()`, `listAccounts()`, `lastArrivedIncome()`, `periodRest()` (00-common); package 3 only uses them |
| `modules/finance/incomeName.ts` **new** | the `{income}` helper of the COPY head: the main income's category name, default „Gehalt“ / en "salary" (capitalised at an English sentence start); used by every `{income}` string; test with a feminine category name ("Rente kommt am 1. Dez.", "Rente ist da. …") and no category (default) |
| `modules/invoices/public.ts` | `OpenInvoice.reference?` (`schema.ts:36`) and `OpenInvoice.date` (`schema.ts:11`) for the predicate |
| `modules/budgets/reserves.ts`, `moneyRows.ts` **new**; `budgets/manifest.ts` | contributions; `reserves` returns `[]`, `moneyRows` returns budget/goal rows and `notices: []` in this package |
| `modules/budgets/widgets/OverviewWidget.tsx` | drop "Ausgabe +" (:83–91) |
| `modules/budgets/components/BudgetCharts.tsx` | drop "Noch je Tag" (:150–170) |
| `modules/bookmarks/services.ts` | `addRequested`: `if (!req.url) return;` until package 2 |
| `core/modules/types.ts`, `core/modules/contributions.ts`, `core/events/events.ts` | contracts of 00-common, incl. `invoice.settleRequested` and `invoice.paid.bookedBy` (types only) |
| `home/Home.tsx` (:616) + `WidgetDef.headAction` | optional head-action slot in the widget head (at the head's end, as in the mockups); `finance:free` and `finance:balance` pass the eye button (`IconButton`, `aria-pressed`, `setHideValues`) |
| `home/layout.ts` | `LEGACY_WIDGET_KEYS['finance:month'] = 'finance:free'` (:49); `CALM_STAND_IN = 'finance:free'` (:200) |
| `strings.ts`, `i18n/locales/en/finance.ts`, `…/budgets.ts` | COPY §1–§3; removed keys per [FROZEN](../../../i18n/FROZEN.md) |

## `free.ts`

```ts
interface FreeInput { today: string; weekStart: 1 | 7; accounts: Stored<Account>[]; txs: Stored<Transaction>[];
  charges: SubscriptionCharge[]; invoices: OpenInvoice[]; reserves: Reserve[]; currency: string }
interface FreeResult { state: 'normal' | 'todayUsedUp' | 'zero' | 'belowZero' | 'waiting' | 'noAccount';
  lastDay: boolean; noIncome: boolean; freeMinor: number; todayMinor: number; weekMinor: number;
  stillThereMinor?: number; horizon: string; days: number; dayRateMinor: number; spentTodayMinor: number;
  mainIncome?: { root: string; due: string; amountMinor: number };
  parts: { spendable: { accountId: string; minor: number }[]; leftOut: string[];
    going: { date: string; minor: number; label: string; source: 'repeat' | 'subscription' | 'invoice'; ref: string }[];
    reserved: { goalId: string; minor: number }[] } }
```
Precedence of `state`: noAccount > waiting > belowZero (`freeMinor < 0`) > zero (`= 0`, own line COPY §1) > todayUsedUp > normal (CONCEPT §1.3). The week ends on the last day of the app's week (`weekStart` 1 → Sunday, 7 → Saturday). `todayMinor`/`weekMinor` are clamped at 0; `freeMinor` is not.

## Migration `finance:month` → `finance:free`

Stored order, hidden, sizes and pins map through `LEGACY_WIDGET_KEYS` (`mapLegacyKeys` :75); a stored size `s` is kept. Fresh layouts: `free` before `balance` (manifest order). Callers of what goes:

| Gone | Callers today → new |
| --- | --- |
| `useAvailability` | `BalanceWidget.tsx:23`, `OverviewTab.tsx:86`, `FinancePage.tsx:99` → `useFree()` / nothing |
| `availability()` | `summary.ts:65`, `aiComputed.ts:68` → `free.ts` |
| `useForecast` + `monthGlance` | `MonthWidget.tsx:15,21` (deleted); `ForecastCard.tsx:28` keeps the curve |
| settings read | `summary.ts:39,83`, `aiComputed.ts:31` → removed |

## Incomes, "Ist da"

| Step | Rule |
| --- | --- |
| Repeat service | skips the main income's series only (`mainIncomeRoot`); every other income and every expense as today; `planRepeats`/`seriesAnchors` step from the occurrence's due date (`occurrenceDue`) |
| Pending | computed: next date after the head's `occurrenceDue`, never stored |
| "Ist da" | `transactionRepo.create({...head, date: today(), amountMinor: planned, repeat, repeatOf: root, sourceRef: undefined }, { id: \`rep-${root}-${due}\` })` and `update(head.id, { repeat: undefined })`, in one undoable action (`settleIncome`; undo = `unsettleIncome`, which also drops the stored period rest); an existing live record → nothing; a tombstone → `restore` + update. Toast per COPY §1 with "Ändern" (opens `TransactionEditor`) · "Rückgängig"; its amount masked with hidden values |
| Series position | every caller that steps an income series uses `occurrenceDue(head)`, not `head.date` (a salary booked on the 30th for the 1st must not move the series) |
| "Kommt noch" | `_meta` `finance.incomeLater` = `{ root, due, until: due+3 }`; buttons hidden until `until`, sentence stays |

## Card states → what shows

| State (CONCEPT §1.3) | Shows |
| --- | --- |
| normal / noIncome / lastDay | label, `Segmented` Heute · Woche · bis ‹horizon›, figure, line, link, hair, capture row, rows |
| todayUsedUp / belowZero | figure 0,00 € (Heute/Woche) or the minus (bis …), line of COPY §1; below zero wins |
| waiting | `IncomeNote` above (plain text, not a live region – A11Y open finding 2), label "Noch da", one figure, no switch |
| zero | figure 0,00 €, the zero line of COPY §1 |
| noAccount | sentence + one primary "Konto anlegen" → `/finance?tab=accounts` |
| hidden values | mask for figure and line amounts; rows with empty bars (00-common) |
| after recording | `.done` row replaces the capture row 8 s or until the next entry |

Rows: s none · m 2 budgets + 1 goal · l 4 + 2, from `useMoneyRows()`; each a link to `row.to`. `notices` (Budgets' lines, from package 3) render as one line above the rows with their buttons; empty in this package.

## Layout

Card padding `--card-pad`; gaps `--space-3`; figure `--text-3xl` 700, line `--text-sm` muted; rows `--text-sm`, bar 4 px (`Progress thin`), gap 6 px; confirmation `--surface-2`, `--radius-md`, min-height `--touch`. `container: card / inline-size`; ≤ 26 rem: field 100 %, buttons wrap below; `.done` text alone on the first line. Balance card figure `--text-xl`. The card has one primary ("Erfassen"); Budgets' notices render secondary/ghost.

| A11Y open finding (overrides the mockup) | Fix here |
| --- | --- |
| 1 confirmation row inserted with `role="status"` | live region present before the message, one message per entry |
| 2 waiting sentence `role="status"` | plain text |
| 3 dots in sentences with nothing in their place | "Betrag ausgeblendet" for screen readers (card line, sheet, toasts) |
| 4 bare bar `div`s | card-row bars `aria-hidden` |
| 5 hit strips overlap ("Rückgängig" / chips at 412 and 320 px) | row gap ≥ `--space-3` between wrapped `sm` controls |
| 6 switch overflows at 320 px | fits the 288 px content width (e.g. `--space-3` side padding in a narrow card); the phone scroll never hides the third option |
| 9 "Konten wählen" in the sheet 17 px high | 44 px touch strip |
| 10 "→", "·", "− 297,28 €" read aloud | symbols `aria-hidden`, words for screen readers |

## Interactions

| Element | Behaviour |
| --- | --- |
| Field | phone `inputMode="decimal"`, desktop `inputMode="text"` (COPY §3 placeholders); Enter = "Erfassen"; "Erfassen" disabled until `readCapture` reads an amount; unreadable on send → error under the field (`aria-describedby`), text kept |
| Booking | kind expense, date `today()`, account `_meta` `finance.cardAccount` else the first counting account (`sortAccounts`); category by `guessCategory` only with a word |
| Confirmation | its text goes into the card's live region, which exists before (00-common "Shared UI rules"); chips set `categoryId` in one tap; "Rückgängig" = `transactionRepo.remove` (soft) and clears the row; focus back to the field |
| Draft | `_meta` `finance.cardDraft`, written on input (debounced 300 ms), cleared on send |
| Switch | `_meta` `finance.freeView` (package 6 shares it with the finance head) |

## Data

`account.counts` (v5); ids `rep-<root>-<due>`; no index change; `_meta` keys above are device-local.

## Edge cases

**Known limit:** an app version from before this package on another device can still self-book the main income, or double one settled early (its id uses the due date, the old app's booking the same – an early settle on a new device and a self-booking on an old one land on one id; a late "Ist da" with another amount is overwritten by LWW); it ends when every device is updated · several pending occurrences: the oldest is "the" occurrence · a foreign-currency account or charge never enters · a series head deleted → no pending.

## Tests

`modules/finance/__tests__/free.test.ts` – base **E1**: today Thu 2026-11-12, week Mon; Girokonto (checking) 1.034,30 · Bargeld (cash) 35,00 · Sparkonto (savings) 2.750,00; salary 2.400,00 monthly on the 1st, Girokonto, Nov arrived; subscriptions Streamly 12,99 (15th) · Fitwerk 29,90 (20th) · Wolkenplatz 2,99 (28th); invoices Radladen 45,00 (deadline 10th, ref RE-0815) · Stadtwerke 86,40 (17th) · Zahnarzt 120,00 (24th); reserves Neues Rad 80,00 on Girokonto · Urlaub 790,00 on Sparkonto. Amounts in €, horizon 2026-…

| # | Case | Noch frei | Tage | Heute | Woche | Horizon · state |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | E1 | 692,02 | 19 | 36,42 | 145,68 | 11-30 · normal |
| 2 | E2: Tue 11-10, Girokonto 212,40, salary on the 15th (Oct arrived), Stadtwerke 86,40 due 11-12 | 126,00 | 5 | 25,20 | 126,00 | 11-14 · normal (week ends at horizon) |
| 3 | E3: Tue 11-24, Girokonto 640,00 · Bargeld 45,00 · Kreditkarte (card) −180,50 · Gemeinschaftskonto 500,00 `counts:false` · Sparkonto 1.000,00; Wolkenplatz 2,99 (28th), Zahnarzt 120,00 (30th); Notgroschen 100,00 on Girokonto | 281,51 | 7 | 40,21 | 241,26 | 11-30 · `leftOut` 2 |
| 4 | E1 + expense 12,90 today | 679,12 | 19 | 23,52 | 132,78 | normal |
| 5 | E1 + expense 60,00 today | 632,02 | 19 | 0,00 | 85,68 | todayUsedUp |
| 6 | E1 + expense 750,00 today | −57,98 | 19 | 0,00 | 0,00 | belowZero |
| 7 | E2 on Sun 11-15, salary not arrived | `stillThere` 126,00 | – | – | – | waiting |
| 8 | E2 on Wed 11-18, salary not arrived | `stillThere` 126,00 | – | – | – | waiting (due 11-15) |
| 9 | early salary: Mon 11-30, Girokonto 100,00 + salary of 12-01 booked today (2.400,00), nothing else | 2.500,00 | 32 | 78,12 | 546,84 | 12-31 · normal |
| 10 | E1 + weekly 120,00 (Fri, books itself; 11-06 booked) + yearly 2.500,00 due 11-20 (books itself then) | 692,02 | 19 | 36,42 | 145,68 | 11-30 · normal |
| 11 | E1 but the weekly is 600,00 (2.600/month = main, so it waits; the monthly 2.400 books itself) | 944,30 | 1 | 944,30 | 944,30 | 11-12 · lastDay |
| 12 | E1, salary replaced by two monthly 1.200,00 (1st: Nov arrived; 15th: Oct arrived) – tie → earlier next date | 944,30 | 3 | 314,76 | 944,28 | 11-14 |
| 13 | E1, Stadtwerke paid today (`inv-…` booking, invoice paid) | 692,02 | 19 | 36,42 | 145,68 | planned, not spent |
| 14 | E1 + transfer Girokonto → Bargeld 50,00 | 692,02 | 19 | 36,42 | 145,68 | |
| 15 | E1 + transfer Girokonto → Sparkonto 100,00 | 592,02 | 19 | 31,15 | 124,60 | |
| 16 | E1 + account without kind 10,00 | 702,02 | 19 | 36,94 | 147,76 | |
| 17 | E1, Sparkonto `counts:false` (explicit) | 692,02 | 19 | 36,42 | 145,68 | |
| 18 | E1, Sparkonto `counts:true` (Urlaub now reserved) | 2.652,02 | 19 | 139,58 | 558,32 | |
| 19 | E1, Neues Rad without account / with a deleted account | 772,02 | 19 | 40,63 | 162,52 | |
| 20 | E1 + repeating expense "Fitwerk" 29,90 next 11-20 (twin) | 692,02 | 19 | 36,42 | 145,68 | counted once |
| 21 | E1 + booking today "PAYPAL *STRMLY 8812" 12,99, `sourceRef subscription:<Streamly>` | 692,02 | 19 | 36,42 | 145,68 | own link |
| 22 | E1 + booking today "RADLADEN KETTE" 45,00, note "RE-0815", invoice still open | 692,02 | 19 | 36,42 | 145,68 | invoice paid by import |
| 23 | E1 + USD account 500,00 + USD subscription 9,99 | 692,02 | 19 | 36,42 | 145,68 | other currency ignored |
| 24 | E1 without salary | 692,02 | 19 | 36,42 | 145,68 | 11-30 · noIncome |
| 25 | no account | – | – | – | – | noAccount |
| 26 | E1 + expense 692,02 today | 0,00 | 19 | 0,00 | 0,00 | zero |
| 27 | E1 + booking today "ZAHNARZT DR BEISPIEL" 120,00 (invoice of 11-05, deadline 11-24, still open) | 692,02 | 19 | 36,42 | 145,68 | paid early |
| 28 | row 7, then "Ist da" 2.400,00 | 2.526,00 | 30 | 84,20 | 84,20 | 12-14 · `periodRest` stored 126,00 |

Also: `paidByBooking` (Radladen, invoice 11-01, deadline 11-10: booking 11-24 → paid (two weeks late); 11-25 → not; 10-31 → not; wrong amount → not); `bookDueRepeats` books the weekly 120 and the rent, not the main salary; `occurrenceDue` (an income booked on 11-30 for 12-01 → next due 2027-01-01), stale line after 15 days without a booking, foreign amount refused, chip ties, "Ist da" twice and from two `deviceId`s (two `TaschenmesserDB`, as `metaKv.ts` allows) → one record `rep-<root>-<due>`; `bookDueRepeats` books rent, not salary; `readCapture` table ("12,90", "12.90", "12,90 Bäcker", "Bäcker" → none, "1.234,56"); `guessCategory` order; layout mapping test in `home/layout.test.ts`; hidden-values render test of the card. e2e `web/e2e/finance-free.spec.ts`: amount + Enter books, figure falls, "Rückgängig" restores; "Ist da" books once. `geld-im-blick.spec.ts`: path A `IST` taps 2 (`amountOnly` ja), B taps 0 (`freeToday` ja), E reads the card "Geld"; `FREE_INCLUDES`: `pendingSalary` nein, `sameAsAvailable` ja, `repeatingBookings` ja (expenses only), rest unchanged. Green: `finance.test.ts`, `public.test.ts`, `logic.test.ts` (availability cases removed), `e2e/money.spec.ts`, `core.spec.ts`, `first-contact-b.spec.ts`, seed specs (update `widget-add-expense` / "Frei bis Monatsende" selectors).

## Not in this package

"Geht das?" button (2) · Bedenkzeit · goal account, proposal, rest (3) · import (4a/4b) · notifications (5) · page blocks beyond the head figure and the account switch (6) · mark "zählt nicht mit" (6).

## Not specified – ask the designer chat

none
