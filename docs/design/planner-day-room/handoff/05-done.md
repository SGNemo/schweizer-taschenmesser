# Hand-off 5 – done is visible, the day can be closed

Concept: [CONCEPT §5](../CONCEPT.md), [CONCEPT-LINKS L2](../CONCEPT-LINKS.md). Words: COPY D1–D10. Branch `feat/plan-done-close`. Contract → `council`, heads-up row for `core/modules/types.ts`.

## Contract

```ts
interface PlannableSource {
  listDone?(day: string): Promise<{ key: string; title: string; entityId?: string }[]>;  // finished on that day, from the module's own done date
  onReopen?(key: string): Promise<void>;                                                  // the module's undo of done
}
```

Implemented by todos, routines, invoices, bookmarks, fitness, habits – each from its own done / paid / log date; nothing is stored for it. Titles follow the plan row's rule (Unterlagen: category words; they are not a `listDone` source anyway). `accounts`: never (exclusion test). Extend `core/modules/vaultPlanPrivacy.test.ts` with `listDone`.

## „Geschafft“ (room)

`BoardDay.done` = union of the sources' `listDone(day)`, read live with the board. A group below the routines group, folded to header and count, on today and on later days that have any. Member action: D2 → `onReopen` in one `act`. The count is of this day only; no surface sums days. Setting D9 „Geschafft im Tag zeigen“: flat synced `showDone?: boolean` (undefined = on).

`planToday.done` (package 4's contribution) is filled from it – for the „Heute“ card and the way picture.

## „Tag abschließen“ – one name, one meaning

Today the ToDos „Heute“ card's button „Tag abschließen“ emits `plan.restRequested`, which opens `REST_PATH` = `/planner?rest=1`, the preview of „Rest verteilen“ (`planner/rest.ts:9`, `services.ts:341`); the opt-in evening notification (`planner/notifications.ts:46`, `focus.restReminder`) and the `WeekWidget` link go there too.

- `REST_PATH` becomes `/planner?day=<today>&close=1`: all three callers open the new sheet in today's room. `close` is read once and removed. `?rest=1` keeps working for old links (it opens the same sheet).
- „Rest verteilen“ stays an action of the overview and of an overbooked day (its preview is unchanged); it is no longer the evening offer.
- The sheet: D4 with the done list; D5 with one choice (D6), default „Liegen lassen“:
  - „Auf morgen legen“ → preview of the open rows on tomorrow → `moveMany(entries, tomorrow)` (`actions.ts:1045`), one `act`;
  - „Ohne Tag“ → `takeOff` for all of them in one `act`;
  - „Liegen lassen“ → writes nothing (they are „Noch offen“ tomorrow, as built).
  Members of the routines group are never moved by it. Closing the sheet writes nothing.
- Offered as the fourth-ranked `RoomHint` candidate when `dayEndNear` (`rest.ts`) or no open row is left – setting D10 „Tag abschließen anbieten“: flat synced `closeOffer?: boolean` (undefined = on); always in the room's ⋯. Today only. No new notification.
- Afterwards `_meta` `planner.closedDay = <today>`: the room shows D7 instead of the next step, no hint, no pass line; D8 clears it. A stored date that is not today is simply stale ([00-common](00-common.md)).
- The day-end notice in the page head goes (the hint replaces it).

## Edge cases

Nothing done (D4 is left out) · nothing open (only D4, one button) · tomorrow is a day off or full (the preview says so; the move still lays, as a manual move does) · reopening a routine turn (the module restores its due day) · a thing done on another device appears after sync · closed on the PC, open on the phone (device-local on purpose) · the notification tapped the next morning (`close` on a new today: the sheet of the new day, nothing about yesterday).

## Tests

`listDone` / `onReopen` per source incl. the day boundary · `done` union, no planner write · close: three choices, one journal entry each, closing writes nothing · key-level spy: only `planner.closedDay` · staysPut action list · `REST_PATH` callers land in the sheet · settings converge · no cross-day count anywhere (string test).
