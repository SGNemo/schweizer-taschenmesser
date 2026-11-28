# Hand-off 4 – the smaller gaps between modules and plan

Concept: [CONCEPT-LINKS L6–L10](../CONCEPT-LINKS.md). Branch `feat/plan-links-2`. One new contribution kind (L7) → `council`, heads-up row for `core/modules/types.ts`.

| # | Do | Where |
| --- | --- | --- |
| L6 | Move `invoices/returnTo.ts` to `core/entitylinks/returnTo.ts` (`from=plan[&day=<d>]`: one allow-listed word, read once, removed, zero writes; invoices re-export). The fan's „Ganz öffnen“ (`core/modules/PlanPanelHost.tsx`, `ThingRow.tsx:79`) appends it for every module. Each target page reads it with the shared hook and points its **existing** back control at `/planner?day=<d>`; a page without a back control gets none – the browser's back stays | todos, mail, subscriptions, vault, routines, lists, bookmarks, calendar, fitness, people |
| L7 | New contribution kind `planToday` (below). The „Heute“ card (`todos/widgets/NextWidget.tsx`) shows today's plan: the next step and the row count; `focus.planLimit` and its words stay the card's fold; tap → `/planner?day=<today>`, a row → `&item=<key>`. Planner off or no provider: the card exactly as today | core, planner, todos |
| L8 | `PlanMarkWords` → `PlanMarkLink` in the ToDos list (`TodosPage.tsx:322, 495`), to `?day=<d>&item=<key>` | todos |
| L9 | Invoice list rows show the mark only while the invoice lies on a day, as text in the existing meta line; if `d1920--invoices` / `p412--invoices` rise in `check:stimulus`, leave L9 out and say so | invoices |
| L10 | A thing finished in its module leaves the room in the same tick: a test per source; where a source drops the thing from `list()`, `board.ts` hides „stored row, key known from the last run, source alive and not listing it“ at once – **not for occurrence keys** (`<module>:<id>:<date>`: routines, subscriptions, Unterlagen), which keep today's behaviour. No write, never a delete (`staysPut.test.ts` (c)) | planner board |

## `planToday` (L7)

```ts
// core/modules/types.ts – a lazy loader like every kind (types.ts:878-905)
type PlanToday = { next?: { key: string; title: string }; rows: number; routinesOpen: number; done?: number };
contributions.planToday?: () => Promise<{ default: () => Promise<PlanToday> }>
// core/modules/contributions.ts: 'planToday' joins `preload` (:25-36); usePlanToday() = useLiveQuery over a collector
// that takes the first provider that is not `accounts`; null when none
```

- Provided by the planner only (from `BoardDay` of today: `next` = the room's next step, `rows` = open rows, `routinesOpen` = open members; `done` arrives with package 5). Read only by the „Heute“ card; the way picture (living scenes) may read the numbers, never the title.
- **Not** `calendarItems`: those are read by the agenda, `CockpitStats`, the tray filter and the assistant's agenda (`core/ai/query/executor.ts:150`); nothing is added there, so no plan title reaches a new reader. Test: the assistant's executor and the tray never call `planToday`.
- The one title it carries is the plan row's title – already category words for Unterlagen. Extend `core/modules/vaultPlanPrivacy.test.ts` with the „Heute“ card.
- `accounts` never provides it: add the kind to `modules/accounts/__tests__/exclusion.test.ts`; the collector skips `accounts` as for piles (`core/modules/contributions.ts:152`).
- ToDos does not import the planner; the card keeps working with the planner switched off.

## Tests

`returnTo` table (other words ignored, no write) · each target module returns to the day · card: next step may be a routine or an invoice, planner off, cap · mark link target · L10 per source incl. an occurrence key that is left alone · the privacy and exclusion cases above.

Not here: marks or fans for fitness and people; a tick for subscriptions, Unterlagen, people, lists.
