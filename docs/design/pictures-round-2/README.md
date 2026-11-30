# Pictures round 2 – ToDos upright, one ToDo card, pictures on the ToDos and people pages, a look through every picture

Brief (maintainer, 2026-11-29): "Weiß noch nicht, ob mir die Bilder alle gefallen. Bei ToDos in der Übersicht wirkt das Bild oben rechts im Eck so platzverschwendend – hier muss eine Hochkant-Idee sein. Es gibt gerade zwei ToDo-Module, das sollte nicht sein: entweder ein großes, oder schauen, was man da ändern kann. Die Grafik in ToDos fehlt im Modul generell. Grafik im Personen-Modul fehlt auch." Design round only – **nothing here is product code.** It builds on the living scenes ([living-scenes](../living-scenes/README.md)) and their drawing.

**State: designed; ready for the packages** ([PACKAGES](PACKAGES.md)) once `fix/pictures-followup` is merged. The maintainer answered the stop on 2026-11-30: the recommendation on every question – direction A (the pure picture band), one ToDo card, the sheet as recommended ([CONCEPT §7](CONCEPT.md)).

| File | What |
| --- | --- |
| [ANALYSIS](ANALYSIS.md) | the built state measured: the two ToDo cards, every picture against three questions, the two pages |
| [CONCEPT](CONCEPT.md) | the drafts: the upright form in two directions, the one ToDo card, both pages, lampions that read more, the sheet, what changes in the rules |
| [COPY](COPY.md), [A11Y](A11Y.md) | every word (de, en); where the count stands, motion, ceilings, stimulus |
| `handoff/` | `0-common` first, then one per package |
| [PACKAGES](PACKAGES.md) | order, what may run side by side, the prompts, "as built" |
| `mockups/` | `upright.js` (the drawing of the upright form: places of the boats, the climbing star figure, the round-2 lampions, `viewUp`), `cards2.js`, `round2.css`, pages `p2-todos-card.html` (the one card: states, skies, variants, the tick), `p2-pages.html` (both module pages), `p2-more.html` (birthday card, calendar card), `p2-sheet.html` (the sheet of the stop), `render.mjs`, `measure.mjs` |

## Guiding sentences (added to the ten of the living scenes)

1. **No picture wastes space:** it stands where the card has air anyway, or it carries content itself. A picture in the corner beside a list is neither.
2. **One module, one card, as the rule:** two cards only when they answer two different questions and that is clear at a glance.
3. **The picture on the page and in the card are the same picture** in two sizes.

## Running the mockups

`node docs/design/pictures-round-2/mockups/render.mjs` (everything; `ONLY=`, `PR=1` as in the living-scenes round) and `measure.mjs` write to `web/.screens/pictures-round-2/` – pictures and numbers never go into the repo. The pages load the earlier rounds' drawing (`../living-scenes/mockups/world.js`, `cards.js`, `shell.js`, `mock.css`, …, and `../weather-scenes-2/mockups/scene.js`, `palette.js`): **those files must stay until this round closes** – the living scenes' closing package (9) deletes its working documents only after that. The sheet and one comparison row show screenshots of the built app from `web/.screens/pictures-round-2/ist/`; without them those tiles are empty.

## Neighbours and consequences

- `fix/pictures-followup` (bugs, cockpit, music): nothing of it is designed here; two things seen on the way are in [ANALYSIS §2](ANALYSIS.md). Every package of this round starts after it is merged.
- Living scenes, package 3 (the planner's way on the card "Heute", not built): with one ToDo card that carries the lake, the way needs another place. Its prompt must be rewritten before that chat starts.

Sample data: invented names only (the app's seed and the states of `ist/`), Tuesday 2026-09-29.
