# Handoff – common to every package of pictures round 2

Read first: [README](../README.md) (three guiding sentences), [CONCEPT](../CONCEPT.md) (§7: what the maintainer decided; **§6: the two places where this round changes a rule of the living scenes** – the upright shape of a card picture, the count of birthdays; there this round wins), [COPY](../COPY.md), [A11Y](../A11Y.md); from the living scenes: the ten sentences ([README](../../living-scenes/README.md)), [RULES-DRAFT](../../living-scenes/RULES-DRAFT.md) – or the section "Pictures" of [MODULE-IDENTITY](../../MODULE-IDENTITY.md) once that round is closed –, [handoff/00-common](../../living-scenes/handoff/00-common.md) and "as built" in [PACKAGES](../../living-scenes/PACKAGES.md). The mockup is the specification for drawing and layout: **take it literally, port it shape by shape, do not redesign**; for words [COPY](../COPY.md) wins. Pictures of the mockups: `PR=1 node docs/design/pictures-round-2/mockups/render.mjs` → `web/.screens/pictures-round-2/` (numbers: `measure.mjs`).

## What exists and what is new

| Thing | Where today | This round |
| --- | --- | --- |
| a scene's place on a card of ≥ 2 columns | `home/Pictures.css`: the right 44 %, `aspect-ratio 5 / 4` | a picture names its place in the wide place (below): `WidgetPicture.wide?: 'corner' \| 'upright' \| 'none'` (default `corner` = as built) – package 1 adds the field and both new values; everywhere else: the strip, for every value |
| the crop | `ui/scene/view.ts` `viewFor` (≤ 0.8 high to 1 wide) | `viewUp(spot, box)` for a box ≥ `UP_R` (1.6) high to 1 wide and a spot that has `up`: the landscape's whole height, anchored at `up.x1`, never narrower than `up.w` units; taller boxes show more sky (mockup: `upright.js`) |
| a picture on a module page | the habits page (`habits.module.css` `.today`, `.asideStack`) | the same two classes' pattern on the ToDos and people pages, plus a caption line |

## Measures

| What | Value |
| --- | --- |
| **A card's "wide place"** (used everywhere below for "a card of ≥ 2 columns") | exactly the condition under which `home/Pictures.css` gives the corner place today: the card's size is m or l **and** the page container is at least 44rem **and** the viewport is wider than 899 px. Every other card (size s; every size on the phone) has the strip, whatever `wide` says. `Home` knows this before the first paint and keeps it current: from the `page` container's width (a ResizeObserver on that container, read in the layout phase – `Home` does not read it today), the media query `(min-width: 900px)` and the card's size; not from the grid's column count (the cockpit's dense grid has two columns from 36rem already) and not from a measured card. It puts the flag on the card wrapper as a data attribute for `pictureKinds`, `Pictures.css` and the widget |
| Upright picture in the wide place (`wide: 'upright'`) | 184 px wide; from 8 px under the card's top edge to 8 px over its bottom edge, 8 px from the right edge; radius = card radius − 8 px (`--radius-sm`); the card's content keeps the rest: `padding-inline-end: calc(184px + 8px + var(--card-pad))`. The card never gets taller for the picture |
| Its form | the box's own shape decides: ≥ 1.6 high to 1 wide → upright (`viewUp`); lower (a card under about 311 px: the empty state) → the built wide form, sliced to the box (`preserveAspectRatio="xMaxYMax slice"`) |
| No text on it | the picture carries no text and no control; every state it shows is text in the card |
| The body (sun, moon) on the upright form | across: the middle of the picture; down: min(58 units, 0.17 × the view's height) from its top (mockup `scene()`) |
| One column, phone | the built strip: 112 px at the card's foot, inset 8 px (unchanged) |
| Picture on a module page, a row is open (the detail column shows) | at the top of that column, its full width × 250 px, radius `--radius-lg`; 12 px under it the caption line; `var(--space-4)` under that the detail panel (the habits page's `.asideStack`) |
| the same, nothing open, content ≥ 1100 px | a panel 340 × 250 px beside the list (the habits page's `.today`), the caption under it |
| the same, narrower, and phone | a strip of 120 px, full width, the caption under it |
| Caption line | 14 px, the page's muted ink; text left, link (if any) right; no line where the picture shows no state |
| Celebration | the built one, unchanged ([A11Y §4](../A11Y.md)) |

## Tokens

No new token. Lampions and pennants: `--scene-bloom-1…6`, `--scene-thing-lamp`, `--scene-thing-lamp-post` (exist, with their grey twins). No hex outside `tokens.css`; colours pass through the scene's light exactly as in the mockup (`X.C.lit(colour, k)` – keep each `k`).

## Every package proves

1. **Variables as table tests:** each row of its handoff's variables table is a case of the pure `…Vars()` function and of the spot's `layer()` (assert on `data-part` counts) – for both forms where a spot has two.
2. **Rule 3:** no part count falls when only time passes; nothing is drawn for an open thing; the empty state is a picture or no picture, never a hole.
3. **Text:** every state a picture shows is text in the same card or under the same picture, exactly once ([A11Y §1](../A11Y.md)).
4. **Contrast** as [A11Y](../A11Y.md) names it for the package, measured on rendered pixels.
5. **Cost:** elements and bytes under the kit's ceilings for every state × `skyGrid()` ([A11Y §5](../A11Y.md)).
6. **Off:** "Bilder: Aufgeräumt" shows the card or page without any picture and with the count in the text; "Dezent" the sign; "Bild zeigen" off for the module the same as "Aufgeräumt" for its card, its page and its things in the panorama; colour mode "Ruhig" → greys; reduced motion → no celebration.
7. **No string in a picture:** vars carry numbers, booleans and null only; `accounts` has no picture (`exclusion.test.ts` stays green).
8. **Words** from [COPY](../COPY.md) verbatim, German and English (`npm run check:i18n`).
9. `npm run check`, `npm test`, `npm run e2e`, `npm run check:modules`, `npm run check:stimulus` – every stimulus hit named in the PR under „Ratchet hits“ ([A11Y §6](../A11Y.md)); ratchet-protected files: keep the checks, append new ones.
10. Pictures only in the PR text (branch `shots/<topic>`, [howto/pr-screenshots](../../../howto/pr-screenshots.md)): 1920 and 412, light and dark, beside the mockup's picture of the same state; invented data.

## Fences (what a package does not touch)

- Only package 1 edits the kit (`ui/scene/**`), `core/modules/types.ts`, `home/Pictures.css`, `home/pictureKinds.ts`, `home/layout.ts`. Packages 2–4 use what it built; a wish for the kit goes to the notes repo and into a small follow-up PR. One exception: package 3 edits its own spot file `ui/scene/spots/party.ts`.
- `ui/tokens.css`: nobody.
- `web/src/strings.ts` and the English catalogue: each package inside its own module's block (`widgets` block: package 1 only).
- `ui/weather-scene/**`: nobody – the weather must look the same after every package (its screenshot tool, before / after).

## Not in any package

Text on any picture · motion beyond the built celebration · a picture for `accounts` · network requests · tones, frames or shadows on cards · the planner's way (living scenes, package 3 – its own prompt) · cockpit, music, the strip's place on stretched one-column cards (`fix/pictures-followup`).
