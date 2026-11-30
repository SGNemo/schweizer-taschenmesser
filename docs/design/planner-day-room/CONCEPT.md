# Planner day room – concept (behaviour only)

What each surface does, in which states, on which data. **How it looks is not decided here** (a separate design chat owns layout, picture and final wording); German words in „…“ are working words ([COPY](COPY.md)). Facts with file and line: [ANALYSIS](ANALYSIS.md). Gaps between modules and plan: [CONCEPT-LINKS](CONCEPT-LINKS.md). Exact functions, keys and tests: the code and [decisions/plan-day-room](../../decisions/plan-day-room.md). Paths under `web/src/`.

## 0. What every package keeps

1. The four rules of planner rethink ([CONCEPT-MIGRATION §7](../planner-rethink/CONCEPT-MIGRATION.md)): no row changes its day or disappears without an action that names it; midnight, start, focus, sync and edits elsewhere write nothing in the planner's tables; every writing action is one undo entry; a closed preview changed nothing.
2. The seven sentences of planner hub 2 ([CONCEPT §0](../planner-hub-2/CONCEPT.md)): one thing, one home, one „Erledigt“; the planner writes only its own tables, `_links`, its settings and its device-local `_meta` keys – another module's data changes only through that module's own `PlannableSource` step or panel; no new read path; `accounts` never a source, target or member.
3. No count of days away, no backlog counter, no streak. Counts that are shown are of *this day* or *this pass* and end with it.
4. Nothing new calls a model or a network. `check:stimulus` budgets rise only with the maintainer's yes.

## 1. One page, two modes

Today the planner is one page: a week band or a 28-day grid above the sheet of the picked day ([ANALYSIS §3](ANALYSIS.md)). It becomes two modes of that page. No new route.

| | Overview („Woche“, „4 Wochen“) | Day room |
| --- | --- | --- |
| URL | `/planner?week=<monday>` (kept; `&span=4` for „4 Wochen“, `&at=<date>` for the day whose rows are shown) | `/planner?day=<date>` (kept in the URL, unlike today where it is removed after reading) |
| Shows | the band or grid; per day its things as short rows; „Noch ohne Tag“; tab „Noch offen“; „Frist vorbei“; the pile offers; week check; the pass offer (§4) | only that day: next step, the rest of the day, fixed times, the routines group (§3), what was done (§5), the field, at most one hint |
| Can do | lay (field, „Noch ohne Tag“ → day, a proposal chip), move (drag, ⋯, selection bar), lock, „Rest verteilen“, „Tage einteilen“, open a day | everything on a row: tick, expand its fan, start, steps, reorder, take off the day, move to another day through ⋯ |
| Cannot do | tick, expand a fan or start a round **on a row that lies on today or a later day** – a tap on such a row opens that day's room with the row revealed | see or act on any other day |

**Where the overview keeps a tick (a thing there has no room to open):** rows of the tab „Noch offen“, rows on a day before today, „Erledigt“ in the ⋯ of rows under „Noch ohne Tag“ – all as built. The selection bar exists in both modes (as on today's sheet); its bulk „Erledigt“ (§4) is offered in the room and, in the overview, only for those rows that keep a tick.

- **Entering the room:** tap a day or a row in the overview; the plan mark in a module (`?day=&item=`, as today); the „Heute“ card of the overview page; the planner's nav entry: **bare `/planner` opens today's room** (answered 2026-11-28; it replaces the history entry with `?day=<today>`). Planer → Einstellungen „Planer öffnet mit: Heute · Woche“ (synced, default Heute) is the off switch. **Leaving:** one control back to the overview that keeps the week of that day; next day and – on a later day – previous day stay inside the room (today has no „previous day“: a day before today has no room).
- **Which days have a room:** today and every later day. A day before today opens in the overview. On a later day everything works except starting a round.
- **Next step:** the first open row in the board's order (`BoardDay.rows`), fixed blocks excluded. When no open row is left but the routines group has open members, the next-step place names the group („Routinen · 2 offen“, one tap unfolds it); closing the day is offered only after that. He may name another one („Das zuerst“ = the existing reorder, one undo). The cap of three under „Zuerst“ and the fold „Danach“ go: the room lists the whole day; rows beyond seven fold behind „n weitere“ on every width.
- **The field** lays on the room's day (as built for the sheet). In the overview it lays on the picked day or, without one, on „Noch ohne Tag“.
- **Hints:** one line at most, by rank: the pass offer while it stands (§4) → day off or no time window set → overload of this day → day end near / close the day (§5) → passed trainings asking (today only). Everything else is an overview hint.
- **The focus page goes into the room.** A round starts on the next step where it stands („Anfangen · 5 Min“ = the minimum round; „Los“ for a thing with steps); the row's actions become the round's (Erledigt, Pause, +5, Runde beenden). „Erledigt“ calls `markDone` with the measured minutes as today; the following row becomes the next step. The old route stays as a redirect. A round keeps running when he leaves.
- **States:** nothing on the day · only fixed times and routines · one thing · many (fold) · everything done · day off · round running · round of another thing running · later day · day closed (§5).
- **Interruption:** mode and day are the URL; the round is `core/focus` state; folds are device-local.

## 2. What the overview loses and keeps

Loses, for rows on today and later: the tick, the fan, „Fokus starten“, „Los“, the start-point button, the day's goal line – all of it lives in the room. Keeps: every way to lay and move, lock, selection with its moves, the previews, „Noch offen“, „Noch ohne Tag“, piles as rows, the context aside. New: per day one short line for its routines („4 Routinen“, no rows).

Named price: ticking a thing seen in the week costs one tap more (open the day). The scripts count it.

## 3. Routines in the plan

**What is true today:** a routine's turn already stands on its due day by itself – derived from the routine's `repeat` / `dueDate`, never stored (`routines/plannable.ts:43-74`, `board.ts:344-345`). He does not see it because turns are appended after everything he laid and fall behind the three-row cap and the fold; the two daily starter routines are saved with „Im Planer zeigen“ off (`routines/starts.ts:22-23`); habits only keep time free and cannot be ticked (`habits/plannable.ts:40-48`).

**Why this is not „moving by itself“:** the day of a turn is the routine's own rule, which he wrote; the planner stores nothing for it and writes nothing at midnight (pinned: `staysPut.test.ts:833, 912`). A turn he did not do does not pile up: a routine has one open turn, shown on today.

**The group.** Each day has one routines group, outside the day's ordered rows:
- Members: every turn whose item has `PlannableItem.recurring` (new optional flag, set by routines and habits) on the day it shows.
- **Folded by default**: one line, name plus how many are open and done today (so the day does not get longer). Unfolded: one tick line per member, ordered by `daypart`, then time, then name. The fold is device-local.
- Tick = the source's `onDone` in one undo entry. A routine with steps offers „Los“. Member ⋯: „Als Nächstes“ (shows it among the rows of the day it was chosen on, **for that day only**: a planner-owned date on the turn, one undo; nothing else is stored), „Nicht im Plan zeigen“; for routines also „Auf einen anderen Tag …“ (as built: writes a row, he named it).
- Load: the members' minutes count toward the day as today. They never become the next step by themselves and are not offered by „Rest verteilen“, „Woche vorschlagen“ or the pass.
- Overview: the day shows the count only.

**Habits join, more narrowly than routines.** For each goal switched on for the plan, habits list one tickable turn per scheduled day; a weekly goal is listed on today while this week's count is not reached, under „Diese Woche“. A habit turn
- is ticked **only on today** (the tick writes today's log entry through the habit's own repo; a count goal is raised to its daily target – undo restores the earlier count; a weekly goal counts as done for today once today's entry exists);
- cannot be moved or locked (a habit belongs to its day; a missed one is simply not there tomorrow – nothing lands in „Noch offen“);
- with „Zeit im Plan freihalten“ keeps its minutes kept free (a habit has minutes, never a time of day), and shows **in the routines group** with the minutes in the meta line – not a second time among the blockers, and the minutes count once;
- gets no calendar block of its own, no planner notification and **no focus round** (a round's end notice would carry its name into a system notification).

**On and off, one truth:** the module's own field (`routines.planner`, new `habits.planner`). From the plan, „Nicht im Plan zeigen“ calls a new optional source step `onShowInPlan(entityId, false)` inside the planner's undoable action. „Im Plan zeigen …“ – in the group's ⋯ **and in the room's ⋯** (so it is reachable when nothing shows yet) – is a chooser of all routines and habits with their switch, fed by a new optional source read `planSwitches()`. **Default (answered 2026-11-28): routines stand on their day unless switched off; a habit shows only once switched on.** New daily starter routines are saved switched on; existing records are never rewritten. Where daily routines are switched off the room offers once „2 tägliche Routinen stehen nicht im Plan · Zeigen“ (one tap, one undo, ✕ ends it on this device).

## 4. Re-entry in one pass („Einmal durchgehen“)

A view of the planner page (`/planner?pass=1`, the word stays in the URL), never a dialog. Three steps, one decision each; every step can be skipped; every step lists its things under „Neu dazugekommen“ and „Von vorher“ so all three buckets of the brief are passed. Order reason: ticking first makes every later list shorter.

| Step | Question | Lists | Confirm writes |
| --- | --- | --- | --- |
| 1 | „Was davon ist schon erledigt?“ | things lying on a day before today and „Frist vorbei“ („Von vorher“), then new things – only those whose source has `onDone`. „Alle offenen zeigen“ adds two further groups below („Auf einem Tag“, „Noch ohne Tag“); ticks are kept | „n abhaken“ → `doneMany`: each source's `onDone`, **one** undo entry, all or nothing; nothing in the planner's tables (done rows hide, as built) |
| 2 | „Was ist heute dran?“ | what is left, things with a date first; shown above and not selectable: today's fixed times and what already lies on today; routines are not listed; the mail pile is one line; „Frist vorbei“ is one line | „Auf heute legen“ → one undo entry. When the chosen minutes exceed today's free time: a calm line, no block, no number |
| 3 | „Wohin mit dem Rest?“ | a preview of the rest spread over the days **from tomorrow on** (the planner's existing spread preview with `notBefore`; capacity respected; today stays exactly as step 2 left it – today's „Woche vorschlagen“ fills today first, [ANALYSIS §1](ANALYSIS.md)); the alternative „Ohne Tag lassen“ | „Übernehmen“ → the previewed rows, one undo entry; or „Ohne Tag lassen“ → the things on passed days are taken off them, one undo entry. Rows he made fest and split parts are never touched by either. Closing writes nothing |

Ends in today's room. Leaving in the middle keeps what was confirmed; step and ticked keys are a device-local draft (keys only, never titles); a reload resumes at the draft's step.

- **„Schon erledigt“ needs a tick at the source.** Invoices get `onDone` = `markPaid` – [CONCEPT-LINKS L1](CONCEPT-LINKS.md), with its named price (the paid date is today). Sources that need a choice to finish (subscriptions, Unterlagen, people, lists) are not offered in step 1.
- **„Neu“** = a key the planner lists now that was not in the device-local snapshot of listed keys (`_meta` `planner.passKnown`, never synced). The snapshot is written when a pass ends, when the offer is dismissed, and when he leaves the planner page **while no offer stands and no pass is under way** – so an app switch in the middle of a pass, or while the offer waits, loses nothing, and „new“ means „since my last ordinary visit“. It only labels a group; it decides nothing. No date of a visit is stored or shown.
- **The offer** – „Einiges wartet. Einmal durchgehen“ – stands when **at least five things lie on a day before today or under „Frist vorbei“**. That is read from synced data only, so a pass done on the PC ends the offer on the phone too. One line above the band in the overview and the first-ranked hint of today's room; ✕ ends it until at least five such things are there that he has not seen and left – dismissed at ✕, still lying when a pass ended, or left by „Liegen lassen“ when he closed a day. So a pass ends the offer even where something could not be cleared, and closing a day never brings it back next morning. Always reachable in the planner's ⋯. Planer → Einstellungen: „Durchgang anbieten“ (on).
- **States:** nothing to tick (step 1 is skipped by itself) · nothing left after step 1 (ends) · more than fits the coming days (the preview says what stays without a day) · mail off or phone (no pile line) · a thing done on another device mid-pass (it leaves the lists; a ticked key that is gone is ignored).

## 5. Motivation

- **Done is visible.** The room has a group „Geschafft“ for its day: things finished that day, read from the sources ([CONCEPT-LINKS L2](CONCEPT-LINKS.md)); a member can be reopened there where that takes back nothing but the tick (ToDos, bookmarks, invoices without part payments). The count belongs to the day only. The same count feeds the way picture of living scenes (flags), which today has no source for it. Planer → Einstellungen: „Geschafft im Tag zeigen“ (on).
- **A small start:** „Anfangen · 5 Min“ on the next step (§1) – a button, no switch.
- **An end:** „Tag abschließen“ is today the *section title* on the ToDos „Heute“ card; its button reads „Rest verteilen“ and opens the spread preview (`plan.restRequested` → `/planner?rest=1`), as does the opt-in evening notification „Rest verteilen?“. Both become **„Tag abschließen“**: a sheet in today's room (`/planner?close=1`) that shows what was done and asks one thing about what is open – „Auf die nächsten Tage verteilen“ (the same capacity-aware spread from tomorrow as the pass's step 3) · „Ohne Tag“ · „Liegen lassen“ – a preview, then one undo entry; rows he made fest stay and are named. Offered as a hint when the day's window nears its end or nothing is open any more (setting „Tag abschließen anbieten“, on) and always in the room's ⋯. Afterwards the room shows the day as closed (device-local, today only) and offers nothing more. No new reminder is added. „Rest verteilen“ keeps its name where it stays what it is: the week widget's link and the overview (spreading an overbooked day).
- Not built: streaks, totals over days, a comparison with yesterday.

## 6. Targets

Derived in [ANALYSIS §1](ANALYSIS.md) from the script `web/e2e/usecases/wiedereinstieg.spec.ts`.
