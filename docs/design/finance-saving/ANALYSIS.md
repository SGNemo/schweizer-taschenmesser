# Finance and saving – where it stands (phase 1)

Measured and read from `develop` on 2026-11-28. Invented month: salary 2.400,00 € on the 1st, rent 780,00 €, four subscriptions, three open invoices (one past its deadline), two budgets, 25 bookings, a Girokonto and a Bargeld account; today fixed at Thursday 2026-11-12. Pictures of the app as it is: PR text.

## 1. Grips today (`web/e2e/usecases/geld-im-blick.spec.ts`)

Run: `cd web && E2E_SEED=0 npx playwright test e2e/usecases/geld-im-blick.spec.ts --trace off` (`MEASURE=1` writes the table to `test-results/usecase-geld-im-blick.md`). Same result on the phone (412) and the desktop (1920). A grip is a tap, a typed field or a key.

| Path | `IST` | How today | `TARGET` |
| --- | --- | --- | --- |
| a. Record 12,90 € from the overview | **4** | "Neu" → type "Bäckerei 12,90" → "Speichern" → "Buchen". A bare "12,90" is refused ("Der Eintrag ist unvollständig"); the booking has no category | 2 (the amount into the card, Enter; from "Ruhig" 3) |
| b. See what is free today | **not there** | no figure for a day of free money exists (the Budgets page has "Noch je Tag", for budgeted categories only). Nearest: "Frei bis Monatsende" – on the overview "Ausführlich" at once, from the default "Ruhig" 1 grip ("Mehr anzeigen"; it stays open after a reload) | 0 (from "Ruhig" 1) |
| c. Check whether 60 € go | **not there** | nearest: 1 grip and a change of page – the budgets page for "Freizeit … noch 40,31 €" (the overview's budget card shows per cent only); from "Ruhig" 2 | 2, no page change (from "Ruhig" 3) |
| d. Read in the bank's export | **7** | Finanzen → "Weitere Aktionen" → "Importieren" → "Kontoauszug importieren" → "Datei wählen …" → the file → "6 Einträge importieren" | 2 |
| d. Duplicates among the 6 rows | **0 of 2 recognised** | both are stored twice: the check compares the bank's purpose text, a booking typed by hand has none | 2 of 2 |

The targets count from the overview "Ausführlich"; "Ruhig" keeps its one card, from there every path is one tap more ("Mehr anzeigen"; [README](README.md), "Decided here"). The script measures both.

## 2. What "Frei bis Monatsende" counts (pinned as `FREE_INCLUDES` in the script)

`modules/finance/forecast.ts`, shown by `widgets/MonthWidget.tsx`: today's balance of **all** accounts in the main currency (savings, cash and card alike; the account kind is cosmetic) + every repeating booking still due this month, **income included** − subscription charges to the month's end − open invoices due by then (past deadlines count today). Not counted: budgets, savings goals, anything guessed.

- **Two numbers that disagree stand side by side.** The month card says 1.268,64 €; "davon … verfügbar" on the Kontostand card and the finance page's head say 1.324,14 € (`logic.ts`: balance − *all* open invoices − subscriptions, no repeating bookings, no dedupe). The first ignores the settings `includeOpenInvoices` / `includeSubscriptions`, the second obeys them.
- **A salary that is not there is spent in advance.** A repeating salary due before the month's end is added. Measured: with the salary due on the 15th and not yet there, the card shows 3.668,64 € on the 12th – 2.400,00 € the account does not hold.
- **A subscription can count twice**: it is skipped only when a repeating expense has exactly the same payee and amount ("Streamly" vs "STREAMLY.EXAMPLE 8812" does not match), and "verfügbar" has no such check at all.
- **Savings count as spendable**: a Sparkonto raises the number; a goal's deposits (module Budgets) are not linked to any account or transfer.

## 3. Critique of the money cards and the finance page (1920 and 412)

- **First impression:** two big figures of equal weight (1.618,42 € · 1.268,64 €) and a third in the sub-line – three sums, none answers "what can I spend today". The largest type goes to the net worth, the number least useful in the moment of paying.
- **No action where the question arises.** "Ausgabe +" sits on the budgets card (and on Kontostand from size m) and only navigates to the finance page. The quick capture needs a word beside the amount and a second confirmation.
- **Budgets say per cent, not money.** "Lebensmittel 70 %" needs arithmetic to become "noch 103,65 €"; "Alle Budgets im Rahmen" stands above a page that projects "Etwa 345,10 € über dem Limit" for the month's end.
- **Savings are invisible on the overview** unless a goal exists, and then as a second bar among budgets.
- **Phone:** the money cards are four separate cards with the weather between them (about four screens); the invoice rows wrap to two lines each.
- **Finance page:** the head's figure is "Verfügbar" (the other number); the tab "Monat" opens with income, spending and result of the past, then two charts; the look ahead ("Ausblick") is the fourth block and one sentence. On the wide layout the bookings list is cut at the bottom (its own scroll area). The six-month trend with one month of data is a single line from zero.
- **What is good and stays:** calm type, one red only (the invoice past its deadline, with text and sign), "Werte ausblenden", the breakdown line above the figures, charts with table twins, undo everywhere.

## 4. What the money modules know of each other

| From → to | Today | Where it hurts |
| --- | --- | --- |
| Finanzen → Abos, Rechnungen | reads `public.ts` (charges, open invoices); books paid invoices by event | double count of subscriptions (§2) |
| Budgets → Finanzen | reads spending by category and planned repeating bookings | budget forecasts ignore subscriptions |
| Budgets' goals ↔ accounts | nothing | a transfer to the Sparkonto and a deposit into the goal are entered twice and never meet |
| Merkliste (`bookmarks`, kind "Kaufen") | no price, no date, no link to money | a wish cannot be weighed against what is free |
| Planer | invoices and subscriptions show as plannable; finance and budgets do not | fine as it is |
| Quick capture | finance is a fixed target (payee, amount, date; confirmation; no category, no account) | modules cannot contribute a target; the card needs its own short path |
| Assistant | schema and local computation only (`privacy.test.ts`) | must stay so; the new number is computed locally |

## 5. The import today, and what "drop is enough" lacks

- **Formats**, recognised by content: CSV, CAMT XML, OFX, QIF; no MT940 file (only Sparkasse's MT940-shaped CSV). **Presets:** Volksbank/GLS, DKB (2), ING, comdirect, N26 (2), Sparkasse CSV-CAMT and CSV-MT940. No PayPal.
- **Recognition:** preset by header signature → generic column names → a remembered assignment → the column dialog. **Categories:** own rule → the payee's last category → a keyword table; new rules only as ticked suggestions.
- **Duplicates:** key = date, amount, payee, first 40 letters of the purpose, compared across all accounts; no stable bank reference (OFX `FITID` only inside one file, CAMT references unused). Overlapping exports are mostly safe; a booking typed by hand or edited later is not recognised (§1).
- **Missing for "drop is enough":** no drop zone on the finance page; the share target takes text only (PWA manifest and the Android intent filter: "files and images are not offered"); no watched folder and no file access in the platform interface beyond the app's own folder; the account is asked every time; the way in is five levels deep.
- **Android:** no notification listener exists; Kotlin plugins do (share intent, quick-settings tile, secure store, …), so a new one has a pattern to follow.
