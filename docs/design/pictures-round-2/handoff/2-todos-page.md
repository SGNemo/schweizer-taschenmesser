# Handoff 2 – the lake on the ToDos page

[0-common](0-common.md) first. Concept: [CONCEPT §3](../CONCEPT.md). Mockup: `mockups/p2-pages.html?page=todos` (the page at 1920 and 412; the row `#states`). Words: [COPY §2](../COPY.md). Needs package 1 merged (the same module's files and the card's `picture` entry on `todos:next`).

## What is built

The lake stands on the page `/todos` in every view except "Board", in the built **wide form** – the same spot, variables and drawing as the card (`<CardPicture widgetKey="todos:next" kind="scene" />`, exactly as the habits page places its garden; no figure on it).

| Page state | Where | Size |
| --- | --- | --- |
| split view, a ToDo is open (the default: the first row fills the detail column) | at the top of the detail column, above `TaskDetail` – the habits page's `.asideStack` | the column's width × 250 px, `--radius-lg` |
| split view, the detail was closed; content ≥ 1100 px | a panel beside the list – the habits page's `.today` grid | 340 × 250 px |
| every other width – the detail closed and the content under 1100 px, a page narrower than the split view, the phone | a strip after the row "Als Nächstes" (`TodayCard`), before the filter chips | full width × 120 px |
| view "Board" | none | – |

`SplitView` renders its aside in an absolutely placed, scrolling inner box (`.splitAsideInner`): the picture and its caption scroll with the detail, as on the habits page.

## Variables

`LakeVars` of the module's `picture.ts`, unchanged – one boat per top-level ToDo completed today, at most seven; lanterns and the star figure with the sky. The page's own filters (list, person, tag, view) do not change the picture: it is the day's count, as on the card.

## The caption (every state the picture shows is text beside it)

| `doneToday` | Caption | Link |
| --- | --- | --- |
| 0 | none – no line, no reserved space | – |
| ≥ 1 | `widgets.todosDoneToday(n)` – the true number, also above seven | `todos.picture.link` → the tab "Erledigt" (`?view=done`); not shown while that tab is open |

12 px under the picture, 14 px, the page's muted ink, text left and link right; the link's target is 44 px high.

## Off, cap, cost

- "Bilder: Aufgeräumt" and "Dezent", "Bild zeigen" off for ToDos, colour mode "Ruhig": as the habits page behaves today (no picture and no caption; greys). The page is not the overview: no scene cap applies (`kind="scene"`).
- The picture is drawn only near the viewport and not while hidden (`CardPicture` does this).
- Stimulus: [A11Y §6](../A11Y.md) – icons +1, links +1, first-screen actions +1 (the caption's link), phone height about +150 px; inside the bands, named in the PR all the same.

## Tests

1. The four page states above: the picture's place and size (jsdom for the structure; e2e at 1920 with a row open, with the detail closed, and at 412).
2. Caption: none at 0; the number and the link from 1 on; the link absent on the tab "Erledigt"; the number above seven.
3. A tick on the page lets the boat sail in; an un-tick does not. Today `markAct('todos')` is called by the two widgets and `PlanPanel` only – add the one call where the page's rows tick a ToDo done (never on un-tick, sync or load), as the card does.
4. The off switches; "Board" shows nothing.
5. `e2e` contrast of the caption on the page background, both themes (≥ 4.5).
6. `check:stimulus` on `d1920--todos` and `p412--todos`.

## Edge cases

The empty page (no ToDo: the `EmptyState` – no picture beside it; the still lake appears with the first ToDo) · a long detail (the picture scrolls away with it) · the page narrower than 1100 px but wider than the split threshold with the detail closed (strip) · the focus round running (nothing changes) · midnight (the count and the caption follow the date at the minute tick).

## Not here

A figure on the page's picture · a picture in "Board", in the focus screen or in a ToDo's detail · any change to `TodayCard`, the tabs or the list · the card (package 1).
