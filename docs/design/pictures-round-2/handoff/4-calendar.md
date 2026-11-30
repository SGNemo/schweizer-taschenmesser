# Handoff 4 – the calendar card shows no scene on a wide card

[0-common](0-common.md) first. Concept: [CONCEPT §5](../CONCEPT.md) (number 10 of the sheet), [ANALYSIS §1, §2](../ANALYSIS.md). Mockup: `mockups/p2-more.html` (`#calNone`; the strip trial beside it is the rejected one). No new word. Needs package 1 merged (it builds the value `wide: 'none'` and the size-aware `pictureKinds`).

The other changes of the sheet are in other packages: number 4 (the lake) and number 5 (the lent birds) in package 1, number 9 (lampions) in package 3. This one is deliberately small.

## What is built

`modules/calendar/manifest.ts`, widget `calendar:today`: `picture: { step: 2, spot: 'wire', wide: 'none', vars: () => import('./picture') }`.

| Card | Today | New |
| --- | --- | --- |
| in the wide place ([0-common](0-common.md) "Measures": size m or l on a wide page, the card at least 600 px wide) | the birds in the corner: 344 × 275 px beside a list of up to twelve rows squeezed to 357 px, plain card under the picture | **no scene**: the list has the card's whole width; the head shows the card's grey mark; the card takes no place in the scene cap |
| everywhere else – size s, and **every size on the phone** (the card's default size is l, which is one column there) | the strip at the card's foot (112 px, reaching up to the wire) | unchanged: kind `scene`, counted in the cap as today |
| the panorama | birds on the wire | unchanged |

Reach: the card `calendar:today` is on the overview only where the ToDos module is off or its card is not there – otherwise it is folded into the ToDo card (`FOLDED_INTO_TODAY`), which carries its own lake since package 1.

Why not another place: upright the wire is three quarters sky, as a strip under the wide list three quarters mist (both were drawn; the strip is kept in the mockup as the rejected trial).

## Tests

1. `pictureKinds` (the cases go into `home/pictureKinds.test.ts` – the one file under `home/` this package may touch): `calendar:today` in the wide place → `none`, not counted (the next scene card gets the place); size s → `scene`; **size l at 412 → `scene`**.
2. The card at m: no `[data-card-picture]` slot, the list's width = the card's content width (e2e at 1920 with ToDos off: the row width against today's 357 px); the grey mark in the head.
3. The card at s and at 412: the strip as today (pixel-equal to before the package).
4. The panorama still shows the birds; "Bild zeigen" off for the calendar still removes them.
5. Text: the card's own lines are unchanged (the birds' state – how many are still to come, how many are over – stays in the card's rows and summary as built).

## Edge cases

A wide card dragged to one column (the strip appears) and back (it goes) · the cockpit (cap 2: the calendar's wide card takes no place) · a day without appointments (the empty wire on the strip, as built).

## Not here

A new drawing for the wire · the agenda block · the calendar page · the ToDo card.
