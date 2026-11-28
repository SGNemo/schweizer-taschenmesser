# Living scenes – Planer: the day as a way (step 2)

Asked for by the maintainer on 2026-11-28 ("der Planer verdient auch so eine grafische Spielerei für mehr Motivation"): the way is a pilot like the garden and the lake. Gallery: `mockups/p3-planner.html`. What motivates is what was done: flags behind the walker, a fire at the day's end – never a count of what is left.

Drawing: `mockups/world.js` `way` (spot `way`: the meadow west of the lake). Planner hub 2 is built ([planner-hub-2](../../planner-hub-2/README.md)); the sources below are its board (`modules/planner/board.ts`).

## Variables (`modules/planner/picture.ts` `wayVars(day, doneToday, now)`)

The planner's rows have minutes and an order, not clock times – so the way is **the day's work laid end to end**, not a clock.

| Datum | Source | In the picture |
| --- | --- | --- |
| today's rows, in the board's order | `BoardDay.rows` of the day with `isToday` (at most 8 posts; the text names the rest) | a post per row; its place on the way = the minutes before it / the day's `usable` minutes (capped at the way's end) |
| things of today's plan already done | `planToday.done` (the planner day room's package 5: what was finished today, read from the sources – the same list as its group "Geschafft") | that many flagged posts at the start of the way, before the open ones (colour by position) |
| now, inside the day's window | `BoardDay.window { from, to }` and `now()` | the walker at `(now − from) / (to − from)`; no window, before `from` or after `to`: no walker |
| golden hour, dusk, night | shared sky | the walker carries a lantern |
| everything planned for today is done (at least one thing, no open row left) | derived | the fireplace at the way's end burns (smoke by day, a glow from golden hour on); otherwise the fireplace lies ready – it is there in every state |
| a day off (`off`) or nothing planned | – | the plain way through the meadow |

`WayVars = { stations: { at: number; done: boolean }[]; now: number | null; allDone: boolean }`. The package starts after the day room's package 5, so `planToday.done` exists; it builds no count of its own.

## Card and page

- Overview card "Heute" (`todos:next`, size l) is the planner's doorway: the picture in the card's picture place ([CONCEPT-HOME §4](../CONCEPT-HOME.md)), cropped close ("näher ran", 2026-11-28) – posts, flags and walker are the picture, the forest only its rim. Its texts ("in 3 Std · 13:00 Friseur", the next thing, "Anfangen") stay as they are. Fallback sign: none new (the card keeps its mark).
- "Wochenlast" gets its sign independently and earlier ([signs](signs.md)).
- Planner page: the strip stands in **the day room of today** (`/planner?day=<today>`), in its head, above the one hint – its look and size are set in the day room's design ([planner-day-look](../../planner-day-look/README.md)); no picture in the overview modes "Woche" and "4 Wochen", none in the room of a later day (nothing is done there yet).

## Deliberately not shown

Things without a day ("Noch ohne Tag"), how much is too much ("mehr als planbar" stays text), late things: a post that was passed without a flag is a post – no fallen flag, no red, no gap marker. Things beyond eight: the text names them. No titles on posts.

## Motion

Ticking a thing of today's plan raises its flag on the post (under 0.7 s); the last one lets the fire catch ([CONCEPT-KIT §6](../CONCEPT-KIT.md)). The walker moves with the minute tick, without animation.

## Sizes

Post 19 units, walker 17 (the spot's `k` 1.7).
