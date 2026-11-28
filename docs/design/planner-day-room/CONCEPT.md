# Planner day room – concept (behaviour only)

What each surface does, in which states, on which data. **How it looks is not decided here** (a separate design chat owns layout, picture and final wording); German words in „…“ are working words. Facts with file and line: [ANALYSIS](ANALYSIS.md). Gaps between modules and plan: [CONCEPT-LINKS](CONCEPT-LINKS.md). Paths under `web/src/`.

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
| Shows | the band or grid; per day its things as short rows; „Noch ohne Tag“; tab „Noch offen“; „Frist vorbei“; the pile offers; week check; the re-entry line (§4) | only that day: next step, the rest of the day, fixed times, the routines group (§3), what was done (§5), the field, at most one hint |
| Can do | lay (field, „Noch ohne Tag“ → day, a proposal chip), move (drag, ⋯, selection bar), lock, „Rest verteilen“, „Tage einteilen“, open a day | everything on a row: tick, expand its fan, start, steps, „Später heute“ (order), take off the day, move to another day through ⋯ |
| Cannot do | tick, expand a fan, start a round. A tap on a row opens that day's room with the row revealed (`?day=<d>&item=<key>`) | see or act on any other day: no „Noch ohne Tag“, no „Noch offen“, no „Frist vorbei“, no pile offer, no week check |

- **Entering the room:** tap a day or a row in the overview; the plan mark in a module (`?day=&item=`, as today); the „Heute“ card of the overview page; the planner's nav entry: **bare `/planner` opens today's room** (answered 2026-11-28; it replaces the history entry with `?day=<today>`). Planer → Einstellungen „Planer öffnet mit: Heute · Woche“ (synced, default Heute) is the off switch. **Leaving:** one control back to the overview that keeps the week of that day; previous / next day stay inside the room.
- **Which days have a room:** today and every later day. A day before today opens in the overview (its things are „Noch offen“ and are placed from there, as built). On a later day everything works except starting a round.
- **Next step:** the first open row in the board's order (`BoardDay.rows`), fixed blocks excluded. He may name another one („Das zuerst“ = the existing reorder, one undo). The cap of three under „Zuerst“ and the fold „Danach“ (`DayPage.tsx:20, 239`; folded on the phone, `PlannerPage.tsx:1752`) go: the room lists the whole day; rows beyond seven fold behind „n weitere“ on every width.
- **The field** lays on the room's day (as built for the sheet). In the overview it lays on the picked day or, without one, on „Noch ohne Tag“.
- **Hints:** one line at most, by rank: day off or no time window set → overload of this day (`overload.ts`) → day end near (`rest.ts`) → passed trainings asking (`passed.ts`, today only). Everything else is an overview hint.
- **The focus page goes into the room.** A round starts on the next step where it stands („Anfangen · 5 Min“ = `beginPlanFocus` with the minimum round; „Los“ for a thing with steps); the row's actions become the round's (Erledigt, Pause, +5, Runde beenden, as `FocusPage.tsx:192-207`). „Erledigt“ calls `markDone` with the measured minutes as today; the following row becomes the next step. `/planner/focus/:item` stays as a redirect to `?day=<today>&item=<key>&run=1` so notifications and the start-point button keep working. A round keeps running when he leaves (as today).
- **States:** nothing on the day (one next step: the field) · only fixed times · one thing · many (fold) · everything done (§5) · day off · round running · round of another thing running (replace or keep, as built).
- **Interruption:** the mode and the day are the URL; the round is `core/focus` state; the fold is device-local as today.

## 2. What the overview loses and keeps

Loses: the tick, the fan, „Fokus starten“, „Los“, the start-point button, the day's goal line – all of it lives in the room. Keeps: every way to lay and move, lock, selection with its moves, the previews („Rest verteilen“, „Tage einteilen“, „Woche prüfen“), „Noch offen“, „Noch ohne Tag“, piles as rows, the context aside. New: per day one short line for its routines („4 Routinen“, no rows, §3).

Named price: ticking a thing seen in the week costs one tap more (open the day). The script counts it.

## 3. Routines in the plan

**What is true today:** a routine's turn already stands on its due day by itself – derived from the routine's `repeat` / `dueDate`, never stored (`routines/plannable.ts:43-74`, `board.ts:344-345`). He does not see it because turns are appended after everything he laid and fall behind the three-row cap and the fold; the two daily starter routines are saved with „Im Planer zeigen“ off (`routines/starts.ts:22-23`); habits only keep time free and cannot be ticked (`habits/plannable.ts:105-137`).

**Why this is not „moving by itself“:** the day of a turn is the routine's own rule, which he wrote; the planner stores nothing for it and writes nothing at midnight (pinned: `staysPut.test.ts:833, 912`). A turn he did not do does not pile up: a routine has one open turn, shown on today. A row exists only once he moves or locks a turn – then it stays where he put it.

**The group.** Each day has one routines group, outside the day's ordered rows:
- Members: every turn with `PlannableItem.recurring` (new optional flag, set by routines and habits) whose day is this day – also a turn he moved here.
- Folded: one line, name plus how many are open and done today. Unfolded: one tick line per member, ordered by `daypart`, then name. The fold state is device-local and starts open each day (the design chat may change the default, not the rule that it folds).
- Tick = the source's `onDone` in one undo entry (routines: `donePatch`, as built). A routine with steps offers „Los“. ⋯ on a member: „Als Nächstes“ (pulls it into the day's rows for today – writes a row, he named it), „Auf einen anderen Tag …“, „Nicht im Plan zeigen“.
- Load: the members' minutes count toward the day as today. They never become the next step by themselves and are not offered by „Rest verteilen“ (as built, `movable` rejects derived rows).
- Overview: the day shows the count only.

**Habits join.** `habits/plannable.ts` `list()` returns, for each goal that is switched on for the plan, one item per scheduled day (`period: 'day'`: its weekdays; key `<id>:<date>`, `entityId`, `recurring`, `day`), with `onDone` = the habit's own log entry for that day (undo removes it). A goal with „Zeit im Plan freihalten“ keeps its block and is ticked on the block row – one of the two, never both. Weekly goals (`period: 'week'`) are listed with `day = today` while this week's count is not reached (key `<id>:w<monday>`), under „Diese Woche“ with „1 von 3“ in the meta line; there is no leftover next week.

**On and off, one truth:** the module's own field (`routines.planner`, new `habits.planner`). From the plan, „Nicht im Plan zeigen“ calls a new optional source step `onShowInPlan(entityId, false)` inside the planner's undoable action; the module's editor shows the same switch. **Default (answered 2026-11-28): routines stand on their day unless switched off; a habit shows only once switched on** (`habits.planner` undefined = off). New daily starter routines are saved switched on. Existing records are never rewritten at start; where daily routines are switched off the group offers once „2 tägliche Routinen stehen nicht im Plan · Zeigen“ (one tap, one undo, ✕ ends the offer on this device). The group's ⋯ has „Im Plan zeigen …“: a chooser of all routines and habits with their switch, fed by a new optional source read `planSwitches()` – so no module has to be opened to switch one on.

## 4. Re-entry in one pass („Einmal durchgehen“)

A view of the planner page (`/planner?pass=1`), never a dialog. Three steps, one decision each; every step can be skipped; every step lists its things under „Neu dazugekommen“ and „Liegen geblieben“ so all three buckets of the brief are passed. Order reason: ticking first makes every later list shorter.

| Step | Question | Lists | Confirm writes |
| --- | --- | --- | --- |
| 1 | „Was davon ist schon erledigt?“ | open things on passed days, things whose date passed, new things – only those whose source has `onDone`; „Alle offenen zeigen“ widens it | „n abhaken“ → `doneMany`: each source's `onDone`, **one** undo entry; nothing in the planner's tables (done rows hide, as built) |
| 2 | „Was ist heute dran?“ | what is left, things with a date first; fixed times of today shown above, not selectable; routines are not listed (they are on the day anyway); the mail pile is one line | „Auf heute legen“ → `placeMany(keys, today)`, one undo entry. Above five chosen: a calm line, no block |
| 3 | „Wohin mit dem Rest?“ | a preview of the rest spread over the days **from tomorrow on** (the proposer of „Woche vorschlagen“ / `spreadOpen`, capacity respected; today stays exactly as step 2 left it – today's „Woche vorschlagen“ fills today first and has no such option, [ANALYSIS §1](ANALYSIS.md)); the alternative „Ohne Tag lassen“ | „Übernehmen“ → the previewed rows, one undo entry; or „Ohne Tag lassen“ → things on passed days are taken off them, one undo entry. Closing writes nothing |

Ends in today's room. Leaving in the middle keeps what was confirmed; the step reached is a device-local draft (as `daySetup` drafts).

- **„Schon erledigt“ needs a tick at the source.** Invoices get `onDone` (= paid in full, today, the module's own write and undo data) – [CONCEPT-LINKS L1](CONCEPT-LINKS.md). Sources that need a choice to finish (subscriptions, Unterlagen, people, lists) are not offered in step 1.
- **„Neu“** = a key the planner lists now that was not in the device-local snapshot of listed keys taken when the planner page was last left on this device (`_meta` `planner.passKnown`, never synced, at most one write per leaving; no snapshot yet: nothing is „neu“). It is not a planner table, so rule 2 holds; the write-spy tests name the key. No date of the last visit is stored or shown.
- **The offer:** one quiet line in the overview and at the top of today's room – „Es ist einiges dazugekommen. Einmal durchgehen“ – when at least five things lie on passed days, or at least ten are new. ✕ ends it until the condition arises anew. Always reachable in the planner's ⋯ menu. Planer → Einstellungen: „Durchgang anbieten“ (on).
- **Two devices:** the pass stores nothing synced; its three confirms are ordinary actions. A pass done on the PC leaves little to do on the phone – the offer's condition is read from the same synced rows.
- **States:** nothing to tick (step 1 is skipped by itself) · nothing left after step 1 (ends) · more than fits the coming days (the preview says what stays without a day) · mail off or phone (no pile line) · planner tables changed on another device during the pass (lists are live; a thing gone is gone).

## 5. Motivation

- **Done is visible.** The room has a group „Geschafft“ for its day: things ticked that day (source reads it, [CONCEPT-LINKS L2](CONCEPT-LINKS.md)); a member can be reopened there (the source's undo of done). The count belongs to the day only. The same count feeds the way picture of living scenes (flags), which today has no source for it.
- **A small start:** „Anfangen · 5 Min“ on the next step (§1).
- **An end:** „Tag abschließen“ is offered when the day's window nears its end (`dayEndNear`) or every row is ticked, and is always in the room's ⋯. It shows what was done and asks one thing about what is open: „Auf morgen legen“ · „Ohne Tag“ · „Liegen lassen“ – a preview, then one undo entry. Afterwards the room shows the day as closed (device-local, today only) and offers nothing more. Never a reminder to close.
- Not built: streaks, totals over days, a comparison with yesterday.

## 6. Targets

Derived in [ANALYSIS §1](ANALYSIS.md) from the script `web/e2e/usecases/wiedereinstieg.spec.ts`.
