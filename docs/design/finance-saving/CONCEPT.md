# Finance and saving – concept

Binding for the packages ([PACKAGES](PACKAGES.md)). The maintainer answered the stop on 2026-11-28 with "ok": **card A, the number as proposed, file import and payment notifications** ([README](README.md)). Words: [COPY](COPY.md), taken literally. Reading in: [CONCEPT-INTAKE](CONCEPT-INTAKE.md). Mockups: `mockups/` (pages `p2-*` shown at the stop, `p3-*` the remaining states). Where this page and [PROPOSAL](PROPOSAL.md) differ, this page wins.

Sample data everywhere: invented; today Thursday 2026-11-12; salary on the 1st.

## 1. The number "Noch frei"

One pure function, `modules/finance/free.ts`, the only place that computes it. Everything that shows free money calls it: the card, the sheet "So entsteht die Zahl", "Geht das?", the finance page, `finance/public.ts` (for Budgets) and the assistant's existing local computation. Integer cents, main currency only, dates `YYYY-MM-DD`, `today()` from `core/time/now.ts`.

### 1.1 Formula

```
Zum Ausgeben   = balance today of every account that counts
Geht sicher ab = entered and not yet booked, up to the horizon:
                 repeating expenses on an account that counts · subscription charges · open invoices (rest)
Zurückgelegt   = money of savings goals that lies on an account that counts
Noch frei      = Zum Ausgeben − Geht sicher ab − Zurückgelegt

Horizon        = the day before the next occurrence of the main income that has not arrived; no income: the month's end
Tage           = today … horizon, both included
Spent today    = today's expenses on an account that counts, without transfers and without planned items
Tagesrate      = max(0, floor((Noch frei + Spent today) ÷ Tage))
Heute          = Tagesrate − Spent today
Diese Woche    = Heute + Tagesrate × days after today up to the week's last day, never past the horizon
Shown          = Heute and Diese Woche never below 0,00 €; Noch frei may show a minus
Period rest    = max(0, Noch frei – or Noch da in the waiting state) just before the main income is settled; computed then and stored device-local (`_meta`)
```

### 1.2 Definitions

| Term | Rule |
| --- | --- |
| Account that counts | `account.counts`; unset: every kind but `savings` counts; an account without a kind counts. One switch per account ("Zählt zum Ausgeben") in the Konten tab and in the sheet |
| Open invoice | the rest after part payments; due by the horizon; a passed deadline counts today. Invoices and subscriptions name no account and always count (known limit) |
| A charge counts once | a subscription charge or open invoice is not deducted when a booking already stands for it: an own link (`sourceRef`); for a subscription same amount, date within three days and the name contained in the payee; for an invoice "paid by a booking" (next row). One predicate, used for "Geht sicher ab" and for "planned item" |
| Invoice paid by a booking | the one definition, cited everywhere (import case 7, the predicate above): amount equals the rest; the invoice's reference in the purpose **or** the payee word in the bank's text; booking date between the invoice's date and its deadline + 14 days |
| Planned item | an occurrence of a repeating booking (`repeatOf`), a booking with `sourceRef` to an invoice or subscription, or a booking the predicate above matches |
| Main income | among the repeating incomes on an account that counts that repeat monthly or more often: the largest amount per month (weekly × 52 ÷ 12). Ties: the earlier next date. Yearly and quarterly incomes never set the horizon |
| Its name | `{income}`: the main income's category name ("Rente"), default "Gehalt"; only article-free strings carry it, the others are worded without it ([COPY](COPY.md) head) |
| Arrived | an occurrence of the main income is settled by "Ist da" or by an import join ([CONCEPT-INTAKE §2](CONCEPT-INTAKE.md)), also when it came early. **Only the main income no longer books itself** (finance's repeat service skips the main income's series); every other repeating income and every repeating expense books itself as today, and the import joins it (CONCEPT-INTAKE §2 case 4). Known limit: an app version from before package 1 on another device still self-books the main income (or doubles an early-settled one) until every device is updated |
| Zurückgelegt | from the contribution `reserves` (§7): per goal, its balance if `goal.accountId` names an account that counts; no account or a deleted one: nothing |
| Week | from the app's week-start setting (`core/settings/core.ts` `weekStart`): `mon` → Monday to Sunday, `sun` → Sunday to Saturday; "the week's last day" is Sunday or Saturday accordingly |

### 1.3 States of the number

| State | When | Shows |
| --- | --- | --- |
| normal | main income in the future | Heute / Woche / bis ‹horizon›; line "Gehalt kommt am 1. Dez. · 692,02 € für 19 Tage" |
| no income entered | no repeating income | horizon = month's end; line "692,02 € für 19 Tage" |
| today used up | Heute ≤ 0, Noch frei > 0 | Heute 0,00 €; line "Heute ist nichts mehr frei · diese Woche noch 85,68 €" |
| exactly zero | Noch frei = 0 | Heute and Woche 0,00 €; its own line (COPY §1) |
| below zero | Noch frei < 0 | Heute and Woche 0,00 €; the third tab shows the minus in normal ink; line "Bis zum 30. Nov. ist 57,98 € mehr verplant, als da ist." This line wins over "today used up" |
| waiting | the main income's next occurrence is due today or earlier and has not arrived | one figure "Noch da" = max(0, Zum Ausgeben − what is due up to today − Zurückgelegt); no switch; line "Bis es gebucht ist, zählt nur, was da ist."; above it "Gehalt von heute ist noch nicht gebucht." (after the day: "Gehalt vom 1. Dez. …") with "Ist da" · "Kommt noch". This state wins over every other |
| last day | horizon is today | Tage = 1; Heute = Noch frei |
| no account | no account that counts | empty state, one action "Konto anlegen" |
| values hidden | "Werte ausblenden" | every amount, bar width and budget word masked (§8) |

"Ist da" books the occurrence (id from its due date, booking date today; the series' next date follows the due date, not the booking's) with the planned amount (editable in the toast: "Gehalt gebucht · 2.400,00 € · Ändern · Rückgängig"). "Kommt noch" folds the two buttons away for three days; the sentence stays. At the settle ("Ist da" or import) `free.ts` also yields the **period rest** (§1.1), stored on that device; Budgets reads it for "the rest" (§6), which therefore shows on the device that settled the income.

### 1.4 Table test (package 1 writes it from this table and the three examples of PROPOSAL §1)

Rows at least: the three examples · after 12,90 € · 60 € over the day rate · below zero · waiting (due today, due three days ago) · early salary · exactly zero · several incomes (monthly 2.400 main; weekly 120 and yearly 2.500 book themselves) · planned charge booked today · transfer today · account without kind · savings account off · goal on a counting account, goal without account, goal with deleted account · subscription with repeating twin · subscription imported under another name · invoice paid by import · invoice paid early (before its deadline) · invoice paid two weeks late (deadline + 14 days counts, + 15 does not) · period rest stored at the settle · horizon today · week ends at the horizon · other currency ignored.

## 2. The card "Geld" on the overview (direction A)

Widget `finance:free`, sizes s/m/l, default m; replaces `finance:month` (kept as an alias so stored layouts move over). Step 0 of the pictures: a plain card.

| Part | Behaviour |
| --- | --- |
| Head | plate, "Geld" (links to the finance page), eye button "Werte ausblenden" / "Werte einblenden" (the existing device setting) in a new optional head-action slot of the widget frame |
| Figure block | label "Noch frei", switch `Heute · Woche · bis 30. Nov.` (choice kept per device), big figure, one line (§1.3), link "So entsteht die Zahl" |
| Capture row | one field + "Erfassen" + "Geht das?" (§3, §4) |
| Rows | at most two budgets (those with the least left in per cent, then by name) and one goal (nearest to its target); each a thin bar and "noch 201,80 €" / "790 von 1.200 €"; a row links to its item in Budgets. Size s: no rows; size l: up to four budgets and two goals |
| Order on the overview | "Geld" stands where "Diesen Monat" stood; "Kontostand" (`finance:balance`) keeps its place after it, loses "Ausgabe +" and "davon … verfügbar" and takes the secondary figure size |

Narrow card (< 26 rem): the field takes the row, the two buttons stand below. The overview "Ruhig" is unchanged.

**What goes** (FOCUS 9): card "Diesen Monat", the two "Ausgabe +" (Kontostand, Budgets), "davon … verfügbar" (card and finance head), "Noch je Tag" in the head of the Budgets page.

## 3. Recording an expense in the card

| Step | Behaviour |
| --- | --- |
| Field | phone: number pad (`inputmode="decimal"`), placeholder "Betrag"; with a keyboard: text, placeholder "Betrag, z. B. 12,90 Bäcker" – the amount first, an optional word after it is the payee (the quick capture's parser; comma or point; no currency sign needed) |
| Send | Enter or "Erfassen" (disabled until an amount parses; an unreadable entry shows "Das habe ich nicht als Betrag gelesen." under the field, nothing is lost) |
| Booking | kind expense, date today, account = the last account an expense was recorded on from the card, else the first that counts; category: with a word – own rule → the payee's last category → keyword table (the import's order); without – none |
| Confirmation | replaces the capture row for 8 s or until the next entry: "12,90 € erfasst · Lebensmittel" + "Ändern" (opens the booking editor) + "Rückgängig". Without a category: "12,90 € erfasst" + three chips (the three categories most used in the last 30 days) + "Rückgängig"; a chip sets the category in one tap |
| After | figure, line and the affected budget row update at once; focus returns to the field |
| Draft | a typed, unsent entry is kept per device (`_meta`) and masked while values are hidden |

Two grips (type, send). No confirmation dialog, no account or category question.

## 4. "Geht das?"

A sheet (phone) / dialog ≤ 480 px (desktop), opened from the card, the finance page, the command palette (a quick-add link of finance), and a Merkliste row; the smallest dialog size on the desktop; a link `/finance?check=<cents>&title=<text>` opens it prefilled.

| Part | Behaviour |
| --- | --- |
| Fields | amount (focused); "Wofür? (optional)"; a category chip appears when one is guessed and can be changed |
| Answer | one sentence, then rows "Heute frei danach" · "Diese Woche frei danach" · "Bis 30. Nov. frei danach" · "Budget ‹name› danach" (only with a category that has a budget). Live while typing, no button to compute |
| Three answers | fits today: "Geht. Danach sind heute noch 23,52 € frei." · over today, within the horizon: "Mehr als heute frei ist. Die Woche trägt es: danach bleiben 85,68 €." (if the week does not carry it either: "… Bis zum 30. Nov. bleiben danach 632,02 €.") · over the horizon: "Das ist mehr, als bis zum 30. Nov. frei ist. Es fehlen 57,98 €." with only the horizon row |
| Rows | Heute and Woche never below 0,00 €; a budget that goes over reads "36,50 € darüber" in the warning ink |
| Waiting state | one row "Danach noch da"; sentence "Gehalt ist noch nicht gebucht – gerechnet ist mit dem, was da ist." |
| Buttons | always the same order: "Ausgeben und buchen" (books like §3, closes, the card shows the confirmation) · "Auf die Bedenkzeit-Liste" (§5; hidden when the Merkliste is off) · "Schließen". Over the horizon one more link: "Oder als Sparziel anlegen" (opens a new goal in Budgets with name and target prefilled; hidden when Budgets is off). "Ausgeben und buchen" is the primary **only** in the answer "fits today"; in every other answer (the week carries it, over the horizon, waiting, values hidden) all three are secondary/ghost – no primary |

It informs and never blocks; no colour judges, no icon warns.

## 5. Bedenkzeit (Merkliste)

A Merkliste item of the kind "Kaufen" gets `priceCents?` and `thinkUntil?`.

| Part | Behaviour |
| --- | --- |
| From "Geht das?" | event `bookmark.requested` with title, price and date (the link becomes optional); toast "Auf der Bedenkzeit-Liste bis Do., 19. Nov. · Ansehen · Rückgängig" (shown by the Merkliste, which created the item). Default a week; the last length chosen is kept per device |
| In the Merkliste | group "Bedenkzeit" above the others; row "Kopfhörer · 60,00 € · Bedenkzeit bis Do., 19. Nov."; the add form gets "Preis (optional)" and "Bedenkzeit" (1 Tag · 1 Woche · 1 Monat · keine) in its advanced fields |
| Time over | the row opens: "Noch wichtig?" – "Geht das?" (the link of §4) · "Doch nicht" (marks it done as "nicht gekauft", with undo) · "Länger überlegen" (a week from today). Nothing happens by itself; no reminder unless the quiet one is switched on – then once per item, no follow-up, through `collectDue` with quiet hours and the per-hour limit (several at once: one summary), listed under "Ruhige Erinnerungen", "Später" with the standard snooze options |
| Line | under the group, only after a "Doch nicht" of the last 30 days: "Zuletzt nicht gekauft: Regenjacke · 89,00 € behalten" + "In ein Sparziel legen" (opens the deposit in Budgets with the amount, the goal nearest to its target preselected; hidden when Budgets is off). Never a total, never a count |
| Hidden values | price and amount masked |

## 6. Saving

Goals, deposits and the monthly rate stay in Budgets.

| Part | Behaviour |
| --- | --- |
| Where the money lies | a goal gets `accountId?`: "Liegt auf: ‹account›". On an account that counts the goal's balance is "Zurückgelegt"; on another it is out of the number already. A goal from before asks once on its card: "Wo liegt das Geld?" (up to two accounts as buttons, more as a radio list, and always "Woanders" – money outside Nemo, which reserves nothing) and reserves nothing until answered |
| Deposit | "Etwas dazulegen": amount, date. If the goal's account differs from the main spending account, a ticked line "Auch als Umbuchung buchen (Girokonto → Sparkonto)" books the transfer in finance (event, as invoices do); undoing the deposit takes the transfer back |
| Proposal | once per arrived main income and at most once per calendar month (so "Diesen Monat nicht" holds with a weekly main income too), for the goal with a monthly rate nearest to its target (several: one after the other, never a list): "Gehalt ist da. 150,00 € für Urlaub zurücklegen?" – "Zurücklegen" · "Anderer Betrag" · "Diesen Monat nicht". Stands as one line with the three buttons on the card "Geld" (secondary/ghost: the card keeps one primary, "Erfassen"); "Jetzt wichtig" carries a plain item without an amount ("Gehalt ist da. Etwas für Urlaub zurücklegen?") that leads there. Gone after any answer on every device (the answer syncs), never asked again for that income |
| The rest | off by default; when on: with the next arrived income, if the stored period rest (§1.3) is above zero – on the device that settled the income: "Seit dem letzten Geldeingang sind 38,00 € übrig. In ein Ziel legen?" – one button per goal (the two nearest to their target) · "Lassen" |
| Progress | bar, "790 von 1.200 €", "150 € im Monat · im Februar erreicht" (rate ÷ rest), or "ohne festen Betrag". A withdrawal is "Aus dem Topf genommen"; the forecast simply moves. Reached: "Geschafft. 1.200 € für Urlaub." once, then the goal folds under "Erreicht" |
| Empty | "Noch kein Sparziel. Ein Ziel reicht." + "Ziel anlegen" |

## 7. The finance page, reordered

Tabs stay as they are (Monat or Jahr · Buchungen · Verlauf · Konten · Kategorien); the mockups draw the four that change.

| Place | New |
| --- | --- |
| Head figure | "Noch frei" (today's value, the same switch as the card) instead of "Verfügbar" |
| Tab "Monat", top | block "Noch frei": figure, line, the capture row, "Geht das?"; then "So entsteht die Zahl" as a folded block (the sheet's content, open by one tap, state kept). If the newest booking on a counting account is older than 14 days the sheet adds "Stand: Girokonto · letzte Buchung am 9. Nov." with "Kontostand anpassen" |
| then | "Was noch kommt" – what "Geht sicher ab" counts, by date up to the horizon, each row linking to its invoice, subscription or repeating booking, a sum line "Zusammen"; more than six rows: the first six and "Alle 12 anzeigen"; none: one line "Bis zum 30. Nov. ist nichts Geplantes eingetragen."; replaces the sentence block "Ausblick"; the 30/90-day curve and its setting stay as a folded block "Ausblick" below |
| then | budget rows and one goal (as on the card, all budgets), linking to Budgets |
| below | unchanged: income / spending / result, the month's curve, "Wohin das Geld ging", the six months |
| Tab "Buchungen" | on top, when there are any: "Vorschläge" (payment suggestions) and the import line ([CONCEPT-INTAKE](CONCEPT-INTAKE.md)); a quiet button "Datei einlesen" beside the search |
| Tab "Konten" | each account row gets the switch "Zählt zum Ausgeben" in its editor and a quiet mark "zählt nicht mit" on the row |
| Whole page (desktop) | dropping a file anywhere opens the import line |
| Year view | the block "Noch frei" stays as it is (it is about now, not about the year) |

## 8. Hidden values, privacy, off switches

- **"Werte ausblenden"** masks every amount on the card, in both sheets, in the proposal, the Bedenkzeit rows and line, the suggestions, the import line and every toast ("Gehalt gebucht · …", deposit confirmations, "… gebucht" from a suggestion); "Geht das?" shows its hidden answer (COPY §4) instead of the verdict; bars are drawn as empty tracks, "fast aufgebraucht" and "darüber" are not shown. A bar never tells more than the masked text beside it.
- **Assistant:** no new `aiSchema` field, collection or computed name. The vault's `exclusion.test.ts` stays unchanged; package 5 adds `modules/finance/__tests__/paymentNotes.exclusion.test.ts` for the suggestion store and extends `privacy.test.ts`.
- **Nothing leaves the device** that does not today; no new network destination; no credential.
- **Switches**, each in its own module's settings and linked from Einstellungen → Finanzen and "Fokus & Aufmerksamkeit": Finanzen – "Geht das?" on the card (on); Merkliste – line "Zuletzt nicht gekauft" (on), Bedenkzeit reminder (off, a soft notification through `collectDue`); Budgets – proposal when the income is there (on), the rest of the period (off). The existing settings `includeOpenInvoices` / `includeSubscriptions` go: the number always counts both (one formula); their stored values are ignored.

## 9. Data and contracts

| Change | Where | Note |
| --- | --- | --- |
| `account.counts?: boolean` | finance | version bump, no-op migration |
| `transaction.bankRef?: string` | finance | internal; not in `aiSchema`, not in the editor; set on every imported or joined booking: the bank's reference where the file has one, else `'key:' + hash(today's dedupe key)`. Imported bookings keep ordinary random ids (CONCEPT-INTAKE §2) |
| repeat service skips the main income | finance | its pending occurrence is computed, not stored; "Ist da" books with id `rep-<root>-<due>` (booking date today; the next due date follows the id) |
| account `counts` and transaction `bankRef` | finance | one version bump with one no-op migration, in package 1 |
| `goal.accountId?: string` | budgets | version bump, no-op migration |
| item `priceCents?`, `thinkUntil?`, `letGoAt?` | bookmarks | version bump, no-op migration |
| `bookmark.requested`: `url?`, `priceCents?`, `thinkUntil?` | core events | an item without a link is stored by title and kind "Kaufen" |
| contributions `reserves` and `moneyRows` (rows and `notices`: a text with up to three actions), a head-action slot for widgets | `core/modules/types.ts` (hotspot) | Budgets provides both; providers may read finance's spending exports, never the free number |
| `finance/public.ts`: `freeToSpend()`, `listAccounts()`, `lastArrivedIncome()`, `periodRest()` | finance | for Budgets. Exception, exactly: Budgets' code may read `lastArrivedIncome()` and `periodRest()`; the two providers (`reserves`, `moneyRows`) never read anything that calls them back (`freeToSpend()`) |
| events `transfer.requested` (with `undo`), `invoice.settleRequested` (with `undo`), `invoice.paid.bookedBy` | core events | Budgets → finance for a deposit's transfer, idempotent by the deposit id; finance → invoices to mark an imported payment paid without a second booking (`undo: true` reopens it without touching other bookings) |
| `goal.accountId` may be `'elsewhere'`; setting `answeredIncomeId` (synced) | budgets | |

No Dexie collection or index changes in packages 1–4 and 6 (fields only). Money in cents; writes only through `createRepo`.
