# Handoff 2 – the overview: the sky behind the cards, the panorama, cap, slots

Concept: [CONCEPT-HOME](../CONCEPT-HOME.md). Mockup: `mockups/p2-overview.html`. Built first after the kit (the maintainer's order).

| Part | Do |
| --- | --- |
| Page tone | `data-sky-tone` on the overview's page container from `skyToneOf(useSharedSky())`; page background per [00-common](00-common.md) and [A11Y §1](../A11Y.md) (light 22 %; dark: the tone's hue at the page's darkness); the date and the small caps headings take the page inks; cards untouched; only in "Ausführlich" and the cockpit; off with "Bilder: Aufgeräumt", colour mode "Ruhig", "Modulfarben: Aus" |
| Panorama | `OverviewHead` in "Ausführlich": desktop – greeting, date (and the weather line when no weather card is on the page) on `<Panorama>` in the sky's ink with the text-box rule, the tools on their chips at its top right; phone – greeting and date above the picture, nothing on it, the tools in their row under it; sizes and crops in 00-common; the picture is drawn after the head's text has painted, in a reserved box (no layout shift); not in the home view "Ruhig", not under "Aufgeräumt" / "Dezent". With the stubs of package 1 it shows the plain landscape – each module package then appears in it by itself |
| Cap | pure `pictureKinds(cards, { view, pictures, off })` in `home/` → per card `scene | sign | none`: reading order, cap 6 (cockpit 2, home view "Ruhig" 0), the weather card always `scene` and counted when visible, per-module off; set as `data-picture` on the card wrapper. No adjacency rule |
| Head swap | `Home` draws `CardSign` in place of the grey mark for kind `sign` and for step-1 cards |
| Slots | `Home.module.css`: the picture place of a card (measures in 00-common) without changing the card's height on ≥ 2 columns |
| Tests | table tests of `pictureKinds`; contrast of the page inks on every tone, both themes (the tokens test pattern); greeting and date on the panorama for every sky key; e2e: "Bilder: Aufgeräumt" → no `data-sky-tone`, no panorama, cards as before |

States: every sky tone × light / dark; the tone change (600 ms); edit mode (cards being dragged keep their kind until dropped); a narrow desktop window (the panorama keeps 240 px, the crop narrows from the left).

Stimulus: expect hits on the overview – the page tone as one coloured surface, the head's height (+ the panorama) and one `<svg>`; borders and shadows stay 0. Take the CI job's numbers into `e2e/stimulus-budget.json`, name every hit and wait for the maintainer's approval (`docs/howto/ci-ratchet.md`); released in principle on 2026-11-27 and 2026-11-28.

Not here: any module's drawing (after this package no card shows a scene or a new sign, and the panorama is the plain landscape; the cap rule is proven with the test spot).
