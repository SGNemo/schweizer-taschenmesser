# Handoff 0 – the setting "Bilder" with the tidy mode, in settings and setup

Can be built now, before the kit: it needs nothing from the other packages. Words: [COPY §1](../COPY.md). Asked for by the maintainer on 2026-11-28 ("alle Grafiken ausschalten … aufgeräumter Modus … den man findet und in der Einrichtung direkt sieht und versteht").

## The setting

| | |
| --- | --- |
| Values | `tidy` (Aufgeräumt) · `subtle` (Dezent) · `playful` (Verspielt); default `playful` |
| Stored | device-local `tm-pictures` in `stores/ui.ts` beside the colour mode; applied as `<html data-pictures="…">` at start (like `applyColorMode`); a blocked storage reads as the default |
| Per module | device-local `tm-pictures-off` (module ids); the switch "Bild zeigen" on a module's settings page – shown only for modules whose manifest has a picture (none yet in this package, so only the reader `picturesOff(moduleId)` and its test are built) |
| Readers | `usePictures(): 'tidy' | 'subtle' | 'playful'` in `stores/ui.ts`; the kit's `useSceneEnv` reads it from package 1 on |

## What "Aufgeräumt" does – now and later

Every picture the app draws from data is gone; text, numbers, icons, the modules' identity marks, cover art and charts stay (they are content or orientation, not pictures).

| Picture | In "Aufgeräumt" | Built in |
| --- | --- | --- |
| weather card on the overview | its plain variant (the 64 px porthole beside the figures – the variant that exists for the colour mode "Ruhig", here in colour) | this package |
| weather page head | drawn at the level "Schlicht" (sky and body only), whatever "Bild im Wetter-Kopf" says; that setting's row shows the note `settings.pictures.weatherNote` | this package |
| the 28 px weather porthole in the overview's head line | stays (it is the weather's icon) | – |
| sky behind the cards, panorama, scenes, sky tiles, signs | none: the overview and the cards as they are today | packages 2–8 read the setting |

"Dezent" and "Verspielt" look the same until package 2 lands (both: the weather as today).

## Where it is found

1. **Einstellungen → Darstellung:** the first group "Bilder" – three choices as a `ChoiceList` of radio rows, each with its title, its one-line hint and a small preview (below). It applies at once, no save button.
2. **Setup assistant:** a new core step `core.look` "Aussehen", placed directly after the basics step. The same three choices as large cards with the preview; the current value is preselected (`playful` on a fresh installation); choosing applies at once; the step counts as done when it was shown. Progress stores the step id only (rule: `docs/rules/core-privacy.md`); the step never appears by itself on an installation with data – there it shows as a new item of the checklist like any new step.
3. **Fokus & Aufmerksamkeit:** the link `settings.focus.picturesLink` to the group (the focus checklist asks for an off switch that is found there).
4. **Command palette:** one entry "Bilder: Aufgeräumt" / "Bilder: Verspielt" that toggles between tidy and the last non-tidy value.
5. **Settings search:** the search words of COPY §1.

## The preview (three small drawings, 96 × 64, inline SVG from tokens, `aria-hidden`)

A miniature of two cards on a page: **Aufgeräumt** – grey page, two white cards with text lines; **Dezent** – the page in the day tone, one card with a small sign at its head; **Verspielt** – the page in the day tone, a strip of landscape (sky, one summit, a green foot) across the top and a small picture inside one card. No screenshot, no hex outside `tokens.css` (use the existing `--scene-sky-day-*`, `--mod-*`, surface tokens).

## Tests

- store: default, persistence, invalid stored value → default, `data-pictures` on `<html>`.
- weather: `tidy` → the card's plain variant and the head at "Schlicht"; `playful` → pixel-equal to today (the weather screenshot tool, before / after).
- setup: the step is in the registry after the basics, applies the choice, stores only its id; `security.test.tsx` / the setup privacy tests stay green.
- settings: the group renders first in Darstellung, radio semantics (one tab stop, arrows), each choice's hint as its description; the search finds it by "Grafiken" and "aufgeräumt".
- e2e: choose "Aufgeräumt" in the setup → the overview's weather card is plain; reload keeps it.
- `check:i18n` (de + en), `check:stimulus` without a hit in the default; FOCUS checklist: this package *is* the off switch (point 2); what goes instead: nothing is added to any view outside settings and setup.

## Not here

The kit, the sky behind the cards, any scene or sign · changing the colour modes or the home view "Ruhig" · a paywall or a nag (never) · syncing the choice (it is device-local, like the colour mode).
