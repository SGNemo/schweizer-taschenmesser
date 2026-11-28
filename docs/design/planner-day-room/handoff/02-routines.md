# Hand-off 2 – routines in the plan

Concept: [CONCEPT §3](../CONCEPT.md), [CONCEPT-LINKS L4, L5](../CONCEPT-LINKS.md). Words: COPY G1–G12. Branch `feat/plan-routines-group`. Contract and data → `council`.

## Contract (`core/modules/types.ts`, hotspot: heads-up row in the notes repo first)

```ts
interface PlannableItem { recurring?: true }            // a turn of something that repeats; grouped, never the next step by itself
interface PlannableSource {
  onShowInPlan?(entityId: string, show: boolean): Promise<void>;                 // the module writes its own switch
  planSwitches?(): Promise<{ entityId: string; title: string; shown: boolean; daily: boolean }[]>;  // every thing that can be switched, shown or not
}
```

All optional; older code ignores them. `accounts` implements none (exclusion test case).

## Board (`planner/board.ts`, `days.ts`)

- `BoardDay.routines: BoardRow[]` – every row whose item has `recurring`, derived or stored, on the day it shows; they leave `BoardDay.rows`. Minutes still count toward the day (`run.ts` unchanged). A stored row stays a stored row (he moved or locked it) – it only renders in the group.
- „Als Nächstes“ on a member: writes a planner-owned flag on that turn's `planner_item` (`asThing: true`, synced, LWW) → the row renders among `rows` on that day; undo clears it. No other state.
- Members are not offered by „Rest verteilen“, „Woche vorschlagen“, the pass's step 2 and 3.

## Routines (`modules/routines`)

- `plannable.ts`: `recurring: true`; `onShowInPlan` writes `planner`; `planSwitches` lists all routines (`daily` = repeats every day).
- `starts.ts`: new daily starter routines are saved with `planner: true`. Existing records are not touched.
- Mark fallback (L5): `RoutinesPage` / `RoutineEditor` pass `dueDate` as the mark's fallback day while `planner !== false`.

## Habits (`modules/habits`)

- `schema.ts`: `planner?: boolean` (undefined = off); `manifest.version` + empty migration; editor switch G8.
- `plannable.ts` `list()`: for goals with `planner === true`, not archived: `period: 'day'` → one item per scheduled day in the horizon, key `<id>:<date>`, `entityId`, `recurring`, `day`, title = the goal's name, minutes = its minutes or none; `period: 'week'` → one item `<id>:w<monday>` with `day = today` while the week's count is below the target, meta „m von n“. A goal that also has „Zeit im Plan freihalten“ keeps its block and gets the tick on the block row instead of an item (never both).
- `onDone` = the habit's own log entry for that day through its repo (undo removes it); a rest day lists nothing.
- `onShowInPlan`, `planSwitches`; mark fallback = the next scheduled day.
- Habit titles stay on the device like every plan row; planner `dataApi: false` covers them. No `aiSchema` change.

## Group UI (behaviour)

Disclosure per day, device-local fold (`_meta` `planner.routinesFold` = the date it was last folded; a new day starts open). Folded: G1 + G2 / G3. Open: tick lines by `daypart`, then name; weekly goals under G4. Member ⋯: „Als Nächstes“, „Auf einen anderen Tag …“ (writes a row), G6 (→ `onShowInPlan(id, false)` in one `act`, toast G12 with undo). Group ⋯: G7 chooser (from `planSwitches`, each switch one `act`). Offer line G9 + G10 when a `daily` routine has `shown: false`; ✕ → `_meta` `planner.routinesOffer`. Overview: per day G11, no rows.

## Edge cases

Routines or habits module off → no members from it · a routine done ahead of its day (the turn's key changes, the next turn shows on its day) · an overdue turn shows once on today · two devices tick the same turn (the module's LWW; one log entry) · a habit switched on while a block exists · a moved member on a later day · the group empty → not rendered.

## Tests

`staysPut.test.ts:833, 912` unchanged (a dated turn is never written) · write spy: showing, folding, ticking a member writes no planner table except `asThing` on „Als Nächstes“ · habits: item per scheduled day, weekly count, block-or-item, `onDone` + undo, default off · `planSwitches` round trip · mark fallback · convergence for `asThing` and `habits.planner` · script: `routinesVisible412` reaches 4.
