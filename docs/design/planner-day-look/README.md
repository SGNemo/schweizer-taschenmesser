# Planner day look – how the planner's day room, overview, pass and closing look

The behaviour is set in [planner-day-room](../planner-day-room/README.md) (maintainer's brief of 2026-11-28; built in its packages 1a–5). **This round decides the look only: layout, picture and final words.** Where a behaviour could not be laid out it is reported there, not changed here. Design round – nothing here is product code.

**State: designed; questions to the maintainer open.**

| File | What |
| --- | --- |
| [LOOK](LOOK.md) | layout and measures of the room, the overview, the pass, the closing sheet, the "Heute" card; the rules of the look |
| [COPY](COPY.md) | final words: which ids of the working copy change, which words the look adds |
| [TARGETS](TARGETS.md) | the two numbers for the measuring script (rows in the first view, the routines line), contrast, targets, stimulus counts |
| [HANDOFF](HANDOFF.md) | which build package of the day room finds its look where |
| `mockups/` | pages, `render.mjs`, `measure.mjs` (pictures and numbers go to `web/.screens/planner-day-look/`, never into the repo) |

The way picture (the walker, cairns for what was done, the evening fire) is the planner's scene from [living-scenes](../living-scenes/modules/planner.md); its drawing lives in `../living-scenes/mockups/world.js`.
