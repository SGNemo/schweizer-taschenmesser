# Living scenes – the scene kit (package 1)

What is lifted out of `web/src/ui/weather-scene` so that any module can show a picture, the contract a module uses, and what happens without data. The crop rule (the motif is large: a picture is at most 0.8 high to 1 wide) is `viewFor` in [handoff/00-common](handoff/00-common.md). The weather must look the same afterwards. Drawing: `mockups/world.js`. Measures: [handoff/00-common](handoff/00-common.md). Words: [COPY](COPY.md).

## 1. Four kinds of picture

| Kind | What | Text on it? |
| --- | --- | --- |
| **Panorama** | the whole landscape in the overview's head with every module's things at their spot ([CONCEPT-HOME §3](CONCEPT-HOME.md)) | greeting and date, in the sky's ink, on its quiet side |
| **Scene** (step 2) | a crop ("spot") of the landscape with one module's things, under the shared sky | no – it stands beside or under the content |
| **Sky tile** (step 1) | sky and body over a low far ridge (the weather's level "Schlicht" plus a horizon) | yes – on plain sky only, never over a star, the body or its glow |
| **Sign** (step 1) | a 32 px drawing in the module's hue at the end of the card head, reading one datum | no |

Step 0 is no picture. Colour on the overview is the sky behind the cards ([CONCEPT-HOME §2](CONCEPT-HOME.md)).

## 2. What moves from the weather into the kit

New folder `web/src/ui/scene/` (the kit). `ui/weather-scene` keeps its public names and re-exports what moved, so no caller changes.

| Today | In the kit | Change |
| --- | --- | --- |
| `useSceneEnv` (theme, calm) | `ui/scene/useSceneEnv` | also reads the setting "Bilder" (§5) |
| `useSceneMotion` (5 s, pause when hidden or unseen) | `ui/scene/useSceneMotion` | none; no module picture uses it in version 1 |
| `WeatherScene` wrapper (one `<svg>`, colour vars, fade) | `ui/scene/SceneSvg` (generic: `{ viewBox, vars, inner }` in → svg out); `WeatherScene` becomes a thin caller | none visible |
| `useSceneFit` box measuring | `ui/scene/useBox` (ResizeObserver, layout effect) + the weather's own `cardFit`, `phoneView` stay with the weather | split only |
| `draw.ts` utilities `tok`, colour book, `el`, `prng`, `compactPath`, `countElements` | `ui/scene/svg.ts` | moved, re-exported |
| `draw.ts` landscape layers | stay in `ui/weather-scene/draw.ts`; new `sceneSvg` option `layer?: (ctx) => string` (drawn where the mockup's `front` hook is, before `precip` and `wind`) and `crop?: ViewBox` | additive |
| `core/weather/scene.ts` `sceneOf`, `defaultScene`, `phaseOf` | stay; new `core/scene/sharedSky.ts` (§3) calls them | additive |
| `--scene-*` tokens | stay; **package 1 adds every new token of the round at once**: module things `--scene-thing-<name>` (the block `P` of `mockups/world.js`), blooms `--scene-bloom-1…6` (`FLOWERS`), each with its `--scene-grey-*` twin, the day tones `--tone-<key>` (light and dark values) and the page inks `--text-muted-on-sky`, `--text-3-on-sky` | hotspot `tokens.css`: one chat – later packages do not touch it |

**Cropping costs nothing extra only if the kit skips what a crop does not show.** `sceneSvg` with `crop` draws a layer part only when its box meets the crop (each drawn part declares its x-range; a part outside is not emitted). Mockup numbers: the garden is 175–246 elements as drawn and 60–160 for what its crop shows ([A11Y §4](A11Y.md)). Precipitation and wind marks are drawn in the crop's own scale (count by the crop's area, stroke width in picture pixels), not scaled up with the landscape.

## 3. The shared sky

`core/scene/sharedSky.ts`: `useSharedSky(): SceneState` – one value for the whole app window, refreshed once a minute (`useMinuteNow`).

| Situation | Sky |
| --- | --- |
| weather module on, a place chosen, cache present | the weather's current scene state (`sceneOf`, as `useSmallScene` builds it) |
| no place, weather off, or no cache | `defaultScene(theme, month, calm)` with the phase from the device clock in the clock's four bands: night 21–6 · day 6–18 (6–8 the sun low) · golden 18–21; clear sky; the moon from `moonPhase(ms)` (`core/sky/core.ts`) |
| colour mode "Ruhig" or "Modulfarben: Aus" | `calm: true` (greys), as the weather |

Always, whatever the weather's own settings say: `level: 'full'` (a crop needs its land even when the weather head is set to "Schlicht"), `motion: false`, **no sky event** (rainbow, meteors, eclipses stay the weather's). The weather's switch "Mond und Himmelsereignisse" applies: off → no moon in scenes and in the clock's night tiles (stars only).

Never a request: the shared sky only reads what the weather already cached.

**Tone key** `skyToneOf(state)` – total over the weather's `SkyKey` (the phase wins over the weather, as in the mockup):

| `SkyKey` | Tone |
| --- | --- |
| `night`, `night-full`, `night-overcast`, `night-rain`, `night-snow`, `night-fog` | `night` |
| `dawn`, `dusk`, `eclipse-sky` | `dusk` |
| `golden` | `golden` |
| `day`, `heat` | `day` |
| `overcast`, `drizzle`, `fog`, `dust` | `overcast` |
| `rain`, `storm` | `rain` |
| `snow` | `snow` |

## 4. The contract: how a module registers a picture

Modules never import each other and never hold drawing code. A module gives **variables**; the kit owns every **drawing** and decides where it shows.

```ts
// core/modules/types.ts (hotspot: one chat at a time)
interface WidgetDef {
  picture?: {
    step: 1 | 2;                 // 2 = scene (counts toward the overview's cap), 1 = sign or sky tiles
    spot?: SpotId;               // step 2: 'way' | 'lake' | 'garden' | 'camp' | 'party' | 'wire' (ui/scene/spots)
    sign?: SignId;               // step 1: the card's sign; step 2: the fallback sign. Absent = the card keeps its grey mark
    vars?: () => Promise<{ default: () => unknown | null }>;  // lazy hook: the spot's vars (and the sign's value); null = nothing to show
    own?: true;                  // the weather card only: it draws its own scene (as built)
  };
}
```

- **Spots and signs live in the kit:** `ui/scene/spots/<spot>.ts` exports `layer(vars, ctx): string`, `span`, `minHeight`; `ui/scene/signs/<id>.tsx` the sign. They take plain numbers and enums – never a title, name or amount (a spot's `Vars` type has no `string` field). Package 1 creates both registries with **every id of this round as a stub** (no picture), so module packages only fill their own files.
- **The module computes its variables** in `modules/<id>/picture.ts`: a pure function (e.g. `gardenVars(goals, entries, day)`, the one the table tests cover) and a small default-exported hook that reads the module's own data (`useLiveQuery`) and returns the vars. The manifest names it lazily in `picture.vars`, so nothing loads until a picture is shown.
- **One source, three places.** The kit's `usePictureVars(widgetKey)` loads and calls that hook. It feeds (a) `<CardPicture />`, which the widget places in its body (beside the content when the card is wide, a strip under it when narrow; renders nothing unless the card's kind is `scene`), (b) `<CardSign>` in the card's head – the head (icon, title, the 22 px grey `SignatureMark`) is drawn by `home/Home.tsx`, which draws the sign **in place of the mark**, and (c) the **panorama**, which asks every enabled module's step-2 picture for its vars, whether or not its card is on the page.
- **The overview decides loudness:** `home` gives each card the kind `scene | sign | none` by the rule in [CONCEPT-HOME §4](CONCEPT-HOME.md) (`data-picture` on the card wrapper).
- **The weather card** (`weather:today`, `picture: { step: 2, own: true }`) is the built exception: always a scene, counted whenever visible, untouched by "Bilder" – only by its own switches and the colour modes. `check:modules`: step 2 needs `spot`, `sign` and `vars` unless `own`; the named cases without a fallback sign keep their mark (`todos:next`, the small scenes of package 7).
- **A panorama-only picture** (package 3b): `ModuleManifest.scene = { spot, vars }` puts a module's things into the panorama without a card or a sign (key `<moduleId>:scene`, never in `pictureKinds`, never for `accounts`); "Bilder" and the module's "Bild zeigen" apply as for a card's picture. First user: the planner's way.
- **Sky tiles** (clock, music) are placed by the widget itself with `<SkyTile sky={…} textBox={…} aurora={…}>`; they need no spot.
- **The module page** uses the same `CardPicture` / `SkyTile` in its own first block; no head variant changes.
- `accounts` never sets `picture` (`exclusion.test.ts` gets the case).

## 5. Settings

One setting, built first of all (package 0; built as "as built" 0 in [PACKAGES](PACKAGES.md)); words in [COPY §1](COPY.md).

| Setting | Values | Stored | Effect |
| --- | --- | --- | --- |
| "Bilder" (Einstellungen → Darstellung, first group; a step of the setup assistant; linked from "Fokus & Aufmerksamkeit"; command palette) | **Aufgeräumt** · Dezent · Verspielt (default Verspielt; the default home view "Ruhig" shows no scene either way) | device-local `tm-pictures` (`tidy | subtle | playful`) → `<html data-pictures>` | **Aufgeräumt:** no picture anywhere – no sky behind the cards, no panorama, no scene, no sky tile, no sign; the weather card plain and the weather head at "Schlicht". Dezent: the sky behind the cards, signs, sky tiles; no panorama, scenes show their sign. Verspielt: everything |
| per module: "Bild zeigen" (the module's settings page) | on · off | device-local `tm-pictures-off` (module ids) | off: that module's cards behave as under "Aufgeräumt" and its things leave the panorama |
| existing: colour mode "Ruhig", "Modulfarben: Aus" | – | – | pictures in greys, the sky tone off (as the weather today) |
| existing: motion (`data-motion`, `prefers-reduced-motion`) | – | – | no celebration (§6) |

## 6. Behaviour

- **No data yet (loading):** the picture slot is empty in the card's surface colour; no skeleton, no jump – the slot's size comes from the card, not from the picture.
- **Empty module:** the spot's empty state (the turned bed, the still lake) – a picture, never a hole.
- **Module switched off:** no card, so no picture; the scene cap is counted over visible cards only.
- **Motion: a small celebration on ticking, nothing by itself** (decided 2026-11-28). When a datum changes because of the user's own act while the picture is visible, the one new thing arrives in under 0.7 s, transform and opacity only: the bloom opens (scale from the bud), the boat sails in from the lake's edge to its place, the flag rises on its post, a star lights, the fire catches, lampions light. One thing per act; a second act while one runs queues nothing (the picture jumps to the true state). Never by time alone (midnight, the minute tick), never on load, never in the panorama for things below the fold of attention – the panorama celebrates the same thing at the same time, once. Off with reduced motion: the thing is simply there. No loop, no sway, no weather motion in crops.
- **Not visible:** a picture below the fold is drawn when it comes near the viewport (IntersectionObserver, 200 px margin) and is not redrawn while hidden; the minute tick redraws only when the state's key changed.
- **Ceilings** per picture and for the page: [A11Y §4](A11Y.md); a test counts elements per spot state.
