# Overview after QA round 7 (D2) – directions and fix packages

Design round, no product code. Findings: [round 7](../../qa/round-7/FINDINGS.md) (Ü1, Ü11, Ü12, G7); packages named below: [round-7 plan](../../qa/round-7/PLAN.md). Mockups and screenshots: PR text of `design/qa7-home` only. Rules it stays inside: [MODULE-IDENTITY](../MODULE-IDENTITY.md) (stripe rule, "Cards stay plain", Loudness), [FOCUS-GUIDELINES](../FOCUS-GUIDELINES.md). **State: waits for the maintainer's choice; nothing below is decided.**

## Ist (seeded Dev-Preview, medium, 2026-12-02, 1440 × 900 and 412 × 915)

| | 1440 | 412 |
| --- | --- | --- |
| „Ausführlich“: cards / page height | 27 / 5 588 px (6.2 screens); without pictures 5 218 px | 27 / 10 119 px (11 screens); without pictures 9 403 px |
| Geld card („Noch frei“), top edge | 2 213 px = 2.5 screens, 4th row | 2 757 px = 3.0 screens, 4th card |
| Cards without content | 3 (Wetter without a place, Musik not connected, Passwort-Tresor locked) | 3 |
| „Ruhig“: cards | 1 (ToDos); „Heute dran“ and „Heute geschafft“ behind „Mehr anzeigen · 26 Karten“ | same |
| What tells cards apart without pictures | 28 px icon plate and the title; 27 white cards with one head | same |

Not this round: card stretching Ü2, setup box Ü3, weekly load Ü4 (package 7 `fix/qa7-home`), the lower overview head (package 8), one definition of "today" Ü6 (package 5).

## Directions

Numbers for A–C are measured on the mockups (same card set, invented data); they show the order of magnitude, not the built result.

| | Ist | **A – Heute zuerst, Rest nach Bereichen** | B – Heute, deine Karten, Regal | C – Filter-Chips |
| --- | --- | --- | --- | --- |
| „Ausführlich“ shows | 27 cards in manifest order | card „Heute“ + Geld in row 1; the other cards in one section per area (heading, neutral group tint as in the library); cards that are not set up as one row „Noch einzurichten“ | „Heute“, „Heute dran“, „Heute geschafft“; up to 6 chosen cards; every other module as one line (plate, name, state) | chips Heute · area … · Alles above the grid; „Heute“ shows the cards with something for today |
| Height 1440 (Ü1) | 5 588 | 3 573 (−36 %) | 1 819 (−67 %) | 1 879 under „Heute“; „Alles“ as today |
| Height 412 (Ü1) | 10 119 | 4 130 (−59 %; Planen and Geld open, the rest folded to one line each) | 3 151 (−69 %) | 2 812 under „Heute“; „Alles“ as today |
| Full cards on load 1440 / 412 | 27 / 27 | 20 / 12 | 6 / 6 (+ 21 lines) | 7 / 7 |
| Cards without content (Ü1) | 3 full cards | Wetter and Musik in one row with the next step each; a locked vault stays a card (the mockup still shows it in the row) | 0; three of the 21 lines | 0 under „Heute“, 3 under „Alles“ |
| Geld card top 1440 / 412 (G7) | 2 213 / 2 757 | 349 / 1 192 (0.4 / 1.3 screens) | 939 / 1 465 | 399 / 1 110 |
| „Heute dran“ in „Ruhig“ (Ü12) | 1 tap, then 10 cards down | inside the card „Heute“, y 349 / 509, 0 taps (after H3; after H1 an own card, 0 taps) | own card beside „Heute“; phone y 1 049 (2nd screen) | as B |
| Telling cards apart without pictures (Ü11) | plate only | the area heading and group say where a card belongs (seed medium: ≤ 6 cards per group; all modules on: up to 10) | few cards; lines differ by plate and state | top edge in the module hue on every card |
| Cost | – | largest build: the merged card needs a contribution from routines and habits; one fold button per section; drag order works inside an area, so a saved order across areas is shown regrouped | widget actions (tick, capture) of unchosen modules are one tap further; a second card form (line) | a third control level beside Cockpit and Ruhig/Ausführlich; „Alles“ stays 27 cards; 27 coloured edges raise the stimulus load |
| FOCUS check | – | fewer cards at once, one next step in „Heute“; adds a fold per section (no setting) | fewest elements; one more decision (which 6) | adds a control and colour, removes nothing |

**Recommendation: A.** It is the only direction that answers all four findings in the default view with no new mode or filter (its one new control is the fold of a section): the day stands in one card, money is on the first screen, the length halves on the phone, and cards are found by area instead of by colour. B is the shortest and a good fallback if lines are acceptable instead of cards. C is the cheapest and leaves „Alles“ as long as today.

**The card „Heute“ (A).** The ToDos card `todos:next` under the title „Heute“, four groups, each at most three rows and absent when its module is off: Termine (no birthdays: package 5 takes them out of this card) · Jetzt dran (one thing, „Anfangen“, „Später“) · Heute dran (routines, tick in place) · Gewohnheiten (chips with „+1“, no percent). Its picture follows package 8 (only when everything is done). „Heute dran“ and „Heute geschafft“ stay as cards for those who pin them and are not repeated beside the merged card.

## Fix packages for A (one PR each, stop between them)

Order: 1 → 2 → 3. Package 1 alone already answers Ü12 and G7; 3 replaces its two default cards. All three wait for the choice in the design PR and for package 7 `fix/qa7-home` (same files, its setup line); H3 also for package 5 `fix/qa7-todos` and package 8 `fix/qa7-pictures` (same card).

**Existing layouts (asked in the PR):** the new default order reaches only layouts without a saved position for the card (`FRONT_WIDGETS` in `home/layout.ts`); an install with a saved order keeps Geld where it is until „Zurücksetzen“. The two default cards in „Ruhig“ apply to every layout; `hidden` wins.

### H1 · Reihenfolge und Standard · `fix/qa7-home-order`

```
Routing: Claude Code · QA 7 Übersicht H1: Reihenfolge, Ruhig-Standard, leere Karten · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-home-order von frischem develop, nach fix/qa7-home. Unbeaufsichtigt. Lies docs/design/qa7-home/PLAN.md (Richtung A, H1), docs/qa/round-7/FINDINGS.md (Ü1, Ü12, G7), web/src/home/layout.ts, Home.tsx.
Pflicht: (1) „Ruhig“ zeigt neben der Heute-Karte auch „Heute dran“ (Routinen) und „Heute geschafft“ (Gewohnheiten), wenn das Modul an ist – für jedes Layout (isCalmVisible); vom Nutzer ausgeblendete Karten (hidden) bleiben weg. (2) „Ausführlich“: Geld „Noch frei“ steht in Reihe 1 neben der Heute-Karte, am Handy direkt nach ihr (FRONT_WIDGETS in layout.ts); nur wo der Nutzer der Karte keinen Platz gespeichert hat – gespeicherte Reihenfolgen bleiben, „Zurücksetzen“ bringt die neue. (3) Karten, die noch nicht eingerichtet sind (Wetter ohne Ort, Musik ohne Verbindung, Tresor noch nicht angelegt; ein gesperrter Tresor bleibt Karte), stehen nicht als Karte, sondern als eine Zeile „Noch einzurichten“ am Ende, je Eintrag Name + nächster Schritt (≥ 44 px); ein Schritt, den die Einrichtungszeile aus Paket 7 schon nennt, steht dort nicht noch einmal; Kennzeichen kommt vom Widget (WidgetDef oder Laufzeit-Meldung), nie Inhalte aus accounts. Der gespeicherte Layout-Datensatz bleibt unverändert. Texte de + en. Tests: layout.test.ts, home.test.tsx, ein e2e-Fall je Punkt.
Abnahme: check, test, e2e grün; Geld-Karte bei 1440 und 412 im ersten bzw. zweiten Bildschirm (Messung vorher/nachher im PR); Bullet in docs/decisions/ui-shell.md; Change-Note.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### H2 · Bereiche · `feat/qa7-home-areas`

```
Routing: Claude Code · QA 7 Übersicht H2: Ausführlich nach Bereichen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa7-home-areas von frischem develop, nach H1 und fix/qa7-home. Unbeaufsichtigt. Lies docs/design/qa7-home/PLAN.md (Richtung A, H2), MODULE-IDENTITY.md (Widgets, Stripe rule, Pictures), FOCUS-GUIDELINES.md, web/src/home/{Home.tsx,layout.ts,masonry.ts}.
Pflicht: „Ausführlich“ gliedert die Karten unter Reihe 1 in einen Abschnitt je Bereich (AREAS-Reihenfolge): Überschrift mit Kartenzahl, neutrale Gruppentönung (--group-tint, wie die Bibliothek), keine Modulfarbe an der Karte, kein Rand, kein Streifen. Abschnitt auf- und zuklappbar (Knopf ≥ 44 px, aria-expanded, Zustand gerätelokal); zugeklappt eine Zeile mit Zahl und den ersten zwei Zuständen. Standard: PC alle offen außer Tresor und System, Handy nur die ersten zwei sichtbaren Bereiche. Bearbeiten: Ziehen innerhalb eines Bereichs; eine gespeicherte Reihenfolge wird nur in der Anzeige stabil nach Bereich gruppiert (Reihenfolge im Bereich bleibt, der Datensatz bleibt) – im PR-Text als Änderung nennen. „Ruhig“ und Cockpit unverändert. Kein Layout-Sprung beim Laden (qa/round-6 U01). Texte de + en.
Abnahme: check, test, e2e grün; layout-overflow- und stimulus-Wächter grün; Höhe „Ausführlich“ 1440 und 412 vorher/nachher im PR (Ziel: 412 unter 5 000 px mit Seed medium); axe hell/dunkel; Bullet in docs/decisions/ui-shell.md, MODULE-IDENTITY „Widgets“ (Standardreihenfolge) angepasst; Change-Note.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### H3 · Karte „Heute“ · `feat/qa7-home-today`

```
Routing: Claude Code · QA 7 Übersicht H3: eine Karte „Heute“ · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa7-home-today von frischem develop, nach H1, fix/qa7-home, fix/qa7-todos (eine Definition „heute“, Geburtstage raus) und fix/qa7-pictures (Bild der Karte). Unbeaufsichtigt. Lies docs/design/qa7-home/PLAN.md („The card Heute“, H3), FOCUS-GUIDELINES.md, web/src/modules/todos/widgets/NextWidget.tsx, core/modules/contributions.ts, web/src/modules/CLAUDE.md.
Pflicht: Die Karte todos:next heißt „Heute“ und zeigt vier Gruppen, je höchstens drei Zeilen, Gruppe fehlt bei ausgeschaltetem Modul: Termine (ohne Geburtstage, wie Paket 5) · Jetzt dran · Heute dran (Routinen, abhaken mit Rückgängig) · Gewohnheiten (Chips mit „+1“, keine Prozentwerte, kein „0 von n“ als Mahnung). Routinen und Gewohnheiten liefern ihre Zeilen über den vorhandenen Beitrag plannable / usePlanToday (core/modules/contributions.ts) – erweitern, keinen zweiten Beitragstyp anlegen; kein Modul importiert ein anderes; accounts liefert nie. Breit: zwei Spalten; schmal: untereinander. Bild der Karte unverändert wie nach Paket 8. Sind die Gruppen da, entfallen die Standard-Karten aus H1 neben ihr (angepinnte bleiben). Schlüssel todos:next und gespeicherte Layouts bleiben. Texte de + en. Tests: Beitrag je Modul, Karte mit 0/1/3/5 Zeilen je Gruppe, Module aus.
Abnahme: check, test, e2e grün; check:modules; Karte ≤ 520 px hoch bei 1440 und ≤ 760 px bei 412 mit Seed medium; FOCUS-Checkliste im PR (was entfällt: zwei Karten); Bullet in docs/decisions/ui-shell.md; Change-Note.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## If B or C is chosen

Prompts are written after the choice; H1 stays as it is in both.

- **B:** H2-B line form of a card (`state` line per widget, needs one short text per module) and the section „Alles Weitere“; H3-B „Deine Karten“ (up to 6, chosen in the edit mode, default Geld, Fällige Rechnungen, Einkauf).
- **C:** H2-C chips above the grid (a widget says whether it has something for today) and the top edge in the module hue; "Cards stay plain" in MODULE-IDENTITY then needs an exception, which is a rule change for the maintainer.
