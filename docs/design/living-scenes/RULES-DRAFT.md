# Living scenes – rules for later (draft of a section for MODULE-IDENTITY.md)

Not in force. The last package moves this text into [MODULE-IDENTITY](../MODULE-IDENTITY.md) as the section "Pictures" and adds one bullet to `docs/decisions/`; until then it is the round's working rule.

## Pictures

**Steps.** Every module has a step (`WidgetDef.picture.step`, none = 0): **0** no picture · **1** a sign or sky tiles that read one datum · **2** a scene: a spot of the weather landscape with the module's things. Info modules (money, mail, documents, system) stay at 0 or 1. `accounts` is 0 for ever and nothing of its data reaches a picture.

**A picture reads data.** Each picture has a variables table (datum → what changes) and a pure function `…Vars()` in its module with a table test per row. A drawing with no variable is decoration and is not built.

**Never (rule 3 of the round):**
- nothing wilts, shrinks, empties, fades or falls because something was not done or time passed;
- no streaks, no counters of days missed, no outline of something "still to fill";
- an open thing is a quiet form of its own (a bud) or is not drawn at all, never a gap;
- no picture has a goal that depends on how much was planned: there is no state "everything done" that a full day cannot reach;
- growth follows totals and only rises;
- no red in any picture; overdue stays text;
- the empty state is a picture as pleasant as the full one.

**Text.** Every *state* a picture shows (done, open, how many, how far) also stands as text in the same card. Ambient things need no text: the sky, the moon, the season, how tall a plant has grown. Text stands on a picture only on plain sky (weather head and card, clock tiles, greeting and date on the panorama's quiet side) in the sky's ink, never over a star, the body or its glow; scenes stand beside or under the content.

**Cards stay plain.** Colour by the time of day lies behind the cards (the page's sky tone), never on them; no card gets a tone, a frame or a shadow for a picture. A picture sits inside its card with an 8 px inset and is at most 0.8 high to 1 wide, so its motif is large. Exception (pictures round 2): a picture may name an upright place on a wide card (`WidgetPicture.wide: 'upright'`) – a band of 184 px over the card's whole height at its right edge, from 1.6 high to 1 wide on, with no text and no control on it.

**One world.** Scenes are crops of the weather landscape and use the shared sky; module things take their colours through the scene's light. No second landscape, no other style, own drawings only. Drawings and signs live in `ui/scene`; modules pass numbers and enums, never a string a person wrote.

**Privacy.** A picture tells no more at a glance than the text beside it; no amount, name, title or subject is ever encoded (no level of a balance). Pictures make no request.

**Loudness.** Overview: one panorama in the head; at most 6 scene cards, the weather card included and always one of them (cockpit 2); the rest show their sign or mark. The home view "Ruhig" shows no panorama, no tone and no scene.

**Off switches.** "Bilder: Aufgeräumt · Dezent · Verspielt" (device), "Bild zeigen" per module (also takes the module's things out of the panorama); colour mode "Ruhig" and "Modulfarben: Aus" turn pictures grey and the tone off; reduced motion removes the celebration.

**Motion.** Nothing moves by itself. The user's own act is celebrated once: the one new thing arrives in under 0.7 s (the bloom opens, the boat sails in, the flag rises), transform and opacity only, never by time alone, never on load; off with reduced motion.

**Budgets.** Per scene picture ≤ 220 elements and ≤ 64 KB of markup for what its crop shows (the weather's ceilings); the panorama ≤ 300 elements and ≤ 80 KB; a sign ≤ 24 elements; a sky tile ≤ 30. Overview: pictures add no border and no shadow; first paint of the overview with pictures ≤ 1.25 × without, at 4× CPU. `check:stimulus` values rise only in a package's PR with the maintainer's approval.

**Checklist for a new picture.**
1. Which datum changes daily or weekly? Write the variables table first.
2. Step 1 or 2 – and why not lower?
3. Draw the empty, little, normal, much and special state; is any sadder than another? Then redraw.
4. What is deliberately not shown (privacy, rule 3)?
5. `…Vars()` with table tests; no string in the spot's vars.
6. Contrast of signs ≥ 3:1 on every tone; text never on a scene.
7. Count elements per state; measure first paint.
8. "Bilder: Aufgeräumt" shows the card as before; grey in "Ruhig"; nothing moves with reduced motion.
9. FOCUS checklist ([FOCUS-GUIDELINES](../FOCUS-GUIDELINES.md)): what could go instead? (the grey mark goes.)
