# Living scenes – signs (step 1)

A sign replaces the grey 20 px mark at the end of a card's head with a 32 px drawing in the module's hue that reads **one** datum. Mockup: `mockups/signs.js`. Rules for all: one hue (`--module-color`) – what is there is filled, what is not is the card surface or a 1.5 px outline in the hue; ≥ 3:1 against the toned card; `aria-hidden` (the datum stands as text in the card); grey in colour mode "Ruhig"; with "Bilder: Aus" the old mark. A sign never shows a backlog, never turns red, never empties because something was not done.

## Group A – blocks that exist and wait for data (`web/src/ui/identity/blocks.tsx`) – package 6

| Card | Sign | Datum → picture | Source |
| --- | --- | --- | --- |
| Planer "Wochenlast" | seven bars, a dot under today | load per day 0…1 = `planned / usable`, capped at 1 → bar height; a day off or without load → an outline stub | `BoardDay.planned`, `.usable`, `.off`, `.isToday` (`modules/planner/board.ts`) → `WeekBars fill` |
| Downloads "Laufende Downloads" | arrow band | progress 0…1 = sum of `done` / sum of `total` over the active jobs that have a total → the band's fill; nothing running → outline | the jobs the widget lists (`isActive`, `modules/downloads/lib/format`) → `ArrowBand value` |

The texts beside them say the same ("Bis Fr: 4 h 40 geplant", the percent per file).

## Group B – new small drawings (`mockups/signs.js`) – package 7

| Card | Sign | Datum → picture | Source |
| --- | --- | --- | --- |
| Zeiterfassung | dial | minutes today / 8 h (capped) → arc; a timer runs → a hand at 12 | `sessionMinutes` today, the running flag – the card's figure "2:00 · heute" |
| Vorräte | shelf of three boards | the three storage places with the most items (ties: by name): share of items with `count ≥ minCount` in thirds → 0–3 jars | counts per place – the card's tiles name the places and what is low |
| Routinen "Heute dran" | house with four windows | rooms (the routines' `room`, by name, at most four; routines without a room form one window) whose routines due today are all done → a filled window; else an outline | `lastDoneOn === today` – the card's "3 dran" |

## Fallback signs of scene cards (packages 3 and 5)

Habits: a ring, arc = done / scheduled ("1 von 4 geschafft"). ToDos: the today card with 0–3 ticks = things done today, 3 = three or more ("2 heute erledigt"). Planner "Heute": none (it keeps its mark).

## No sign – decided

- **Budgets:** its bars already are the card's picture in the module's hue; an envelope filled by "the share of all budgets" would show a number the card does not say.
- **Einkauf:** a basket that fills with what is still to buy is a backlog picture (rule 3).
- **Kalender:** the leaf with today's date is built (`TodayWidget` draws `CalendarLeaf`).
- **Dieser PC:** the cards' rings already read load and space.

## Later, not in these packages (each needs its own drawing first)

Personen (a candle on the day of a birthday) · Fitness (flags for the week's sessions; no sign while no weekly goal is set) · Music (the cover's tone as the card's backdrop – needs a connected account) · Fitness as a scene (the trail up the hill).
