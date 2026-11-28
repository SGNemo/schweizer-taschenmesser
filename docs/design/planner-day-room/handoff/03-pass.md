# Hand-off 3 – the pass „Einmal durchgehen“ and „schon erledigt“ for several

Concept: [CONCEPT §4](../CONCEPT.md), [CONCEPT-LINKS L1, L3](../CONCEPT-LINKS.md). Words: COPY P1–P20. Branch `feat/plan-pass`. Contract, another module's write, the four rules → `council`.

## `doneMany` (`planner/actions.ts`)

`doneMany(entries, titles)`: inside one `act()`, call each entry's source `onDone` in the board's order; a source without `onDone` is skipped and named in the toast only if nothing was done. One undo entry restores all; toast P18. A source that throws: the action stops, what was done is undone, the failure toast of `act` shows (all or nothing). No planner table is written (done rows hide, `board.ts:255-258`).

Offered: pass step 1; the selection bar as „Erledigt“ (P20) in the room and in „Noch offen“ – a selection no longer disables bulk done (`ThingRow.tsx:278` keeps the single tick off while selecting).

## Invoices get a tick (L1, `modules/invoices/plannable.ts`)

`onDone(key)` = the write of the compact panel's one-tap „Bezahlt“ (`invoices/components/PlanPanel.tsx`): paid in full, today, default account – reuse that function, do not copy it. It returns undo data like the other sources. The plan row gets the tick; the row's `action` „Bezahlt …“ and the pay form in the fan stay for a part payment or another date. A part-paid invoice: `onDone` pays the rest.

## Pure parts (`planner/pass.ts`)

```ts
passLists(board, entries, known, today): { fresh: Row[]; left: Row[]; }          // „Neu dazugekommen“ / „Liegen geblieben“
tickable(rows): Row[]                                                             // source has onDone
offered(lists, settings, dismissed): boolean                                      // left on passed days ≥ 5 or fresh ≥ 10
```

- `left` = open things lying on a day before today + things whose own date passed (`due` before today) + the „Frist vorbei“ rows. `fresh` = listed keys not in `known`, not already in `left`. Routine members are in neither.
- `known` = `_meta` `planner.passKnown` (device-local set of listed keys, entity-prefix for occurrence keys), written when the planner page is left (unmount / `visibilitychange` hidden), at most once per leaving, only if changed. Missing → `fresh` is empty. Named in the write spy's allow list.

## The view (`/planner?pass=1`)

A mode of the planner page (neither band nor room rendered). Step state is a device-local draft (`_meta` `planner.passDraft` = step and ticked keys; cleared at the end). Each step has „Überspringen“ and „Zurück“.

1. P4: checkboxes over `tickable(left)` then `tickable(fresh)`; P7 widens to every open tickable thing. Confirm P8 → `doneMany`. Skipped by itself when nothing is tickable.
2. P10: what remains (things with a date first, then `left`, then `fresh`; the mail pile as one line when it exists); today's fixed times above, not selectable; things already on today are pre-ticked and read as such. Confirm P11 → `placeMany(keys, today)` in one `act` (things already on today are not rewritten). More than five ticked → line P12, no block.
3. P13: preview of the rest by `proposeDays` with a new option `from: tomorrow` (today is not touched; capacity respected; what does not fit is named, P17). P16 writes exactly the previewed rows in one `act`. P15 takes the things lying on passed days off their day (`releaseMany`, one `act`); things without a day stay as they are. Closing the step writes nothing (rule 4, test).

End: `known` is refreshed, the draft cleared, navigate to `?day=<today>`.

## The offer

`RoomHint` (today's room, lowest rank) and one line above the band in the overview: P2 + P1, ✕. ✕ stores the current signature (counts of `left` and `fresh`) in `_meta` `planner.passDismissed`; the line returns only when `offered` is true again with larger counts. Planner ⋯: P1 always. Setting P19: flat synced `passOffer?: boolean` (undefined = on).

## Edge cases

Nothing tickable · nothing left after step 1 (ends at once, lands in the room) · mail off, phone or pile switched off (no pile line) · a thing done on another device mid-pass (it leaves the list; a ticked key that is gone is ignored) · the pass left at step 2 and reopened next day (draft step kept, ticked keys re-validated) · undo of step 1 after step 2 (the things come back where they were; step 2's rows are their own undo entry).

## Tests

`pass.test.ts` tables for the three functions · `doneMany`: one undo entry, all-or-nothing, no planner write · invoices `onDone` + undo, part-paid · staysPut: every pass action in the action list; closing each step writes nothing · write spy with the three `_meta` keys · convergence: pass on A, then B shows no offer · e2e: the script walks the pass and asserts `TARGET` for `taps`, `perThingMax`, `screens`, `tapsToFirstDone` (PRICE).
