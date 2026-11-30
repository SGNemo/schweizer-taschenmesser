# Planner day room – analysis (measured and read on `develop`, 2026-11-28)

Behaviour only; no critique of the look (a separate design chat owns it). Paths under `web/src/`. Invented data everywhere.

## 1. The use case as a script

`web/e2e/usecases/wiedereinstieg.spec.ts` – „ten days not opened“. Scene: Monday 2026-12-07 09:00; 41 open ToDos (12 on passed days), 6 mails waiting, 3 new invoices, 2 invoices and 5 ToDos finished outside the app, 4 routines due, 2 appointments. Goal: a today of at most 5 things, everything else on a day or parked, the 7 finished things ticked at their source. Run: `cd web && E2E_SEED=0 npx playwright test e2e/usecases/wiedereinstieg.spec.ts --project=desktop-chrome --trace off`.

| Figure | Before (`IST`) | Target | After the round | Why |
| --- | --- | --- | --- | --- |
| Handles in all | 36 | ≤ 16 | 15 | the pass: open 1 · step 1 widen 1, tick 7, confirm 1 · step 2 pick, confirm 1 · step 3 confirm 1 ([CONCEPT §4](CONCEPT.md)). The scene needs three picks (an invoice that is due, the mail pile, one ToDo – the four routines are on the day anyway) = 15; four picks = 16; five would be 17 and is not what the script walks |
| Single handles for one thing, most | 3 | 1 | 1 | no thing is moved by its own ⋯ → „Verschieben …“ → day |
| Module switches | 0 | 0 | 0 | already none; stays |
| Screens and dialogs passed | 8 | 4 | 4 | the page with the offer, three steps |
| Handles to the first thing done | 2 | 10 | 10 | **named price:** ticking is bulk – nothing is done before the confirm at handle 10 (today the first is done at 2, the seventh at 14) |
| Due routines visible on first open, 1920 / 412 | 4 / 1 | 4 / 4 (set in package M) | 4 / 4 | behaviour: one folded group line names all of today's routines ([CONCEPT §3](CONCEPT.md)); where it stands is layout |
| Rows in the DOM on first open, 1920 / 412 | 33 / 32 | 6 / 6 (today’s own rows) | 2 / 2 | the day room holds nothing of another day ([CONCEPT §1](CONCEPT.md)) |
| Rows wholly in view on first open, 1920 / 412 | 6 / 3 | all of today’s rows / ≥ min(4, today’s rows) – here ≥ 2 / ≥ 2 ([TARGETS](../planner-day-look/TARGETS.md)) | 2 / 2 | layout |
| Things on today after the pass | 1 | ≤ 5 | 3 | **named price:** step 2 lays the three picks on today (CONCEPT §4); the old path left one |

After the round (package M, 2026-11-30, `develop` after package 5): every target is reached and asserted by the script. Today holds 3 things (the three picks; goal ≤ 5), none is left without a day, the 7 finished things are ticked at their source. The rows in the DOM fell below the design's 6 because the four routines stand in one folded group line. „Rows wholly in view“ comes from the design chat ([planner-day-look/TARGETS](../planner-day-look/TARGETS.md)) and is asserted as a lower bound; the routines are all four named by the group line.

**Growth after one pass** (planner rethink left the clean-up open): 43 assignment rows, no item or day rows; 3 rows belong to things already done at their source (7 %), 4 lie on passed days (the two the horizon could not take, and their parts). The run removes a row only for „Nicht planen“, late money and a stale part of a thing that got shorter (`planner/run.ts` `writeRows`), so a row of a finished thing stays for good: hidden on the board (L10), still read by every board read and synced. At a few finished planned things a day this is some hundreds of rows a month. **The clean-up is needed**, as its own change (it writes, so not here): remove rows whose thing its answering source no longer lists and whose day lies before today. Built (`run.ts tidyFinished`, once a day): the next morning 41 rows, 1 of a finished thing (it lies ahead).

What the shortest honest path ran into before the round:

- **No bulk „Erledigt“.** The seven finished things cost 14 handles in four different places: fan + „Bezahlt“ under „Frist vorbei“, ⋯ + „Erledigt“ under „Noch ohne Tag“ (rows there have no tick, `planner/components/ThingRow.tsx:503`), a tick in „Noch offen“, a tick on another day's sheet. A selection disables the tick (`ThingRow.tsx:278`).
- **„Woche vorschlagen“ fills today first** and its preview has no line to leave out (`planner/routes/PlannerPage.tsx:1922`, `:451`): it laid three invoices, a ToDo and the mail pile on Monday, so the path has to empty today again afterwards.
- **Parking works for ToDos only** („Nächste Wochen“ = `todos/plannable.ts:146` `onLater`); everything else falls back to „Noch ohne Tag“ (`planner/actions.ts:1172`). It is reachable only as the rest of „Nur das hier …“ on a day's sheet (`PlannerPage.tsx:1611`) – things must be laid before they can be parked. That forced nine single moves.
- **Mails are one row** („E-Mails durchgehen · 6 warten“) and only with the setting `pileMail` (`planner/settings.ts:323`); without it the planner shows no mail.

## 2. Where the brief's words come from

- „3 Dinge reichen für heute“ and „+ 25 weitere“ are **not the planner**: they are the „Heute“ card of ToDos on the overview page (`t.focus.plan.full`, `t.focus.plan.more`; `todos/widgets/NextWidget.tsx:255, 269`). It lists ToDos with `plannedFor <= today` only, capped by `focus.planLimit` = 3 (`core/settings/focus.ts:107`). No routine, invoice or pile ever shows there – card and plan disagree ([CONCEPT-LINKS L7](CONCEPT-LINKS.md)).
- „41 offen“ is the ToDos count; the planner has no such number.

## 3. The day today

One page, no route per view (`planner/routes/PlannerPage.tsx`, 2498 lines). Order: header → figure → day-end notice → field → tabs „Plan“ / „Noch offen“ → week-check line → `WeekBand` (7 days) or `WeekGrid` (28 days, a toggle that is not in the URL) → „Frist vorbei“ → selection bar → `DayPage` of the picked day → passed trainings → context aside. URL words `day`, `week`, `item`, `check`, `start`, `new`, `rest`, `topic` are read once and removed; only `tab=open` stays.

What stands between him and working on the day:

1. **The day is one block among nine.** Everything of other days stays on the page while he works: band, „Frist vorbei“, „Noch ohne Tag“ (the card's foot), the tab, the week-check line.
2. **Three rows, then a fold.** `DayPage` shows `FIRST_ROWS = 3` under „Zuerst“ (`components/DayPage.tsx:20, 239`); the rest is „Danach · n“, folded by default on the phone (`PlannerPage.tsx:1752`), and behind „n weitere“ after five.
3. **Working happens somewhere else.** A round runs on its own route `/planner/focus/:item` (`routes/FocusPage.tsx`, `focus.ts`): one thing, ring, Erledigt / Pause / +5 / Runde beenden; Esc returns. The day is out of sight there, and the day's sheet has no round.
4. **Nothing done is visible.** A ticked row is hidden (`board.ts:255-258`); the planner has no „done today“.
5. **The picked day is not in the URL** – a reload or a return from a module lands on today's default view.

## 4. Connections, module by module

`T` tick on the plan row writes through · `F` own fan · `M` plan mark in the module · `P` „In den Plan“ from the module · `R` way back to the plan.

| Module | Into the plan | T | F | M | R | Missing |
| --- | --- | --- | --- | --- | --- | --- |
| ToDos | P with a day, also for several (`todos/routes/TodosPage.tsx:195-226`) | ✓ `setDone` | ✓ | ✓ list as plain text (`:322, 495`), detail linked | – | L8 |
| E-Mail | P → a ToDo linked to the thread (`mail/planMail.ts`); pile | on its ToDo | ✓ + reply foot | ✓ | – | – |
| Rechnungen | by itself when due (`invoices/plannable.ts:76`); pile | **–** (route or pay form) | ✓ | detail only (`InvoiceLinks.tsx:100-126`) | ✓ `returnTo.ts` | L1, L9 |
| Abos | P on the deadline card; by itself; pile | – (needs a choice) | ✓ | ✓ | – | left |
| Unterlagen | by itself; pile | – | default | detail only | – | left |
| Kalender | blocker; ToDos „Vorbereiten“ / „Danach“ | not a thing | ✓ | editor | – | – |
| Routinen | by itself on the due day (`routines/plannable.ts:43-74`), switch per routine | ✓ `donePatch` | ✓ steps, „Los“ | only once moved or locked | – | L5, [CONCEPT §3](CONCEPT.md) |
| Gewohnheiten | time blocks only (`habits/plannable.ts:40-48`) | **–** | – | – | – | L4 |
| Listen | P; packing list by itself | – (entries as steps) | ✓ | ✓ | – | left |
| Merkliste | P (own field) | ✓ | ✓ | ✓ | – | – |
| Notizen | P → a ToDo | on its ToDo | – | ✓ | – | – |
| Fitness | dated sessions by themselves | ✓ | default | – | – | left |
| Personen | gifts by themselves | – | default | – | – | left |
| Budgets | read-only part of „Finanzen checken“ | – | ✓ read-only | – | – | – |
| Finanzen, Feeds, Uhr, Wetter, Zeiterfassung, Vorräte | none | | | | | nothing to plan |
| Passwörter (`accounts`) | never (`modules/accounts/__tests__/exclusion.test.ts:56`, `core/modules/PlanPanelHost.tsx:39`, `core/modules/contributions.ts:152`) | | | | | stays |

Across all: every „Ganz öffnen“ except invoices returns by the browser's back only (L6); a thing finished in its module stays stored and is hidden, in some sources only after the next background run (L10); several things cannot be ticked at once (L3).

## 5. Routines and habits

- A routine's turn is listed per due day (`<id>:<dueDate>`, `day = max(dueDate, today)`), shown on that day **without a stored row** (`planner/days.ts:116-123`, `board.ts:311-345`); the run counts it and never writes it (`run.ts:225-230, 356-366`; pinned `planner/__tests__/staysPut.test.ts:833, 912`). An overdue turn shows once, on today. The tick sets the next due day (`routines/logic.ts:41-49`).
- **Why he does not see them:** turns are appended after everything laid, so they fall behind the three-row cap and the fold (§3.2) – on the phone 1 of 4 is in view; the two daily starter routines are saved with „Im Planer zeigen“ off (`routines/starts.ts:22-23`); the „Heute“ card never lists them (§2).
- Habits: `list()` is empty; goals with `period: 'day'` and minutes only block time on their weekdays, with no tick, no fan, no mark; weekly goals never show (`habits/plannable.ts:41-48`).
- „Nothing moves by itself“ holds today: the background run (live query, midnight, visibility; `services.ts:299-323`) writes no rows; it removes only „Nicht planen“ and late money (`run.ts:336-395`).
