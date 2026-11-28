# Planner day room – re-entry after a break, the day as a place to work, routines in the plan

Brief (maintainer, 2026-11-28): after a break the planner does not help him sort what came in and what he already finished; an opened day should be a power mode for that one day, week and weeks only overview; routines should show in the plan; more connection between planner and modules in both directions. **Design round, behaviour only – nothing here is product code, and nothing here decides the look** (layout, picture and final wording are a separate design chat's).

**State: designed; ready for package 1a** ([PACKAGES](PACKAGES.md)). The two questions of the stop were answered on 2026-11-28 (below).

| File | What |
| --- | --- |
| [ANALYSIS](ANALYSIS.md) | the use case as a script with figures now and target, where the brief's words come from, the day today, the connection matrix, routines and habits |
| [CONCEPT](CONCEPT.md) | day room and overview, routines group, the pass „Einmal durchgehen“, motivation – behaviour, states, data |
| [CONCEPT-LINKS](CONCEPT-LINKS.md) | ten gaps between modules and plan, the smallest answer each, what was left |
| [COPY](COPY.md), [A11Y](A11Y.md) | working words (de, en; final wording: design chat); structure, names, keyboard, focus, announcements |
| `handoff/` | `00-common` first, then one per package |
| [PACKAGES](PACKAGES.md) | order, the common block, the prompts, „as built“ |
| [`wiedereinstieg.spec.ts`](../../../web/e2e/usecases/wiedereinstieg.spec.ts) | the measuring script: `IST` (green on `develop`), `TARGET` |

## Answers (2026-11-28) – decisions in [decisions/plan-day-room](../../decisions/plan-day-room.md)

1. **Opening the planner lands in today's room.** The overview is one control away; a setting switches it.
2. **Routines stand on their day by default; habits are switched on one by one.**

Set during the round: this round decides behaviour; layout, picture and final wording are a separate design chat's. The way picture stays living scenes' package 3 and comes after this round's package 5 ([PACKAGES](PACKAGES.md)).

## What the brief gets

| The brief | Answer |
| --- | --- |
| „schwer, die Tasks alle einzuteilen … neue E-Mails, Rechnungen, Tasks … schon abgeschlossen“ | the pass „Einmal durchgehen“ (CONCEPT §4): 36 → ≤ 16 handles, 8 → 4 screens |
| „Power-/Fokus-Modus für diesen einen Tag; Woche und Wochen nur Übersicht“ | day room and overview, the round in the room (§1, §2) |
| „Routinen im Plan … übersichtlich“ | one folding group per day, habits tickable (§3) |
| „mehr Verbindung … in beide Richtungen“ | ten gaps ([CONCEPT-LINKS](CONCEPT-LINKS.md)); six left on purpose, with reasons |
| „Motivieren, Erledigen, Übersicht“ | „Anfangen · 5 Min“, „Geschafft“, „Tag abschließen“ (§5); the picture: living scenes |
| „Übersicht zeigt 41 offen, + 25 weitere, 3 Dinge reichen“ | the „Heute“ card reads the plan (L7) |
