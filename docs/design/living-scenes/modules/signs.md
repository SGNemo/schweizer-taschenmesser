# Living scenes – signs (step 1)

A sign replaces the grey 22 px mark at the end of a card's head with a 32 px drawing in the module's hue that reads **one** datum. Kept where a card has no scene (decided 2026-11-28). Mockup: `mockups/signs.js`. Rules for all: one hue (`--module-color`) – what is there is filled, what is not is the card surface or a 1.5 px outline in the hue; ≥ 3:1 against the card; `aria-hidden` (the datum stands as text in the card); grey in colour mode "Ruhig"; with "Bilder: Aufgeräumt" the old mark. A sign never shows a backlog, never turns red, never empties because something was not done.

| Card | Sign | Datum → picture | Source |
| --- | --- | --- | --- |
| Planer "Wochenlast" | seven bars, a dot under today | load per day 0…1 = `planned / usable`, capped at 1 → bar height; a day off or without load → an outline stub | `BoardDay.planned`, `.usable`, `.off`, `.isToday` (`modules/planner/board.ts`) → the unfed `WeekBars fill` (`web/src/ui/identity/blocks.tsx`) |
| Downloads "Laufende Downloads" | arrow band | progress 0…1 = sum of `done` / sum of `total` over the active jobs that have a total → the band's fill; nothing running → outline | the jobs the widget lists (`isActive`, `modules/downloads/lib/format`) → the unfed `ArrowBand value` |
| Vorräte | shelf of three boards | the three storage places with the most items (ties: by name): share of items with `count ≥ minCount` in thirds → 0–3 jars | counts per place – the card's tiles name the places and what is low |

## Fallback signs of scene cards

Habits: a ring, arc = done / scheduled ("1 von 4 geschafft"). ToDos: the today card with 0–3 ticks = things done today, 3 = three or more ("2 heute erledigt"). All other scene cards keep their grey mark beyond the cap.

## No sign – decided

- **Zeiterfassung, Routinen, Fitness:** no design for now (the maintainer, 2026-11-28). The drawings `timetrack` and `routines` in `signs.js` are not built.
- **Budgets:** its bars already are the card's picture; a total fill would show a number the card does not say.
- **Einkauf:** a basket that fills with what is still to buy is a backlog picture (rule 3). Packing lists have their scene ([extras](extras.md)).
- **Dieser PC:** the cards' rings already read load and space.
