# Planner day look – where each build package finds its look

For the packages of [planner-day-room/PACKAGES](../planner-day-room/PACKAGES.md). The mockup is the specification of the look: **port it, do not redesign**; behaviour stays as that round's hand-overs say. Words: [COPY](COPY.md) wins over the working copy for the ids it names. Run `PR=1 node docs/design/planner-day-look/mockups/render.mjs` for pictures.

| Package | Surface | Look | Mockup |
| --- | --- | --- | --- |
| 1a room | room bar, two columns, hero, "Heute noch", fixed times, field, hints, the empty and later-day states; the overview's four changes | [LOOK §1, §2](LOOK.md) | `p-room.html?state=…`, `p-room-states.html`, `p-overview.html` |
| 1b round | the round at the hero's place; the line for a round of another thing | [LOOK §1 "Parts"](LOOK.md) | `p-room.html?state=runde`, `…=andere` |
| 2a, 2b routines and habits | the folded group, its open rows, "Diese Woche", the one-time offer; the day tiles' line "{n} Routinen" | [LOOK §1, §2](LOOK.md) | `p-room.html?state=routinen`, `…=angebot` |
| 3 pass | the three-step view, its footer bar, the preview of step 3, the offer line | [LOOK §3](LOOK.md) | `p-pass.html?step=1|2|3` |
| 4 links | the "Heute" card | [LOOK §5](LOOK.md) | `p-card.html` |
| 5 done | "Geschafft" (folded, open), the closing sheet, the closed day | [LOOK §1, §4](LOOK.md) | `p-room.html?state=geschafft`, `…=zu`, `p-close.html` |
| M measure | the targets | [TARGETS §1](TARGETS.md) | – |

## For every package

- **Tone steps only** – no border, no shadow (`check:stimulus` holds both at 0); one filled button per view.
- Sizes and type as in [LOOK](LOOK.md); every control ≥ 44 px; the phone's rows are two lines, the title may wrap to two lines before it is cut.
- **The picture is not yours:** the way arrives with living scenes' package 3, after package 5 of this round. Until then the room's picture place is simply absent (right column starts with "Feste Zeiten"; on the phone the hint follows the room bar). Build the place so that a block of column width × 200 px (phone: full width × 96 px) can stand there without moving anything else's order.
- Tests of the look: no element with a border or a shadow in the room (the existing stimulus spec); the token contrast test for any new token; the first-view targets of [TARGETS §1](TARGETS.md) in the measuring script.
- Pictures of your surface at 1920 and 412, light and dark, beside the mockup, in the PR text.
