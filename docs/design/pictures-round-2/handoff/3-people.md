# Handoff 3 – lampions that read more, and the picture on the people page

[0-common](0-common.md) first. Concept: [CONCEPT §4](../CONCEPT.md). Mockups: `mockups/p2-pages.html?page=people` (the page, the row `#states`), `mockups/p2-more.html` (`#peopleCards`: the card, day and night); drawing: `mockups/upright.js` `partyUp`. Words: [COPY §3](../COPY.md). Needs nothing from package 1 – it may run beside it; the only kit file it edits is its own spot, `ui/scene/spots/party.ts`.

## 1. The variables (`modules/people/picture.ts` `partyVars(people, day)`)

`PartyVars = { soon: number; days: number | null }` (was `{ days }`).

| Datum | Source | In the picture |
| --- | --- | --- |
| `soon` – birthdays within the next 30 days, today included, capped at 6 | people with a birthday whose `daysUntil(birthday, day)` is 0…30 | **one lampion per birthday**, hung from the left at the built six places (`t = (i + 0.5) / 6`); 0: nothing – the plain cabin |
| `days` to the nearest > 7 (or `soon` 0) | `daysUntil` of the nearest, as built | the lampions hang alone |
| `days` 1…7 | | **five pennants** join them on the line, and **the first lampion glows** |
| `days` 0 | | pennants, and **every lampion glows** |

- The lampion is 1.35 × the built one: `M x−4.3,y+1.6 q0,−6.2 4.3,−6.2 q4.3,0 4.3,6.2 q0,6.2 −4.3,6.2 q−4.3,0 −4.3,−6.2 Z`; its glow circle r 12 at `y + 1.6` (one gradient for all, as built); lit colour `mix(colour, lamp, 0.35)`, unlit `lit(colour, 0.4)` – as built.
- A pennant: `M px−3,py h6 l−3,7.5 Z` at `u = j / 6` for `j = 1…5`, `px = 1457 + 110 u`, `py = 257 + 32 u (1 − u)`, colour `bloom-((j + 2) mod 6) + 1` through `lit(…, 0.4)`; `data-part="pennant"`.
- Poles and line as built. `party.minHeight` 76 (was 60), so the line does not hang at a strip's top edge.
- Nothing is ever new (`data-new`): lampions and pennants come with the date, without animation.
- The vars carry two numbers. Which person, the age and the date never reach the picture; the order of lampions is by place, their colours are the fixed six – no lampion stands for a person.
- The panorama draws the same spot from the same vars (no code of its own): assert the new parts there too.

## 2. The card "Nächste Geburtstage" (`NextBirthdaysWidget`)

| Line | Today | New |
| --- | --- | --- |
| summary | `people.widgetSummary(open gifts)` | `people.widgetSoon(n)` – `n` the true number of birthdays in 30 days (also above six); no summary at 0 |
| rows | the next birthdays | unchanged |
| last line | `widgets.more` | `widgets.more` and, when gifts are open, " · " + `people.widgetSummary(n)`; with nothing more to list, the gifts part alone |

The picture place is unchanged (the strip; the card is one column by default). On a card of two columns or more the picture stays in the built corner (`wide` not set).

## 3. The page `/people`

The party picture in the built wide form, placed as the ToDos page places the lake ([handoff 2](2-todos-page.md) – the same three places and sizes; `<CardPicture widgetKey="people:next" kind="scene" />`), in both tabs ("Geburtstage", "Offene Geschenke"):

| Page state | Where |
| --- | --- |
| split view, a person is open (the default) | at the top of the detail column, above `PersonPanel` |
| split view, the panel closed; content ≥ 1100 px | a panel 340 × 250 px beside the list |
| every other width (the list page; not the person's own page) | a strip of 120 px after `NextBirthdayHead` (after the page header when nobody has a birthday), before the search field or, on the tab "Offene Geschenke", before the gifts list |

Caption under it: `people.picture.soon(n)` (the true number), or `people.picture.none` when no birthday lies within 30 days; no link. With no person at all: the `EmptyState`, no picture and no caption.

## 4. States (all in the mockups)

Nobody within 30 days · 1, the nearest in 19 days · 3, the nearest in 5 days (pennants, the first glows) · 6 and more, one today (all glow; the text says 8) – each by day and by night, as a strip (364 × 112), as the panel (476 × 250) and in the panorama.

## 5. Tests

1. `partyVars` table: every row of §1; 29 February (as `daysUntil` handles it today); two birthdays on one day (two lampions); a birthday today and one in three days (`days` 0); 31 days ahead (not counted); seven within 30 days (`soon` 6, the texts 7).
2. The spot: `data-part` counts of `lampion`, `lampion-glow`, `pennant` per row, in the wide form and the strip; the glow of the first only for `days` 1…7.
3. Rule 3 and time: walking the date forward never removes a lampion before its birthday has passed; nothing appears for a person without a birthday.
4. Privacy: the vars' type has no string; the picture of two different sets of people with the same `soon` and `days` is byte-equal.
5. Card: the three lines in every combination (0 birthdays, 0 gifts, both, more than three people); "Aufgeräumt" → the card as today but with the new summary.
6. Page: the three places; the caption's two texts; both tabs; the off switches.
7. Ceilings for 0…6 lampions with and without pennants × `skyGrid()`; `check:stimulus` on `d1920--people`, `p412--people`.

## 6. Edge cases

A person without a birthday (never counted) · people exist but none has a birthday (caption `none`, the plain cabin) · the module's "Bild zeigen" off (no picture on card and page, no lampions in the panorama; the texts stay) · midnight on a birthday (the glow comes with the date at the minute tick, without animation) · daylight: nearness is told by the pennants, not by the glow alone.

## Not here

Text on this picture · the person's own page and the gift editor · reminders or notifications · the calendar's birthday entries.
