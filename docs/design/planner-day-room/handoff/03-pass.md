# Hand-off 3 – the pass „Einmal durchgehen“ and „schon erledigt“ for several

Concept: [CONCEPT §4](../CONCEPT.md), [CONCEPT-LINKS L1, L3](../CONCEPT-LINKS.md). Words: COPY P1–P20. Branch `feat/plan-pass`. Another module's write, the four rules, one optional contract member (`doneNote`, heads-up row for `core/modules/types.ts`) → `council`.

## `doneMany` (`planner/actions.ts`)

`doneMany(entries, titles)`: inside one `act()` call each entry's source `onDone` in the board's order (`onDone` returns `void`; undo is the write recorder of `core/undo`, as for `markDone`, `actions.ts:795`). Sources without `onDone` are not offered, nor are keys whose source would refuse them (a later day's fitness plan day or habit turn: `tickable` leaves them out, so the count in P18 is what was written). One journal entry, toast P18.

In the selection bar „Erledigt“ acts on the tickable part of the selection and its label carries that count („3 erledigt“ of five selected); with nothing tickable it is not offered. In the overview it is offered in „Noch offen“, on days before today and under „Noch ohne Tag“.

**All or nothing.** `act()` catches only `PlannerOffError` and rethrows the rest (`actions.ts:96-101`), so `doneMany` catches itself: on a throw the `undoable` rollback takes back the recorded writes; on `UndoReplayError` show `undoFailed` as `actions.ts:700-709` does; otherwise a plain failure toast. Events already emitted before the throw (`todos.task.completed`, `invoice.paid`) are not retracted – state that in the code comment; it is why the order is the board's and the action stops at the first throw. Test: source 3 of 7 throws → every table equals its state before, no journal entry.

No planner table is written (done rows hide, `board.ts:255-258`). Offered: pass step 1; the selection bar as „Erledigt“ (P20) in the room and in „Noch offen“ (`ThingRow.tsx:278` keeps the single tick off while selecting).

## Invoices get a tick (L1, `modules/invoices/plannable.ts`)

- `onDone(key)` = `markPaid(id)` (`invoices/actions.ts:68`; default `paidAt = today()`), called inside the planner's `act`. **Not** `payWithUndo` (`invoices/quickActions.ts:7`: its own toast and its own undo through `markOpen`).
- What `markPaid` sets off: finance books the open rest on its primary account (`finance/services.ts:56-66`, may create defaults first), a series gets its next invoice. The planner's undo is a replay of recorded writes and does **not** emit `invoice.unpaid`; it is complete only because `markPaid` awaits the finance handler. Test (required): after undo the invoice is open again, the booking `inv-<id>` is gone, the series' next invoice is gone, earlier part payments are untouched, finance defaults that existed before survive. If that test cannot be made green with the recorder alone, `onDone` is left out for invoices and the PR says so – never a half undo.
- A part-paid invoice: `markPaid` pays the rest. The row's `action` „Bezahlt …“ and the pay form in the fan stay for a part payment or **another date** – today `ThingRow.tsx:254` (`const action = onDone ? undefined : entry?.action`) drops the action of any row that has a tick: change it so a source that gives both keeps both, with a test.
- Supersedes two earlier decisions ([CONCEPT-LINKS L1](../CONCEPT-LINKS.md)); update the header of `invoices/plannable.ts:5-7` and the comment at `planner/actions.ts:795`; one bullet in `docs/decisions/plan-day-room.md` that names both.
- Every toast says what happened to money: P18b when any entry's source has `doneNote` (the batch toast appends the distinct notes); P18c for a single tick on an invoice – `markDone` and `finishSteps` (`actions.ts:795, 850-853`: row tick, „Noch offen“, ⋯ „Erledigt“, the round's „Erledigt“) take the toast text from the source (new optional `PlannableSource.doneNote?: () => string`, the one string invoices provide), never from a module check in the planner.

## Pure parts (`planner/pass.ts`)

```ts
passLists(board, entries, known, today): { left: Row[]; fresh: Row[]; onDay: Row[]; noDay: Row[] }
tickable(rows): Row[]                          // source has onDone
offered(board, today, settings, dismissed): boolean
```

- `left` („Von vorher“) = open things with a planner row on a day before today, plus the „Frist vorbei“ rows (late invoices and passed cancellation dates, `planner/late.ts:11`; they lie on no day, `board.ts:341`). Late money is listed **only in step 1**, and only where it is tickable (invoices); steps 2 and 3 show one line „{n} stehen unter Frist vorbei“ instead – laying them does nothing. `fresh` („Neu dazugekommen“) = listed keys not in `known` and not in `left`. `onDay` / `noDay` = every other open thing (shown only after „Alle offenen zeigen“). Members of the routines group are in none.
- `offered` = setting on **and** at least 5 keys of `left` (rows on days before today plus „Frist vorbei“) that are not in `planner.passDismissed`. Synced data only – no `known`, no `fresh` – so two devices agree; a dismissal never blocks a later, different pile.
- `known` = `_meta` `planner.passKnown` ([00-common](00-common.md)): written at the end of a pass, on ✕ of the offer, and on leaving the planner page while `offered` is false and no draft exists. Missing → `fresh` is empty. Never written while an offer stands or a pass is under way, never at start.

## The view (`/planner?pass=1`, the word stays in the URL)

A mode of the planner page (neither band nor room rendered). `_meta` `planner.passDraft` = step and ticked keys (keys only); a reload resumes there; cleared at the end. Each step has „Überspringen“ and „Zurück“.

1. P4: checkboxes over `tickable(left)`, then `tickable(fresh)`, each group by day then title. P7 adds `tickable(onDay)` (by day) and `tickable(noDay)` (newest first) below; ticks are kept. Confirm P8 → `doneMany`. Skipped by itself when nothing is tickable.
2. P10: what remains – things with a date first, then `left`, then `fresh`; the mail pile as one line when it exists; above the list, not selectable: today's fixed times and the things already on today („schon auf heute“, plain lines without a checkbox). Confirm P11 → `moveMany(entries, today())` (`actions.ts:1045`) for the ticked things that are not on today – its `layOn` already creates the row of a thing that has none (`actions.ts:402-420`); one journal entry, one toast. Not `placeMany` (it lifts `excluded` and drops refs). When the ticked minutes exceed today's free minutes: line P12, no block.
3. P13: the rest = `left` and `fresh` still open and not on today. Preview through the existing spread preview `previewUser([], [], { loose: keys, notBefore: tomorrow })` (`services.ts:209` → `previewPlanner`, `run.ts:630-659`; the path „Rest verteilen“ uses, `actions.ts:1035, 1091`) – **not** `proposeDays`, which drops every key that already has a row (`run.ts:693-700`), and not the `replan` of „Woche vorschlagen“, which fills today. P16 writes exactly the previewed rows in one `act` through a variant of `spreadOpen` (`actions.ts:1067`) that takes `notBefore` and also things without a row; what does not fit is named (P17) and stays where it is. P15: things with a row on a passed day are taken off it – a new `takeOffMany` (one journal entry, one toast; `takeOff`, `actions.ts:1101`, is one thing per action); things without a row are untouched. **Locked rows and split parts (`of > 1`) are never moved or taken off by either choice**; the preview names them as staying, as `spreadOpen` does today (`actions.ts:1080-1082`, `spread.fixed`) – a staysPut case. Closing the step writes nothing (rule 4, test).

End: `known` refreshed, draft cleared, `planner.passDismissed` set to the keys still in `left` (what he saw and left is not offered again), navigate to `?day=<today>`. Esc or leaving in the middle lands on the surface the pass was opened from, else today's room.

## The offer

First-ranked `RoomHint` candidate in today's room and one line above the band in the overview: P2 + P1, ✕. ✕ writes `planner.passDismissed` (the keys that counted) and refreshes `known`. Planner ⋯: P1 always. Setting P19: flat synced `passOffer?: boolean` (undefined = on); convergence test.

## Edge cases

Nothing tickable · nothing left after step 1 (ends at once, lands in the room) · mail off, phone or pile switched off (no pile line) · a thing done on another device mid-pass (it leaves the list; a ticked key that is gone is ignored) · app switch or reload mid-pass (draft resumes; „Neu dazugekommen“ is unchanged because `known` was not rewritten) · the pass left at step 2 and reopened next day (ticked keys re-validated) · undo of step 1 after step 2 (the things come back where they were; step 2 is its own entry) · a ToDo whose own date in ToDos passed but that has no planner row: it is not `left` (it shows its „In ToDos“ chip as built).

## Tests

`pass.test.ts` tables for the three functions · `doneMany`: one journal entry, the throw case, no planner write · invoices: the undo test above, part-paid, the row keeps tick and action, P18c on a single tick · staysPut: every pass action in the action list; closing each step writes nothing · key-level spy: exactly `planner.passKnown`, `passDraft`, `passDismissed`; leaving the page writes `passKnown` only when no offer stands and no draft exists · convergence: pass on A (rows synced) → `offered` false on B; `passOffer` · e2e: the script walks the pass and asserts `TARGET` for `taps` (≤ 16), `perThingMax` (1), `screens` (4), `tapsToFirstDone` (10, PRICE).
