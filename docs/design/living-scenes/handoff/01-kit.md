# Handoff 1 – the kit, the setting, tokens, stubs (no visible change)

Concept: [CONCEPT-KIT](../CONCEPT-KIT.md). After this package the weather page, card and porthole look the same pixel for pixel (the weather screenshot tool before/after), and nothing else shows a picture yet.

| Part | Do |
| --- | --- |
| `web/src/ui/scene/` | `useSceneEnv`, `useSceneMotion`, `SceneSvg`, `useBox`, `svg.ts` moved from `ui/weather-scene`, re-exported there under the old names |
| `sceneSvg` options | `layer?: (ctx) => string` (ctx: `lit`, `mix`, `el`, `circ`, `pts`, `radial`, state, palette – the mockup's `X`), drawn before `precip` and `wind`; `crop?: ViewBox` with culling of parts outside it; precipitation and wind in the crop's scale |
| `ui/scene/spots/`, `ui/scene/signs/` | `viewFor(span, box)` with the 0.8 shape cap and `minHeight`; `Spot<Vars>` `{ span, minHeight, layer(vars, ctx) }`; the registries with **every id of the round as a stub that draws nothing**: spots `way`, `lake`, `garden`, `camp`, `party`, `wire`; signs `weekBars`, `arrowBand`, `shelf`, `ring`, `ticks`; plus a test spot used only in tests |
| `ui/scene/` components | `usePictureVars(widgetKey)`, `CardPicture`, `CardSign`, `SkyTile` (horizon, `bodyZone`, `textBox` rule of [A11Y §2](../A11Y.md), `aurora`), `Panorama` (asks every enabled step-2 picture for its vars; with stubs it is the plain landscape) |
| Celebration | the kit's one mechanism: a spot marks the part that is new against the last drawn vars (`data-new`), the kit animates it once (< 0.7 s, transform and opacity), never on first draw, never with reduced motion |
| `core/scene/sharedSky.ts` | `useSharedSky()` (level full, no event, the moon switch), `skyToneOf(state)` as the total table |
| `core/modules/types.ts` | `WidgetDef.picture { step, spot?, sign?, vars?, own? }` (hotspot: say so in the draft PR's first line); `weather:today` gets `{ step: 2, own: true }`; `checkModules` rule per [CONCEPT-KIT §4](../CONCEPT-KIT.md) |
| Tokens | all of the round ([00-common](00-common.md)) |
| Setting | `tm-pictures` (`off | calm | playful`, default `playful`), `tm-pictures-off`; `<html data-pictures>`; Einstellungen → Darstellung "Bilder" + per-module "Bild zeigen" + the link in "Fokus & Aufmerksamkeit"; words: [COPY §1](../COPY.md) |
| Budgets | a unit test helper `pictureCost(svg)` (elements, bytes) and the ceilings as constants; `docs/howto` one line |

Edge cases: no weather place → `defaultScene` by the clock; storage blocked → default `playful`; a spot id unknown to the kit → no picture, a dev warning; a `vars` hook that throws → no picture, logged once.

Not here: the page tone, the panorama on the page, the cap rule, the head swap, any drawing, any card change.
