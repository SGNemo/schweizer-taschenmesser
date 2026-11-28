# Hand-off 5 – done is visible, the day can be closed

Concept: [CONCEPT §5](../CONCEPT.md), [CONCEPT-LINKS L2](../CONCEPT-LINKS.md). Words: COPY D1–D8. Branch `feat/plan-done-close`. Contract → `council`.

## Contract (`core/modules/types.ts`, hotspot)

```ts
interface PlannableSource {
  listDone?(day: string): Promise<{ key: string; title: string; entityId?: string }[]>;  // finished on that day, from the module's own done date
  onReopen?(key: string): Promise<void>;                                                  // the module's undo of done
}
```

Implemented by todos, routines, invoices, bookmarks, fitness, habits – each from its own done / paid / log date; nothing is stored for it. Unterlagen titles follow the category rule of the plan row. `accounts`: never.

## „Geschafft“ (room)

`BoardDay.done` = union of the sources' `listDone(day)` (read with the board, live). A group below the routines group, folded to its header and count, for today and later days that have any. Member action: D2 → `onReopen` in one `act`. The count is of this day only; no other surface sums days.

The planner's plan contribution gains `doneToday: number` (for the „Heute“ card and for the way picture of living scenes, package 3 there).

## „Tag abschließen“

- Offered as a `RoomHint` candidate when `dayEndNear` (`planner/rest.ts`) or no open row is left; always in the room's ⋯. Today only.
- The sheet: D4 with the done list; D5 with one choice (D6), default „Liegen lassen“:
  - „Auf morgen legen“ → preview of the open rows on tomorrow → `moveMany(keys, tomorrow)`, one `act`;
  - „Ohne Tag“ → `releaseMany`, one `act`;
  - „Liegen lassen“ → writes nothing (they will be „Noch offen“ tomorrow, as built).
  Routine members are never moved by it. Closing the sheet writes nothing.
- Afterwards `_meta` `planner.closedDay = <today>` (device-local): the room shows D7 instead of the next step, offers no hint and no pass line; D8 clears it. A new day clears it by itself.
- This replaces the day-end notice in the page head and „Rest verteilen“ as the evening offer in the room (`eveningLine`); „Rest verteilen“ stays in the overview.

## Edge cases

Nothing done (D4 is left out, only D5) · nothing open (only D4, one button) · tomorrow is a day off or full (the preview says so; „Auf morgen legen“ still lays, as a manual move does) · reopening a routine turn (the module restores its due day) · a thing done on another device appears in „Geschafft“ after sync · closed on the PC, open on the phone (device-local on purpose).

## Tests

`listDone` / `onReopen` per source, incl. the day boundary · `done` union, no planner write · close: three choices, one undo each, closing writes nothing, `closedDay` in the write spy's allow list · staysPut action list · `doneToday` in the contribution · no cross-day count anywhere (string test).
