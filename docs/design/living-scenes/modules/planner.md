# Living scenes – Planer: the day as a way without a goal (step 2)

Asked for by the maintainer on 2026-11-28 ("der Planer verdient auch so eine grafische Spielerei für mehr Motivation") and corrected by him on 2026-11-29: a post for every planned thing and a fire only for "all done" **showed a target he often misses** ("können mal mehr Tasks sein und erreich ich oft nicht"). So the picture knows nothing of what is planned. Drawing: `mockups/world.js` `way` (spot `way`: the meadow west of the lake). Gallery: `mockups/p3-planner.html` (still the first version) and the planner's own mockups in [planner-day-look](../../planner-day-look/README.md).

## Variables (`modules/planner/picture.ts` `wayVars(done, window, now, closed)`)

| Datum | Source | In the picture |
| --- | --- | --- |
| where the day stands | `now()` between `BoardDay.window.from` and `.to` of today; without a window between 06:00 and 22:00 | the walker on the way, from its left end (the day begins) toward its right end; before the day begins: no walker |
| things done today | `planToday.done` (the planner day room's package 5 – the list of its group "Geschafft") | one flag per thing, standing where the walker was when it was done (the finishing time on the same scale; without a time: spread evenly over the stretch behind him). At most twelve are drawn; the text names the number |
| evening | the window's end has passed, or the shared sky is at golden hour or later | the walker sits by the fireplace at the way's end with his lantern, and **the fire burns – every evening, with nothing done too**. It is a little larger the more flags stand (a continuous size, no step, nothing named) |
| the day was closed ("Tag abschließen") | the room's closed state | the same picture as the evening, at whatever hour |
| golden hour, dusk, night before the evening state | shared sky | the walker carries his lantern |

`WayVars = { flags: number[]; now: number | null; evening: boolean; closed: boolean }`.

**What the picture does not know:** how many things are planned, which are open, what is late. There is no post for a thing to do, no end mark to reach, no state "everything done". A day with one flag and a day with nine both end at the fire.

## Card and page

- Overview card "Heute" (`todos:next`, size l) is the planner's doorway: the picture in the card's picture place ([CONCEPT-HOME §4](../CONCEPT-HOME.md)), cropped close ("näher ran", 2026-11-28) – posts, flags and walker are the picture, the forest only its rim. Its texts ("in 3 Std · 13:00 Friseur", the next thing, "Anfangen") stay as they are. Fallback sign: none new (the card keeps its mark).
- "Wochenlast" gets its sign independently and earlier ([signs](signs.md)).
- Planner page: the strip stands in **the day room of today** (`/planner?day=<today>`), in its head, above the one hint – its look and size are set in the day room's design ([planner-day-look](../../planner-day-look/README.md)); no picture in the overview modes "Woche" and "4 Wochen", none in the room of a later day (nothing is done there yet).

## Motion

Ticking a thing plants its flag (it rises once, under 0.7 s – [CONCEPT-KIT §6](../CONCEPT-KIT.md)). The walker moves with the minute tick, without animation; sitting down at the fire is not animated either (time, not an act).

## Deliberately not shown

Anything planned or open – so nothing can be missed · a count · titles · an "all done" state · streaks across days (every morning the way is empty and the walker starts again; yesterday's flags are gone with the date, as the blooms close in the garden).

## Sizes

Flag pole 19 units, walker 17 (the spot's `k` 1.7).
