# Hand-off 1a – the day room and the overview

Concept: [CONCEPT §1, §2](../CONCEPT.md). Words: COPY R1–R13. Branch `feat/plan-day-room`. No data change, no `db:bump`.

## URL (`planner/routes/PlannerPage.tsx`, new pure `planner/room.ts` `modeOf(search, today, setting)` – pure, a table test per row below)

| URL | Mode |
| --- | --- |
| `/planner` | replaced by `?day=<today>` (setting „Planer öffnet mit: Woche“: by `?week=<this monday>`) |
| `?day=<d>`, d ≥ today | room of d; the word stays in the URL |
| `?day=<d>`, d < today, inside the band's current week | replaced by `?week=<thisWeek>&at=<d>` – `thisWeek` is the band's own start (`PlannerPage.tsx:171`: Monday, or today on Saturday and Sunday) |
| `?day=<d>` before the band's current week | replaced by `?week=<thisWeek>&tab=open` (the band never shows it, `PlannerPage.tsx:176`; such things are „Noch offen“) |
| `?week=<m>[&span=4][&at=<d>]` | overview; `span=4` replaces the device toggle of the 28-day grid; `at` is the day whose rows show below the band (default: today if in range, else the first day) |
| `&item=<key>` with `day` or `week` | reveals and focuses the row in that mode, then is removed (as today) |
| `?item=<key>` alone | overview of this week (`ShareTarget.tsx:54`, pile rows `planner/plannable.ts:34` and the no-day mark `planMarkRead.ts:405` point at rows the room does not render); the group „Noch ohne Tag“ unfolds as built |
| `?new=1` | today's room with the field open (quick add keeps laying on today) |
| `?pass=1` | the pass (package 3); the word stays |
| `?tab=open`, `check`, `start`, `rest`, `topic` | belong to the overview; with `day` present they first switch to the overview of that day's week (`rest` stays the overview's spread preview; package 5 adds the word `close` = today's room with the close sheet) |

Existing deep links keep working: the plan mark's `?day=<d>&item=<k>` now opens the room (wanted); `?tab=open&item=` the overview.

## Room – what is rendered, in DOM order

1. Head: date, next day, previous day (not rendered on today – yesterday has no room), „Zur Woche“ (→ `?week=<start of d's week>&at=<d>`).
   The selection („Auswählen“) of today's sheet stays in the room with its moves.
2. At most one hint, by rank (CONCEPT §1): a slot component `RoomHint` that takes ranked candidates – the pass offer (package 3) will rank first, closing the day (package 5) fourth.
   Empty state by what the day holds: nothing at all → COPY R10; only fixed times or routines → R10b; a later day → R10c.
3. Next step: the first open non-fixed row, with everything the row has today (tick, fan, ⋯, „Fokus starten“ / „Los“ – the round still opens the focus page in this package).
4. „Heute noch“: all further rows; beyond `ROOM_ROWS = 7` behind „n weitere“ (`_meta` `planner.roomFold`, same on every width). `FIRST_ROWS`, the „Zuerst“ / „Danach“ split and its phone default go.
5. Fixed times (appointments, blocks) in time order, as rows without a tick as today.
6. Slot for the routines group (package 2) – until then routine turns stay ordinary rows.
7. Slot for „Geschafft“ (package 5).
8. The field; it lays on this day.

The sheet-foot link „Rest verteilen“ (`DayPage.tsx:422-428`) shows in the room only while the day is overbooked; otherwise it lives in the overview's day section.

Not rendered in the room: `WeekBand`, `WeekGrid`, tabs, week-check line, „Frist vorbei“, „Noch ohne Tag“ (the card's foot), pile offers, the context aside's parts about other days (appointments of this day stay). `PassedTrainings` stays on today.

„Das zuerst“ in a row's ⋯ = the existing move-to-top reorder (one undo). A later day: no start-point button.

## Overview – what changes

- Rows **on today or a later day** render in overview form (`ThingRow` prop `mode: 'overview'`): no tick, no expand, no „Fokus starten“ / „Los“ / start point; the row is a link to `?day=<its day>&item=<key>`; ⋯ keeps move, lock, „Vom Tag nehmen“, „Nicht planen“, topic.
- Rows that have no room keep what they have today: rows **on a day before today**, rows of the tab „Noch offen“ (tick, fan) and rows under „Noch ohne Tag“ (⋯ „Erledigt“). No dead tap: nothing links to a day that redirects back.
- The day's goal line and the start-point button leave the overview.
- A day's tile and the day header get „Tag öffnen“.
- Everything else stays: field, selection bar and its moves, previews, drag. (Package 3 adds bulk „Erledigt“ to the selection bar: in the room, and in the overview only for rows that keep a tick.)

## Setting

Planer → Einstellungen: „Planer öffnet mit: Heute · Woche“ – flat synced field `openWith?: 'day' | 'week'` (undefined = day). Convergence test.

## Edge cases

Reload in the room keeps the day · midnight passes while the room of „today“ is open: the room stays on its date and the head offers the new today (no jump, no write) · a day switched „frei“ · planner opened from a notification with `item` of a thing that has no day → overview with „Noch ohne Tag“ unfolded (as built) · `?day=` with an invalid date → today.

## Also in this package

`planner/__tests__/metaSpy.ts`: the per-key `_meta` spy of [00-common](00-common.md), used by the existing write-spy tests from now on.

## Tests

`room.test.ts` table for `modeOf` and the redirects · component test: the room's DOM holds no row of another day and none of the excluded blocks · overview rows expose no checkbox · fold at 7 · hint rank · e2e: reload keeps the day; back control returns to the day's week; script figures `rowsDom…` reach their `TARGET`.
