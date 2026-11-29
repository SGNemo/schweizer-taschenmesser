# Pictures round 2 – the drafts (phase 2, shown at the stop)

Mockups: `mockups/` (drawing: `upright.js`; pages `p2-*.html`). Analysis: [ANALYSIS](ANALYSIS.md). The ten sentences and the rules of the living scenes hold ([MODULE-IDENTITY](../MODULE-IDENTITY.md), [RULES-DRAFT](../living-scenes/RULES-DRAFT.md)); where this round changes a rule it says so in §6.

## 1. The upright form – two directions for the ToDos card

**The drawing is the same for both.** A picture box at least 1.6 times as high as wide shows the landscape's whole height – sky, summit, forest, far shore, the lake at its foot – anchored at the jetty (`viewUp` in `mockups/upright.js`); a box taller than the landscape shows more sky above it, a lower box (a short card, the empty state) takes the built wide form. The variables are those of [modules/todos](../living-scenes/modules/todos.md), unchanged: `LakeVars = { done: 0…7 }`.

| Datum | Wide form (built) | Upright form (new) |
| --- | --- | --- |
| things ticked today, 1…7 | boats spread along the lake | the same boats at seven places in a zigzag from the near shore outward, all inside 104 units from the jetty: the first is the nearest and largest |
| the same number, golden hour to night | a lantern per boat | the same |
| the same number, a night that shows stars | a figure low over the lake, mirrored | the figure **climbs** over the far shore in front of the massif, star by star, and lies mirrored on the water – at night the picture's height is the datum |
| 0 | the still lake, the rowing boat at the jetty | the same, with the summit over it |

By day the state sits in the lower sixth of the picture and the rest is the view; by night the figure uses the height. That is the honest limit of an upright lake, and it decides between the directions.

Cost as drawn in the mockup (no culling, one path per shape): 167 elements for the still lake, 195 by day with seven boats, 259 in a clear night with seven. The ceiling is 220; the built lake met it by culling to the crop and joining paths, and the upright crop is narrower than the wide one – the package proves it with the kit's own test.

| | **A – Seitenstreifen** | **B – Tagesbild mit Zahl** |
| --- | --- | --- |
| What | a pure picture band at the card's right edge, top to bottom | the same place, wider; the day's number stands on its sky |
| Size on a card of ≥ 2 columns | from 8 px under the card's top to 8 px over its foot, 8 px from the right edge; width = band height / 3.2, at least 136 and at most 184 px | the same insets; 248 px wide |
| Text on it | none | "8" (32 px, 700) and "heute erledigt" (12 px, 600) at the top left in the sky's ink, on plain sky; nothing at 0 |
| Where the number stands otherwise | in the card's text ("HEUTE · 8 erledigt") | only on the picture (real text, read by a screen reader in the card's order) |
| Width left for the rows (780 px card, measured) | 540 px (today 381) | 476 px |
| Share of the card (780 × 611) | 23 % (today 31 %, in a corner) | 31 % |
| Loudness | quiet: the list leads, the picture accompanies | the picture is the card's second voice; a number of things done becomes the largest figure on the card |
| Guiding sentence 1 | "stands where the card has air": it takes the edge, not the list | "carries content itself" |
| Risk | by day it is mostly a view | the rule "text on a scene" opens (§6); under a rain sky the text fails contrast as drawn (caption 2.8 : 1, number 4.2 : 1 – every other sky passes with 5.4 : 1 or more), so B needs its own ink rule; a large count of done things is close to a score – absent at 0 and never compared with anything, but prominent |
| One column, phone | both: the built strip at the card's foot (112 px), the number in the text line | |

**Recommendation: A.** It answers the complaint directly – no corner, no squeezed list, the whole height used – and it stays inside every existing rule. B is the prettier picture, but it makes "how much did I get done" the loudest thing on the day's card; that is the one number this app has so far kept small on purpose ([FOCUS-GUIDELINES](../FOCUS-GUIDELINES.md): no score to push).

## 2. One ToDo card

**Yes: one card.** Title "ToDos", key `todos:next` (the card that is on by default); `todos:open` leaves the catalogue. It answers one question in three steps – what now, what today, what after that:

| Block | Content | From |
| --- | --- | --- |
| (line) | "in 3 Std 30 Min · 15:30 Zahnarzt Dr. Beispiel", today's appointments when the agenda block is not on the page | "Heute", unchanged |
| JETZT DRAN | the one next thing, "Anfangen · 25 Min", "Später", ⋯ | "Heute", unchanged |
| HEUTE | the day plan: rows to tick, free places, "· 8 erledigt" after the label | "Heute"; the count once instead of twice |
| DANACH | "· 14 offen · 2 warten", the next open ToDos **that are not already above** (3 on a two-column card, 5 on a larger one), "+ 9 weitere" | "Offene ToDos", without the doubles |
| (evening, week) | the wrap-up and the week line, as today | "Heute" |

- No ToDo stands twice in the card. With "Jetzt dran" and "Tagesplan" switched off in Fokus & Aufmerksamkeit the card is the plain list – exactly the old "Offene ToDos".
- One column and phone: the line, JETZT DRAN and one line "14 offen · 2 warten · 8 heute erledigt"; the strip at the foot.
- The picture is the ToDos' own (the lake). The calendar's birds are no longer lent to it.
- A saved overview that holds `todos:open` keeps its place for the one card when `todos:next` is not on the page, and drops it otherwise.

**If two cards stay** (the maintainer's "oder schauen, was man da ändern kann"): "Heute" keeps the day and gets no picture; "Offene ToDos" drops every ToDo that "Heute" shows and the count of the day, keeps the lake, and is renamed "Alle offenen" – then they differ at a glance: one has buttons and no picture, the other a list and the lake. Not recommended: two cards of one module for one page of the app is what read as "two modules".

## 3. The ToDos page

The picture panel of the habits page, at the same place: the top of the right column, 476 × 250 px, above the detail panel; it stays when a ToDo is opened. Under it one caption line – the words for what the picture shows – with the way to the tab "Erledigt":

| State | Picture (wide form) | Caption |
| --- | --- | --- |
| 0 | the still lake | "Heute noch nichts abgehakt." |
| 1…7 | as many boats | "3 heute erledigt" · link "Erledigt ansehen" |
| > 7 | seven boats | "12 heute erledigt" · the link |

Phone and content under 1100 px: a strip of 120 px after the row "Als Nächstes" (the page's one action stays first), the caption under it. Guiding sentence 3: card and page show the same picture – the same spot, variables and drawing; the page shows it wide because its free column is wide, the card upright because its free edge is tall.

## 4. The people page, and lampions that read more

The same panel at the same place (476 × 250, the cabin behind its fence), the same strip on the phone (under the tabs, above the search).

**What changes in the picture** (`PartyVars`, round 2):

| Datum | Today | Round 2 |
| --- | --- | --- |
| `soon` – birthdays within the next 30 days, at most 6 | – (always six lampions) | **one lampion per birthday**, hung from the left; 0: the plain cabin |
| `days` to the nearest > 7 | no line at all | the lampions hang alone |
| 1…7 | six lampions, unlit | **five pennants join them on the line** (the sign by day) and **the first lampion glows** (the sign by night) |
| 0 | all glow | pennants, and every lampion glows |
| size | 6.4 × 9.2 units | 8.6 × 12.4 units (× 1.35); the strip reaches higher (`minHeight` 76, was 60), so the line does not hang at its top edge |

So the picture changes about once a week instead of twice a year per person, and it says two things: how many are coming and whether one is near. Caption on the page: "3 Geburtstage in den nächsten 30 Tagen", summary on the card: "3 Geburtstage in 30 Tagen" (0: "In den nächsten 30 Tagen hat niemand Geburtstag."). **Privacy:** a count and a nearness, both of which the list beside the picture spells out with names and dates; no lampion stands for a person (their order is the order of dates, their colours the fixed six), nothing shows age, name or who is next.

## 5. The sheet

`mockups/p2-sheet.html`: every built picture, numbered, with the verdict of [ANALYSIS §2](ANALYSIS.md). **Change: 4** (lake → upright, one card), **9** (lampions), **10** (calendar card: no scene on a card of two columns or more – the list gets the whole width; one column and the phone keep the strip, the panorama keeps the birds. Both other places were tried in `p2-more.html` and neither holds: upright the wire is three quarters sky, as a strip at the foot three quarters mist). **Remove: 5** (the lent birds). **Stay:** 1, 2, 3, 6, 7, 8, 11 (the neighbour's), 12–16.

## 6. What this round changes in the rules

| Rule today | Change | Needs |
| --- | --- | --- |
| a scene on a card of ≥ 2 columns: the right 44 %, at most 0.8 high | a picture names its place on such a card: `corner` (as built: the garden), `upright` (the lake) or `none` (the wire: strip on one column only) | the maintainer's yes to questions 1 and 3 |
| scenes carry no text | only with direction B: one figure on plain sky, by the sky tile's rule (no star, body, cloud edge or summit under it) | only if B is chosen |
| "No picture on the list page" (todos) | the panel of the habits page on both pages | asked for by the maintainer |
| `todos:next` shows a folded widget's picture | gone | question 2 |
| the planner's way on `todos:next` (package 3, not built) | another place – that package's prompt must be rewritten before it starts | a note in CHATS |
