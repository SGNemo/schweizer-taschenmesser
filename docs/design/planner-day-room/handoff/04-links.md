# Hand-off 4 – the smaller gaps between modules and plan

Concept: [CONCEPT-LINKS L6–L10](../CONCEPT-LINKS.md). Branch `feat/plan-links-2`. No new contract member, no data change. `review loop`.

| # | Do | Where |
| --- | --- | --- |
| L6 | Move `invoices/returnTo.ts` to `core/entitylinks/returnTo.ts` (`from=plan[&day=<d>]`: one allow-listed word, read once, removed, zero writes; invoices re-export). The fan's „Ganz öffnen“ (`core/modules/PlanPanelHost.tsx`, `ThingRow.tsx:79`) appends it for every module. Each module page that is a target reads it with the shared hook and points its **existing** back control at `/planner?day=<d>` (no new control); modules without a back control get none – browser back stays | todos, mail, subscriptions, vault, routines, lists, bookmarks, calendar, fitness, people |
| L7 | The „Heute“ card (`todos/widgets/NextWidget.tsx`, `todos/next.ts`) shows today's plan, not ToDos only: next step and row count from the planner's existing plan contribution (the one the card reads for the next appointment); if the contribution lacks rows, add one optional field to it (`today?: { next?: { title; key }; rows: number; routinesOpen: number }`), filled by the planner. The cap `focus.planLimit` and its words stay the card's fold. Tap → `/planner?day=<today>`; a row → `&item=<key>`. Planner off: the card as today | ToDos widget, planner contribution |
| L8 | `PlanMarkWords` → `PlanMarkLink` in the ToDos list (`TodosPage.tsx:322, 495`), to `?day=<d>&item=<key>` | todos |
| L9 | Invoice list rows show the mark only while the invoice lies on a day, as text in the existing meta line; run `check:stimulus` – if `d1920--invoices` / `p412--invoices` rise, leave L9 out and say so | invoices |
| L10 | A thing finished in its module leaves the room in the same tick: test per source; where a source drops the thing from `list()` instead of setting `done`, `board.ts` treats „stored row, key known from the last run, source alive and not listing it“ as hidden at once. No write, never a delete (`staysPut.test.ts` (c)) | planner board |

Tests: `returnTo` table (other words ignored, no write) · each target module returns to the day · card: plan rows incl. a routine and an invoice, planner off, cap · mark link target · L10 per source · `accounts` untouched.

Not here: marks or fans for fitness and people; a tick for subscriptions, Unterlagen, people, lists ([CONCEPT-LINKS „Looked at and left“](../CONCEPT-LINKS.md)).
