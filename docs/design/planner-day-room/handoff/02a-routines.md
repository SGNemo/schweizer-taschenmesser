# Hand-off 2a – routines as a group in the plan

Concept: [CONCEPT §3](../CONCEPT.md), [CONCEPT-LINKS L5](../CONCEPT-LINKS.md). Words: COPY G1–G12. Branch `feat/plan-routines-group`. Contract and data → `council`. Habits come in 2b.

## Contract (`core/modules/types.ts`, hotspot: heads-up row in the notes repo first)

```ts
interface PlannableItem { recurring?: true }            // a turn of something that repeats: grouped, never the next step by itself
interface PlannableSource {
  onShowInPlan?(entityId: string, show: boolean): Promise<void>;   // the module writes its own switch
  planSwitches?(): Promise<{ entityId: string; title: string; shown: boolean; daily: boolean }[]>;
}
// core/entitylinks (the mark's input): fallbackDay?: string beside the existing `fallback` / `fallbackKey`
```

All optional. `accounts` implements none (exclusion test case).

## Planner data

`planner_item.asThing?: string` – a date. „Als Nächstes“ on a member writes **the date of the room it was chosen in** on that turn's item (one `act`, undo clears it); the member renders among `rows` **only while `asThing` equals the day shown**. An overdue routine keeps its key for days (`routines/plannable.ts:51, 60`), so a boolean would stick – the date does not. Shape change: planner `manifest.version` + empty migration; field LWW; convergence test (two devices set it on the same day → same value; different days → the later tap).

## Board (`planner/board.ts`, `days.ts`)

`BoardDay.routines: BoardRow[]` – every row whose item has `recurring`, derived or stored, on the day it shows, unless `asThing` is that day; they leave `BoardDay.rows`. Minutes still count toward the day (`run.ts` unchanged). A stored row stays stored – it only renders in the group. Members are not offered by „Rest verteilen“, „Woche vorschlagen“ or the pass.

## Routines (`modules/routines`)

- `plannable.ts`: `recurring: true`; `onShowInPlan` writes `planner`; `planSwitches` lists all routines (`daily` = repeats every day).
- `starts.ts`: new daily starter routines are saved with `planner: true`. Existing records are not touched.
- Mark (L5): `RoutinesPage` / `RoutineEditor` pass `fallbackDay` = the day the turn shows on (`max(dueDate, today)`, the item's `day`, `routines/plannable.ts:60`) while `planner !== false`; `planMarkRead.ts` shows „Im Plan · Di“ from it when no row exists (a stored row still wins). The mark's link `?day=<d>&item=<key>` must reveal a member inside the folded group: `item` unfolds the group for that visit **without writing** `planner.routinesFold` (as `revealThen` does for „Danach“ today, `PlannerPage.tsx:257-259`).
- A routine's tick on a later day stays as built.

## Group (behaviour)

Disclosure per day, **folded by default**; `_meta` `planner.routinesFold` holds the date on which he unfolded it (another date = folded). Folded: G1 + G2 / G3. Open: tick lines by `daypart`, time, name. Member ⋯: „Als Nächstes“, „Auf einen anderen Tag …“ (as built), G6 (→ `onShowInPlan(id, false)` in one `act`, toast G12 with undo). G7 chooser in the group's ⋯ **and the room's ⋯** (from `planSwitches`, each switch one `act`). Offer line G9 + G10 in the room when a `daily` routine has `shown: false`; ✕ → `_meta` `planner.routinesOffer`. Overview: per day G11, no rows. No member → no group. When the day has no open row but open members, the next-step place shows G2b (one tap unfolds the group).

## Edge cases

Routines module off → no members · a routine done ahead (the next turn shows on its day) · an overdue turn shows once on today · two devices tick the same turn (the module's LWW) · a moved member on a later day · `asThing` of yesterday (ignored, never cleared by a run).

## Tests

`staysPut.test.ts:833, 912` unchanged · key-level write spy: showing, folding, ticking a member writes no planner table; „Als Nächstes“ writes only `asThing`; only `planner.routinesFold` / `planner.routinesOffer` in `_meta` · `planSwitches` round trip · `fallbackDay` in `planMarkRead` · convergence for `asThing`.
