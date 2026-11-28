# Planner day room – re-entry after a break, the day as a place to work, routines in the plan

Brief (maintainer, 2026-11-28): after a break the planner does not help him sort what came in and what he already finished; an opened day should be a power mode for that one day, week and weeks only overview; routines should show in the plan; more connection between planner and modules in both directions. **Design round, behaviour only – nothing here is product code, and nothing here decides the look** (layout, picture and final wording are a separate design chat's).

**State: waiting for the maintainer's answer to two questions (below).**

| File | What |
| --- | --- |
| [ANALYSIS](ANALYSIS.md) | the use case as a script with figures now and target, where the brief's words come from, the day today, the connection matrix, routines and habits |
| [CONCEPT](CONCEPT.md) | day room and overview, routines group, the pass „Einmal durchgehen“, motivation – behaviour, states, data |
| [CONCEPT-LINKS](CONCEPT-LINKS.md) | ten gaps between modules and plan, the smallest answer each, what was left |
| [`wiedereinstieg.spec.ts`](../../../web/e2e/usecases/wiedereinstieg.spec.ts) | the measuring script: `IST` (green on `develop`), `TARGET` |

## Open questions (recommendation first)

1. **Opening the planner lands in today's room** – yes. The overview is one control away; the last view is not remembered.
2. **Routines stand on their day by default; habits are switched on one by one.** Routines already do (he just could not see them); the daily starter routines that are saved switched off get one offer line. Habits are many and personal, so each gets its own switch, off at first.

Follows after the answer: copy, accessibility notes, hand-offs and the package plan.
