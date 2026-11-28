# Handoff 6 and 7 – signs

Page: [modules/signs](../modules/signs.md). Drawings: `mockups/signs.js` (`planner`, `timetrack`, `pantry`, `routines`; `todos` and `habits` are the fallback signs of packages 5 and 3; `budgets` and `lists` in that file are not built).

**Package 6 (group A, feeds existing blocks):** Wochenlast (`WeekBars fill`), Downloads (`ArrowBand value`).

**Package 7 (group B, new drawings):** Zeiterfassung (dial), Vorräte (shelf), Routinen (house).

For each: a pure function datum → value beside the module's logic (the table row is the test), `picture: { step: 1, sign: '<id>' }`, the value through `useCardPicture({ sign })`; the kit's stub file `ui/scene/signs/<id>.tsx` is filled – no registry or token file is touched. One hue; ≥ 3:1 on every tone (lowest: Vorräte's fern, [A11Y §3](../A11Y.md)); ≤ 24 elements; the old mark under "Bilder: Aus"; nothing red; an empty board or window is an outline, never a gap marker.
