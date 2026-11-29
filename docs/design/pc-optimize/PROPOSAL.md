# PC optimieren – what is shown at the stop

Record of the proposal; binding only after the maintainer's answer (then `CONCEPT.md`, written in phase 3). Mockups: `mockups/p2-*` (`PR=1 node docs/design/pc-optimize/mockups/render.mjs`, pictures into `web/.screens/pc-optimize/`, never into the repo).

## The idea in one sentence

"Dieser PC" gets one tab **Optimieren** that first says what it sees on this PC ("Befund"), offers the profile "Spielen" as a previewed bundle, lists every measure with "Bringt / Kostet / Für", and shows what changed since the first change – built only from [CATALOG](CATALOG.md) rows with an effect.

## What really changes (honest)

Measurably faster, by one click in Nemo: fewer autostart programs (A1), free space on a full SSD (F1); plus the power plan (P1: more boost on mains, effect not measured). **New under (a): no new switch with a speed effect** – new are the Befund, the price tags, the jumps with read-back and the profile; switching more by itself needs (b) (A3, G5). Found by Nemo and fixed in Windows with one jump: a monitor below its refresh rate (D1), background recording (G2), windowed-game optimisation (G3), the Windows 11 power mode (P2), machine-wide autostarts (A3, guided). Seen and explained: memory integrity (G6); memory speed (D2) only if a hand test shows the read can tell. The rest is calm and privacy, labelled as such. Under way (a) Nemo cannot measure whether Windows starts faster.

## Page (1920, `p2-optimize`)

1. **Befund** – up to 5 lines, read once when the tab opens and on "Nachsehen" (never in the background): autostart count, system drive fill, refresh rate, background recording (only if its read is hand-tested), active power plan. Each line has one action (W or J); a calm closing line names what is fine. No ranking, no score (dropped in disk-deep p4).
2. **Profile** – "Spielen"; "Akku" only on a PC with a battery and a power-saving plan (not shown at all on a desktop, as in the mockup). Applied once, after a preview; not a mode; never switches by itself (no detection of a game start). Back to everyday use = "Profil zurücknehmen" on the profile's line.
3. **Seit deiner ersten Änderung** – before/now from the journal (M1, M2); free space stays on the drive card. No button, nothing stored extra.
4. **Alle Maßnahmen** – groups Start · Spielen · Energie · Ruhiger und privater · Macht Windows selbst · Nur zum Ansehen. The autostart list moves here (collapsible); the tabs "Autostart" and "Windows-Einstellungen" go (six tabs → five).

Preview (`p2-preview`): what Nemo changes (from → to, each can be deselected; "gilt für alle Konten" for the power plan), what the user does in Windows (jump, state "laut Windows" or "Nemo kann das nicht nachsehen"), what already fits; a fallback when the PC has no "Höchstleistung" plan (the step becomes P2 in Windows). Journal (`p2-journal`): a profile = one ordinary entry labelled with the profile, with "Profil zurücknehmen" on its line. Guided card (`p2-guided`): steps, "In Windows öffnen", "Nachsehen".

## Profiles

| Profile | Nemo changes (W) | User does in Windows (J) | Never in it |
| --- | --- | --- | --- |
| Spielen | power plan → Höchstleistung if listed; otherwise nothing, and the preview shows the P2 step | background recording off (G2), windowed-game optimisation on (G3), do not disturb while gaming (G8); Game Mode checked (G1) | pointer precision (taste), animations, VBS, services, indexing, autostart |
| Akku (laptop) | power plan → Energiesparmodus if listed; otherwise the card is not shown | background activity of apps (A5), background recording off | – |

No "Arbeiten": every candidate was comfort or could lower someone's chosen plan. Autostart is never in a profile – which program is needed is personal.

Journal of a profile: under (a) a profile writes one value (P1), so it is **one ordinary journal entry** labelled with the profile; no group id, no journal version change (a group id only if a later profile writes more than one value). "Profil zurücknehmen" = undo of that entry, with today's rules: refused and said when the plan was changed in Windows since, or changed again in Nemo since (only the newest change of a subject can be undone). "Alle zurücksetzen" stays the full reset to the values from before the first change.

## FOCUS checklist (short)

1 Stimulus: four sections on one tab, but two tabs go; "Seit deiner ersten Änderung" and "Alle Maßnahmen" start collapsed after the first visit. 2 Off switch: nothing automatic exists; "Befund" can be folded (remembered device-local). 3 Next step: the first Befund line is the one primary action. 4 Calm: no score, no red, no "solltest", every cost said. 5 Interruption: a preview keeps nothing half-applied. 6 Tested: profile apply/undo and the read-back states as unit tests. 7 Colour only with text or icon in Befund. 8 Clicks: "ready for gaming" from about 10 clicks in two tabs plus Windows to preview + 1 click + the listed jumps. 9 Removed: tabs "Autostart" and "Windows-Einstellungen".

## Questions at the stop (≤ 3, recommendation first; "ok" answers all three)

1. **Rights: a, b or c?** Recommendation **a, plus c's guided steps for the admin rows**: Nemo never asks for administrator rights; vendor updaters in the machine-wide autostart and the start time stay one click into Windows, with steps and a check ([DECISION-RIGHTS](DECISION-RIGHTS.md)).
2. **Which groups first?** Recommendation, in this order: (1) tab "Optimieren" with Befund (A1, F1, D1, P1), autostart and today's settings moved in; (2) gaming and power (G1–G3, G8, P2) and the profile, G7 as a single switch under "Ruhiger"; (3) "Macht Windows selbst" with guided steps, the remaining jumps (A5, G4, G5, F4, C3–C5) and "Nur zum Ansehen" (A3, D2, G6, R1, R4).
3. **Profiles yes or no?** Recommendation **yes, "Spielen" only** (plus "Akku" on laptops), with "Profil zurücknehmen" as the way back.

Open for phase 3 (no question): which `3rd` reads pass the hand test; Windows 10 vs 11; managed PCs (a policy-set value shows "Von deiner Organisation festgelegt" and is never written); a second account (all per user except the power plan – the preview says so); G4 for games the scan found.
