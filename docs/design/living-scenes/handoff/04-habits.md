# Handoff 4 – Gewohnheiten: the garden

Module page: [modules/habits](../modules/habits.md). Drawing: `mockups/world.js` `garden`, `plant` (port shape by shape; keep every `lit` factor). Gallery: `mockups/p2-habits.html`.

- The kit's stub `ui/scene/spots/garden.ts` is filled (span `[1470, 1596]`, bed, stones, plants in four growth steps × three bloom states, lantern, butterflies, empty state); tokens exist since package 1.
- `modules/habits/picture.ts` `gardenVars()`; the count of entries with `count ≥ 1` as one indexed query per goal, memoised per day; the highest growth step per goal kept in `tm-garden-growth`.
- `HabitsWidget`: `picture: { step: 2, spot: 'garden' }`, `sign: 'ring'`, `vars: () => import('./picture')`, `<CardPicture />` in the widget body; the stub `ui/scene/signs/ring.tsx` is filled (arc done / scheduled).
- Page tab "Heute": panel / strip per [00-common](00-common.md); hidden while the detail column is open.
- Celebration: the bloom that turned `open` scales up from its bud; the lantern lights with the last one.
- Panorama: nothing to do but the test (the garden appears from the same vars).
- States to test and to show in the PR: leer, wenig, normal, viel (10, two rows), besonders, Pausentag, free day × day, dusk, night, rain.
- Edge cases: a raised target, an un-ticked or deleted day (the plant keeps its step); 13+ goals (12 plants, summary names all); a count goal over its target (`open` bloom, never bigger); archived goal returns (its growth is its history); midnight (the day changes: blooms close with the date, no animation).
