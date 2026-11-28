# Hand-off 1b – the round runs in the room

Concept: [CONCEPT §1](../CONCEPT.md) „The focus page goes into the room“. Words: COPY R9; the round's words as built. Branch `feat/plan-room-round`. After 1a. No data change.

- New `planner/components/RoundStage.tsx`: the content of `routes/FocusPage.tsx` (clock, Erledigt, Pause / Weiter, +5, Runde beenden; `StepStage` for a thing with steps) as a component that renders **in place of the next step's row actions**. `focus.ts` (`beginPlanFocus`, `planFocusMinutes`) is unchanged; „Erledigt“ still calls `markDone(entry, titles, ran)` and records the measured minutes.
- „Anfangen · 5 Min“ on the next step: `beginPlanFocus` with the minimum round (5), whatever the row's minutes. A row with more minutes also keeps „Fokus starten“ in its ⋯ (the full round). A thing with steps: „Los“ (as built) opens `StepStage` in place.
- A round on a row that is not the next step: that row becomes the next step for the round's duration only as a view (no reorder is written); ending the round restores the order.
- `/planner/focus/:item[?step=1]` stays registered and redirects to `?day=<today>&item=<key>&run=1[&step=1]` – the route's `:item` is a unit id `<key>#<k>` (`planner/focus.ts:12`): `item` gets the key without `#k`, the part goes along as `&part=<k>`; `run` is read once, starts or shows the round, and is removed; it is ignored for a row with `noRound` (test: an old `/planner/focus/<habit key>` link starts nothing). Every caller keeps working (notification, start-point button, `components/steps.ts`), then is pointed at the new URL.
- Another round already running: the replace-or-keep choice as built (`FocusPage.tsx:97-116`), shown in place.
- Leaving the room or the app: the round keeps running (`core/focus`); returning shows it on its row. The global round indicator links to the room, not to the old route.
- Esc collapses the round view to its row and keeps the round running ([A11Y](../A11Y.md)).
- A later day: no start.
- Members of the routines group that are habits never get a round (package 2b); the component takes a `noRound` flag from the row.

Tests: the redirect with and without `step` · „Erledigt“ in place ticks through the source and moves the next step · measured minutes recorded as before · round survives leaving and returning · no planner write when a round starts or is collapsed (write spy) · the focus e2e cases walk the new path.
