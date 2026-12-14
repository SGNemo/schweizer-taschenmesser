# QA 8 · D5 – thumb zone on the phone (design round, no product code)

Brief: [qa/round-8/PLAN.md](../../qa/round-8/PLAN.md) M9, the half that package 28 (`fix/qa8-to-top`, „Nach oben“) left open: T7-17 „Daumenreichweite“ (report T7 in the notes repo, `qa-round-8/`; idea 4 there: „Monats-‹ › und ‚Heute' als schwebende Leiste über der Navigation, ⋯ des Modulkopfs ins Mehr-Blatt“). Three directions, measured on today's `develop`; recommendation **C**; the package prompt is in [PLAN.md](PLAN.md). Pictures (412 × 915, light, de, medium seed, Tuesday 2026-09-29; the mockups are the live page with the change injected) are in the PR text only (notes repo, branch `claude/project-thread-8jpgx7`, `notes/assets/qa8-thumb-zone/`). The PC (≥ 900 px) does not change in any direction. **State: answered 2026-12-13 (all four as recommended); package DZ1 waits for hand test Q8-H27.**

## Today, measured (seeded build `develop` @ `3c7925f`, medium seed, touch emulation)

Zones for one hand (right thumb, phone held at the bottom): **reach** = lower 40 % of the screen (y ≥ 549 at 915, ≥ 384 at 640), **stretch** = middle, **regrip** = upper third (y < 305 / < 213), worst at the top right. The bottom bar (Übersicht · area · Neu · area · Mehr) sits at y ≈ 883 and is the only fixed control in reach. Counts are controls of the page in the first screen, top bar (4) left out.

| Page (412 × 915) | Regrip: what stands there (y = centre)                                                  | regrip / stretch / reach | Swipe for the period today |
| ---------------- | --------------------------------------------------------------------------------------- | ------------------------ | -------------------------- |
| ToDos            | title switch 102, tabs 143 (5), ⋯ 196 (top right), „Anfangen“ 196, „Auswählen“ 264      | 11 / 5 / 12              | –                          |
| Planer           | title switch 102, Tag/Woche/4 Wochen/**Heute** 152, „Nächster Tag“ 230 (36 × 36), ⋯ 230 | 7 / 2 / 8                | yes, the day room          |
| Kalender         | title switch, tabs 143 (2), ‹ 196, title (= „Monat wählen“), › 196, ⋯ 196, views 248    | 10 / 35 / 0              | yes, grid and strip (K2)   |
| Finanzen         | title switch, tabs 143 (4), ‹ › 194, ⋯ 196                                              | 8 / 4 / 5                | **no**                     |
| Notizen          | title switch, ⋯ 146, Liste/Karten 216, search 216, notebook chips 276                   | 11 / 6 / 7               | –                          |
| Rechnungen       | title switch, tabs 143 (4), ⋯ 196, search field 196, „Auswählen“ 196                    | 9 / 8 / 9                | –                          |
| Routinen         | title switch, tabs 143 (2), ⋯ 196                                                       | 6 / 4 / 4                | –                          |

At 360 × 640 the same controls sit at the same y (the head does not shrink), so they are a larger share of the screen: 8–12 controls in the upper third of every module page. Since T7 was written two things moved: the calendar and the planner swipe their period (K2, DayRoom), and the search is the first entry of „Mehr“ (QA 7 HD5). The tabs fold under the top bar on scrolling (sticky at y ≈ 120) and stay in the regrip zone.

**What T7-17 asks for, sorted by use:** tabs (several times a visit), period ‹ › and „Heute“ (finance, calendar, planner), ⋯ (rare: import, setup, „Im Planer ansehen“, export). The module switch and the search have answers already (title, „Mehr“ → Suchen).

## Directions

Mockups: picture 1 in the PR text, finance at 412: today · A · B · C head · C „Mehr“.

### A · Floating page bar („Daumenleiste“)

A pill 48 px high, centred 12 px above the bottom bar (`--shadow-1`, like the selection bar): ‹ Heute › | ⋯ for a page with a period, ⋯ alone otherwise. The page declares it as it declares its `PageAction` (a store in `core/shell`, the shell draws it). The head loses ‹ › and ⋯; the period title stays at the top as text (and as „Monat wählen“). „Nach oben“ becomes the pill's first slot instead of its own chip.

- **Pro:** period and ⋯ in reach on every page (4 controls per page move down); „Heute“ is one tap from anywhere; the head row with ‹ › gets quieter.
- **Contra:** breaks a decided rule: Identity 4.0 „no floating button“ (MODULE-IDENTITY „One entry point per screen“, DESIGN-SPEC shell row). It covers the last list row for good (picture: „Frist war am 17. Sept.“ under the pill) and needs a `--toast-lift`-like rule against toasts, the selection bar, sticky page feet (the open nit of package 28) and the keyboard. A layer that is always there is stimulus (FOCUS 1) and adds a second action place next to the plus (FOCUS 3). Calendar and planner already swipe, so it helps mainly finance. The tabs, the most used, stay at the top.

### B · Tabs docked on the bottom bar

The page's tabs leave the head and become a 48 px row glued to the top of the bottom bar, same ground and blur, one surface (bar 64 → 112 px on pages with tabs; pages without tabs keep 64). ‹ › and ⋯ stay where they are.

- **Pro:** answers the most used control: all tabs in reach (2–5 per page); nothing floats, so the Identity rule holds; the head gets one row shorter (≈ 41 px), so the content starts higher.
- **Contra:** every page with tabs loses 48 px at the foot for good (at 360 × 640: 112 of 640 px are bar); the tabs stand far from the content they name; „Weitere ▾“ (finance, todos) opens upward; toasts, „Nach oben“, sheets and the keyboard rule (T7-09) need the new height; changes every module's head on the phone – the largest change of the three (`AreaFrame`, `PageHeader`, many phone specs).

### C · No new bar: swipe for the period, ⋯ into „Mehr“

1. **⋯ of the page moves into „Mehr“** on the phone: a first group „Auf dieser Seite · <Modul>“ above Suchen (picture: Importieren, Einrichtung öffnen); the ⋯ in the head goes (19 module pages draw it with `StartDataMenu`; the package lists any page with a menu of its own). The page declares the entries as it declares its action (store, as `pageAction.ts`).
2. **Every period swipes:** finance's month (summary line and „Noch frei“ card, never the rows) gets `usePageSwipe` like the calendar; budgets and time tracking when they show a period. ‹ › stay as the tap alternative.
3. Tabs stay at the top (unchanged); B stays possible later if Q8-H27 says the tabs are the pain.

- **Pro:** removes something instead of adding (FOCUS 9: one button out of 19+ heads, no new layer); keeps Identity 4.0; „Mehr“ already holds Suchen for the same reason (HD5), so the place is learned; the swipe grammar exists and is tested; smallest change (`MoreSheet`, a store, `StartDataMenu`/`RowMenu`, finance month).
- **Contra:** ⋯ costs the same two taps (Mehr, entry) – it gets reachable, not faster; „Mehr“ becomes navigation **and** page actions (two kinds in one sheet – the group heading has to carry it); the tabs, the most used part of T7-17, do not move; „Heute“ in the planner stays at the top.

## Compared (412 × 915; finance as the example, calendar and planner in brackets)

|                                 | Today        | A                                 | B                                  | C                                   |
| ------------------------------- | ------------ | --------------------------------- | ---------------------------------- | ----------------------------------- |
| Controls moved into reach       | –            | ‹ Heute › ⋯ = 4 (4; 2)            | tabs = 4 (2; 0)                    | ⋯ (via Mehr) + month swipe          |
| Regrip controls left (finance)  | 8            | 4 (title, tabs)                   | 4 (title, ‹ › ⋯)                   | 4 (title, tabs, ‹ › as alternative) |
| Taps: next month                | 1 regrip     | 1 in reach                        | 1 regrip                           | 1 swipe anywhere on the summary     |
| Taps: an ⋯ entry                | 2 (1 regrip) | 2 in reach                        | 2 (1 regrip)                       | 2 in reach                          |
| Content height lost at the foot | 0            | 60 (covered, not taken)           | 48                                 | 0                                   |
| New fixed or floating elements  | –            | 1 floating, on every page         | 1 docked row                       | none; ⋯ removed from the head       |
| Decided rule touched            | –            | Identity 4.0 „no floating button“ | DESIGN-SPEC shell row (bar height) | none (new group in „Mehr“)          |
| Size                            | –            | M                                 | L                                  | S–M                                 |

## Recommendation: C

- **It is the only one that removes instead of adds**, which FOCUS 9 asks for and an ADHD screen needs: A puts a layer over the content on every page, B makes the bar almost twice as high.
- **T7-17 is a C finding (rank 3, stage 3)**; since the report the calendar and the planner swipe and the search is in „Mehr“. What is left for period changes is mainly finance, and a swipe answers that without new chrome.
- **A is what T7 imagined, but it reopens a decided rule** (no floating button) for the weakest gain; it is the one to take only if you want the rule to change.
- **The tabs are the real open part.** Neither A nor C moves them; B does, at a high price. So: build C now, run Q8-H27, and decide B (or nothing) on its result.

## FOCUS checklist (C)

1. Stimulus: one fewer button per head, no new element on the screen. 2. Off switch: none needed (nothing new is shown; the swipe needs no hint, as K2). 3. Next step: the plus stays the one action. 4. Wording: „Auf dieser Seite · Finanzen“, no new verbs. 5. Interruption: nothing is stored. 6. Tests: store and sheet unit tests, phone e2e for „Mehr“ and the month swipe; reduced motion as K2. 7. No colour. 8. Taps: counted above. 9. Removed: the ⋯ in the phone head.

## Hand test before the decision

Q8-H27 in [manual-tests/android/bedienung.md](../../manual-tests/android/bedienung.md): on today's build, phone in the right hand only, mark each step ✓ (in reach), ~ (stretch) or ✗ (regrip or second hand); once with the left hand; then note which of these you do daily.

## Questions for the maintainer

1. **Direction:** C now, B only if Q8-H27 shows the tabs as the pain? (recommended) – or A, which needs an exception to „no floating button“?
2. **„Mehr“ with page actions:** a group „Auf dieser Seite · <Modul>“ on top, above Suchen? (yes; below the areas would be out of reach in a long sheet)
3. **⋯ on the phone head:** gone entirely, or kept for a while beside the new group? (gone; two places for one thing is noise)
4. **Planer „Heute“** stays in the view row at the top (the day swipe gets there too)? (yes)

## Answers (2026-12-13, maintainer) – bullet in [decisions/ui-shell-areas-cockpit](../../decisions/ui-shell-areas-cockpit.md)

1. **Direction:** C. B is decided only after Q8-H27.
2. **„Mehr“:** the group „Auf dieser Seite · <Modul>“ comes first, above Suchen.
3. **⋯ in the phone head:** goes entirely.
4. **Planer „Heute“:** stays in the view row.
