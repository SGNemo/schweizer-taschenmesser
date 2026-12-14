# QA 7 · D1 – fix packages

Packages for direction B with the maintainer's answers of 2026-12-02 ([README.md](README.md) "Answers"). Each prompt block is pasted as it stands. One package = one branch = one pull request, with a stop between them; each rule change gets its bullet in `docs/decisions/ui-shell.md` in the package that builds it.

| # | Branch | Content | Size | After |
| --- | --- | --- | --- | --- |
| HD1 | `fix/qa7-head-slots` | fixed places in the title row, gear everywhere, head spans the frame (K1, K2) | M | – |
| HD2 | `fix/qa7-head-figure` | one figure shape (K3) | M | HD1; `fix/qa7-planner-calm` (it rewrites the planner's figure), `fix/qa7-modules-small` (M11 calendar head) |
| HD3 | `fix/qa7-head-actions` | main action, ⋯ and notes per module (K1, P33, M8, M14) | M | HD2; `fix/qa7-modules-small` (M9 also touches the notes page) |
| HD4 | `fix/qa7-phone-head` | phone: title as module switch, tabs fold (K4) | L | HD1 |
| HD5 | `fix/qa7-phone-density` | ToDos first screen, calendar month, search in "Mehr" (T5, M10, X5) | M | HD4; `fix/qa7-todos`, `fix/qa7-pictures`, `fix/qa7-search-new` |
| HD6 | `fix/qa7-stage-head` | weather and music: title row on plain ground, lone icon gone (W6) | S | HD1; `fix/qa7-weather`, `fix/qa7-pictures` |

`layout/AreaFrame` is touched by HD1, HD4 and HD6: never two of them at once. HD2 and HD3 touch the same module pages: one after the other.

## Prompts

### HD1 · `fix/qa7-head-slots`

```
Routing: Claude Code · QA 7 Köpfe HD1: feste Plätze im Kopf · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-head-slots von frischem develop. Unbeaufsichtigt. Lies docs/design/qa7-heads/README.md („What is the same in every direction“ 1–2) und MODULE-IDENTITY „Identity 4.0“.
Pflicht: layout/AreaFrame, nur Desktop: Plätze von rechts fest – Zahnrad, ⋯, Hauptknopf, Kennzahl. Zahnrad in jedem Modul (auch Gerätestatus, Dieser PC). Am Handy bleibt der Kopf ohne Zahnrad, ⋯ und Knopf. Der ⋯-Platz bleibt frei, wenn die Seite kein ⋯ hat, damit das Zahnrad nie wandert. Die Titelzeile einer reading-Seite (Chat, Gerätestatus, Feeds, Routinen) endet dort, wo die einer wide-Seite endet; die Textspalte bleibt schmal. Wächter in e2e/seed/head-height.seed.spec.ts: bei 1440 das Zahnrad in jedem Modul am selben x, ⋯ direkt links davon oder Platz leer; bei 1920 dasselbe je Seitenbreite (full behält seinen Rand, im PR nennen). Keine Modulseite ändern.
Abnahme: check, test, e2e, e2e:seed (Kopf-Wächter) grün; Vorher/Nachher-Tabelle Zahnrad-x je Modul im PR.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### HD2 · `fix/qa7-head-figure`

```
Routing: Claude Code · QA 7 Köpfe HD2: eine Kennzahl-Form · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-head-figure von frischem develop (nach HD1 und fix/qa7-planner-calm). Lies docs/design/qa7-heads/README.md (Punkt 3, Messzeile K3).
Pflicht: HeroFigure und contributions.headline: Wert = Zahl, Betrag oder Zeit mit Einheit, darunter genau eine Zeile. Keine Zeile über dem Wert (label entfällt im Kopf), kein Steuerelement in der Kennzahl (Finanzen: Heute/Woche/bis … unter den Kopf), kein Satz und kein Name als Wert (Gerätestatus, Personen, Kalender: in die Zeile darunter oder in die Seite; M11 aus fix/qa7-modules-small nicht neu machen, nur gegen die Regel prüfen). Einheit am Handy mindestens 12 px. „Werte ausblenden“ bleibt: sein Platzhalter ist das eine erlaubte Steuerelement. Wächter: Seed-Spec prüft je Modul höchstens zwei Zeilen, Wert ≤ 12 Zeichen, kein button in module-figure außer dem Platzhalter. MODULE-IDENTITY „Identity 4.0“ (Kennzahl) nachziehen, Bullet in docs/decisions/ui-shell.md.
Abnahme: check, test, e2e, e2e:seed grün; Tabelle Kennzahl je Modul vorher/nachher im PR; check:i18n.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### HD3 · `fix/qa7-head-actions`

```
Routing: Claude Code · QA 7 Köpfe HD3: Hauptknopf und ⋯ je Modul · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-head-actions von frischem develop (nach HD2). Lies docs/design/qa7-heads/README.md (Punkte 1 und 4, Messzeilen K1, M8) und web/src/modules/CLAUDE.md.
Pflicht: Jede Seite meldet ihre Aktion als PageAction, Seltenes im ⋯ des Kopfes. Planer: Hauptknopf „Einplanen“ (öffnet die vorhandene Eingabe, P33). Passwörter: nur ⋯ (Sperren) neben dem Zahnrad, bewusst kein Hauptknopf und kein PageAction, keine Zahl, kein Eintrag im Kopf; accounts/__tests__/exclusion.test.ts wird nicht angefasst und bleibt grün. Chat: „Neuer Chat“ gefüllt, ⋯. Karten: ⋯. Downloads: „Zielordner zeigen“ ins ⋯. E-Mail: „Mail-Einstellungen“ ins ⋯. Notizen (M8): Verlauf, Schreibmodus, Vollbild, „Schmierzettel leeren“ ins ⋯ des Kopfes; in der Seite bleiben Liste/Karten und Suche. Wetter, Musik, Gerätestatus, Dieser PC, Browser, Austausch: bewusst kein Hauptknopf. Notizen: M9 aus fix/qa7-modules-small nicht doppeln.
Abnahme: check, test, e2e grün; Tabelle Modul × Hauptknopf/⋯/Zahnrad im PR (30 Zeilen, Desktop); Klicks vorher/nachher für die Notiz-Aktionen.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### HD4 · `fix/qa7-phone-head`

```
Routing: Claude Code · QA 7 Köpfe HD4: kurzer Handy-Kopf · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-phone-head von frischem develop (nach HD1). Entscheidungs-PR (Identity-4.0-Regel ändert sich). Lies docs/design/qa7-heads/README.md (Richtung B), MODULE-IDENTITY „Identity 4.0“, FOCUS-GUIDELINES.
Pflicht: Handy: die Modulzeile im Kopf entfällt; der Titel ist der Umschalter (Knopf mit Namen „<Modul>, Modul wechseln“, öffnet ein Blatt mit den Modulen des Bereichs, aktuelles markiert, 44 px Zeilen). Reiter: passen alle, stehen sie nebeneinander; sonst die ersten, die passen, und „Mehr ▾“ mit dem Rest (der offene Reiter ist immer sichtbar). Nichts im Kopf scrollt seitwärts. Kopf 97 px mit Reitern (4 + 44 + 48 + 1), 49 px ohne; die Tokens --head-row und --head-tabs bleiben. Wächter: head-height.seed.spec.ts (144 → 97, kein Scroller im Kopf; „kein Steuerelement in der Titelzeile“ nennt den Umschalter als die eine Ausnahme neben dem Platzhalter von „Werte ausblenden“) und page-head-height.seed.spec.ts (SIZES.phone.moduleRow 44 → 0). MODULE-IDENTITY und DESIGN-SPEC § 2 nachziehen, Bullet in docs/decisions/ui-shell.md.
Abnahme: check, test, e2e, e2e:seed grün; axe hell/dunkel; Bilder 412 hell/dunkel im PR; Tabelle Kopfhöhe und erste Zeile je Modul vorher/nachher.
Skills: council, file-pr, babysit-pr. Full stop.
```

### HD5 · `fix/qa7-phone-density`

```
Routing: Claude Code · QA 7 Köpfe HD5: Handy-Dichte ToDos, Kalender, Suche · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-phone-density von frischem develop (nach HD4, fix/qa7-todos, fix/qa7-pictures). Lies docs/design/qa7-heads/README.md (Punkte 5 und 6, Frage 4).
Pflicht: ToDos am Handy: „Als Nächstes“ einzeilig mit „Anfangen“ (Später im ⋯), Filter und „Auswählen“ in einer Zeile; das Bild neben der Liste ist mit fix/qa7-pictures weg (nur prüfen); erste Aufgabe bei y ≤ 360 (412 × 915, Seed small). Kalender Monat: ein bis drei Punkte, ab vier die Zahl allein, kein „+n“; Name der Zelle nennt die Anzahl. „Mehr“-Blatt: erste Zeile „Suchen“ (öffnet die Suche; DESIGN-SPEC § 2 nachziehen). Finanzen, Budgets, Personen, Karten: erste Zeile messen und im PR nennen, nur ändern, wenn derselbe Griff reicht.
Abnahme: check, test, e2e grün; Seed-Spec pinnt y ≤ 360 für ToDos; check:stimulus (Werte dürfen nur sinken).
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### HD6 · `fix/qa7-stage-head`

```
Routing: Claude Code · QA 7 Köpfe HD6: Wetter und Musik, Titelzeile wie überall · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-stage-head von frischem develop (nach HD1, fix/qa7-weather, fix/qa7-pictures). Lies docs/design/qa7-heads/README.md (Frage 2), MODULE-IDENTITY „Identity 4.0“ und „Pictures“, docs/decisions/weather.md, docs/qa/round-7/FINDINGS.md „Urteil je Bild“.
Pflicht: Die Bühne bleibt (Wetter-Kopf mit Ort bleibt, Urteil Runde 7). Ihre Titelzeile steht auf dem Seitengrund über dem Bild wie in jedem Kopf (Titel bei y 100, W5), Zahnrad und ⋯ an den festen Plätzen; das lose Symbol unter dem Titel entfällt; am Handy liegt keine Zeile auf dem Bild. Text steht nur auf freiem Himmel. Die niedrige leere Bühne kommt aus fix/qa7-pictures: nur prüfen. Wächter head-height.seed.spec.ts: Bühne ≤ 320 px bleibt.
Abnahme: check, test, e2e, e2e:seed grün; Wetterbilder nach docs/howto/pr-screenshots.md (1440 und 412, hell/dunkel, mit und ohne Ort) im PR.
Skills: review loop, file-pr, babysit-pr. Full stop.
```
