# Planner day look – layout and measures

What each surface of the planner day room looks like. Behaviour: [planner-day-room/CONCEPT](../planner-day-room/CONCEPT.md); structure, names, keys: its [A11Y](../planner-day-room/A11Y.md) – both stay as they are. Mockups: `mockups/` (`p-room.html`, `p-overview.html`, `p-pass.html`, `p-close.html`, `p-card.html`). Words: [COPY](COPY.md). Numbers: [TARGETS](TARGETS.md).

## 0. Rules of the look

1. **One filled button per view:** the start of the next step ("Anfangen · 5 Min" / "Los"); while a round runs it is "Fertig"; in the pass and the closing sheet it is the confirm.
2. **Tone steps, nothing else:** page `--bg`, white cards, the sunken grey of fixed times and hints. No border, no shadow (the budget holds both at 0; the closing sheet is a sheet and exempt as dialogs are).
3. **The next step is the page.** It is the only large thing: its title is 20 px, everything else 16 px or smaller.
4. **Folded means one line:** routines and "Geschafft" cost one row each until opened.
5. **One picture:** the way (the walker, a cairn at the wayside for every thing done – taller for longer tasks –, the fire in the evening) stands in the room of today and nowhere else on the planner page. It knows nothing of what is planned or open, so no day can fall short in it ([living-scenes](../living-scenes/modules/planner.md)).
6. Colour with meaning only: the accent for the one action, the planner's hue for the round's bar and the pass's step dot, the app's warning ink for "more than time", never red.

## 1. Day room

### Desktop (two visual columns, DOM order kept)

| Zone | What | Measures |
| --- | --- | --- |
| Room bar | `‹` (not on today) · the date as the mode's `h2` · chip "Heute" · `›` · at the right "Zur Woche" (ghost, week-grid icon) · the room's ⋯ | 56 px; date 20 / 600; icon buttons 44 px |
| Left column, 62 % | the one hint · "Als Nächstes" with the hero card · "Heute noch" list | gap to the right column 24 px |
| Right column, 38 % | the picture (today only) · "Feste Zeiten" · "Routinen" · "Geschafft" | picture: column width × 200 px, card radius |
| Field | last in DOM, spans both columns, sticks to the viewport's foot | as today's field, plus the note "legt auf Do, 1. Okt." |

DOM order is next step → later today → fixed times → routines → done → field; the left column takes the first two, the right column the next three, the field closes – so the visual order is the reading order.

### Phone (one column, DOM order)

Room bar (date 18 / 600, "Zur Woche" as an icon button with its name) · on today the picture as a strip of 96 px · the hint · hero card (the actions on a row of their own under title and meta) · "Heute noch" · "Feste Zeiten" · "Routinen" · "Geschafft" · the field (not sticky; the bottom bar's plus focuses it).

### Parts

| Part | Look |
| --- | --- |
| Hint | one line, 44 px, sunken; icon, text, one text action, ✕. Overload keeps the warning ink and its icon |
| Hero ("Als Nächstes") | caps header 12 px in the meta ink; white card, padding 20 px; tick 28 px (44 px target); title 20 / 600; meta 14 px with the source's glyph; right (phone: below): "Anfangen · 5 Min" filled, "Mehr" ghost with chevron (the fan), ⋯ |
| Round at the hero's place | the title stays; time 32 / 600 in tabular figures; a 4 px progress bar in the planner's hue; "Fertig" filled, "Pause", "+5", "Runde beenden" ghost |
| Round of another thing | one line of 44 px above the hero: "Läuft: {title} · 12:40 · Zur Runde" |
| "Heute noch" | caps header with the day's count; white list card; rows 56 px (phone 64 px, two lines): lead slot (tick or the source's glyph square, as built), title 16 / 500, meta 13 px, minutes, lock, ⋯; after seven rows the ghost row "{n} weitere" |
| "Feste Zeiten" | caps header; one-line rows of 44 px on the sunken grey: time range 14 px tabular, title 15 px, duration |
| Routinen | disclosure row of 48 px: chevron, "Routinen" 16 / 600, "{n} offen · {m} erledigt" 14 px muted, ⋯. Open: tick rows of 48 px in the fixed order, a habit's meta beside its name; subheader "Diese Woche", its rows with the chip "{m} von {n}" |
| Geschafft | disclosure row of 48 px: chevron, "Geschafft", the count muted. Open: rows of 44 px, a check glyph in the meta ink (no colour, no strike-through), title, source word, "Wieder öffnen" as a text button where allowed |
| Empty hero | the sentence in the hero's place on the page's ground (no card): 18 / 600 for the first sentence, the rest muted |

### States

leer · only fixed times and routines (the hero's place reads "Routinen · 3 offen" as a disclosure link) · one thing · many (fold) · everything done (sentence + the hint offers "Tag abschließen"; the picture is the same as on any day with that many cairns) · day off · round running · round of another thing · later day (no picture, no start) · day closed ("Tag abgeschlossen." + "Wieder aufmachen"; the walker sits by the burning fire, as every evening) · routines open · "Geschafft" open · fan open · the one-time routines offer.

## 2. Overview ("Woche", "4 Wochen")

As built, with four changes: rows on today and later have no tick – the lead slot shows the source's glyph square and the row is a link (a chevron at its end); each day tile carries one more line "{n} Routinen" (13 px muted); the pass offer stands as one sunken line above the band; the picked day's sheet head gets the ghost button "Tag öffnen". No picture here.

## 3. The pass "Einmal durchgehen"

A view of the page: `h2` "Einmal durchgehen", at its right "Schritt {n} von 3" with three 8 px dots (current: the planner's hue; done: grey; coming: outline) · the question 22 / 600 · one white list card per group with a caps legend, checkbox rows of 48 px · a footer bar that sticks to the viewport's foot (white, 64 px): "Zurück", "Überspringen", the filled confirm with its count. Step 2 opens with the quiet block "Schon auf heute" (sunken, not selectable). Step 3 is the preview: five day cards side by side (phone: stacked), each with the day's free time and the rows that would land there, new rows marked by a dot and the word "neu". No picture: the pass is work; it ends in the room, where the picture stands.

## 4. "Tag abschließen"

A sheet (desktop 560 px, centred; phone from the foot): the way with today's cairns and the evening fire across the top (120 px) · title · "Das ist heute geschafft." with up to five rows and "{n} weitere" · "Und das Offene?" with three radio rows of 48 px (default the third) and a one-line preview under the chosen one · "Abbrechen" ghost, "Tag abschließen" filled. With nothing open the question is absent.

## 5. The "Heute" card (overview page)

The next step from the plan (18 / 600) with its meta, "Anfangen · 5 Min" filled, "Später", ⋯; under it "{n} Dinge heute · {m} geschafft"; in the evening the ghost button "Tag abschließen". The way stands in the card's picture place ([living-scenes/CONCEPT-HOME §4](../living-scenes/CONCEPT-HOME.md)).

## 6. Motion

Nothing moves by itself. A tick: the row leaves with the app's existing row transition; in the picture the cairn is built once (< 0.7 s, living scenes' celebration). Opening a disclosure: height and opacity, 160 ms. The round's bar advances once a second (width only – replace by a transform in the product). All off with reduced motion.
