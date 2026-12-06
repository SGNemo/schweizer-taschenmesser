# Living scenes – four small scenes (step 2): packing lists, birthdays, appointments, music

Chosen by the maintainer on 2026-11-28 from a second set of ideas. Each shows on its own card **and** in the panorama. Mockup: `mockups/p3-extras.html`; drawings: `mockups/world.js` `camp`, `party`, `wire`, and `tile` with `aurora`. None has a fallback sign: beyond the cap the card keeps its grey mark.

## Packlisten – the camp on the shore (spot `camp`, module `lists`)

| Datum (`modules/lists/picture.ts` `campVars(lists, today)`) | In the picture |
| --- | --- |
| the packing list with the nearest trip date (else the one changed last); none → `null` | nothing (the plain shore) |
| its progress = packed / all items, 0 … < ⅓ | a rucksack on the shore |
| ≥ ⅓ | plus the tent |
| ≥ ⅔ | plus the fire ring and a chair |
| 1 (everything packed) | the pennant is up and the fire burns (a glow from golden hour on) |

`CampVars = { packed: number } | null`. The card's text says the same ("4 von 12 gepackt"). Un-ticking an item is the user's act: the camp follows the true progress, without a taking-down animation. Not shown: item names, the destination, days to the trip, the shopping list (a basket that fills would be a backlog).

## Personen – lampions at the fence (spot `party`, module `people`)

| Datum (`partyVars(people, today)`) | In the picture |
| --- | --- |
| birthdays within the next 30 days, today included (capped at 6) | one lampion each on the line over the fence; none: the plain cabin |
| the nearest in 1 … 7 days | five pennants join them, the first lampion glows |
| one today | pennants, and every lampion glows |

`PartyVars = { soon: number; days: number | null }` (pictures round 2, package 3). The number of birthdays within the next 30 days reaches the picture as lampions (capped at six; the card's summary and the page's caption say the true number) – the one count this round allows ([CONCEPT §6](../../pictures-round-2/CONCEPT.md)). Not shown: whose birthday, the age, the date, open presents; no lampion stands for a person. The card's rows say who and when.

## Kalender – birds on the wire (spot `wire`, module `calendar`)

| Datum (`wireVars(items, now)`) | In the picture |
| --- | --- |
| today's appointments that are still to come or running (at most 8) | one bird on the wire each |
| today's appointments that are over (at most 3 drawn) | birds in the air |
| a day without appointments | the empty wire |

`WireVars = { sitting: number; flown: number }`. Whole-day entries and reminders do not count – only what `calendar:today` lists as an appointment with a time. A bird leaving the wire is the one piece of time-driven change in the round: it happens on the minute tick without animation. Not shown: titles, times, who, tomorrow.

The scene is on the widget `calendar:today`; the overview's agenda block gets no picture.

## Musik – aurora in the cover's colour (sky tile, module `music`)

| Datum (`auroraOf(current)`) | In the picture |
| --- | --- |
| nothing playing, paused, or not connected | the plain sky tile of the shared sky (not connected: no picture, the card as today) |
| playing | three ribbons in the cover's tone (`coverTone`, as the head uses it) wave across that sky behind sun or moon – bright along their lower edge, running out upward in rays; one in the tone, one lightened, one turned toward aurora green; at night strong, by day a pale veil |

The picture is a sky tile (`SkyTile aurora={tone}`) in the card's picture place; it carries no text. The cover's tone is a colour, never the cover itself. Only on the card and in the music head, never in the panorama's or the weather's sky (maintainer, 2026-12-02; the panorama veil of 7b is gone). Colour mode "Ruhig": grey ribbons. (Redrawn on 2026-11-28 after the maintainer found the first, blotchy version not good enough.) Not shown: title, artist, progress.

## Why not more

Fitness, Zeiterfassung and Routinen get no design for now (the maintainer, 2026-11-28); a clothesline, kites, a mill, an orchard, a hut with lit windows and a cellar were proposed and not chosen.
