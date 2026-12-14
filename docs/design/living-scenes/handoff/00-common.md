# Handoff – common to every package

Read first: [README](../README.md) (the ten sentences), [MODULE-IDENTITY "Pictures"](../../MODULE-IDENTITY.md#pictures), [CONCEPT-KIT](../CONCEPT-KIT.md), [COPY](../COPY.md), [A11Y](../A11Y.md). The mockup is the specification: **port it shape by shape, do not redesign.** Pictures of the mockups: `PR=1 node docs/design/living-scenes/mockups/render.mjs` → `web/.screens/living-scenes/`.

## Measures

| What | Value |
| --- | --- |
| Scene on a card of ≥ 2 columns | the right 44 % of the card's width, inset 8 px from the card's top and right edge, radius = card radius − 8 px (≥ 8); its height is at most 0.8 × its width – a taller card leaves plain card under it; content in the left 56 % with the card's padding |
| Scene on a one-column card, phone | a strip under the content, inset 8 px left, right and below, same radius: 112 px, or higher when the spot's things need it at that width (`spot.minHeight` in scene units × the picture's scale) |
| Scene on a module page | a panel of 340 px width beside the first block at ≥ 1100 px content width (shape as above); a strip of 120 px, full width, above it below that |
| Crop | `viewFor(span, box)` (mockup: `viewFor(spot, box)` in `world.js`): width = the spot's `span`, height = span × min(0.8, box h / box w), foot at the landscape's foot; a strip lower than `minHeight` widens to the left; `preserveAspectRatio="xMaxYMax slice"` |
| Panorama | desktop: the content's width × 240 px, card radius, the right 1240 units of the landscape, quiet third at the left with the head's text; phone: full width × 168 px, card radius, the landscape's right part at scale ≈ 0.52, no text on it |
| Sign | 32 × 32 px at the end of the card head, drawn by `Home` in place of the 22 px `SignatureMark`, one hue |
| Sky tile | the tile's whole background: sky, body in the right 40 % (`bodyZone`), a two-tone ridge along the foot; text in the sky's ink on plain sky only ([A11Y §2](../A11Y.md)) |
| Page tone | light `color-mix(in srgb, var(--tone) 22 %, var(--bg))`; dark and the page inks: [A11Y §1](../A11Y.md). Cards are never toned |
| Celebration | the one new thing, < 0.7 s, transform and opacity only, ease-out; none with reduced motion ([CONCEPT-KIT §6](../CONCEPT-KIT.md)) |
| Tone change | 600 ms `background-color`; none with reduced motion |

## Tokens (hotspot `web/src/ui/tokens.css`: only package 1 touches it)

Package 1 adds all of them at once; the names are binding (the mockup's own names differ):
- Day tones `--tone-day | golden | dusk | night | overcast | rain | snow`, light and dark values, `--tone` set from `[data-sky-tone]`; page inks `--text-muted-on-sky`, `--text-3-on-sky` (values: [A11Y §1](../A11Y.md)).
- Module things: every entry of the block `P` in `mockups/world.js` → `--scene-thing-<name>`; `FLOWERS` → `--scene-bloom-1…6`; each with a `--scene-grey-*` twin (a missing grey draws black – `draw.test.ts` checks).
- No hex outside `tokens.css`; colours pass through the scene's light exactly as in the mockup (`X.C.lit(colour, k)` – keep each `k`).

## Every package proves

1. **Variables as table tests:** each row of the module page's table is a case of the pure `…Vars()` function (datum → vars) and of the spot's `layer()` (vars → which parts are drawn: assert on `data-part` counts).
2. **Rule 3:** a test walks the state space (nothing done … all done, old data, a long pause) and asserts that no part count falls when only time passes, and that no part exists for an open thing beyond its quiet form.
3. **Contrast** per state as [A11Y](../A11Y.md) names it (signs ≥ 3:1 on every tone; clock text on every band).
4. **Cost:** elements and bytes per picture under the ceilings ([A11Y §4](../A11Y.md)), counted in a test.
5. **Off:** "Bilder: Aufgeräumt" renders the card exactly as before the package (snapshot of the old DOM for the card); colour mode "Ruhig" → greys; `prefers-reduced-motion` → no celebration.
4a. **Celebration:** the module calls `markAct(moduleId)` (`ui/scene/act.ts`) when the user ticks, adds or completes (after any confirmation, before the write starts); without it nothing arrives (a test: act → `data-new`, no act → none).
5a. **Panorama:** the module's things appear in the panorama from the same vars (a test: vars → the spot's `data-part` counts inside the panorama), and leave it with "Bild zeigen" off.
6. **No string in a picture:** the spot's `Vars` type has no string field; `accounts` has no `picture` (`exclusion.test.ts`).
7. `npm run check`, `npm test`, `npm run e2e`, `npm run check:stimulus` inside the frame the maintainer released (every hit is named in the PR and waits for the maintainer's approval).
8. Pictures only in the PR text (branch `shots/<topic>`), invented data.

## Not in any package

Motion beyond the celebration · sounds · pictures in notifications · a picture for `accounts` · network requests · tones, frames or shadows on cards · changing the weather's look.
