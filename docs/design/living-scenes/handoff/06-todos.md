# Handoff 6 – ToDos: the lake

Module page: [modules/todos](../modules/todos.md). Drawing: `mockups/world.js` `lake`. Gallery: `mockups/p3-todos.html`. Words: [COPY §2](../COPY.md).

- The kit's stub `ui/scene/spots/lake.ts` is filled (span `[1036, 1300]`, seven boat places, seven star places, lanterns and mirrors, the star figure); tokens exist since package 1.
- `modules/todos/picture.ts` `lakeVars()` from `doneToday` (`modules/todos/next.ts`), capped at 7.
- Widget `todos:open`: `picture: { step: 2, spot: 'lake', sign: 'ticks', vars: () => import('./picture') }`; summary's third part; the stub `ui/scene/signs/ticks.tsx` is filled (today card with 0–3 ticks).
- Stars only when the shared sky is dark, cover < 3, nothing falling, no fog: bright, low over the lake, joined, and mirrored on the water (visible in the strip); lanterns at golden hour, dusk and night.
- Celebration: the new boat sails in from the lake's left edge; at night its star lights with it.
- Edge cases: un-ticking (the boat leaves without animation – an undo is the user's act, not a loss); sub-tasks do not count (`doneToday` counts top-level ToDos); midnight; `todos:next` gets no picture.
