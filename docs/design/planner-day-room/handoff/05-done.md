# Hand-off 5 – done is visible, the day can be closed

Concept: [CONCEPT §5](../CONCEPT.md), [CONCEPT-LINKS L2](../CONCEPT-LINKS.md). Words: COPY D1–D10. Branch `feat/plan-done-close`. Contract → `council`, heads-up row for `core/modules/types.ts`.

## Contract

```ts
interface PlannableSource {
  listDone?(day: string): Promise<{ key: string; title: string; entityId?: string }[]>;  // finished on that day, from the module's own done date
  onReopen?(key: string): Promise<void>;                                                  // the module's undo of done
}
```

`listDone`: todos, routines, invoices, bookmarks, fitness, habits – each from its own done / paid / log date; nothing is stored for it.

`onReopen` only where it is the exact inverse of the done flag and can destroy nothing he entered:

| Source | `onReopen` |
| --- | --- |
| todos | `setDone(task, false)` |
| bookmarks | `done: false` |
| invoices | `markOpen` (`invoices/actions.ts:75`) – only for an invoice without part payments; with part payments: no D2 |
| routines | none – a routine keeps only `lastDoneOn` / `lastDoneBy` (`routines/schema.ts:35-36`), not the due day it had |
| fitness | none – a session may hold logged sets |
| habits | none – an entry may hold a count or a note he entered |

A member without `onReopen` is listed without D2; it is reopened in its module. Test per source: user-entered fields survive a reopen. Titles follow the plan row's rule (Unterlagen: category words; they are not a `listDone` source anyway). `accounts`: never (exclusion test). Extend `core/modules/vaultPlanPrivacy.test.ts` with `listDone`.

## „Geschafft“ (room)

`BoardDay.done` = union of the sources' `listDone(day)`, read live with the board. A group below the routines group, folded to header and count, on today and on later days that have any. Member action, where the source has `onReopen`: D2 → `onReopen` in one `act`. The count is of this day only; no surface sums days. Setting D9 „Geschafft im Tag zeigen“: flat synced `showDone?: boolean` (undefined = on).

`planToday.done` (package 4's contribution) is filled from it – for the „Heute“ card and the way picture.

## „Tag abschließen“ – one name, one meaning

Today „Tag abschließen“ is the section title on the ToDos „Heute“ card (`t.focus.progress.wrapTitle`, `strings.ts:1615`); its button reads „Rest verteilen“ (`wrapRest`, `NextWidget.tsx:289-290`) and emits `plan.restRequested`, which opens `REST_PATH` = `/planner?rest=1`, the spread preview (`planner/rest.ts:9`, `services.ts:341`). The opt-in evening notification „Rest verteilen?“ (`planner/notifications.ts:46`, `focus.restReminder`) and the `WeekWidget` link „Rest verteilen“ (`WeekWidget.tsx:85`) go there too.

- New constant `CLOSE_PATH = '/planner?close=1'` – **no date in it** (the notification's URL is built ahead, `notifications.ts:31-46`; a tap next morning must open the new today). `close` alone = today's room with the sheet; read once, removed. Add the row to the URL table of `planner/room.ts`.
- The card's button and the evening notification open `CLOSE_PATH` and are renamed (COPY: `wrapRest` → D3, `wrapRestLine` → D4b, `rest.notifyTitle` → D3b, `notifyBody` → D4b, the notification's setting `restReminder` and its hint, `strings.ts:1451-1453` → D11, D11b). `plan.restRequested` keeps its name on the bus.
- The `WeekWidget` link keeps its words and `REST_PATH` (the spread preview in the overview). „Rest verteilen“ stays an action of the overview and of an overbooked day; it is no longer the evening offer.
- The sheet: D4 with the done list; D5 with one choice (D6), default „Liegen lassen“:
  - „Auf die nächsten Tage verteilen“ → the spread preview of the pass's step 3 (`previewUser([], [], { loose, notBefore: tomorrow })`, capacity respected, P17 for what does not fit) → its rows in one `act`;
  - „Ohne Tag“ → `takeOffMany` (package 3), one `act`;
  - „Liegen lassen“ → writes nothing in the planner's tables (they are „Noch offen“ tomorrow, as built); it adds their keys to `_meta` `planner.passDismissed`, so the re-entry offer does not greet him with them next morning.
  „Das Offene“ = today's open, non-fixed, **unlocked** `BoardDay.rows` that are not split parts. Locked rows, split parts and members of the routines group are never moved or taken off; the sheet names locked rows as staying (today's evening logic excludes them too: `rest.ts:20`, `notifications.ts`). Closing the sheet writes nothing.
- Offered as the fourth-ranked `RoomHint` candidate when `dayEndNear` (`rest.ts`) or neither an open row nor an open member of the routines group is left – setting D10 „Tag abschließen anbieten“: flat synced `closeOffer?: boolean` (undefined = on); always in the room's ⋯. Today only. No new notification.
- Afterwards `_meta` `planner.closedDay = <today>`: the room shows D7 in the next-step place, no hint, no pass line; rows left on today stay listed and can still be ticked, without a next-step highlight; D8 clears it. A stored date that is not today is simply stale ([00-common](00-common.md)).
- The day-end notice in the page head goes (the hint replaces it).

## Edge cases

Nothing done (D4 is left out) · nothing open (only D4, one button) · the coming days are full (the preview names what stays where it is) · a done routine turn is listed in „Geschafft“ without „Wieder öffnen“ · a thing done on another device appears after sync · closed on the PC, open on the phone (device-local on purpose) · the notification tapped the next morning (`?close=1` resolves to the new today: its sheet, nothing about yesterday).

## Tests

`listDone` / `onReopen` per source incl. the day boundary · `done` union, no planner write · close: three choices, one journal entry each, closing writes nothing · key-level spy: only `planner.closedDay` · staysPut action list · the card's button and the notification land in the sheet, the week widget in the spread preview · settings converge · no cross-day count anywhere (string test).
