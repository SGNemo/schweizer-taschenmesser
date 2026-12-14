# Handoff 3 – Planer: the way

Module page: [modules/planner](../modules/planner.md). Drawing: `mockups/world.js` `way`.

- The kit's stub `ui/scene/spots/way.ts` is filled (span `[846, 1010]`, the way, cairns in four heights, walker, lantern, the fireplace and its fire).
- `modules/planner/picture.ts` `wayVars()` from `planToday.done`, today's `BoardDay.window`, `now()` and the room's closed state – **never from `rows`**: the picture knows nothing of what is planned ([modules/planner](../modules/planner.md)).
- Card `todos:next` "Heute" is ToDos' widget: its manifest gets `picture: { step: 2, spot: 'way', vars }` **without a sign** (the card keeps its mark as fallback – the one allowed case, name it in `check:modules`), and the variables reach it through the planner's existing plan contribution (the card already reads the plan for "in 3 Std · 13:00 Friseur"), never through an import of the planner.
- Planner page: the strip in the head of the day room of today (place and size: `docs/design/planner-day-look/`); not in the overview modes, not on later days.
- Starts after the planner day room's package 5: `wayVars()` takes the done count from `planToday.done`, never from a count of its own.
- Celebration: a new cairn is built where the walker stands (its stones settle once). Its height is the thing's minutes in four steps (≤ 15 · ≤ 30 · ≤ 60 · more; measured minutes before the estimate). The fire is the evening's (window over, or golden hour and later) or the closed day's – every evening, with nothing done too; never tied to "all done". The walker moves with the minute tick, without animation.
- Edge cases: nothing done (the walker alone; in the evening the small fire); more than twelve done (twelve cairns); no window (06:00–22:00); now before the window (no walker); a window that crosses midnight (the position is taken on the span, not on the clock); a day off (as no window); a thing done before the window began (its cairn at the way's start); a thing without minutes (one stone).
