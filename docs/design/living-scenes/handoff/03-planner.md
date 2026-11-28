# Handoff 3 – Planer: the way

Module page: [modules/planner](../modules/planner.md). Drawing: `mockups/world.js` `way`.

- The kit's stub `ui/scene/spots/way.ts` is filled (span `[846, 1010]`, the way, posts, flags, walker, lantern, the fireplace and its fire).
- `modules/planner/picture.ts` `wayVars()` from `BoardDay` (`rows`, `usable`, `window`, `isToday`, `off`).
- Card `todos:next` "Heute" is ToDos' widget: its manifest gets `picture: { step: 2, spot: 'way', vars }` **without a sign** (the card keeps its mark as fallback – the one allowed case, name it in `check:modules`), and the variables reach it through the planner's existing plan contribution (the card already reads the plan for "in 3 Std · 13:00 Friseur"), never through an import of the planner.
- Planner page: a strip (120 px) above today's column on the tab that shows today.
- Celebration: the flag rises on the post of the thing just done; the fire catches with the last one. The walker moves with the minute tick, without animation.
- Edge cases: no rows; more than eight; planned beyond `usable` (posts stop at the way's end); now outside the window (no walker); a window that crosses midnight (`at` on the span, not on the clock); a day off.
