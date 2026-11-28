# Hand-off 0 – what every package of the day room shares

Read first. Then your own hand-off, the cited section of [CONCEPT](../CONCEPT.md), [COPY](../COPY.md), [A11Y](../A11Y.md). Paths under `web/src/`.

## Two sources of truth, one seam

- **Behaviour** (what a surface holds, what an action writes, order of decisions, states, URL, data): this folder. It is decided; do not redesign it.
- **Look** (layout, spacing, picture, final words): the design chat's documents. Before you start, look for them (`docs/design/` – ask the notes repo `notes/claude-planner-day-room.md` for the folder name). If they exist for your surface, build that look. If they do not exist yet, build the behaviour with the existing building blocks of the planner (`ThingRow`, `DayPage`, the fan, the selection bar, the preview sheet of „Woche vorschlagen“) and no new visual idea – and say so in the PR.
- Where look and behaviour contradict, behaviour wins and you say so in the PR.

## Every package proves (answer point by point in the PR, „Abnahme“)

1. **The four rules** ([CONCEPT-MIGRATION §7](../../planner-rethink/CONCEPT-MIGRATION.md)): `planner/__tests__/staysPut.test.ts` green and unchanged in meaning; every new action is in the planner's action list that the snapshot test walks; every new writing action is one undo entry; a closed preview wrote nothing.
2. **Write spy, by key:** the planner writes only its own tables, `_links`, its settings and the device-local keys of the table below. Today's spies allow the whole `_meta` table (`planner/__tests__/kindAction.test.ts:92`); package 1a adds a helper that spies **per key** (`planner/__tests__/metaSpy.ts`), and every package uses it and adds its keys to it. Its base allow-list is what exists today – the planner's own keys (`planner.lastRun`, `planner.start`, the day pick `DAY_KEY`, `planner.overload.toastWeek`, `planner.topic.*`, …: collect every `*_KEY` the module writes) and, for a round, core's `FOCUS_SESSION_KEY` (`core/focus/state.ts:22`; a core key, it may hold a title as today). Another module's data changes only through that module's `PlannableSource` step.
3. **No new read path:** planner stays `dataApi: false`, no `aiSchema`, no search entry. `accounts` appears nowhere (`modules/accounts/__tests__/exclusion.test.ts` green; add a case when you add a contribution kind or a source member).
4. **No guilt:** no number of days away, no backlog counter, no streak in any string or test fixture ([FOCUS-WORDING](../../FOCUS-WORDING.md)).
5. **The script:** `web/e2e/usecases/wiedereinstieg.spec.ts` re-measured; `IST` updated to the new figures, never loosened; a figure that got worse is either fixed or a named `PRICE` this folder already lists. Sibling scripts that walk the planner (`tag-kippt`, `wochenende`, `kopf-leer`, `planner-rethink`, `planner-hub`, `planner-hub-2`, `planner-counter`) stay green: where the path changed, walk the new path and re-measure; the only allowed price is the one tap „open the day“ before a tick that used to happen in the week view.
6. **Stimulus:** `npm run check:stimulus`; the counts of `d1920--planner` and `p412--planner` in `web/e2e/stimulus-budget.json` do not rise. If one must, stop and ask in the PR.
7. **FOCUS checklist 1–9** ([FOCUS-GUIDELINES](../../FOCUS-GUIDELINES.md)), with „what goes instead“ named.
8. **Accessibility:** the five checks at the end of [A11Y](../A11Y.md).
9. **Two devices:** nothing new is stored per device except `_meta`; a convergence test for every new synced field.
10. `npm run check`, `test`, `e2e`, `check:i18n` green; change note; one bullet per decision in `docs/decisions/plan-day-room.md`; your paragraph under „as built“ in [PACKAGES](../PACKAGES.md).

## Device-local keys (never synced, never a planner table; hold keys, dates and booleans – never a title)

| Key | Holds | Written | Package |
| --- | --- | --- | --- |
| `planner.roomFold` | date whose „n weitere“ is unfolded | his tap | 1a |
| `planner.routinesFold` | date on which the group is unfolded | his tap | 2a |
| `planner.routinesOffer` | the offer line was closed | ✕ | 2a |
| `planner.passKnown` | set of listed keys (entity prefix for occurrence keys) | end of a pass · ✕ of the offer · leaving the planner page while no offer stands and no draft exists | 3 |
| `planner.passDraft` | step and ticked keys | his taps in the pass; cleared at its end | 3 |
| `planner.passDismissed` | keys he has seen and left: those that counted at ✕, those still lying at the end of a pass, those left by „Liegen lassen“ | ✕ · end of a pass · „Liegen lassen“ (package 5) | 3 |
| `planner.closedDay` | date of the closed day | „Tag abschließen“ / „Wieder aufmachen“ | 5 |

A stored date that is not today is read as stale; nothing writes or clears these at midnight, at app start or on tab focus. The only write without a tap on a control is `planner.passKnown` on leaving the page, under the condition in its row.

## Names used across packages

| Name | Meaning |
| --- | --- |
| room | `/planner?day=<date>`; `planner/room.ts` holds its pure parts |
| overview | `/planner?week=<monday>[&span=4][&at=<date>]` |
| next step | first open, non-fixed row of `BoardDay.rows` |
| routines group | `BoardDay.routines`: items with `PlannableItem.recurring` |
| pass | `/planner?pass=1`; `planner/pass.ts` |
| `doneMany` | planner action: each source's `onDone` in one `act()`, all or nothing |
| `planToday` | the contribution kind the „Heute“ card reads (package 4) |
