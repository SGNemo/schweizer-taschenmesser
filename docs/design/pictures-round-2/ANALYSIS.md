# Pictures round 2 – analysis of the built state

Measured on `develop` of 2026-11-29 with the seed and three invented data states (empty, little, much), 1920 × 1080, "Bilder: Verspielt", home view "Ausführlich", fixed clock Tuesday 2026-09-29 12:00. Screenshots: `web/.screens/pictures-round-2/ist/` (not in the repo; the sheet in the PR text shows them). Numbers: `ist/measures.json`.

## 1. What the maintainer saw

The overview at 1920 with ToDos on: two cards of the ToDos module, each 781 px wide, each with a 344 × 275 px picture in its top right corner. Figures of the state "much" (8 ticked today, 14 open).

| | "Heute" (`todos:next`) | "Offene ToDos" (`todos:open`) |
| --- | --- | --- |
| Question it answers | what do I do now and today | what is open at all |
| Shows | time to the next appointment · "Jetzt dran" with its buttons · the day plan (rows to tick, free places) · "Erledigt heute: 8" · in the evening the wrap-up, the week | "14 offen · 2 warten · 8 heute erledigt" · the first five open ToDos with their dates |
| Picture | the **calendar's** birds on the wire, lent while the card has no picture of its own | the lake, a boat per thing ticked today |
| Card / picture / text column | 781 × 412 · 344 × 275 (29 % of the card) · 340 px | 781 × 393 · 344 × 275 (31 %) · 381 px |

**Where they double.** "Geschenk für Lio besorgen" is "Jetzt dran" in one card and row three in the other; a planned thing ("Balkon fegen") can be a row in both; the number ticked today stands in both ("Erledigt heute: 8", "8 heute erledigt"); both link to the same page; both carry a picture of the same size at the same place, so the eye reads two ToDo modules. The two questions are different, but nothing on the cards says so at a glance – guiding sentence 2 is not met.

**Why the corner reads as waste.** The picture is fixed at 44 % of the card and at most 0.8 high to 1 wide. The list keeps 56 % (381 px: a date and a title share it), and whatever the card is taller than the picture stays plain under it: 37 px here, 27 px on "Heute", **32 px beside a 522 px list on the calendar card** (measured with the ToDos module off – with it on, the calendar's card is folded into "Heute" and not on the page) (picture 19 % of the card, the list squeezed for its whole length). The picture neither stands where the card has air (it takes the list's width) nor carries content (it stands apart from the number it shows) – guiding sentence 1.

## 2. Every built picture, three questions

Does it read the state recognisably · does it waste space · does it disturb the text. The numbers are those of the sheet.

| # | Picture | Reads the state | Wastes space | Disturbs text | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | Panorama "Mein Tag" | yes, as a whole; single things are small (a boat is 12 px) | no – it is the head | no; the tool chips stand on the summits (the neighbour's topic) | stays |
| 2 | Day tone behind the cards | the hour and the weather | no | no | stays |
| 3 | Weather card | – (the weather's own scene) | – | – | stays, not part of this round |
| 4 | ToDos: the lake on "Offene ToDos" | yes: boats are countable up to seven | **yes** (§1) | takes 44 % of the row width | **change** – upright, one card |
| 5 | "Heute": the calendar's birds | **no** – not this card's state (the calendar's own card is folded into "Heute" while ToDos is on, so the birds stand here and in the panorama) | yes | as 4 | **remove** |
| 6 | Habits: the garden (card, page) | yes, the clearest of all (bloom, bud, growth) | little: the rings need 259 px, the right half is free anyway; 110 px plain under the content | no | stays |
| 7 | Clock: a sky per place | yes (day, night, where the body stands) | no – the picture is the tile | no (the body is left out where it would touch the text) | stays – the model for "carries content" |
| 8 | Packing lists: the camp | yes, in four clear steps | no (a strip under two lines of content) | no | stays |
| 9 | Birthdays: lampions | **weak**: nothing but the fence unless a birthday is within 7 days; then always six lampions of about 12 × 17 px, however many birthdays | the strip shows a fence most of the month | no | **change** – one lampion per birthday of the next 30 days, larger |
| 10 | Calendar "Heute & Morgen": birds on the wire | yes (sitting, flown) | **yes**, the worst case of the corner (§1) | squeezes a 12-row list to 357 px | **change** – no scene on a wide card; the strip stays on one column. Reach: only where the ToDos module is off (otherwise this card is folded into the ToDo card) |
| 11 | Music: aurora | by day a plain sky with a sun (a 363 × 112 strip) | – | – | stays here; with `fix/pictures-followup` |
| 12–16 | Signs: ring, ticks, week bars, arrow band, shelf | one number each | none (32 px in the head) | no | stay |

Seen on the way, not designed here (for `fix/pictures-followup`): on a one-column card stretched by its grid row the strip does not sit at the card's foot – 136 px of plain card lie under the lampion strip in the state "little" (`1920-card-people-next-little.png`), 86 px in "much".

## 3. The two module pages

| Page | Today | Room for a picture |
| --- | --- | --- |
| ToDos (`/todos`) | head with the figure "5 heute", tabs, the row "Als Nächstes", filter chips, the grouped list (1086 px), the detail panel in the right column (476 px) | the right column above the detail panel – exactly where the habits page has its garden (476 × 250) |
| Personen (`/people`) | head with the next birthday ("Mara Feldkamp · Heute · wird 36"), tabs, search, the list, the detail panel in the right column | the same place |
| Gewohnheiten (reference) | the garden 476 × 250 above the detail panel; a 120 px strip on the phone | – |

Neither page has a picture; the earlier round left the ToDos page out on purpose ("a long list is work, not a view"). The maintainer misses it, and the habits page shows the place works: the picture stands in the column that is otherwise empty until a row is opened, and it takes nothing from the list.

## 4. What follows

1. **A second form for scene cards of two columns or more: upright.** A band at the card's side over its whole height instead of a corner of fixed shape. It gives the list back its width (direction A: 381 → 540 px) and grows with the card. Not every spot is better upright: the garden needs width for its bed and stays as it is; the wire is three quarters sky when upright and three quarters mist as a strip under a wide list, so the calendar card shows its picture on one column only; the lake takes the new form. Two directions for the band: [CONCEPT §1](CONCEPT.md).
2. **One ToDo card.** "Jetzt dran", today's plan and what comes after it are one list in three steps; the second card goes. [CONCEPT §2](CONCEPT.md).
3. **The lent birds go**; the one card has the ToDos' own picture. The planner's way (living scenes, package 3, not built) needs another place – a consequence for that package, named in [README](README.md).
4. **Pages:** the picture panel of the habits page becomes the rule for both pages, with a caption line that says in words what the picture shows. [CONCEPT §3, §4](CONCEPT.md).
5. **Lampions read more:** how many birthdays lie ahead and how near the next one is. [CONCEPT §4](CONCEPT.md).
