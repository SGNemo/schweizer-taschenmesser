# QA 8 · D2 – calendar on the phone (design round, no product code)

Brief: [qa/round-8/PLAN.md](../../qa/round-8/PLAN.md) D2, finding M2 (reports T2-F15, T7-05, T7-06, T7-17, T6-09 in the notes repo, `qa-round-8/`). Three directions for 412 and 360 px, measured against the findings; recommendation **A**; fix packages as prompts in [PLAN.md](PLAN.md). Mockups (412 × 915 and 360 × 640, light, invented data, Tuesday 2026-09-29 as in the seed) are in the PR text only (picture branch `shots/qa8-calendar-phone`). The PC stays as it is: everything here applies while the page container is narrower than 40 rem. **State: waits for the maintainer's answers ([Questions](#questions-to-the-maintainer)).**

## Today, measured (seeded build `develop` @ `be58f2b`, medium seed, planner on, touch emulation)

| Finding       | What stands in the app                                                                                                                                             | 412 × 915                            | 360 × 640                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | ------------------------------------------- |
| T2-F15, T7-05 | View row = six segments (Monat, Woche, Tag, Agenda, Jahr, Plan) plus the calendar chips in one sideways scroller (`CalendarPage.tsx:264-279`)                      | 681 px in 386; four segments visible | 681 px in 334; four visible, „Jahr“ cut     |
| T7-05         | The day number is the only target (`Views.tsx:142-152`): 32 × 32 drawn, 44 × 44 hit through `::after`; a tap in the cell beside it does nothing                    | cell 49 × 88, of it 44 × 44 live     | cell 42 × 88 (week-number column takes 36)  |
| T7-06         | A swipe over month, week or day changes nothing; ‹ › sit at y 176 and are 40 × 40                                                                                  | no effect                            | no effect                                   |
| T7-17         | Head, tabs, ‹ Heute ›, title and view row stand above the grid: first week row at                                                                                  | y 329                                | y 363 (title wraps); 2½ weeks on the screen |
| T6-09         | Five views + „Plan“ + two tabs + chips. On the phone week, day and agenda are the same list in three lengths (7 days, 1 day, 30 days); the year is 12 small months | year: 402 controls, 375 under 44 px  | same                                        |
| –             | Page length                                                                                                                                                        | week 5 873 px, agenda 16 800 px      | week 5 932 px, agenda 16 962 px             |

Not a finding after measuring: the segments are 36 px drawn but 44 px to the finger (`Patterns.module.css:103-113`); no view overflows the page sideways. Swipes were synthetic touch events; the device check is a hand test in package K2.

## What every direction does alike

- **Phone only.** One switch in the module (page container below 40 rem, `MONTH_CHIPS_REM`); from 40 rem on nothing changes, no desktop spec moves.
- **The whole day cell is the button** (no `::after`), seven equal columns, no week-number column on the phone: 54 × 52 at 412, 47 × 48 at 360 (B keeps today's cell and misses 44 at 360).
- **Swipe sideways = previous / next period**, only over the grid or the week strip, never over a list: list rows keep the row grammar of [decisions/ui-components](../../decisions/ui-components.md) (swipe right = done, left = away). Threshold as in the planner (60 px, |dx| > 2·|dy|), vertical stays scrolling, a swipe that starts in the outer 24 px is left to Android's back gesture, ‹ › stay as the tap and keyboard way, no hint card.
- **„Plan“ is a link, not a view:** on the phone it moves into the page menu ⋯ („Im Planer ansehen“). The calendar chips move there too („Kalender …“); a hidden calendar is named by one quiet line under the content.
- **FOCUS checklist:** nothing is added that was not there; point 9 („what goes instead“) is answered per direction below. No new setting: `defaultView` keeps its five values and is mapped on the phone.

## Directions

|                       | A · Raster, Streifen, Agenda                                                               | B · Ansichten als Menü                                                                    | C · Ein Kalender, kein Umschalter                                                     |
| --------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Idea                  | Three views that differ: the month grid, a week strip with the list of one day, the agenda | Everything stays; the six segments become one button „Monat ⌄“ with a menu (T7's idea 12) | One screen: week strip + endless list; „Monat zeigen“ unfolds the strip into the grid |
| Views on the phone    | Monat · Woche · Agenda (three equal segments, 111 px each at 360)                          | Monat, Woche, Tag, Agenda, Jahr + „Plan“ in a menu                                        | none to choose                                                                        |
| Switching             | one tap on a segment; a tap on a day in Monat opens „Woche“ with that day                  | two taps (button, entry)                                                                  | one tap on „Monat zeigen“ / „Monat einklappen“                                        |
| `?view=` on the phone | month → Monat · week, day → Woche · agenda → Agenda · year → Monat                         | unchanged                                                                                 | month → unfolded · everything else → strip                                            |
| Year                  | goes; the title is a button that opens „Monat wählen“ (12 months, year ‹ ›, „Heute“)       | stays; each small month becomes one target                                                | goes; „Monat wählen“ as in A                                                          |
| Day                   | „Woche“ shows the selected day's list under the strip (today's phone day list)             | stays                                                                                     | the list starts at the selected day and runs on                                       |
| „Heute“               | at the end of the segment row, only while today is not on the screen                       | always                                                                                    | always, in the title row                                                              |
| Goes on the phone     | segments Tag, Jahr, Plan; week-number column; chip row; the seven-day list                 | six segments (into the menu); chip row                                                    | all segments; views Agenda and Jahr; week-number column; chip row                     |
| Size                  | L + M (two packages)                                                                       | M                                                                                         | L + L (endless list, unfolding grid, deep links)                                      |

## Measured against the findings (mockup figures; today from the table above)

| Figure                                    | Today 412 / 360                         | A                                                                              | B                                            | C                                                     |
| ----------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------- |
| View row wider than the screen (T2-F15)   | 681 in 386 / 334                        | fits: 386 / 334                                                                | fits: one button, 93 px                      | no row                                                |
| Views to choose from (T6-09)              | 6                                       | **3**                                                                          | 6 (hidden, not fewer)                        | **0**                                                 |
| Day target as an element (T7-05)          | 32 × 32 (44 hit), rest of the cell dead | **54 × 52 / 47 × 48**                                                          | 49 × 88 / **42 × 88**                        | strip 52 × 56 / 44 × 56; grid as A                    |
| Swipe changes the period (T7-06)          | no                                      | month, week                                                                    | month, year (week, day and agenda are lists) | week, month                                           |
| First week row from the top (T7-17)       | 329 / 363                               | 306 / 306                                                                      | 290 / 290                                    | strip 230 / 230                                       |
| Whole month (5 weeks) on the first screen | no / no (2½ weeks)                      | **yes / yes** (ends at 570 / 550, bar at 851 / 576)                            | yes / **no** (ends at 734)                   | yes / yes, but at 360 no list row is left             |
| List rows of the day on the first screen  | not measured                            | 8 / 3 (in „Woche“)                                                             | as today                                     | 8 / 3                                                 |
| Controls in `main`, month                 | 50, 45 under 44 px                      | 42, none under 44                                                              | 40, at 360 the day cells under 44            | 49 unfolded, 25 as strip, none under 44               |
| Taps: month → see a day → back            | 1 + 1 (after hitting 32 px)             | 1 + 1                                                                          | 1 + 2                                        | 1 + 1                                                 |
| Taps to a month half a year away          | 6 × ‹ ›                                 | 2 (title, month)                                                               | 3 (menu, Jahr, month)                        | 2                                                     |
| Title at 360                              | wraps to a row of its own               | one line in Monat; the week title needs its short form („KW 40 · 28.9.–4.10.“) | row of its own                               | wraps („September / 2026“): 124 px beside ‹ › Heute ⋯ |
| Tests that move                           | –                                       | 8 phone specs (list in PLAN K1)                                                | not counted                                  | not counted                                           |

## Recommendation: A

- **It answers all four parts of M2 and is the only one that also answers T6-09 without hiding:** six entries become three that are really different. Week, day and agenda are today one list in three lengths; A keeps one day (under the strip) and thirty days (Agenda) and drops the seven-day list (5 900 px).
- **It holds at 360 × 640**, the hard case: the whole month above the bottom bar, every cell 47 × 48, three segments plus „Heute“ in one row (89 px each). B fails there twice (cells 42 px, 2½ weeks visible); C leaves no list row beside the unfolded month and wraps its title.
- **B is the smallest change and the weakest answer:** the overflow goes, but a switch costs two taps, „too many views“ stays, and its swipe only works in month and year.
- **C is the calmest screen** (25 controls) and the one to grow into later: A's „Woche“ is C's strip. It costs an endless list, loses the agenda as a place of its own and changes what every deep link shows; that is a second round after A has been used on a device.
- **Price of A:** „Tag“ and „Jahr“ are no longer names on the phone (a day is „Woche“ with one day selected; the year is the month picker); week numbers show only in the week title; a link with `?view=year` opens the month.

### Swipe (binding for K2, whichever direction)

Over grid and strip only; 60 px and |dx| > 2·|dy|; touch only; `touch-action: pan-y`; outer 24 px ignored; the grid does not follow the finger, the new period slides in (transform/opacity, ≤ 200 ms, none with reduced motion); the title announces the period (`aria-live`); ‹ › remain; no hint, no counter. The hook lives in `@/ui`; the planner's own day swipe is not migrated here.

## Questions to the maintainer

1. **Direction:** A (recommended) · B · C.
2. **Tap on a day in „Monat“:** opens „Woche“ with that day's list (recommended: one behaviour at 412 and 360, the result is always on the screen) · or the day's list under the grid (the classic phone calendar; at 360 × 640 the list starts below the fold).
3. **Year on the phone:** „Monat wählen“ replaces it (recommended: 15 targets of 48 px instead of 375 under 44) · or the year view stays reachable from the page menu.
4. **Swipe:** build with K2 and confirm on the device by a hand test (recommended) · or only after the Android hand tests Q8-H3 – Q8-H9.
