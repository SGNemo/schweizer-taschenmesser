# Hand-off 1a – the day room and the overview

Concept: [CONCEPT §1, §2](../CONCEPT.md). Words: COPY R1–R13. Branch `feat/plan-day-room`. No data change, no `db:bump`.

## URL (`planner/routes/PlannerPage.tsx`, new pure `planner/room.ts` `modeOf(search, today, setting)`)

| URL | Mode |
| --- | --- |
| `/planner` | replaced by `?day=<today>` (setting „Planer öffnet mit: Woche“: by `?week=<this monday>`) |
| `?day=<d>`, d ≥ today | room of d; the word stays in the URL |
| `?day=<d>`, d < today | replaced by `?week=<monday of d>&at=<d>` |
| `?week=<m>[&span=4][&at=<d>]` | overview; `span=4` replaces the device toggle of the 28-day grid; `at` is the day whose rows show below the band (default: today if in range, else the first day) |
| `&item=<key>` | reveals and focuses the row, in either mode, then is removed (as today) |
| `?tab=open`, `check`, `start`, `new`, `rest`, `topic` | belong to the overview; with `day` present they first switch to the overview of that day's week |

Existing deep links keep working: the plan mark's `?day=<d>&item=<k>` now opens the room (wanted); `?tab=open&item=` the overview.

## Room – what is rendered, in DOM order

1. Head: date, previous / next day, „Zur Woche“ (→ `?week=<monday of d>&at=<d>`).
2. At most one hint, by rank (CONCEPT §1). The pass offer of package 3 will sit here too; leave a slot component `RoomHint` that takes ranked candidates.
3. Next step: the first open non-fixed row, with everything the row has today (tick, fan, ⋯, „Fokus starten“ / „Los“ – the round still opens the focus page in this package).
4. „Heute noch“: all further rows; beyond `ROOM_ROWS = 7` behind „n weitere“ (device-local, per day, same on every width). `FIRST_ROWS`, the „Zuerst“ / „Danach“ split and its phone default go.
5. Fixed times (appointments, blocks) in time order, as rows without a tick as today.
6. Slot for the routines group (package 2) – until then routine turns stay ordinary rows.
7. Slot for „Geschafft“ (package 5).
8. The field; it lays on this day.

Not rendered in the room: `WeekBand`, `WeekGrid`, tabs, week-check line, „Frist vorbei“, „Noch ohne Tag“ (the card's foot), pile offers, the context aside's parts about other days (appointments of this day stay). `PassedTrainings` stays on today.

„Das zuerst“ in a row's ⋯ = the existing move-to-top reorder (one undo). A later day: no start-point button.

## Overview – what changes

- Rows render in overview form (`ThingRow` prop `mode: 'overview'`): no tick, no expand, no „Fokus starten“ / „Los“ / start point; the row is a link to `?day=<its day>&item=<key>`; ⋯ keeps move, lock, „Vom Tag nehmen“, „Nicht planen“, topic. Rows under „Noch ohne Tag“ and in „Noch offen“ keep what they have today (they have no day to open) – including the tick in „Noch offen“.
- The day's goal line and the start-point button leave the overview.
- A day's tile and the day header get „Tag öffnen“.
- Everything else stays: field, selection bar and its moves, previews, drag.

## Setting

Planer → Einstellungen: „Planer öffnet mit: Heute · Woche“ – flat synced field `openWith?: 'day' | 'week'` (undefined = day). Convergence test.

## Edge cases

Reload in the room keeps the day · midnight passes while the room of „today“ is open: the room stays on its date and the head offers the new today (no jump, no write) · a day switched „frei“ · planner opened from a notification with `item` of a thing that has no day → overview with „Noch ohne Tag“ unfolded (as built) · `?day=` with an invalid date → today.

## Tests

`room.test.ts` table for `modeOf` and the redirects · component test: the room's DOM holds no row of another day and none of the excluded blocks · overview rows expose no checkbox · fold at 7 · hint rank · e2e: reload keeps the day; back control returns to the day's week; script figures `rowsDom…` reach their `TARGET`.
