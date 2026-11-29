# Planner day look – targets and measurements

From the mockups (`node docs/design/planner-day-look/mockups/measure.mjs`, 2026-11-28 / 29, Chromium). The two numbers the function round asked for stand first; they go into its measuring script.

## 1. First view of the room (the two numbers)

"Day rows fully visible" = the next step plus the rows of "Heute noch" wholly above the fold (412: the top of the bottom bar; 1920: the top of the sticky field).

| Window | Day | Today's planner | The room | "Routinen" line in the first view |
| --- | --- | --- | --- | --- |
| 412 × 915 | a full day (6 or more things) | **1** | **4** | **no** – it stands under the list and the fixed times (y 1117 with six things) |
| 412 × 915 | one thing | – | 1 (all of it) | yes (y 664) |
| 412 × 915 | only fixed times and routines | – | – | yes; and the next step's place names the group |
| 1920 × 1080 | a full day | **3** | **6** (all); with eleven things 8 – the seven of the fold plus the next step | **yes** (right column, y 581) |

**Targets for the script:** 412: ≥ 4 day rows fully visible on a day with six things; the routines line is **not** required in the first view there. 1920: every row up to the fold (≤ 8) and the routines line fully visible.

Why the phone does not show the routines line first: the order next step → later today → fixed times → routines is fixed behaviour, and on a full day the list comes first. What the look does for it: fixed times are one line each (44 px instead of 77), the group costs one line, and when only routines are left the next step's place names them.

What stands above the next step: 412 – top bar 68, page head 48, module pills 44, room bar 56, picture 96, hint 65 → the next step starts at y 457 (without a hint 372). 1920 – top bar 68, head 69, room bar 56, hint 44 → y 309.

## 2. Contrast

Every text style ≥ 4.5 : 1 in both themes – lowest: caps headers 4.90 (light), row meta 5.40 (light) / 5.47 (dark), fixed time on the sunken grey 5.23, primary button text 5.57. The round's time 16.69 / 14.86. Non-text (tick circle, step dots, the round's bar) ≥ 3. The full table: `web/.screens/planner-day-look/measure.md` after a run.

## 3. Targets

Every new control is ≥ 44 × 44 px. Below that in the mockups, and to be kept at 44 px in the build: the module pills of the phone (36 px high – the shell's, as today), text links inside lines ("Rest verteilen" in a hint: the whole hint line is the 44 px target), the ⋯ of the "Heute" card (40 px in the mock – build at 44).

## 4. Stimulus budget (the app's `measurePage` on the mock)

| | height | buttons | links | icons | first-screen actions | borders · shadows | coloured above the fold |
| --- | --- | --- | --- | --- | --- | --- | --- |
| today's planner, 1920 (budget) | 1093 | 66 | 19 | 75 | 79 | 0 · 0 | 6 |
| the room, 1920 | 1080 | 34 | 17 | 55 | 51 | 0 · 0 | 2 |
| the overview, 1920 | 1253 | 42 | 28 | 80 | 65 | 0 · 0 | 10 |
| today's planner, 412 (budget) | 2088 | 29 | 14 | 36 | 38 | 0 · 0 | 6 |
| the room, 412 | 1455 | 25 | 11 | 33 | 32 | 0 · 0 | 2 |
| the overview, 412 | 1516 | 26 | 22 | 42 | 37 | 0 · 0 | 8 |

- **The room is calmer than today's page on every count** (half the buttons at 1920, a third of the coloured elements). Bare `/planner` opens the room, so the measured page `planner` goes down – lowering a budget is free.
- **The overview rises** where rows became links (+ 9 / + 8 links) and in coloured elements (the day tiles' load words; 10 against 6 at 1920). If the overview is measured as its own page it needs the maintainer's yes for those two; the mock's shell is drawn, so the build's CI numbers decide.
- No border, no shadow anywhere except the closing sheet (a sheet, exempt as dialogs are).

## 5. Motion

Disclosures 160 ms (height, opacity); the row transition as built; the round's bar once a second; the picture's celebration < 0.7 s. All off with reduced motion. Nothing loops.
