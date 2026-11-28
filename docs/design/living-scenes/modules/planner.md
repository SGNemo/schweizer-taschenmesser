# Living scenes – Planer: the day as a way (step 2)

Asked for by the maintainer on 2026-11-28 ("der Planer verdient auch so eine grafische Spielerei für mehr Motivation"): the way is a pilot like the garden and the lake. Gallery: `mockups/p3-planner.html`. What motivates is what was done: flags behind the walker, a fire at the day's end – never a count of what is left.

Drawing: `mockups/world.js` `way` (spot `way`: the meadow west of the lake). Planner hub 2 is built ([planner-hub-2](../../planner-hub-2/README.md)); the sources below are its board (`modules/planner/board.ts`).

## Variables (`modules/planner/picture.ts` `wayVars(day, doneToday, now)`)

The planner's rows have minutes and an order, not clock times – so the way is **the day's work laid end to end**, not a clock.

| Datum | Source | In the picture |
| --- | --- | --- |
| today's rows, in the board's order | `BoardDay.rows` of the day with `isToday` (at most 8 posts; the text names the rest) | a post per row; its place on the way = the minutes before it / the day's `usable` minutes (capped at the way's end) |
| things of today's plan already done | the count of today's plan items whose source entry is done (`entry.done`; done rows leave `rows`) | that many flagged posts at the start of the way, before the open ones (colour by position) |
| now, inside the day's window | `BoardDay.window { from, to }` and `now()` | the walker at `(now − from) / (to − from)`; no window, before `from` or after `to`: no walker |
| golden hour, dusk, night | shared sky | the walker carries a lantern |
| everything planned for today is done (at least one thing, no open row left) | derived | the fireplace at the way's end burns (smoke by day, a glow from golden hour on); otherwise the fireplace lies ready – it is there in every state |
| a day off (`off`) or nothing planned | – | the plain way through the meadow |

`WayVars = { stations: { at: number; done: boolean }[]; now: number | null; allDone: boolean }`. If the done count cannot be derived without a new query at build time, flags and the fire are left out (posts, walker and the cold fireplace only) and the package says so – the picture stays true either way.

## Card and page

- Overview card "Heute" (`todos:next`, size l) is the planner's doorway: the picture in the card's picture place ([CONCEPT-HOME §4](../CONCEPT-HOME.md)), cropped close ("näher ran", 2026-11-28) – posts, flags and walker are the picture, the forest only its rim. Its texts ("in 3 Std · 13:00 Friseur", the next thing, "Anfangen") stay as they are. Fallback sign: none new (the card keeps its mark).
- "Wochenlast" gets its sign independently and earlier ([signs](signs.md)).
- Planner page: a strip of 120 px above the day's column of today, only on the tab that shows today; nothing on the week views.

## Deliberately not shown

Things without a day ("Noch ohne Tag"), how much is too much ("mehr als planbar" stays text), late things: a post that was passed without a flag is a post – no fallen flag, no red, no gap marker. Things beyond eight: the text names them. No titles on posts.

## Motion

Ticking a thing of today's plan raises its flag on the post (under 0.7 s); the last one lets the fire catch ([CONCEPT-KIT §6](../CONCEPT-KIT.md)). The walker moves with the minute tick, without animation.

## Sizes

Post 19 units, walker 17 (the spot's `k` 1.7).
