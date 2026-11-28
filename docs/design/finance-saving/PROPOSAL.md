# Finance and saving – what is shown at the stop (phase 2)

> The record of the stop. After the maintainer's answer the concept files hold ([README](README.md)); where they differ from this page, they win.

Pictures: PR text. Rebuild: `PR=1 node docs/design/finance-saving/mockups/render.mjs` (writes to `web/.screens/finance-saving/`, never into the repo). Sample data is invented; today is Thursday 2026-11-12, the salary comes on the 1st.

## 1. The number "Noch frei"

One number, computed in one place, shown everywhere money is asked about (card, sheet, "Geht das?", the finance page, the budgets module through `finance/public.ts`). It replaces **both** of today's figures, "Frei bis Monatsende" and "davon … verfügbar", which disagree ([ANALYSIS §2](ANALYSIS.md)).

```
Zum Ausgeben      = balance today of every account that counts
                    (default: Girokonto, Bargeld, Karte; a Sparkonto does not; one switch per account)
Geht sicher ab    = what is entered and not yet booked, up to the horizon:
                    repeating expenses · subscription charges · open invoices (rest; a passed deadline counts today)
                    · repeating transfers to an account that does not count
Zurückgelegt      = money of savings goals that still lies on an account that counts
Noch frei         = Zum Ausgeben − Geht sicher ab − Zurückgelegt

Horizon           = the day before the next expected income after today (a repeating income); none entered: the month's end
Tage              = today … horizon, both included
Heute             = floor(Noch frei at the start of today ÷ Tage) − spent today
Diese Woche       = Heute + day rate × the days after today up to Sunday (never past the horizon)
```

Four choices inside it, each a deliberate answer to "I spend money I do not have":

1. **Income counts when it is there.** An expected salary never raises the number; the card says when it comes. This is the change against today, where a repeating salary is added in advance.
2. **The horizon is the next income, not the calendar.** With a salary on the 1st this is the month's end, as today. With a salary on the 15th the number says how far the money has to reach – a month's end would show a minus on the 10th although nothing is wrong.
3. **A charge counts once.** A subscription that a repeating booking or an imported booking already stands for is not deducted again (same amount, the name contained in the payee, within three days) – today "Streamly" and "STREAMLY.EXAMPLE 8812" count twice.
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
| The income is due today or late, and not booked | the horizon is today: the number is simply what is left right now, nothing of the new month is planned on money that is not there. One calm line "Gehalt von heute ist noch nicht gebucht." (later "Gehalt vom 15. Nov. …") with "Ist da" (books it; the number then reaches to the next income) and "Kommt noch" (the line folds away for three days) |
| More spent today than the day rate | Heute shows 0,00 € and the line "Für heute ist alles ausgegeben · diese Woche sind noch 85,68 € frei" – it says what is left, not by how much a mark was passed; tomorrow's rate is simply a little lower. No red, no count of such days |
| Noch frei below zero | the figure is the minus in normal ink; line "Bis zum 30. Nov. ist 57,98 € mehr verplant, als da ist." and the link to the sheet, which shows what goes out and when |
| No account | "Noch kein Konto. Ein Kontostand reicht für die erste Zahl." |
| Cash | the Bargeld account counts; a withdrawal is a transfer and changes nothing; a cash expense is recorded like any other ("Bar" in "Ändern") |
| Several accounts | sum of those that count; the sheet lists each and names those left out |
| Balance may be stale (no import for a while) | the sheet says "Stand: Girokonto · Import vom 9. Nov." and offers "Kontostand anpassen"; the card does not nag |
| An imported booking matches one typed by hand | the import marks the typed one as confirmed instead of booking twice (same amount, date within three days) |
| "Werte ausblenden" on | every amount, every bar and segment width and every budget word ("fast aufgebraucht") is masked – on the card, in "Geht das?", in "So entsteht die Zahl", in the savings proposal in "Jetzt wichtig" and in the Bedenkzeit line (`SensitiveValue`, as the charts do today). A bar never tells more than the masked text beside it. Typing an expense still works and confirms without a figure |
| Horizon is today | Tage = 1; Heute = Noch frei |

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

What goes instead (FOCUS checklist 9): the card "Diesen Monat", the two "Ausgabe +" buttons that only navigated (Kontostand, Budgets), the figure "davon … verfügbar". With the budget rows on the card, the "Budgets" card can leave the default set (it stays in the catalogue).

## 3. Before buying – "Geht das?"

A small sheet from the card (and from the finance page, the command palette, the Merkliste): type an amount, optionally what for. It answers with one sentence and three rows – free today, this week and up to the horizon *afterwards* – plus the budget of the guessed category. Three answers: "Geht." · "Mehr als heute frei ist. Die Woche trägt es." · "Das ist mehr, als bis zum 30. Nov. frei ist. Es fehlen 57,98 €." (this one shows only the row up to the horizon – three minus figures would add alarm, not information) Then: "Ausgeben und buchen", "Auf die Bedenkzeit-Liste", "Schließen". It never blocks and never comments; a "no" offers the Bedenkzeit list or a savings goal as the next step.

## 4. Bedenkzeit – in the Merkliste

No new list: a Merkliste item of the kind "Kaufen" gets an optional price and a date "Bedenkzeit bis" (1 day · 1 week · 1 month, default a week). Finance sends the wish over the event bus; the modules do not import each other. When the time is over the row asks "Noch wichtig?" with "Geht das?" · "Doch nicht" · "Länger überlegen". No reminder by default (a quiet one can be switched on). One optional line names the last thing let go, never a running total: "Zuletzt nicht gekauft: Regenjacke · 89,00 € behalten" with "In ein Sparziel legen".

## 5. Saving

Goals stay where they are (module Budgets: goal, deposits, monthly rate). New:

- **Where the money lies.** A goal says "Liegt auf: Sparkonto" (a deposit offers the transfer; the money is out of the number by itself) or stays on the Girokonto (then it is "Zurückgelegt" and leaves the number). This closes today's gap: goals and real transfers know nothing of each other.
- **One proposal when the income is there:** "Gehalt ist da. 150,00 € für Urlaub zurücklegen?" – "Zurücklegen" · "Anderer Betrag" · "Diesen Monat nicht". Once per income, never repeated after "nicht".
- **The rest of the month:** "Vom Oktober sind 38,00 € übrig. In ein Ziel legen?"
- **Calm progress:** a bar, "790 von 1.200 €", "150 € im Monat · im Februar erreicht". Taking money out is "Aus dem Topf genommen" – no comment, no lost progress.

**Off switches** (FOCUS checklist 2; Einstellungen → Finanzen, mirrored under "Fokus & Aufmerksamkeit"): "Geht das?" on the card (on) · Bedenkzeit line "Zuletzt nicht gekauft" (on) · Bedenkzeit reminder (off) · proposal when the income is there (on; "Diesen Monat nicht" is always one tap) · rest of the month (off). The card itself is a widget and can be removed like any other.

## 6. How the parts hang together (for the builders)

- `modules/finance/free.ts`: one pure function with a table test; `finance/public.ts` exports the result for Budgets; the assistant's local `aiComputed` uses the same. No second formula anywhere.
- Finance may read subscriptions and invoices (as today). Goals reach finance through a manifest contribution `money` that Budgets provides (pattern: `plannable`): `reserved()` for the number, `glance()` for the card's rows. Finance imports no other module for this.
- Data: `account.counts?` (default by kind), `goal.accountId?`, Merkliste item `priceCents?`, `thinkUntil?`; each optional with a version bump and a no-op migration. Bank rules stay device-local.
- Nothing of this goes to the assistant's provider: no new `aiSchema` field, collection or computed name (the existing local `balance` computation takes the new function's result); `privacy.test.ts` and `exclusion.test.ts` stay as they are. No new network destination; no credential.
