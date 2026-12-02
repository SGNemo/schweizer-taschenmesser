# QA 7 · D1 – module heads and phone density

Design round for the head findings of [QA round 7](../../qa/round-7/FINDINGS.md): K1–K4, P33, W6, T5, X5, M8, M10, M14. It continues U41 (`fix/ui6-head-heights`, merged 2026-12-01): one top edge, one height per shape and one gap are done and guarded (`web/e2e/seed/page-head-height.seed.spec.ts`). Open is what stands **in** the head and how much of the phone it takes. No product code here; mockups are in the pull request of `design/qa7-heads`. Fix packages: [PLAN.md](PLAN.md).

State: **decided 2026-12-02** (answers at the end): direction B. Next: package HD1 in [PLAN.md](PLAN.md).

## Measured today

Seeded Dev-Preview, scale `small`, every module on (30 on the desktop, 25 in the phone window), 1440 × 900 and 412 × 915.

| Finding | Measured | Modules |
| --- | --- | --- |
| K1, P33, M14 – right side of the title row | action + ⋯ + gear: 17 of 30 | action + gear, no ⋯: chat (action not filled), maps, notes, downloads (two text buttons) · ⋯ + gear, no action: planner · gear only: accounts, browser, exchange, music, weather, mail (plus a text button) · nothing: device, disk |
| K2 – right edge | the title row ends at x 1410, on `layout: 'reading'` pages at 1186: the gear stands at 1146 instead of 1370 (224 px to the left) | chat, feeds, routines; device (same row, no gear) |
| K3 – figure | six shapes: amount · count + unit · time · a sentence at 29 px ("Für heute ist genug geplant.", "Noch kein Backup") · a name ("Anna Beispiel") · a 16 px line (calendar); 12 of 30 add a label line above; finance holds three buttons in the figure; none in 7 | – |
| K3 – phone | the unit beside the number is 9 px | 13 modules |
| K4 – strips at 412 | module row 830–833 px wide in a 412 px window (area "Planen", 9 modules); the cut entry shows 19–61 px, on 4 of 9 pages the edge falls between two entries, so nothing hints at more; tabs 451 px (todos, "Erledigt" shows 49 px) and 392 px (finance) | – |
| T5 – first row at 412 | todos y 590 of 915, three tasks on the first screen; finance 746, budgets 508, people 452, maps 434 | – |
| W6 – stage | weather 320 px (phone 256), music 132 (140); a lone icon under the title; phone: module row on the picture | weather, music |
| X5 – reach | search, tools, reminders at y 12; module row and tabs at y 118–210; only the bottom bar is in thumb reach | all |
| M8 – notes | head: action + gear, no ⋯; in the page 8 controls in two bars (Liste/Karten, search, ⋯, "Schmierzettel leeren", history, writing mode, full screen) | notes |
| M10 – calendar month at 412 | grid starts at y 334; a day shows up to three dots and "+n" | calendar |

## What is the same in every direction

1. **Fixed places on the desktop, from the right:** gear · ⋯ · filled action · figure. The gear is always there (also device, disk). The phone's head keeps no gear, ⋯ or action: the plus in the bottom bar stays the entry (Identity 4.0). The ⋯ holds everything rare; a page without any keeps the place empty, so the gear never moves. The action is filled or deliberately absent, never a second text button.
2. **The head spans the frame**, whatever `manifest.layout` says: a `reading` page's title row ends where a `wide` page's does; it keeps its column for the text (K2).
3. **One figure shape:** a number, amount or time with a unit, and one context line. No label line above, no control inside (the placeholder of "Werte ausblenden" stays the one exception), no sentence and no name as the value (they go into the context line or the page). The phone's unit is ≥ 12 px.
4. **Notes:** history, writing mode, full screen and "Schmierzettel leeren" move into the head's ⋯; the page keeps Liste/Karten and the search (8 → 3 controls).
5. **Calendar month:** one to three dots, from four on the number alone, no "+n".
6. **ToDos at 412:** "Als Nächstes" is one line, filters and "Auswählen" share a row; the picture beside the list already goes with `fix/qa7-pictures` (round 7, package 8).
7. **Passwords** get ⋯ ("Sperren") beside the gear and deliberately no action in the head: `accounts/__tests__/exclusion.test.ts` pins that the page declares no `PageAction`, so the vault is no target of the plus or the palette.

## Three directions

| | A · fixed places | B · short head | C · thumb bar |
| --- | --- | --- | --- |
| Desktop | head as today, rules 1–3 | as A | tabs move into the title row: every head is one row |
| Phone, head | as today (title row, module row, tabs); each strip ends in a fade with a chevron and a cut entry | the title is the module switch (a sheet with the area's modules), no module row; tabs that do not fit fold into "Mehr ▾" | as B, and the tabs and the search move into a bar above the bottom bar |
| Rules that change (Identity 4.0) | none | phone: "the one module row in the head" goes; "no control in the head" gets one exception, the title as the switch | as B; phone: the tabs are no longer "the head's lower edge", a second bar at the bottom is new (DESIGN-SPEC § 2); desktop: the tabs leave the head's lower edge |

Measured on the mockups (their rebuild of today puts the first task at y 590, as the app does):

| Metric | Today | A | B | C |
| --- | --- | --- | --- | --- |
| Phone head with tabs (px) | 141 | 141 | 97 | 49 |
| ToDos: first task (y) | 590 | 391 | 347 | 299 |
| ToDos: tasks on the first screen | 3 | 5 | 6 | 6 |
| Calendar: grid starts (y) · week rows visible | 334 · 5 | 334 · 5 | 291 · 6 | 243 · 6 |
| Strips that scroll sideways in the head (todos) | 2 | 2 | 0 | 0 |
| Bottom chrome (px) | 64 | 64 | 64 | 112 |
| Tabs in thumb reach | no | no | no | yes |
| Desktop head with tabs / without (px) | 117 / 69 | 117 / 69 | 117 / 69 | 69 / 69 |
| Desktop: gear at one x | 25 of 30 | 30 | 30 | 30 |
| Desktop: room left in the ToDos title row at 1440 (px) | 647 | 647 | 647 | 123 |

Against the findings:

| Finding | A | B | C |
| --- | --- | --- | --- |
| K1, K2, K3, P33, M8, M10, M14 | solved (common part) | solved | solved |
| K4 cut strips | softened: still two strips | solved: nothing scrolls | solved |
| T5 first task | 590 → 391 | 590 → 347 | 590 → 299 |
| W6 stage | question 2 | question 2 | question 2 |
| X5 thumb reach | search only (question 4) | search only (question 4) | search and tabs |

## Recommendation: B

- B removes the two strips tester T6 read as a defect (T6#9) and gains 44 px on every phone page without a new bar. A keeps the cause of K4 and only decorates it.
- C gains another 48 px at the top and pays 48 px at the bottom: the list shows the same six tasks. Its bar sits where the undo toast, the keyboard and the Dev-Preview hint are. On the desktop the one-row head leaves 123 px at 1440, so at 1280 the tabs already fold.
- B's cost: switching the module on the phone is two taps (title, entry) instead of one. The bottom bar's area buttons and "Mehr" stay.
- FOCUS checklist: fewer elements per screen (module row 9 pills → 0, notes 8 → 3 controls), nothing new that moves, one primary action per view, wording unchanged. What goes: the phone's module row.

## Answers (2026-12-02, maintainer)

1. Direction: **B · short head**.
2. Weather and music: **the stage stays**; title row on plain ground above the picture, the lone icon goes.
3. Planner: **a filled "Einplanen" in the head**; weather, music, device, disk, browser, exchange and passwords deliberately none.
4. Search: **first row of the "Mehr" sheet**, and it stays at the top.

## Questions (asked and answered, see above)

1. **Direction:** B (recommended) · A · C.
2. **Weather and music (W6):** the stage stays, as the picture verdict of round 7 says ("Wetter-Kopf mit Ort bleibt"); its title row stands on plain ground above the picture like every head, the lone icon goes (recommended; in B the module row no longer lies on the picture) · or the picture becomes a band in the page (desktop ≤ 200 px, phone 132 px), which ends the `stage` head variant. The low empty stage is `fix/qa7-pictures` either way.
3. **Planner (P33):** a filled "Einplanen" in the head that opens the existing input (recommended) · or deliberately none, like weather, music, device, disk, browser, exchange and passwords.
4. **Search in thumb reach (X5):** first row of the "Mehr" sheet (recommended) · leave it at the top.
