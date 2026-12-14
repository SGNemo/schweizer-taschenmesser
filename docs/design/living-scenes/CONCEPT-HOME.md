# Living scenes – the overview (package 2)

Mockup: `mockups/p2-overview.html` (`?sky=day|golden|dusk|night|overcast|rain`, `?bilder=aus|ruhig|verspielt`). Kit: [CONCEPT-KIT](CONCEPT-KIT.md). Numbers: [A11Y](A11Y.md). Decided with the maintainer in two rounds (2026-11-27, 2026-11-28; the record: `git show b2dfd5b:docs/design/living-scenes/PILOTS.md`).

## 1. What stays

"Jetzt wichtig", the agenda, every text and number, card sizes and order, the edit mode, the default home view "Ruhig" with its one card (no panorama, no tone, no scene there), no border and no shadow (budget: exactly 0), red only where it is today. **Cards stay plain** – white in the light theme, the card surface in the dark – so they stand clearly apart.

## 2. The sky behind the cards ("Tageston")

Colour on the overview follows the time of day, and it lies **behind** the cards, not on them (a tone on the cards blurred where one module ends – the maintainer's feedback of 2026-11-28).

- The overview's page background (the area behind the cards in "Ausführlich" and the cockpit; not the sidebar, not the top bar) is the day's tone. Light: `color-mix(in srgb, var(--tone) 22 %, var(--bg))` – cards then stand off 1.22 … 1.55 : 1 (today 1.10). Dark: the tone's hue at the page's own darkness (`--tone-<key>` has a dark value scaled to the page's luminance, mixed 60 %), so cards stand off exactly as today (1.15); the tint is faint there – in the dark the day shows in the panorama and the scenes, not in the page ([A11Y §1](A11Y.md)).
- Tone keys: `day` · `golden` · `dusk` · `night` · `overcast` · `rain` · `snow`, from `skyToneOf` of the shared sky ([CONCEPT-KIT §3](CONCEPT-KIT.md)). Binding names: `data-sky-tone` on the page container, `--tone-<key>`, `--tone`.
- Texts that stand directly on the page take page inks: the greeting and links `--text`; the date `--text-muted-on-sky`; the small caps headings ("JETZT WICHTIG" …) `--text-3-on-sky` ([A11Y §1](A11Y.md)). Cards keep today's inks – nothing on a card changes colour.
- The change between two keys is a 600 ms colour transition (off with reduced motion).
- "Bilder: Aufgeräumt", colour mode "Ruhig", "Modulfarben: Aus": no tone – the page as today.

## 3. The panorama "Mein Tag" (the overview's head)

In "Ausführlich" the head stands on a wide picture of the whole landscape under the shared sky, and **everything of the day appears in it at its spot**: boats on the lake (ToDos), blooms in the garden (habits), the walker and the cairns along the way (planner), the camp on the shore (packing), lampions at the fence (a birthday), birds on the wire (appointments). Drawing: `Living.panorama` in `mockups/world.js`.

| | Desktop | Phone |
| --- | --- | --- |
| Size | the content's width × 240 px, card radius | full width × 168 px, card radius |
| Crop | the right 1240 units of the landscape (the busy part and a quiet third at the left), so the module things are about a quarter larger than in the full view | the right part of the landscape (scale ≈ 0.52) |
| On it | greeting and date at the left in the sky's ink, on plain sky (the text-box rule: no star, cloud edge or summit under them – [A11Y §2](A11Y.md)); the weather line under the date when the weather card is not on the page; the tools (Cockpit, Ruhig / Ausführlich, edit) at the top right on their own chips | **nothing:** greeting and date stand above the picture on the page (page inks), the tools in their row under it – the phone's crop has no quiet side, and the tools would cover the cabin and the garden |
| Below it | "Jetzt wichtig", agenda, cards – as today | the same |

- It shows a module's things only when that module is on and its picture is not switched off; a spot without data is the plain landscape. It needs no card of that module on the page.
- It is not a control: no part of it is a link or a button except the chips that stand on it. `aria-hidden`; greeting and date are ordinary text over it.
- The weather card stays as it is; the panorama repeats no temperature.
- Home view "Ruhig": no panorama (the head as today, with the 28 px porthole line). "Bilder: Aufgeräumt" / "Dezent": no panorama.

## 4. Loud and quiet: the rule

| Layer | Cap | Who |
| --- | --- | --- |
| Panorama | one, the head | – |
| Scene cards | **6** on the page, the weather card included and always one of them, in the grid's reading order; a further scene card shows its sign or mark. Cockpit: 2 | weather, planner "Heute" (way), ToDos (lake), habits (garden), packing lists (camp), people (lampions), calendar "Heute" (birds), music (aurora) |
| Sky tiles | no cap | clock |
| Signs | no cap, one per card, 32 px, in the card head | Wochenlast, Vorräte, Downloads ([modules/signs](modules/signs.md)) |

- **Where the picture sits:** on a card of two columns or more in the right 44 % of the card, inset 8 px from the card's top and right edge, with its own radius (card radius − 8 px). Its shape is at most 0.8 high to 1 wide, so the motif stays large; a taller card leaves plain card under it. On a one-column card and on the phone it is a strip at the card's foot (112 px or the spot's minimum), inset 8 px left, right and below. The card never gets taller on two columns or more.
- **Phone:** every scene card shows its strip, also two in a row (the earlier adjacency rule is dropped).
- The user's choice wins: "Bild zeigen" off for a module frees its place in the cap and removes its things from the panorama.

## 5. Order

Nothing is reordered for pictures: saved positions and the manifest order decide.

## 6. Deliberately not done

- No tone, frame or shadow on cards. (A hairline around every card was shown and not chosen; it would also be 19 framed elements against a budget of 0.)
- No area colours.
- No picture behind "Jetzt wichtig" or the agenda.
- No reordering or auto-promotion of a card because its picture is nice.
