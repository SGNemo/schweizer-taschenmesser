# Finance and saving – what is shown at the stop (phase 2)

> The record of the stop. Decided differently afterwards: imported bookings keep ordinary ids (no keyed hash), only the main income stops booking itself. After the maintainer's answer the concept files hold ([README](README.md)); where they differ from this page, they win.

Pictures: PR text. Rebuild: `PR=1 node docs/design/finance-saving/mockups/render.mjs` (writes to `web/.screens/finance-saving/`, never into the repo). Sample data is invented; today is Thursday 2026-11-12, the salary comes on the 1st.

## 1. The number "Noch frei"

One number, computed in one place, shown everywhere money is asked about (card, sheet, "Geht das?", the finance page, the budgets module through `finance/public.ts`). It replaces **both** of today's figures, "Frei bis Monatsende" and "davon … verfügbar", which disagree ([ANALYSIS §2](ANALYSIS.md)).

```
Zum Ausgeben      = balance today of every account that counts
                    (one switch per account; default: all but accounts of the kind Sparkonto; an account without a kind counts)
Geht sicher ab    = what is entered and not yet booked, up to the horizon:
                    repeating expenses on an account that counts · subscription charges · open invoices
                    (rest; a passed deadline counts today). Subscriptions and invoices name no account and always count
Zurückgelegt      = money of savings goals that lies on an account that counts
                    (a goal that names no account, or one that is gone, reserves nothing)
Noch frei         = Zum Ausgeben − Geht sicher ab − Zurückgelegt

Horizon           = the day before the next occurrence of the main income that has not arrived yet
                    (main income = among the incomes that repeat monthly or more often on an account that counts,
                    the one with the largest amount per month; none entered: the month's end).
                    An occurrence has arrived once "Ist da" or an import settled it – also when it came early.
                    If that occurrence is due today or earlier, the card is in the waiting state (edge cases)
Tage              = today … horizon, both included
Spent today       = today's expenses on an account that counts, without transfers, that are not a planned item
                    (an occurrence of a repeating booking, a paid invoice, a subscription charge – by its link or by
                    the same match as choice 3): the rent booked today and a cash withdrawal are not "spent today"
Tagesrate         = floor((Noch frei + Spent today) ÷ Tage), never below 0
Heute             = Tagesrate − Spent today
Diese Woche       = Heute + Tagesrate × the days after today up to Sunday (never past the horizon); Heute may be negative here
Shown             = Heute and Diese Woche never below 0,00 €, on the card and in "Geht das?"; Noch frei may show a minus
```

Four choices inside it, each a deliberate answer to "I spend money I do not have":

1. **Income counts when it is there.** An expected salary never raises the number; the card says when it comes. Two changes against today: the outlook no longer adds a repeating salary in advance, and **a repeating income no longer books itself on its date** – it waits as one line until "Ist da" or until an import brings it (which also ends the double booking of today, where the self-booked and the imported salary both land). Repeating expenses keep booking themselves.
2. **The horizon is the next income, not the calendar.** With a salary on the 1st this is the month's end, as today. With a salary on the 15th the number says how far the money has to reach – a month's end would show a minus on the 10th although nothing is wrong.
3. **A charge counts once.** A subscription or an open invoice that a repeating booking or an imported booking already stands for is not deducted again (same amount, the name contained in the payee or the invoice's reference in the purpose, within three days; for an invoice the import preview offers "Als bezahlt markieren") – today "Streamly" and "STREAMLY.EXAMPLE 8812" count twice.
4. **Budgets do not reduce the number.** A budget divides free money, it does not take it away; "Geht das?" shows both.

Nothing is guessed from past spending (as decided on 2026-11-03). Only the main currency. Integer cents; the day rate is rounded down, the rest stays in the pot.

### Three examples

| | 1 · normal month | 2 · salary on the 15th, not there yet | 3 · several accounts, cash, a card |
| --- | --- | --- | --- |
| Today → horizon | Thu 12 Nov → 30 Nov, 19 days | Tue 10 Nov → Sat 14 Nov, 5 days | Tue 24 Nov → 30 Nov, 7 days |
| Zum Ausgeben | Girokonto 1.034,30 + Bargeld 35,00 = **1.069,30** (Sparkonto 2.750,00 does not count) | Girokonto **212,40** | Girokonto 640,00 + Bargeld 45,00 + Kreditkarte −180,50 = **504,50** (Gemeinschaftskonto, Sparkonto do not count) |
| Geht sicher ab | Abos 45,88 + Rechnungen 251,40 (one past its deadline) = **297,28** | Stadtwerke 86,40 on the 12th = **86,40** | Wolkenplatz 2,99 + Zahnarzt 120,00 = **122,99** |
| Zurückgelegt | "Neues Rad" on the Girokonto **80,00** ("Urlaub" lies on the Sparkonto: already gone) | **0,00** | "Notgroschen" on the Girokonto **100,00** |
| **Noch frei** | **692,02 €** | **126,00 €** | **281,51 €** |
| Heute · Woche | 36,42 € · 145,68 € (4 days) | 25,20 € · 126,00 € (the week ends at the horizon) | 40,21 € · 241,26 € (6 days) |
| Says beside it | "Gehalt kommt am 1. Dez." | "Gehalt kommt am 15. Nov. · zählt, wenn es da ist" | "2 Konten zählen nicht mit" |

After an expense of 12,90 € in example 1: Heute 23,52 € · Woche 132,78 € · bis 30. Nov. 679,12 €.

### Edge cases

| Case | Behaviour |
| --- | --- |
| The main income is due today or late, and not booked | the number never adds it, and it does not plan the new period on money that is not there. While the income waits the card shows **one figure, "Noch da"** (Zum Ausgeben − what is due up to today − Zurückgelegt, never below 0,00 €) with "Bis das Gehalt gebucht ist, zählt nur, was da ist." – no switch Heute · Woche · bis …, so nothing says "all of it today", and no minus for a month whose salary is simply not posted yet. "Geht das?" answers with one row "Danach noch da". One line stays until it is settled: "Gehalt von heute ist noch nicht gebucht." (later "Gehalt vom 1. Dez. …") with "Ist da" (books it; the number is back at once) and "Kommt noch" (folds the buttons away for three days; the sentence stays). An import that brings the salary settles it: for incomes the join goes by the payee word and the date (five days either side), the amount may differ, and the preview asks "Ist das das Gehalt vom 1. Dez.?"; "Ist da" is not offered for an income the import already brought |
| The salary comes early (due on the 1st, there on the 30th) | that occurrence has arrived, so the horizon moves on to the day before the next one; the number never says "all of it today" |
| Money comes in today (salary, a refund) | it counts at once: the day rate is computed from what is free now plus what was spent today, no morning snapshot |
| More spent today than the day rate | Heute shows 0,00 € and the line "Heute ist nichts mehr frei · diese Woche noch 85,68 €" – it says what is left, not by how much a mark was passed; tomorrow's rate is simply a little lower. No red, no count of such days. When Noch frei is at or below zero, the line of the next row wins |
| Noch frei below zero | the figure is the minus in normal ink; line "Bis zum 30. Nov. ist 57,98 € mehr verplant, als da ist." and the link to the sheet, which shows what goes out and when |
| No account | "Noch kein Konto. Ein Kontostand reicht für die erste Zahl." |
| Cash | the Bargeld account counts; a withdrawal is a transfer and changes nothing; a cash expense is recorded like any other ("Bar" in "Ändern") |
| Several accounts | sum of those that count; the sheet lists each and names those left out |
| Balance may be stale (no import for a while) | the sheet says "Stand: Girokonto · Import vom 9. Nov." and offers "Kontostand anpassen"; the card does not nag |
| An imported booking matches one typed by hand | the import joins the two instead of booking twice: same amount, date within three days, and – where the typed one has a payee – that word contained in the bank's text; several candidates: the nearest date. Each join stands in the preview ("mit Eintrag vom 12. Nov. zusammengeführt") and can be undone. Today 0 of 2 are recognised ([ANALYSIS §1](ANALYSIS.md)) |
| A planned charge is booked today (rent, a paid invoice, an imported subscription) | it was in "Geht sicher ab" this morning, so it is not "spent today": Heute does not move |
| Several repeating incomes | only the main income sets the horizon (largest per month among those that repeat monthly or more often; a yearly bonus never does); the others count when they are there and move nothing else |
| A goal from before the update | names no account, so it reserves nothing and the number does not drop by itself; the goal asks once "Wo liegt das Geld?" |
| A repeating booking or income on an account that does not count | ignored by the number and by the horizon |
| "Werte ausblenden" on | every amount, every bar and segment width and every budget word ("fast aufgebraucht") is masked – on the card, in "Geht das?", in "So entsteht die Zahl", in the savings proposal in "Jetzt wichtig" and in the Bedenkzeit line (`SensitiveValue`, as the charts do today; the mockups show it for the card, the other surfaces follow in phase 3). A bar never tells more than the masked text beside it. Typing an expense still works and confirms without a figure; a kept, unsent amount is masked too |
| The horizon is today (the day before the salary is due) | Tage = 1; Heute = Noch frei – the last day of the period, before the money has come |

## 2. The card on the overview – two directions

Both replace today's card "Diesen Monat". "Kontostand" stays in the catalogue, stands after the new card, loses its "Ausgabe +" (it only navigated) and takes the smaller figure size, so the largest money figure on the overview is "Noch frei" and not the net worth. The default overview "Ruhig" keeps its one card: the money card shows in "Ausführlich" (one tap, "Mehr anzeigen") – decided here, [README](README.md). Both obey the living-scenes rules for money: step 0, a plain card, no picture, no fill level of a balance, nothing that shows an amount at a glance beyond the text.

| | **A – "Eine Zahl, ein Feld"** (recommended) | **B – "Umschläge"** |
| --- | --- | --- |
| Leads with | "Noch frei" as one big figure, switch Heute · Woche · bis 30. Nov. | the bar "Geht noch ab · Zurückgelegt · Frei" that explains the number, then envelopes as tiles |
| Record an expense | type the amount into the card, Enter (or "Erfassen"): 2 grips, 0 decisions. The phone shows the number pad; the category is then one optional tap on a chip in the confirmation row. On a keyboard a word after the amount ("12,90 Bäcker") names the payee. A typed, unsent amount is kept on the device until sent or cleared | tap an envelope, type the amount, "Erfassen": 3 grips, 1 decision (which envelope) |
| Category | with a word: guessed (rule → last booking of the payee → keyword); without: the three most used categories as chips in the confirmation row, else "Ohne Kategorie" | chosen by the envelope – always right, but asked every time |
| Budgets, goal | three quiet rows under the field | the tiles themselves |
| Stimulus | 1 field, 2 buttons, 1 switch, 3 thin bars | 1 bar of 3 segments, 3 tiles, 1 button; more colour above the fold |
| Good at | the answer in one glance; the least to decide in the moment of paying | seeing where the money is; precise budgets |
| Weak at | an expense without a word lands in "Ohne Kategorie" until fixed | louder; the number of today is small; a fourth budget does not fit the row |

Recommendation **A**: the brief's two central sentences are "one honest number in front" and "amount, done". B's explaining bar is kept where it belongs – in the sheet "So entsteht die Zahl", one tap away.

What goes instead (FOCUS checklist 9): the card "Diesen Monat", the two "Ausgabe +" buttons that only navigated (Kontostand, Budgets), the figure "davon … verfügbar", and the Budgets page's own "Noch je Tag" in its head (a second day figure that would disagree; each budget keeps its own line). With the budget rows on the card, the "Budgets" card can leave the default set (it stays in the catalogue).

## 3. Before buying – "Geht das?"

A small sheet from the card (and from the finance page, the command palette, the Merkliste): type an amount, optionally what for. It answers with one sentence and three rows – free today, this week and up to the horizon *afterwards* – plus the budget of the guessed category. Three answers: "Geht." · "Mehr als heute frei ist. Die Woche trägt es." · "Das ist mehr, als bis zum 30. Nov. frei ist. Es fehlen 57,98 €." (this one shows only the row up to the horizon – three minus figures would add alarm, not information; a row never shows less than 0,00 € for today or the week). The buttons keep their order and weight in all three answers: the sheet informs, it does not steer Then: "Ausgeben und buchen", "Auf die Bedenkzeit-Liste", "Schließen". It never blocks and never comments; a "no" offers the Bedenkzeit list or a savings goal as the next step.

## 4. Bedenkzeit – in the Merkliste

No new list: a Merkliste item of the kind "Kaufen" gets an optional price and a date "Bedenkzeit bis" (1 day · 1 week · 1 month, default a week). Finance sends the wish over the event bus (today's `bookmark.requested` needs a link; it gets an optional link, price and date); the way back is a plain link – "Geht das?" opens finance's sheet with the amount, "In ein Sparziel legen" opens the goal deposit in Budgets. A button whose target module is switched off is not shown. The modules do not import each other. When the time is over the row asks "Noch wichtig?" with "Geht das?" · "Doch nicht" · "Länger überlegen". No reminder by default (a quiet one can be switched on). One optional line names the last thing let go, never a running total: "Zuletzt nicht gekauft: Regenjacke · 89,00 € behalten" with "In ein Sparziel legen".

## 5. Saving

Goals stay where they are (module Budgets: goal, deposits, monthly rate). New:

- **Where the money lies.** A goal says "Liegt auf: Sparkonto" (a deposit offers the transfer; the money is out of the number by itself) or stays on the Girokonto (then it is "Zurückgelegt" and leaves the number). This closes today's gap: goals and real transfers know nothing of each other.
- **One proposal when the income is there:** "Gehalt ist da. 150,00 € für Urlaub zurücklegen?" – "Zurücklegen" · "Anderer Betrag" · "Diesen Monat nicht". Once per income, never repeated after "nicht".
- **The rest, when the next income is there:** "Vom letzten Gehalt sind 38,00 € übrig. In ein Ziel legen?" (the period is the one of the number, not the calendar month)
- **Calm progress:** a bar, "790 von 1.200 €", "150 € im Monat · im Februar erreicht". Taking money out is "Aus dem Topf genommen" – no comment, no lost progress.

**Off switches** (FOCUS checklist 2; Einstellungen → Finanzen, mirrored under "Fokus & Aufmerksamkeit"): "Geht das?" on the card (on) · Bedenkzeit line "Zuletzt nicht gekauft" (on) · Bedenkzeit reminder (off) · proposal when the income is there (on; "Diesen Monat nicht" is always one tap) · rest of the month (off). The card itself is a widget and can be removed like any other.

## 6. Checked for feasibility (details go to the hand-offs)

- **One formula:** `modules/finance/free.ts`, one pure function with a table test; `finance/public.ts` exports the result for Budgets; the assistant's existing local computation takes the same result. No second formula anywhere.
- **No module imports another for this.** Finance reads subscriptions and invoices as today. Goals reach finance through a new manifest contribution `reserves` (pattern: `plannable`; a new key in the core's contributions) that Budgets provides for what is reserved, and a second one for the card's budget and goal rows; the providers may read finance's spending exports (as Budgets does today) but never the free number or anything that calls them back (no circle).
- **Data:** `account.counts?`, `goal.accountId?`, Merkliste item `priceCents?`, `thinkUntil?`, the booking's bank reference in an own internal field `bankRef?` (`sourceRef` keeps meaning "linked to an invoice or subscription"); each optional, with a version bump and a no-op migration. Bank rules stay device-local.
- **Import:** the stable bank reference and the join with a typed booking **supersede** the decision of 2026-10-31 ("dedupe key unchanged", [modules-money](../../decisions/modules-money.md)); a new bullet goes there with the build. Old rows keep the old key; an imported booking's id is a keyed hash of the bank reference (ids travel unencrypted in the sync; the reference itself stays an encrypted value), so two devices that import the same file converge.
- **Finance's repeat service** changes for income only (see choice 1).
- **Merkliste:** a wish without a link is stored by title and kind "Kaufen" (today's handler drops an item without a link).
- **Known limit:** a subscription or invoice paid from an account that does not count is still deducted (neither names its account).
- Nothing of this goes to the assistant's provider: no new `aiSchema` field, collection or computed name; `privacy.test.ts` and `exclusion.test.ts` stay as they are. No new network destination; no credential.
