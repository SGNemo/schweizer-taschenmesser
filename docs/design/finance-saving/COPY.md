# Finance and saving – copy (de, en)

Binding words for [CONCEPT](CONCEPT.md) and [CONCEPT-INTAKE](CONCEPT-INTAKE.md); German goes into `web/src/strings.ts`, English into `web/src/i18n/locales/en/` (same keys). Strings from the concept and the `p2-*` mockups are taken verbatim; "(new)" in the last column marks every string added here (review those). Existing keys are reused, not copied.

- **Placeholders:** `{amount}` = `formatMoney` output ("12,90 €" / "€12.90"); `{date}` = short date ("1. Dez." / "1 Dec"); `{day}` = weekday date ("Do., 19. Nov." / "Thu 19 Nov"); `{month}` = month name; `{weekEnd}` = the weekday name the week ends on ("Sonntag" / "Sunday"); `{name}`, `{goal}`, `{account}`, `{category}`, `{bank}`, `{app}` = user or preset names; `{n}` always has a 1-variant, written "1: … · n: …".
- **Hidden values:** every `{amount}` is rendered through `SensitiveValue`; where a whole sentence would only say a number, the masked form is listed.
- **Words kept apart:** "Noch frei" (the number) · "Noch da" (waiting state) · "Zum Ausgeben" (balances that count) · "Zurückgelegt" (goal money on a counting account). en: "Left to spend" · "On hand" · "To spend" · "Set aside". The main income is `{income}` (next rule).

- **`{income}` (changed):** only strings that need no article take `{income}` = the main income's category name ("Rente kommt am 1. Dez.", "Rente ist da. …"), default „Gehalt“ / en "salary"; one helper fills it and capitalises it at the start of an English sentence ("Salary on 1 Dec …"). Every string that would need an article is worded without the income's name ("Bis es gebucht ist, …", "Seit dem letzten Geldeingang …"). Test: a feminine category name ("Rente") reads right in every string.

## 1. The number and its states

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.free.label` | Noch frei | Left to spend | figure label, card and page head |
| `finance.free.today` | Heute | Today | switch |
| `finance.free.week` | Woche | Week | switch |
| `finance.free.until(date)` | bis {date} | until {date} | switch, third tab |
| `finance.free.lineIncome(date, amount, n)` | {income} kommt am {date} · {amount} für {n} Tage | {income} on {date} · {amount} for {n} days | (changed) normal; 1: "für 1 Tag" / "for 1 day" |
| `finance.free.lineNoIncome(amount, n)` | {amount} für {n} Tage | {amount} for {n} days | no income entered; 1: "für 1 Tag" / "for 1 day" |
| `finance.free.lineLastDay(amount)` | {income} kommt morgen · {amount} für heute | {income} tomorrow · {amount} for today | (new, changed) last day, horizon today |
| `finance.free.lineLastDayNoIncome(amount)` | Letzter Tag des Monats · {amount} für heute | Last day of the month · {amount} for today | (new) last day, no income |
| `finance.free.lineUsedUp(amount)` | Heute ist nichts mehr frei · diese Woche noch {amount} | Nothing left for today · {amount} left this week | today used up |
| `finance.free.lineUsedUpWeekEnd(day)` | Heute ist nichts mehr frei · ab {day} geht es weiter | Nothing left for today · more from {day} | (new) today used up and the week's rest is 0,00 € (the week's last day, or the week ends at the horizon) |
| `finance.free.lineZero(date)` | Bis zum {date} ist alles verplant. | Everything until {date} is already planned. | (new) exactly 0,00 € up to the horizon |
| `finance.free.lineBelow(date, amount)` | Bis zum {date} ist {amount} mehr verplant, als da ist. | Until {date}, {amount} more is planned than you have. | only below zero (exactly zero: `lineZero`); wins over "used up" |
| `finance.free.waitingLabel` | Noch da | On hand | waiting state, the one figure |
| `finance.free.lineWaiting` | Bis es gebucht ist, zählt nur, was da ist. | Until it's booked, only what you have now counts. | (changed) waiting state |
| `finance.free.payToday` | {income} von heute ist noch nicht gebucht. | Today's {income} isn't booked yet. | (changed) line above the figure |
| `finance.free.payLate(date)` | {income} vom {date} ist noch nicht gebucht. | {income} due on {date} isn't booked yet. | (changed) after the day |
| `finance.free.arrived` | Ist da | It's in | button |
| `finance.free.notYet` | Kommt noch | Still coming | button; folds for three days |
| `finance.free.bookedToast(amount)` | {income} gebucht · {amount} | {income} booked · {amount} | (changed) toast, + `finance.capture.change` · `ui.undo` |
| `finance.free.bookedToastHidden` | {income} gebucht | {income} booked | (new, changed) toast while values are hidden |
| `finance.free.srFigure(period, amount)` | Noch frei {period}: {amount} | Left to spend {period}: {amount} | (new) screen reader; period = "heute" · "diese Woche" · "bis zum {date}" / "today" · "this week" · "until {date}" |
| `finance.free.srWaiting(amount)` | Noch da: {amount}. {income} ist noch nicht gebucht. | On hand: {amount}. {income} isn't booked yet. | (new, changed) screen reader, waiting |
| `finance.free.srHidden` | Ausgeblendet. Zum Einblenden tippen | Hidden. Tap to show | mask (mockup); en (new) |
| `finance.free.maskHint` | Zum Einblenden tippen | Tap to show | mask, visible hint |

## 2. The card "Geld" and the sheet "So entsteht die Zahl"

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.card.title` | Geld | Money | card head, links to the finance page; widget name |
| `finance.card.titleLink` | Zu den Finanzen | Open Finances | (new) aria-label of the title link |
| `focus.hideValues` / `finance.card.showValues` | Werte ausblenden · Werte einblenden | Hide amounts · Show amounts | eye button (existing setting); "einblenden" (new) if no key exists |
| `finance.card.periodGroup` | Noch frei | Left to spend | aria-label of the switch (mockup) |
| `finance.card.howLink` | So entsteht die Zahl | How this is worked out | link |
| `finance.card.left(amount)` | noch {amount} | {amount} left | budget row |
| `budgets.almostUsed` | fast aufgebraucht | almost used up | budget row, existing word; hidden when masked |
| `finance.card.over(amount)` | {amount} über dem Budget | {amount} over budget | budget row over its limit (mockup) |
| `finance.card.goal(saved, target)` | {saved} von {target} | {saved} of {target} | goal row |
| `finance.card.srBudget(name, amount, limit)` | {name}: noch {amount} von {limit} | {name}: {amount} left of {limit} | (new) bar, screen reader |
| `finance.card.srBudgetOver(name, amount)` | {name}: {amount} über dem Budget | {name}: {amount} over budget | (new) bar, screen reader |
| `finance.card.srGoal(name, saved, target)` | {name}: {saved} von {target} gespart | {name}: {saved} of {target} saved | (new) bar, screen reader |
| `finance.sr.hiddenAmount` | Betrag ausgeblendet | amount hidden | (new) what a screen reader hears in place of every masked amount inside a sentence, on every surface |
| `finance.card.srHiddenRow(name)` | {name}: ausgeblendet | {name}: hidden | (new) row while masked |
| `finance.card.empty` | Noch kein Konto. Ein Kontostand reicht für die erste Zahl. | No account yet. One balance is enough for the first number. | empty state |
| `finance.card.emptyAction` | Konto anlegen | Add account | empty state |
| `finance.sheet.title` | So entsteht die Zahl | How this is worked out | sheet title; close = `actions.close` |
| `finance.sheet.toSpend` | Zum Ausgeben | To spend | group |
| `finance.sheet.notCounted(account)` | {account} zählt nicht mit | {account} isn't counted | row |
| `finance.sheet.chooseAccounts` | Konten wählen | Choose accounts | link |
| `finance.sheet.goingOut(date)` | Geht sicher noch ab bis {date} | Still to go out until {date} | group |
| `finance.sheet.subscriptions(list)` | Abos: {list} | Subscriptions: {list} | row; list = "Streamly 15. · Fitwerk 20." / "Streamly 15th · Fitwerk 20th" |
| `finance.sheet.invoices(list)` | Rechnungen: {list} | Invoices: {list} | row |
| `finance.sheet.repeating(list)` | Wiederkehrend: {list} | Repeating: {list} | (new) row for repeating expenses |
| `finance.sheet.deadlinePassed(date)` | Frist war am {date} | Deadline was {date} | inside the invoices row (overdue ink) |
| `finance.sheet.setAside` | Zurückgelegt | Set aside | group |
| `finance.sheet.goalOn(goal, account)` | {goal} (liegt auf: {account}) | {goal} (in {account}) | mockup has "liegt auf dem Girokonto"; the article cannot follow a user's account name, so the pattern takes the colon of §6 |
| `finance.sheet.total(date)` | Noch frei bis {date} | Left to spend until {date} | total |
| `finance.sheet.perDay(n)` | geteilt durch {n} Tage → heute | divided by {n} days → today | 1: "geteilt durch 1 Tag" / "divided by 1 day" |
| `finance.sheet.perWeek(weekEnd, n)` | bis {weekEnd} ({n} Tage) → diese Woche | to {weekEnd} ({n} days) → this week | 1: "(1 Tag)" / "(1 day)" |
| `finance.sheet.waitingTotal` | Noch da | On hand | (new) total row in the waiting state |
| `finance.sheet.footIncome(date)` | {income} am {date} zählt erst, wenn es da ist. | {income} on {date} only counts once it's in. | (changed) footer |
| `finance.sheet.footNoIncome` | Kein regelmäßiger Geldeingang eingetragen: gerechnet wird bis Monatsende. | No regular income entered: worked out to the end of the month. | (new, changed) footer, no income |
| `finance.free.sheet.stale(account, date)` | Stand: {account} · letzte Buchung am {date} | As of: {account} · last transaction on {date} | (new) stale balance; the only stale key |
| `finance.sheet.adjustBalance` | Kontostand anpassen | Adjust balance | link beside "Stand" |
| `finance.sheet.srOpen` / `srClosed` | aufgeklappt · zugeklappt | expanded · collapsed | (new) only if the group button lacks `aria-expanded` text |

## 3. Recording in the card

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.capture.placeholder` | Betrag | Amount | phone, number pad; also the aria-label |
| `finance.capture.placeholderText` | Betrag, z. B. 12,90 Bäcker | Amount, e.g. 12.90 bakery | with a keyboard |
| `finance.capture.submit` | Erfassen | Add | button; disabled until an amount parses |
| `finance.capture.unreadable` | Das habe ich nicht als Betrag gelesen. Ein Betrag wie 12,90 reicht. | I couldn't read that as an amount. Something like 12.90 is enough. | under the field; input kept |
| `finance.capture.done(amount, category)` | {amount} erfasst · {category} | {amount} added · {category} | confirmation, + "Ändern" · "Rückgängig" |
| `finance.capture.doneBare(amount)` | {amount} erfasst | {amount} added | without a category, + three chips · "Rückgängig" |
| `finance.capture.doneHidden(category)` | Erfasst · {category} | Added · {category} | (new) values hidden; without a category "Erfasst" / "Added" |
| `finance.capture.chips` | Kategorie wählen | Choose a category | (new) aria-label of the chip group |
| `finance.capture.change` · `ui.undo` · `ui.undone` | Ändern · Rückgängig · Rückgängig gemacht. | Change · Undo · Undone. | "Ändern" opens the booking editor (key new, word from the concept); the other two exist |
| `finance.capture.srDone(amount, category, free)` | {amount} erfasst als {category}. Noch frei heute: {free} | {amount} added as {category}. Left to spend today: {free} | (new, changed) live region after recording |
| `finance.capture.srDoneBare(amount, free)` | {amount} erfasst. Noch frei heute: {free} | {amount} added. Left to spend today: {free} | (new) live region, without a category; values hidden: both forms with `finance.sr.hiddenAmount` for `{amount}` and `{free}` |

## 4. "Geht das?"

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.check.title` | Geht das? | Can I afford it? | title, card button, palette entry, Merkliste row |
| `finance.check.amount` | Betrag | Amount | field label (aria) |
| `finance.check.what` | Wofür? (optional) | What for? (optional) | field |
| `finance.check.chip(category)` | {category}, ändern | {category}, change | (new) aria-label of the guessed category chip |
| `finance.check.prompt` | Ein Betrag reicht für die Antwort. | An amount is enough for an answer. | (new) before anything is typed |
| `finance.check.fits(amount)` | Geht. Danach sind heute noch {amount} frei. | Yes. That leaves {amount} for today. | answer 1 |
| `finance.check.week(amount)` | Mehr als heute frei ist. Die Woche trägt es: danach bleiben {amount}. | That's more than today's share. The week covers it: {amount} left. | answer 2 |
| `finance.check.horizon(date, amount)` | Mehr als heute frei ist. Bis zum {date} bleiben danach {amount}. | That's more than today's share. {amount} left until {date}. | answer 2, week does not carry it ("…" of the concept read as the same first sentence) |
| `finance.check.over(date, amount)` | Das ist mehr, als bis zum {date} frei ist. Es fehlen {amount}. | That's more than you have free until {date}. You're {amount} short. | answer 3, only the horizon row |
| `finance.check.waiting` | {income} ist noch nicht gebucht – gerechnet ist mit dem, was da ist. | {income} isn't booked yet – this only counts what you have now. | (changed) waiting state |
| `finance.check.waitingOver(amount)` | Das ist mehr, als gerade da ist. Es fehlen {amount}. | That's more than you have right now. You're {amount} short. | (new) waiting state, amount above "Noch da" |
| `finance.check.hiddenAnswer` | Die Antwort enthält Beträge. Zum Einblenden tippen | The answer has amounts in it. Tap to show | (new) values hidden |
| `finance.check.rowToday` | Heute frei danach | Left today afterwards | row |
| `finance.check.rowWeek` | Diese Woche frei danach | Left this week afterwards | row |
| `finance.check.rowUntil(date)` | Bis {date} frei danach | Left until {date} afterwards | row |
| `finance.check.rowBudget(name)` | Budget {name} danach | {name} budget afterwards | row, only with a budgeted category |
| `finance.check.rowBudgetOver(amount)` | {amount} darüber | {amount} over | value of the budget row (warning ink) |
| `finance.check.rowWaiting` | Danach noch da | On hand afterwards | the one row, waiting state |
| `finance.check.spend` | Ausgeben und buchen | Spend and record | (changed) button 1; primary only in the answer "fits today" – in every other answer (week, horizon, over, waiting, values hidden) all three buttons are secondary/ghost; order never changes |
| `finance.check.think` | Auf die Bedenkzeit-Liste | Add to thinking list | button 2; hidden when the Merkliste is off |
| `actions.close` | Schließen | Close | button 3 |
| `finance.check.asGoal` | Oder als Sparziel anlegen | Or make it a savings goal | link, answer 3 only; hidden when Budgets is off |

## 5. Bedenkzeit

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `bookmarks.think.toast(day)` | Auf der Bedenkzeit-Liste bis {day} | On the thinking list until {day} | toast, + "Ansehen" / "View" · "Rückgängig" |
| `bookmarks.think.group` | Bedenkzeit | Thinking list | group above the others |
| `bookmarks.think.row(name, amount, day)` | {name} · {amount} · Bedenkzeit bis {day} | {name} · {amount} · thinking until {day} | row; without price the amount part drops |
| `bookmarks.think.over` | Bedenkzeit vorbei | Thinking time over | row meta after the date (mockup) |
| `bookmarks.think.ask` | Noch wichtig? | Still want it? | opened row |
| `finance.check.title` | Geht das? | Can I afford it? | button in the opened row |
| `bookmarks.think.letGo` | Doch nicht | Not after all | marks done as "nicht gekauft", with undo |
| `bookmarks.think.letGoToast(name)` | {name}: nicht gekauft | {name}: not bought | (new) toast, + "Rückgängig" |
| `bookmarks.think.longer` | Länger überlegen | Think it over longer | another week |
| `bookmarks.think.longerToast(day)` | Weiter überlegen bis {day} | Thinking on until {day} | (new) toast, + "Rückgängig" |
| `bookmarks.think.notBought` | nicht gekauft | not bought | status of the done item |
| `bookmarks.add.what` | Was? | What? | add form (mockup, existing field) |
| `bookmarks.think.price` | Preis (optional) | Price (optional) | add form, advanced |
| `bookmarks.think.time` | Bedenkzeit | Thinking time | add form, advanced |
| `bookmarks.think.options` | 1 Tag · 1 Woche · 1 Monat · keine | 1 day · 1 week · 1 month · none | select options, "keine" included; last choice kept |
| `bookmarks.add.save` | Merken | Save | add form button (mockup) |
| `bookmarks.think.kept(name, amount)` | Zuletzt nicht gekauft: {name} · {amount} behalten | Recently not bought: {name} · {amount} still yours | line under the group; never a total |
| `bookmarks.think.keptNoPrice(name)` | Zuletzt nicht gekauft: {name} | Recently not bought: {name} | (new) same line, item without a price |
| `bookmarks.think.toGoal` | In ein Sparziel legen | Put it in a savings goal | link; hidden when Budgets is off |
| `bookmarks.think.notifyTitle(name)` | Bedenkzeit vorbei: {name} | Thinking time is over: {name} | (new) optional reminder, soft; once per item, no follow-up |
| `bookmarks.think.notifyTitleMany(n)` | Bedenkzeit vorbei: {n} Dinge | Thinking time is over: {n} items | (new) one summary when several end together; 1: `notifyTitle(name)` |
| `bookmarks.think.notifyBody` | Noch wichtig? Du entscheidest in Ruhe. | Still want it? Decide in your own time. | (new) reminder body; actions "Ansehen" · "Später" ("Später" offers the standard snooze options) |
| `bookmarks.think.notifyHidden` | Bedenkzeit vorbei: eine Sache auf der Liste | Thinking time is over for one item | (new) title on the lock screen / values hidden |

## 6. Sparen

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `budgets.goal.lies(account)` | Liegt auf: {account} | Kept in: {account} | goal card |
| `budgets.goal.liesCounting(account)` | Liegt auf: {account} (zählt nicht als frei) | Kept in: {account} (not counted as left to spend) | goal on an account that counts (mockup) |
| `budgets.goal.whereAsk` | Wo liegt das Geld? | Where is the money? | (changed) once on an old goal; up to two accounts as buttons, more as a radio list with one confirming button (`actions.save`); "Woanders" always offered |
| `budgets.goal.whereHint` | Bis dahin hält Nemo nichts dafür zurück. | Until then, Nemo sets nothing aside for it. | (new) under the question |
| `budgets.goal.whereElsewhere` | Woanders | Somewhere else | (new) answer: not on a Nemo account |
| `budgets.goal.whereField` | Wo liegt das Geld? | Where is the money? | (new) field in the goal editor, same words |
| `budgets.deposit.open` | Etwas dazulegen | Put some in | goal card button |
| `budgets.deposit.amount` · `date` | Betrag · Datum | Amount · Date | dialog fields (existing words) |
| `budgets.deposit.transfer(from, to)` | Auch als Umbuchung buchen ({from} → {to}) | Also record as a transfer ({from} → {to}) | tick, on by default |
| `budgets.deposit.save` | Dazulegen | Put in | (new) dialog button |
| `budgets.deposit.toast(amount, goal)` | {amount} zu {goal} gelegt | {amount} added to {goal} | (new) toast, + "Rückgängig" |
| `budgets.propose.ask(amount, goal)` | {income} ist da. {amount} für {goal} zurücklegen? | {income} is in. Set aside {amount} for {goal}? | (changed) proposal, the line on the card "Geld"; at most once per calendar month; plain text, no live region; "Zurücklegen" is a secondary button (the card's one primary stays "Erfassen") |
| `budgets.propose.attention(goal)` | {income} ist da. Etwas für {goal} zurücklegen? | {income} is in. Set something aside for {goal}? | (new, changed) item in "Jetzt wichtig", no amount, leads to the card |
| `budgets.propose.askHidden(goal)` | {income} ist da. Etwas für {goal} zurücklegen? | {income} is in. Set something aside for {goal}? | (new, changed) values hidden |
| `budgets.propose.yes` | Zurücklegen | Set aside | answer |
| `budgets.propose.other` | Anderer Betrag | Different amount | answer, opens the deposit |
| `budgets.propose.no` | Diesen Monat nicht | Not this month | answer; nothing follows |
| `budgets.propose.done(amount, goal)` | {amount} für {goal} zurückgelegt. | {amount} set aside for {goal}. | after "Zurücklegen", + "Rückgängig" |
| `budgets.rest.ask(amount)` | Seit dem letzten Geldeingang sind {amount} übrig. In ein Ziel legen? | {amount} left since the last money came in. Put it in a goal? | (changed) the rest |
| `budgets.rest.to(goal)` | Für {goal} | For {goal} | one button per goal, two at most |
| `budgets.rest.leave` | Lassen | Leave it | answer |
| `budgets.goal.progress(saved, target)` | {saved} von {target} | {saved} of {target} | goal figure |
| `budgets.goal.plan(rate, month)` | {rate} im Monat · im {month} erreicht | {rate} a month · reached in {month} | month in the next twelve: name only ("im Februar") |
| `budgets.goal.planYear(rate, month, year)` | {rate} im Monat · im {month} {year} erreicht | {rate} a month · reached in {month} {year} | (new) beyond twelve months |
| `budgets.goal.planThisMonth(rate)` | {rate} im Monat · diesen Monat erreicht | {rate} a month · reached this month | (new) |
| `budgets.goal.noRate` | ohne festen Betrag | no fixed amount | goal without a rate |
| `budgets.goal.withdraw` | Etwas herausnehmen | Take some out | (new) goal menu |
| `budgets.goal.withdrawn` | Aus dem Topf genommen | Taken out of the pot | row label of a withdrawal |
| `budgets.goal.reached(target, goal)` | Geschafft. {target} für {goal}. | Made it. {target} for {goal}. | once |
| `budgets.goal.reachedGroup` | Erreicht | Reached | folded group |
| `budgets.goal.empty` | Noch kein Sparziel. Ein Ziel reicht. | No savings goal yet. One is enough. | empty |
| `budgets.goal.emptyAction` | Ziel anlegen | Add goal | empty |

## 7. File import

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.import.button` | Datei einlesen | Import a file | Buchungen tab, beside the search |
| `finance.import.drop` | Zum Einlesen loslassen | Drop to import | (new) drop overlay on the finance page |
| `finance.import.recognised(bank)` | {bank}-Export erkannt | {bank} export recognised | line title |
| `finance.import.generic` | Bank-Export gelesen | Bank export read | (new) line title without a known preset |
| `finance.import.new(n)` | {n} neue Buchungen | {n} new transactions | 1: "1 neue Buchung" / "1 new transaction" |
| `finance.import.known(n)` | {n} kannte ich schon | {n} already here | same for 1 |
| `finance.import.deleted(n)` | {n} hattest du gelöscht | {n} you had deleted | (new) line part after "kannte ich schon"; also the mark on unticked preview rows, there without the number ("hattest du gelöscht" / "you had deleted"); same for 1 |
| `finance.import.joined(n)` | {n} mit eigenen Einträgen zusammengeführt | {n} merged with your entries | same for 1 |
| `finance.import.foreign(n)` | {n} in anderer Währung übersprungen | {n} in another currency skipped | (new) PayPal rows; same for 1 |
| `finance.import.nothingNew` | Nichts Neues darin. | Nothing new in it. | (new) all rows known; + "Schließen" |
| `finance.import.columns` | Spalten noch nicht zugeordnet | Columns not assigned yet | (new) unknown layout; "Ansehen" opens the column dialog |
| `finance.import.whichAccount` | Auf welches Konto? | Which account? | (changed) first time per layout; up to two accounts as buttons, more as a radio list + `finance.import.next` |
| `finance.import.next` | Weiter | Next | (new) after the radio list |
| `finance.import.take` | Übernehmen | Add them | button |
| `finance.import.view` | Ansehen | View | button |
| `finance.import.dismiss` | Nicht übernehmen | Don't add | (new) dismisses the line, writes nothing |
| `finance.import.unknown` | Diese Datei kenne ich nicht als Bank-Export. Es gehen CSV, CAMT-XML, OFX und QIF. | I don't recognise this file as a bank export. CSV, CAMT XML, OFX and QIF work. | unknown format or extension |
| `finance.import.tooBig` | Die Datei ist größer als 5 MB. Ein kürzerer Zeitraum geht. | The file is over 5 MB. Try a shorter period. | (new) |
| `finance.import.tooManyRows` | Die Datei hat mehr als 2.000 Zeilen. Ein kürzerer Zeitraum geht. | The file has more than 2,000 rows. Try a shorter period. | (new) |
| `finance.import.twice` | Diese Datei ist schon eingelesen. | This file has already been imported. | same content hash |
| `finance.import.dropped` | Noch nicht übernommen. | Not added yet. | the app closed with a held file |
| `finance.import.droppedHint` | Zum Übernehmen die Datei noch einmal einlesen. | Import the file again to add it. | (new) after "Noch nicht übernommen." – not built in 4a: a held file is gone after a restart and nothing records it |
| `finance.import.done(n)` | {n} Buchungen übernommen. | {n} transactions added. | + "Rückgängig"; 1: "1 Buchung übernommen." / "1 transaction added." |
| `finance.import.undone` | Import zurückgenommen. | Import undone. | (new) after undo |
| `finance.import.attention(n)` | Bank-Export wartet · {n} neue Buchungen | Bank export waiting · {n} new transactions | (new) item in "Jetzt wichtig"; 1: "1 neue Buchung" |
| `finance.import.waiting` | Bank-Export wartet | Bank export waiting | (new, 4a build) item in "Jetzt wichtig" while the file is not matched yet, or nothing new is ticked |
| `finance.import.failed` | Das hat nicht geklappt. Probier es noch einmal. | That didn't work. Please try again. | (new, 4a build) in the line when "Übernehmen" or "Rückgängig" failed; nothing half written stays. (4b build) also the line of a share whose copy failed and of a folder file unreadable three times |
| `finance.import.joinedMark(date)` | mit Eintrag vom {date} zusammengeführt | merged with your entry from {date} | preview row, can be unticked |
| `finance.import.isSalary(date)` | Ist das „{income}“ vom {date}? | Is this “{income}” due on {date}? | (changed) preview, amount differs > 10 % |
| `finance.import.isSalaryYes` · `No` | Ja · Nein, eigene Buchung | Yes · No, a separate booking | (new, changed) answers |
| `finance.import.amountDiffers(name, date, amount)` | Ist das {name} vom {date}? Der Betrag ist anders: {amount}. | Is this {name} from {date}? The amount is different: {amount}. | (new) preview, a planned expense (rent, subscription) with another amount; the row starts unticked |
| `finance.import.amountDiffersYes` · `No` | Ja, zusammenführen · Nein, eigene Buchung | Yes, merge · No, a separate booking | (new) answers |
| `finance.import.shared` | geteilt | shared | (new) mark on a line that came by share (Android or PWA) |
| `finance.import.markPaid` | Als bezahlt markieren | Mark as paid | preview tick, on by default |
| `finance.import.folder` | Ordner für Bank-Exporte | Folder for bank exports | (new) setting, desktop, off |
| `finance.import.folderHint` | Neue Dateien darin erscheinen als Import-Zeile. Nemo liest nur und nur, solange die App läuft. | New files there show up as an import line. Nemo only reads them, and only while the app is running. | (new) |
| `finance.import.folderChoose` | Ordner wählen | Choose folder | button, system dialog; also to change a chosen folder |
| `finance.import.folderExisting` | Dateien, die schon im Ordner liegen, liest Nemo nicht von selbst ein. | Nemo won't import files already in the folder on its own. | (changed) (new) hint once a folder is chosen |
| `finance.import.folderRefused` | Bitte einen eigenen Ordner nur für Bank-Exporte wählen. | Please choose a folder just for bank exports. | (changed) home, Downloads, Desktop, Documents, drive roots, Nemo's own data/config/cache folders, > 200 entries; the chosen path is resolved (links) first |
| `finance.import.folderOff` | Ordner nicht mehr beobachten | Stop watching the folder | (new) second action of the chosen folder's row |
| `finance.import.folderNone` | Aus | Off | (4b build) state beside "Ordner wählen" while no folder is chosen, as the mockup |
| `finance.import.folderGone` | Den Ordner gibt es nicht mehr. | The folder no longer exists. | (4b build) note under the row when the chosen folder is gone (deleted, drive unplugged); the watch stopped |
| `finance.import.shareAndroid` | Auch aus der Banking-App: Teilen → Nemo. | From your banking app too: Share → Nemo. | (new) hint on the import page, APK only |
| `finance.import.sharePwa` | In der installierten App: Datei teilen → Nemo. | In the installed app: share the file → Nemo. | (new) hint, only where `share_target` exists |

## 8. Payment notifications

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.notes.setting` | Zahlungen aus Benachrichtigungen | Payments from notifications | Einstellungen → Finanzen, APK only |
| `finance.notes.settingHint` | Macht aus Zahlungs-Benachrichtigungen gewählter Apps Vorschläge. Gebucht wird nur, was du annimmst. | Turns payment notifications from apps you choose into suggestions. Only what you accept is recorded. | (new) |
| `finance.notes.sheetTitle` | Zahlungen aus Benachrichtigungen | Payments from notifications | (new) explaining sheet |
| `finance.notes.step1` | Android gibt Nemo dafür Zugriff auf alle Benachrichtigungen aller Apps – auch darauf, sie wegzuwischen oder darauf zu antworten. Nemo tut das nie. Nemo behält nur Betrag, Händler und Tag – und nur von den Apps, die du unten wählst; solange ein Vorschlag wartet, auch, von welcher App er kam. Nichts davon verlässt das Gerät. | For this, Android gives Nemo access to every notification from every app – including dismissing them or replying to them. Nemo never does either. It keeps only the amount, the merchant and the day – and only from the apps you pick below; while a suggestion waits, also which app it came from. None of it leaves your device. | (new) step 1, the honest sentences |
| `finance.notes.next` | Weiter | Next | (new) steps 1 and 2 |
| `finance.notes.step2` | Von welchen Apps? | From which apps? | (new) step 2 |
| `finance.notes.apps` | Google Wallet · PayPal | Google Wallet · PayPal | app list labels (product names, untranslated) |
| `finance.notes.bankMissing` | Deine Bank-App fehlt? Sie kommt dazu, sobald ihre Texte bekannt sind. | Your bank's app isn't listed? It will be added once its notification texts are known. | (new) muted line under the app list |
| `finance.notes.noApps` | Keine passende App auf diesem Gerät gefunden. | No matching app found on this device. | (new) |
| `finance.notes.allow` | Zugriff erlauben | Allow access | step 3, opens the system page |
| `finance.notes.later` | Nicht jetzt | Not now | (new) steps 1–3, closes the sheet, nothing changes |
| `finance.notes.restricted` | Android blockiert das zuerst bei Apps, die nicht aus dem Play Store kommen. So geht es: | Android first blocks this for apps not installed from the Play Store. Here's how to allow it: | (new) restricted settings |
| `finance.notes.restrictedSteps` | 1. Einstellungen → Apps → Nemo öffnen. · 2. Oben rechts das Menü (drei Punkte) → „Eingeschränkte Einstellungen zulassen“. · 3. Zurück zu Nemo, noch einmal „Zugriff erlauben“. | 1. Open Settings → Apps → Nemo. · 2. Top right, the menu (three dots) → "Allow restricted settings". · 3. Back to Nemo, tap "Allow access" again. | (new) three list items; system labels as Android names them |
| `finance.notes.on` | Eingeschaltet. Vorschläge erscheinen bei den Buchungen. | On. Suggestions appear with your transactions. | step 4; not granted: no text |
| `finance.notes.done` | Fertig | Done | (new) step 4, closes the sheet |
| `finance.notes.group` | Vorschläge | Suggestions | group on top of Buchungen |
| `finance.notes.row(merchant, amount, day)` | {merchant} · {amount} · {day} | {merchant} · {amount} · {day} | day = "heute" · "gestern" · `{date}` / "today" · "yesterday" |
| `finance.notes.book` · `dismiss` | Buchen · Verwerfen | Record · Dismiss | row buttons |
| `finance.notes.from(apps)` | Aus Benachrichtigungen von {apps}. Nichts wird von selbst gebucht. | From {apps} notifications. Nothing is recorded on its own. | (changed) under the group; `{apps}` joined from `finance.notes.apps`: „Google Wallet und PayPal“ / "Google Wallet and PayPal" |
| `finance.notes.maybeSame` | vielleicht dieselbe Zahlung | maybe the same payment | row meta |
| `finance.notes.booked(amount, category)` | {amount} gebucht · {category} | {amount} recorded · {category} | (new) toast, + "Ändern" · "Rückgängig" |
| `finance.notes.dismissed` | Verworfen. | Dismissed. | (new) toast, + "Rückgängig" |
| `finance.notes.cardLine(n)` | {n} Vorschläge aus Zahlungen | {n} suggestions from payments | card line; 1: "1 Vorschlag aus Zahlungen" / "1 suggestion from payments" |
| `finance.notes.off` | Ausgeschaltet. Wartende Vorschläge sind gelöscht. Nemo liest keine Benachrichtigungen mehr. | Off. Waiting suggestions are deleted. Nemo no longer reads notifications. | (new) never claims the access is handed back |
| `finance.notes.offGrant` | Den Zugriff selbst nimmst du in den Android-Einstellungen zurück. | To withdraw the access itself, use Android's settings. | (new) under `off`, with `openAndroid`, as long as Android still grants the access |
| `finance.notes.openAndroid` | Android-Einstellungen öffnen | Open Android settings | (new) button, same condition |
| `finance.notes.stateOff` | Aus | Off | (new) settings row, description while off |
| `finance.notes.stateOn(apps)` | {apps} | {apps} | (new) settings row while on: the ticked apps, joined ", " ("Google Wallet, PayPal") |
| `finance.notes.appOff(app)` | {app} abgewählt. Seine wartenden Vorschläge sind gelöscht. | {app} removed. Its waiting suggestions are deleted. | (new) |

Added after the hand-offs (new): `finance.page.outlookBlock` (§9) – "Ausblick" / "Outlook" (the folded 30/90-day curve; existing word). `offGrant`, `openAndroid`, `folderExisting` and the stale key now stand in their tables.

## 9. Finance page

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.free.label` | Noch frei | Left to spend | head figure, replaces "Verfügbar"; same switch as the card |
| `finance.page.freeBlock` | Noch frei | Left to spend | block title, tab "Monat" |
| `finance.page.howBlock` | So entsteht die Zahl | How this is worked out | folded block |
| `finance.ext.month.open` | Was noch kommt | Still to come | block title (existing key) |
| `finance.page.comingRow(date, name, amount)` | {date} · {name} · {amount} | {date} · {name} · {amount} | row; source word from `forecast.sources` (Wiederkehrend · Abo · Rechnung) |
| `finance.page.comingOverdue(name, date)` | {name} · Frist war am {date} | {name} · deadline was {date} | (new) passed invoice, counted today |
| `finance.page.comingEmpty(date)` | Bis zum {date} ist nichts Geplantes eingetragen. | Nothing planned until {date}. | (new) empty, after `forecast.nothing` |
| `finance.page.comingSum(amount)` | Zusammen {amount} | Total {amount} | (new) sum line under the rows |
| `finance.page.comingAll(n)` | Alle {n} anzeigen | Show all {n} | (new) after six rows |
| `finance.page.notCounted` | zählt nicht mit | not counted | quiet mark on an account row |
| `finance.page.counts` | Zählt zum Ausgeben | Counts as spending money | switch in the account editor and the sheet |
| `finance.page.countsHint` | Der Stand dieses Kontos fließt in „Noch frei“ ein. Sparkonten sind anfangs aus. | This account's balance goes into "Left to spend". Savings accounts start off. | (new) |

## 10. Settings (Einstellungen → Finanzen)

| Key (suggested) | Deutsch | English | Where / note |
| --- | --- | --- | --- |
| `finance.settings.group` | Hilfen vor dem Ausgeben | Help before spending | (new) group title; linked from "Fokus & Aufmerksamkeit" |
| `finance.settings.focusLink` | Geld: „Geht das?“, Bedenkzeit und Sparvorschlag | Money: "Can I afford it?", thinking list and saving prompt | (new) link row in Fokus & Aufmerksamkeit |
| `finance.settings.check` | „Geht das?“ auf der Karte | "Can I afford it?" on the card | (new) on |
| `finance.settings.checkHint` | Ein Knopf neben „Erfassen“, um vor einem Kauf kurz nachzurechnen. | A button beside "Add" to check quickly before buying. | (new) |
| `finance.settings.kept` | Zeile „Zuletzt nicht gekauft“ | Line "Recently not bought" | (new) on |
| `finance.settings.keptHint` | Zeigt in der Merkliste das zuletzt Behaltene. Nie eine Summe. | Shows what you recently kept in Saved. Never a total. | (new) |
| `finance.settings.thinkReminder` | Erinnern, wenn die Bedenkzeit vorbei ist | Remind me when thinking time is over | (new) off; also listed under "Ruhige Erinnerungen" |
| `finance.settings.thinkReminderHint` | Eine leise Benachrichtigung, einmal. Sonst wartet die Liste einfach. | One quiet notification, once. Otherwise the list just waits. | (new) |
| `finance.settings.propose` | Sparvorschlag, wenn {income} da ist | Saving prompt when {income} is in | (new, changed) on |
| `finance.settings.proposeHint` | Höchstens einmal im Monat, wenn {income} da ist, ein Vorschlag für ein Ziel. „Diesen Monat nicht“ reicht als Antwort. | At most once a month, when {income} is in, a suggestion for a goal. "Not this month" is answer enough. | (new, changed) |
| `finance.settings.rest` | Rest seit dem letzten Geldeingang anbieten | Offer what's left since the last money came in | (new, changed) off |
| `finance.settings.restHint` | Fragt beim nächsten Geldeingang, ob übrig gebliebenes Geld in ein Ziel soll. Nur auf dem Gerät, das ihn verbucht hat. | When the next money comes in, asks whether what's left should go into a goal. Only on the device that recorded it. | (new, changed) |

The keys `meta.settings.includeOpenInvoices` / `includeSubscriptions(Help)`, `ext.widget.addExpense`, `ext.month.*` (except `open`) and `kpiAvailable` go with what they labelled ([CONCEPT §2, §8](CONCEPT.md)).

## Not to write

| Write | Not |
| --- | --- |
| "Heute ist nichts mehr frei · diese Woche noch 85,68 €" | "Budget überschritten!" · "Tageslimit gesprengt" |
| "Bis zum 30. Nov. ist 57,98 € mehr verplant, als da ist." | "Du hast zu viel ausgegeben" · "Du bist im Minus" |
| "36,50 € über dem Budget" (warning ink, no red) | "Achtung: 36,50 € zu viel" · a red bar |
| "Das ist mehr, als bis zum 30. Nov. frei ist. Es fehlen 57,98 €." | "Das kannst du dir nicht leisten" · "Lieber nicht" |
| "Zuletzt nicht gekauft: Regenjacke · 89,00 € behalten" | "Schon 340 € gespart durch Verzicht" · "3 Käufe vermieden" |
| "Gehalt von heute ist noch nicht gebucht." | "Gehalt fehlt!" · "Buchung überfällig" |
| "Diesen Monat nicht" | "Sparen überspringen" · "Leider nicht gespart" |
| "Nichts wird von selbst gebucht." | "Automatisch erkannt und gebucht" · "Nemo liest deine Benachrichtigungen" without saying what it keeps |
