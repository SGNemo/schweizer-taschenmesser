# Handoff 1 – the one ToDo card with the upright lake

[0-common](0-common.md) first. Concept: [CONCEPT §1, §2](../CONCEPT.md). Mockup: `mockups/p2-todos-card.html` (ids `card`, `states`, `skies`, `variants`, `tick`, `narrow`, `fallback`); drawing: `mockups/upright.js` (`UP.lake`, `lakeUp`, `viewUp`); card: `mockups/cards2.js` `todoCard`. Words: [COPY §1](../COPY.md). Numbers: [A11Y §1, §4, §5](../A11Y.md).

## 1. The card

One widget, key `todos:next` (stays, so saved overviews keep working), title `t.todos.title`. The widget `todos:open` and `OpenTasksWidget.tsx` go; what they did moves into `NextWidget.tsx`.

| Block | Shown when | Content | Source |
| --- | --- | --- | --- |
| line | `timeToNext` on and an appointment is ahead; today's appointments when the agenda block is not on the page | as built | `buildToday().until`, `.appointments` |
| JETZT DRAN (`focus.next.title`, small caps) | `nextOne` on | title, list and estimate, "Anfangen · n Min" (the card's one filled action; phone: `useCardActionVariant`), "Später", ⋯ – as built | `buildToday().next` |
| hairline | between any two blocks | | |
| HEUTE (`focus.plan.title`) | `dayPlan` on, size ≠ s | the plan's rows with checkbox and estimate; "Noch Platz für …" with "Aus den offenen wählen" or "n Dinge reichen für heute."; the plan's own "+ n weitere" for planned ToDos beyond its rows (`focus.plan.more(plan.hidden)`) stays – all as built, **without** the line "Erledigt heute: n" | `planRows`, `plan` |
| DANACH (`widgets.todosAfter`) | there is an open ToDo that is not shown above | after the label " · " + `todosSummary` / `todosSummaryCalm` (the counts of **all** open and overdue, as "Offene ToDos" showed them); then the open ToDos in the order of the old card (`isActionable`, `compareTasks`) **without** the one under JETZT DRAN and every planned ToDo (the plan's rows and its hidden ones): 3 rows, 5 when the card is at least 1000 px wide; each with checkbox and the due label of the old card (calm: a plain date instead of the overdue tone); then `widgets.more` (plain text, not a link) with the number of open ToDos the card shows nowhere – planned ones are never counted here | `taskRepo.active()` as in `OpenTasksWidget` |
| Tag abschließen, week | as built (`eveningWrapUp` from `EVENING_HOUR`, `weekReview`), size ≠ s | as built | |
| empty | no ToDo at all and nothing in the line | the words as built (`focus.next.empty` + action) – **and the still lake beside them** (the low card: wide form; mockup `#states` "leer"). `WidgetBody` renders only its empty state when `isEmpty`, so the picture stands outside it, as `OpenTasksWidget` placed it | |

- **No ToDo twice.** A row ticked in DANACH or HEUTE behaves as in the old cards (undo toast in HEUTE as built; `markAct('todos')` on a tick, never on an un-tick).
- **Both focus parts off** (`nextOne` and `dayPlan`): the card is the line (where `timeToNext` and the appointments call for it, as built) and the DANACH block, five rows. The hint `focus.next.off` no longer appears in the card.
- **Narrow** = every card that is not in the wide place (0-common "Measures": size s, and every size on the phone). Content and picture switch together on that one condition: the line, JETZT DRAN and one line: `todosSummary…` + " · " + `todosDoneToday(n)` (from 1 on) with the link `widgets.todosAll` (to `/todos`) at its end; no HEUTE, no DANACH rows. The strip at the foot.
- "Werte ausblenden" (`useAmountMask`) covers every ToDo title in the card, as in "Heute" today.
- The calm home view ("Ruhig") keeps showing this card; it has no scene there (cap 0): its kind is `sign`, so the head shows the ticks sign; the count stands in the text as everywhere.

## 2. Where the day's count stands (always text, exactly once, never at 0)

| Situation | Place | Text |
| --- | --- | --- |
| HEUTE shows | after "Heute" | " · " + `widgets.todosDoneShort(8)` |
| HEUTE does not show, DANACH does | after "Danach" (after the summary) | " · " + `widgets.todosDoneToday(8)` |
| neither shows (e.g. the day plan off and nothing open) | a line of its own under the JETZT DRAN block ("Alles erledigt. …"), or first in the body after the line when that block is off too | `todosDoneToday(8)` |
| narrow | in its one line | `todosDoneToday(8)` |

The same in every picture setting ("Verspielt", "Dezent", "Aufgeräumt") – the picture carries no text. The count is `dayPlan().doneToday` (top-level ToDos completed today), as the lake's.

## 3. The picture

Manifest: `todos:next` gets `picture: { step: 2, spot: 'lake', sign: 'ticks', wide: 'upright', vars: () => import('./picture') }` (the entry that stood on `todos:open`). `modules/todos/picture.ts` is unchanged: `LakeVars = { done: 0…7, sign: 0…3 }`.

| Datum | Upright form (new) | Wide form (built; strip, short card, page) |
| --- | --- | --- |
| `done` 1…7 | boats at `UP.lake.slots` – `[1226,294] [1284,276] [1247,279] [1217,281] [1266,269] [1229,268] [1253,299]` – drawn far to near (by y), same shapes and scale rule as built (`k = 1.7 × (0.8 + (y − 274) / 60)`), colours by index as built | `LAKE_SLOTS`, unchanged |
| golden hour, dusk, night | a lantern per boat, as built | unchanged |
| a night that shows stars (as built: dark, cover < 3, nothing falling, no fog) | stars at `UP.lake.stars` – `[1214,208] [1246,190] [1280,200] [1262,166] [1226,152] [1254,128] [1286,140]` – joined in this order, mirrored at `UP.lake.mirror` – `[1214,300] [1246,297] [1280,298.5] [1262,293.5] [1226,291.5] [1254,288] [1286,289.5]`; sizes, glow, opacities as built | `LAKE_STARS`, unchanged |
| 0 | the still lake under the summit | unchanged |

`lake.up = { x1: 1300, w: 104 }`. The sail-in (`SAIL_IN` 70, `data-new='sail'`) is unchanged; in the upright form the boat starts beyond the crop's left edge and sails into view (mockup `#tick`: not yet visible at 0 ms, half in at about 300 ms).

## 4. Kit and overview (this package only)

1. `core/modules/types.ts` (hotspot: say so in the draft PR's first line): `WidgetPicture.wide?: 'corner' | 'upright' | 'none'`.
2. `ui/scene`: `Spot.up?: { x1: number; w: number }`; `viewUp` in `view.ts` (port of the mockup's; `UP_R = 1.6`); `spotScene` picks the form from the box and tells the layer (`SpotCtx.form: 'wide' | 'upright'`); the lake reads it. A spot without `up` always takes `viewFor`.
3. The body (sun, moon) on the upright form: 0-common "Measures". Nothing in `ui/weather-scene/**` changes: the upright form needs only what `sceneSvg` offers today (`crop`, `cropPx`, `bodyAt`, `layer`); the weather and the panorama are pixel-equal before and after.
4. `Home` computes each card's "wide place" (0-common: container width and media query, kept current on resize – not the column count it reads once today) and puts it on the card wrapper; `pictureKinds`, `Pictures.css` and the widget's narrow form read that one flag.
5. `home/Pictures.css`: the upright place (0-common "Measures") for `[data-picture='scene']` cards in the wide place whose picture says `upright`, keyed on data attributes of the card wrapper; the `corner` rules stay for the others; the strip rules stay for one column and the phone.
6. `home/pictureKinds.ts`: `wide: 'none'` on a card **in the wide place** (0-common "Measures") gives kind `none` and takes no place in the cap; everywhere else the card is a scene with its strip as today. The size class alone (`effectiveSize`) is not enough – a size-l card is one column on the phone – so `pictureKinds` gets the flag of point 4 per card; `withFoldedPicture` and its use in `Home.tsx` go, with the line `<CardPicture widgetKey="calendar:today" />` in `NextWidget.tsx`. The calendar's appointments stay folded into the card as rows (`FOLDED_INTO_TODAY`, unchanged).
7. `home/layout.ts`: `LEGACY_WIDGET_KEYS['todos:open'] = 'todos:next'`, in the home and the cockpit scope, with these outcomes (a table test):

| Saved layout | After |
| --- | --- |
| both in `order` | the one card at `todos:next`'s place |
| only `todos:open` in `order` | the one card at its place |
| `todos:next` hidden, `todos:open` shown | shown (a ToDo card was wanted) |
| both hidden | hidden |
| `sizes` | `todos:next`'s; else `todos:open`'s |
| `pinned` | pinned if either was |

## 5. States (all in the mockup)

leer · wenig · viel (12: seven boats, "12 erledigt") · 0 erledigt · Tagesplan aus · beide Fokus-Teile aus · Abends · große Karte (≥ 1000 px: five rows) · narrow at 0, 2, 8 and night 7 · "Aufgeräumt" · "Dezent" · eleven skies in both themes · the tick (three stills).

## 6. Edge cases

Un-ticking (the boat and the count follow at once, no animation) · midnight (the count starts again with the date, at the minute tick, without animation) · the planner off (`planMarks` as built) · no appointment (no line) · 200 % text size (the content column wraps; the picture keeps its 184 px) · a card taller than 3.1 × 184 px (more sky above the summit: the sky fills it) · the card dragged to one column (strip) · the cockpit (cap 2) · the cockpit's dense grid, where a size-m card in the wide place is at its narrowest about 595 px wide (three columns): the full card with the upright picture, its content column then about 355 px – rows may wrap, nothing is cut · "Bild zeigen" off for ToDos (no picture, the count in the text, no boats in the panorama) · sub-tasks never count.

## 7. Tests that name the old cards

To move or rewrite (the list is from a search on 2026-11-30; search again): unit – `todos/__tests__/nextWidget.test.tsx`, `todos/__tests__/lake.test.tsx` (the manifest case "Heute keeps no picture" turns round), `home/home.test.tsx`, `home/layout.test.ts`, `home/pictureKinds.test.ts`, `layout/WidgetErrorBoundary.test.tsx`; e2e – `home`, `core`, `cockpit`, `today`, `focus`, `modules` and the specs that only read `widget-todos:next`.

**Ratchet-protected**, each change is a hit to list in the PR for the maintainer's approval:

| File | What |
| --- | --- |
| `e2e/identity.spec.ts` (hue of the card `todos:open`) | the key becomes `todos:next`, nothing else |
| `e2e/seed/living-signs-hue.seed.spec.ts` (`['todos:open', 'ticks']`) | the key becomes `todos:next` |
| `e2e/seed/seed.spec.ts` (lists both keys) | the entry `todos:open` is deleted (not renamed – the other is already there) |
| `e2e/calm.spec.ts`, `e2e/overview-head.spec.ts` | **stay as they are and must stay green** (calm asserts that `todos:open` is absent, which stays true) |
| `scripts/lib/checkModules.ts` (`NO_FALLBACK_SIGN` names `todos:next`) | untouched: the entry is harmless once the widget has a sign |

## 8. Not here

The ToDos page (package 2) · lampions, the people page (3) · the calendar's manifest line `wide: 'none'` (4 – this package only builds the value) · the planner's way · any change to the focus screen, the planner or the calendar's own card.
