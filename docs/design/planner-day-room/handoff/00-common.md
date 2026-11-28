# Hand-off 0 – what every package of the day room shares

Read first. Then your own hand-off, the cited section of [CONCEPT](../CONCEPT.md), [COPY](../COPY.md), [A11Y](../A11Y.md). Paths under `web/src/`.

## Two sources of truth, one seam

- **Behaviour** (what a surface holds, what an action writes, order of decisions, states, URL, data): this folder. It is decided; do not redesign it.
- **Look** (layout, spacing, picture, final words): the design chat's documents. Before you start, look for them (`docs/design/` – ask the notes repo `notes/claude-planner-day-room.md` for the folder name). If they exist for your surface, build that look. If they do not exist yet, build the behaviour with the existing building blocks of the planner (`ThingRow`, `DayPage`, the fan, the selection bar, the preview sheet of „Woche vorschlagen“) and no new visual idea – and say so in the PR.
- Where look and behaviour contradict, behaviour wins and you say so in the PR.

## Every package proves (answer point by point in the PR, „Abnahme“)

1. **The four rules** ([CONCEPT-MIGRATION §7](../../planner-rethink/CONCEPT-MIGRATION.md)): `planner/__tests__/staysPut.test.ts` green and unchanged in meaning; every new action is in the planner's action list that the snapshot test walks; every new writing action is one undo entry; a closed preview wrote nothing.
2. **Write spy:** the planner writes only its own tables, `_links`, its settings, its `_meta` keys. A new `_meta` key is named in the spy's allow list and in your PR. Another module's data changes only through that module's `PlannableSource` step.
3. **No new read path:** planner stays `dataApi: false`, no `aiSchema`, no search entry. `accounts` appears nowhere (`modules/accounts/__tests__/exclusion.test.ts` green; add a case when you add a contribution kind or a source member).
4. **No guilt:** no number of days away, no backlog counter, no streak in any string or test fixture ([FOCUS-WORDING](../../FOCUS-WORDING.md)).
5. **The script:** `web/e2e/usecases/wiedereinstieg.spec.ts` re-measured; `IST` updated to the new figures, never loosened; a figure that got worse is either fixed or a named `PRICE` this folder already lists. Sibling scripts that walk the planner (`tag-kippt`, `wochenende`, `kopf-leer`, `planner-rethink`, `planner-hub`, `planner-hub-2`, `planner-counter`) stay green: where the path changed, walk the new path and re-measure; the only allowed price is the one tap „open the day“ before a tick that used to happen in the week view.
6. **Stimulus:** `npm run check:stimulus`; the counts of `d1920--planner` and `p412--planner` in `web/e2e/stimulus-budget.json` do not rise. If one must, stop and ask in the PR.
7. **FOCUS checklist 1–9** ([FOCUS-GUIDELINES](../../FOCUS-GUIDELINES.md)), with „what goes instead“ named.
8. **Accessibility:** the five checks at the end of [A11Y](../A11Y.md).
9. **Two devices:** nothing new is stored per device except `_meta`; a convergence test for every new synced field.
10. `npm run check`, `test`, `e2e`, `check:i18n` green; change note; one bullet per decision in `docs/decisions/plan-day-room.md`; your paragraph under „as built“ in [PACKAGES](../PACKAGES.md).

## Names used across packages

| Name | Meaning |
| --- | --- |
| room | `/planner?day=<date>`; `planner/room.ts` holds its pure parts |
| overview | `/planner?week=<monday>[&span=4][&at=<date>]` |
| next step | first open, non-fixed row of `BoardDay.rows` |
| routines group | `BoardDay.routines`: items with `PlannableItem.recurring` |
| pass | `/planner?pass=1`; `planner/pass.ts` |
| `doneMany` | planner action: each source's `onDone` in one `act()` |
