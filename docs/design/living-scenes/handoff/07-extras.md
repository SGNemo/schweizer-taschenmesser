# Handoff 7 – four small scenes: packing lists, birthdays, appointments, music

Page: [modules/extras](../modules/extras.md). Drawings: `mockups/world.js` `camp`, `party`, `wire`, `tile` with `aurora`. Gallery: `mockups/p3-extras.html`. One package, four modules, no shared file but the kit's stubs.

| Module | Do |
| --- | --- |
| `lists` | stub `ui/scene/spots/camp.ts` filled (span `[1088, 1214]`); `campVars()`; the packing widget gets `picture: { step: 2, spot: 'camp', vars }` and `<CardPicture />` |
| `people` | stub `party.ts` (span `[1436, 1596]`); `partyVars()` from `nextBirthday`; widget "Nächste Geburtstage" |
| `calendar` | stub `wire.ts` (span `[856, 1004]`); `wireVars()` from the appointments `calendar:today` lists; widget `calendar:today` |
| `music` | `auroraOf(current)`; the widget places `<SkyTile aurora={tone}>` in the picture place while playing, the plain tile when paused, nothing when not connected; `picture: { step: 2 }` handled by the kit as a sky scene (counts toward the cap; never in the panorama's sky, maintainer 2026-12-02) |

- Aurora: port the three ribbons of `tile()` shape for shape (28 steps per ribbon, the vertical gradient from the lower edge up, the rays as strokes of the same gradient); the mockup softens them with one small blur filter per tile – keep it only if the tile stays inside its paint budget, else drop the filter and widen the rays' stroke by a third.
- None has a fallback sign (the grey mark stays beyond the cap) – the named exception in `check:modules`.
- Celebration: the tent, the fire ring, the pennant arrive when a packed item crosses the step; lampions light at midnight without animation (time, not an act); birds leave on the minute tick without animation.
- Camp at night: a small lamp glows in the tent's door from dusk on (one shape more than the mockup; without it the camp is a dark shape until the fire burns).
- The wire's strip reaches up to the wire (`minHeight` 88): birds sit in every form; birds in the air show only where the picture is tall enough.
- Edge cases: several packing lists (the nearest trip, else the one changed last); a list with no items (`null`); two birthdays in the week (the nearest); a birthday today and another in three days (today wins); an appointment running now (sits); more than eight to come; music connected but nothing playing; a cover without a tone (`coverTone` gives none → no curtains).
- Privacy: no name, title, destination, age or track ever reaches the vars (type test: no string field).
