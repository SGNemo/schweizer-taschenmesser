# Living scenes – the scene kit (package 1)

What is lifted out of `web/src/ui/weather-scene` so that any module can show a picture, the contract a module uses, and what happens without data. The weather must look the same afterwards. Drawing: `mockups/world.js`. Measures: [handoff/00-common](handoff/00-common.md). Words: [COPY](COPY.md).

## 1. Three kinds of picture

| Kind | What | Text on it? |
| --- | --- | --- |
| **Scene** (step 2) | a crop ("spot") of the weather landscape with the module's things in it, under the shared sky | no – it stands beside or under the content |
| **Sky tile** (step 1) | sky and body only (the weather's level "Schlicht") | yes – a plain sky has a known ink per sky key, as the weather head has |
| **Sign** (step 1) | a 32 px drawing in the module's hue at the end of the card head, reading one datum | no |

Step 0 is no picture: the card takes the day's tone ([CONCEPT-HOME §2](CONCEPT-HOME.md)).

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
| `--scene-*` tokens | stay; **package 1 adds every new token of the round at once**: module things `--scene-thing-<name>` (the block `P` of `mockups/world.js`), blooms `--scene-bloom-1…6` (`FLOWERS`), each with its `--scene-grey-*` twin, the day tones `--tone-<key>` and `--text-3-on-tone` | hotspot `tokens.css`: one chat – later packages do not touch it |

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

Modules never import each other and never hold drawing code. A module gives **variables**; the kit owns every **drawing**.

```ts
// core/modules/types.ts (hotspot: one chat at a time)
interface WidgetDef {
  picture?: {
    step: 1 | 2;      // 2 = scene (counts toward the overview's cap), 1 = sign or sky tiles
    spot?: SpotId;    // step 2: 'garden' | 'lake' | 'way' (ui/scene/spots)
    sign?: SignId;    // step 1: the card's sign; step 2: the fallback sign. Absent = the card keeps its grey mark
    own?: true;       // the weather card only: it draws its own scene (as built)
  };
}
```

- **Spots and signs live in the kit:** `ui/scene/spots/<spot>.ts` exports `layer(vars, ctx): string` and `span`; `ui/scene/signs/<id>.tsx` exports the sign. They take plain numbers and enums – never a title, name or amount (a spot's `Vars` type has no `string` field). Package 1 creates both registries with **every id of this round as a stub** (no picture), so the module packages only fill their own file.
- **The module computes its variables** in a pure function beside its logic, e.g. `modules/habits/picture.ts` `gardenVars(goals, entries, day): GardenVars` – the function the table tests cover.
- **Who draws where.** The card's head (icon, title, the 22 px grey `SignatureMark`) is drawn by `home/Home.tsx`, not by the widget. So the kit gives a per-card context (`ui/scene/cardPicture.tsx`): the widget calls `useCardPicture({ sign: value, vars })` with its current values; `Home` reads the context and draws `<CardSign id={picture.sign} value={…}>` (32 px) in the head **in place of the mark**, and tells the widget the card's kind. In its body the widget places `<CardPicture />` (scene: beside the content when the card is wide, a strip under it when narrow; renders nothing unless the kind is `scene`) or `<SkyTile sky={…}>`. Nothing else in the widget body changes.
- **The overview decides loudness.** `home` reads `picture.step` from the registry and gives each card the kind `scene | sign | none` by the rule in [CONCEPT-HOME §3](CONCEPT-HOME.md) (`data-picture` on the card wrapper). Kind `sign` on a step-2 card: the fallback sign in the head, no scene.
- **The weather card** (`weather:today`, `picture: { step: 2, own: true }`) is the built exception: it is always a scene, takes a place in the cap whenever it is visible, and is not changed by "Bilder", "Dezent" or "Bild zeigen" – only by its own switches and the colour modes, as today. `check:modules`: step 2 needs `spot` and `sign` unless `own`.
- **The module page** uses the same `CardPicture` / `SkyTile` in its own first block (kind `scene` unless switched off); no head variant changes.
- `accounts` never sets `picture` (`exclusion.test.ts` gets the case).

## 5. Settings

| Setting | Values | Stored | Effect |
| --- | --- | --- | --- |
| "Bilder" (Einstellungen → Darstellung, linked from "Fokus & Aufmerksamkeit") | Aus · Dezent · Verspielt (default Verspielt – [PILOTS §8](PILOTS.md); the default home view "Ruhig" shows no scene either way) | device-local `tm-pictures` → `<html data-pictures>` like `tm-color` | Aus: the app as today – no tone, grey marks, no sky tiles, no scenes. Dezent: tone, signs, sky tiles; scenes show their sign. Verspielt: everything |
| per module: "Bild zeigen" (the module's settings page) | on · off | device-local `tm-pictures-off` (module ids) | off: that module's cards behave as under "Aus"; the tone stays |
| existing: colour mode "Ruhig", "Modulfarben: Aus" | – | – | pictures in greys, tone off (as the weather today) |
| existing: motion (`data-motion`, `prefers-reduced-motion`) | – | – | the appearing fade (§6) is off |

The weather keeps its own switches ("Bild im Wetter-Kopf", "Mond und Himmelsereignisse"); "Bilder: Aus" does not touch the weather page or card.

## 6. Behaviour

- **No data yet (loading):** the picture slot is empty in the card's surface colour; no skeleton, no jump – the slot's size comes from the card, not from the picture.
- **Empty module:** the spot's empty state (the turned bed, the still lake) – a picture, never a hole.
- **Module switched off:** no card, so no picture; the scene cap is counted over visible cards only.
- **Motion:** nothing in a module picture moves by itself. One feedback: when a datum changes while the card is visible (a tick), the new thing (bloom, boat, star) fades in over 300 ms, opacity only; off with reduced motion. No loop, no sway, no weather motion in crops (precipitation stands, as in the weather's small versions).
- **Not visible:** a picture below the fold is drawn when it comes near the viewport (IntersectionObserver, 200 px margin) and is not redrawn while hidden; the minute tick redraws only when the state's key changed.
- **Ceilings** per picture and for the page: [A11Y §4](A11Y.md); a test counts elements per spot state.
