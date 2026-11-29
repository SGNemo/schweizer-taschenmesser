# Living scenes – packages (order, what runs side by side, common block, "as built")

Prompts: [PACKAGES-PROMPTS](PACKAGES-PROMPTS.md). Each package is one branch and one PR with a stop after it.

## Order

Set with the maintainer on 2026-11-28: the kit, then the overview with the panorama, then planner, habits, clock, ToDos, then the small ideas.

| # | Package | Branch | Needs | Hotspots |
| --- | --- | --- | --- | --- |
| 0 | The setting "Bilder" with the tidy mode "Aufgeräumt", in settings and in the setup – **can start now** | `feat/pictures-setting` | – | `stores/ui.ts`, `pages/settings/AppearanceSection.tsx`, `core/setup/steps`, `strings.ts` |
| 1 | Kit, **all tokens and all registry stubs**, budgets – the weather looks the same | `feat/scene-kit` | 0 | `core/modules/types.ts`, `ui/tokens.css` |
| 2 | Overview: the sky behind the cards, the panorama "Mein Tag", cap rule, picture places, the sign in the card head | `feat/home-pictures` | 1 | `home/Home.tsx`, `home/OverviewHead.tsx`, `home/Home.module.css`, stimulus budget |
| 3 | Planer: the way – **after package 5 of the planner day room** ([planner-day-room](../planner-day-room/PACKAGES.md)) | `feat/planner-way` | 1, 2, day room 5 | – |
| 4 | Gewohnheiten: the garden | `feat/habits-garden` | 1, 2 | – |
| 5 | Uhr: a sky per place | `feat/clock-sky` | 1, 2 | `strings.ts` (clock block) |
| 6 | ToDos: the lake | `feat/todos-lake` | 1, 2 | `strings.ts` (`widgets` block) |
| 7 | Small scenes: packing lists (camp), birthdays (lampions), appointments (birds), music (aurora) | `feat/small-scenes` | 1, 2 | – |
| 8 | Signs: Wochenlast, Downloads, Vorräte | `feat/signs` | 1, 2 | – |
| 9 | Close the round: rules into MODULE-IDENTITY, decisions bullet, delete working documents | `docs/living-scenes-close` | all | `docs/design/MODULE-IDENTITY.md` |

**Side by side:** 0 first (it is small and stands alone), then 1 alone, then 2 alone. After 2: **4, 5, 6, 7 and 8 may all run at the same time; 3 joins them once the planner day room's package 5 is merged** (it gives the day of today as the strip's place and `planToday.done` for the flags). The fence that makes this safe: package 1 has added every token and every spot and sign id as a stub, so a module package edits only (a) its own stub files under `ui/scene/spots/` or `ui/scene/signs/`, (b) its own module's files (manifest `picture`, `picture.ts`, widget, page), (c) its own block in `strings.ts`. Nobody edits `tokens.css`, the registries, `CardPicture`, `SkyTile`, `Panorama`, `pictureKinds`, `Home` or `OverviewHead`; a wish for the kit goes to the notes repo and into a small follow-up PR of its own. 3 (the way, on `todos:next`) and 6 (the lake, on `todos:open`) both touch the ToDos manifest, 3 and 8 (Wochenlast) both the planner module: the later of each pair merges `develop` first. 9 last.

## common

Applies to every package prompt (the prompts cite this anchor).

- **Model and mode:** Claude Opus, unattended: no questions, no stop. Decisions go into the PR under „Für dich entschieden“, open points under „Noch offen“.
- **Read first:** "as built" below; where your prompt differs, the built state wins, and you add your own paragraph (same PR, ≤ 6 lines: what was built differently and why, names of files and functions the next package needs). Lies zuerst „as built“ der Vorgänger und trage deinen Absatz nach.
- **Sources of truth:** [handoff/00-common](handoff/00-common.md), then your handoff and module page. Words from [COPY](COPY.md) are taken literally, German and English. The drawing is `mockups/world.js` (+ `signs.js`): **port it shape by shape, do not redesign**; when the mockup and a text differ, the mockup wins and you say so.
- **The rules** of [RULES-DRAFT](RULES-DRAFT.md) hold in every package; "never" is tested, not promised.
- **Privacy:** no new network destination; `privacy.test.ts`, `exclusion.test.ts` (accounts: no `picture`) stay green; a spot's vars carry no string.
- **Stimulus and guards:** `npm run check:stimulus`. Released by the maintainer in principle (2026-11-27, 2026-11-28): the sky behind the cards and the panorama may raise the overview's values (package 2: one coloured surface, the head's height, one `<svg>`). Every hit is listed under „Ratchet hits“ in the PR and waits for the maintainer's approval; you never set `stimulus-raise`. Ratchet-protected files: keep the checks, append new ones.
- **Start and neighbours:** `npm run chats:status`; announce the hotspots of your row in the notes repo before the first commit.
- **Done:** `npm run check`, `test`, `e2e` green; `check:i18n`; "Every package proves" of handoff/00-common answered point by point in the PR („Abnahme“); FOCUS checklist 1–9 answered – "what goes instead": the grey mark of the card (signs, scenes), the plain head of "Ausführlich" (panorama), the two-word day part (clock); "which situation": a glance at the overview should say how the day stands before reading.
- **Docs:** `.changes/` note (user's view, German and English); one bullet in `docs/decisions/ui-shell.md` (or the module's area file); pictures only in the PR text (1920 and 412, light and dark, beside the mockups); move the line „Lebendige Bilder“ in [CHATS](../../CHATS.md) on to the next package; STATUS one line in its own `docs(status)` PR.
- **Skills:** `design:accessibility-review` against [A11Y](A11Y.md), `design:design-critique` of your screens against the mockups, `review loop` (package 1: `council`, because of the manifest contract); then `file-pr`, `babysit-pr`, `leaving-pr-comments`. Full stop. Never merge.

## as built

(Each package adds its paragraph here.)

**0 – the setting "Bilder" (`feat/pictures-setting`).** `stores/ui.ts`: `PICTURES` (`playful` first = the default of `readChoice`), `usePictures()`, `setPictures`, `lastPictures` (for the palette toggle), `applyPictures` (always sets `<html data-pictures>`; `index.html` sets it before first paint, blocked storage → `playful`), `picturesOff(moduleId)` reads `tm-pictures-off` (JSON list; the switch "Bild zeigen" is not built yet: no module has a picture). The choice UI is `pages/settings/PicturesChoice.tsx` (`PicturesChoice` with `variant: 'rows' | 'cards'`, `PicturesPreview`), used by the folded group `appearance-group-pictures` (first in Darstellung, field `appearance--pictures`) and the setup step `core.look` (`layout/setup/steps/LookStep.tsx`, order 15, `since: 2`, `settledByContinue`; `SETUP_VERSION` is 2). Weather: `WeatherHero`'s `useSceneMode` forces `plain`, `WeatherWidget` takes variant A when tidy; `useSmallScene` is unchanged. Differences from the handoff: the radio rows are native radios in a fieldset of their own (not the checkbox `ChoiceList`), the weather note joins the row's description, the COPY key `settings.focus.picturesLink` lives at `t.focus.settings.picturesLink`, `…tidy.hint` is `…tidyHint` (a key cannot be both a text and a group). It is also the second of the first-run questions (`QUICK_IDS` in `SetupWizard.tsx`; preselected, one tap, so the first run stays within 7 taps); "Auf Standard zurücksetzen" in Darstellung resets it too.

**1 – the kit (`feat/scene-kit`).** `ui/scene/`: `svg.ts` (moved from `draw.ts`; the path edge is `pathLimit()`/`setPathLimit()`), `useSceneEnv` (+ `pictures`), `useSceneMotion`, `SceneSvg`, `useBox`; `ui/weather-scene` re-exports the old names, and `useSceneFit` keeps its text measuring (only the generic box went to `useBox`). `sceneSvg` options `layer(ctx: LayerCtx)`, `crop` and `cropPx` (default `CROP_PX` 336): a crop culls by geometry (`cull.ts` `cullMarkup` + `pruneDefs`, transformed groups and ids are kept), never moves, draws rain, snow, hail and wind via `cropAir` in px. The module layer sits before precipitation and wind, as the texts say; the mockup's `front` hook comes after them (differs, the texts held). Spots `spots/<id>.ts` (`Spot<V>` `{ span, minHeight, layer(vars, ctx, prev) }`, `SpotVars` allows no string), signs `signs/<id>.tsx` (`render(value)`; null = the mark), `viewFor(spot, box)`, `testSpot` (tests only), `skyGrid()` (`testing.ts`) for every package's ceiling tests. Drawing is pure in `pictures.ts` (`spotScene`, `panoramaScene`, `tileScene`); components `CardPicture` (kind from the prop or `PictureKindContext`, which `home` provides with `data-picture`), `CardSign` (`fallback` = the mark), `SkyTile`, `Panorama`; `gate.ts` (`pictureGate`, `kindFor`); `useArrival(vars, visible, moduleIds)` gives `prev` for the one celebration (`data-new`, `.celebrate` 600 ms) only within 3 s of the module's own act: **a module calls `markAct(moduleId)` (`ui/scene/act.ts`) where the user ticks or adds**, never from a timer or a sync. `usePictureVars` drops vars that hold a string (`holdsText`); `null` vars show no picture. `SkyTile` needs `moduleId`. `core/scene/sharedSky.ts`: `useSharedSky`, `skyToneOf`, `SKY_TONE`, `clockSky`. `stores/ui.ts`: `usePictureShown`, `setPictureShown`; the switch is `PictureRow` in `ModuleSettingsPage` (`hasKitPicture`: not for `own`; `hasModulePage` includes such modules). Ceilings and `pictureCost` in `budget.ts`. Tile: the body is left out (not drawn at 60 %) when it would touch the text box.

