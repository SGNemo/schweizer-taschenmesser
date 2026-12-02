# QA 7 · D1 – fix packages

Packages for the direction recommended in [README.md](README.md) (B, with the recommended answers 2–4). **Start nothing before the maintainer has answered the four questions there**; the list under "If the answer differs" says what changes. One package = one branch = one pull request, with a stop between them.

| # | Branch | Content | Size | After |
| --- | --- | --- | --- | --- |
| H1 | `fix/qa7-head-slots` | fixed places in the title row, gear everywhere, head spans the frame (K1, K2) | M | – |
| H2 | `fix/qa7-head-figure` | one figure shape (K3) | M | H1; `fix/qa7-planner-calm` (it rewrites the planner's figure) |
| H3 | `fix/qa7-head-actions` | main action, ⋯ and notes per module (K1, P33, M8, M14) | M | H2 |
| H4 | `fix/qa7-phone-head` | phone: title as module switch, tabs fold (K4) | L | H1 |
| H5 | `fix/qa7-phone-density` | ToDos first screen, calendar month, search in "Mehr" (T5, M10, X5) | M | H4; `fix/qa7-todos`, `fix/qa7-pictures` |
| H6 | `fix/qa7-stage-head` | weather and music on the standard head (W6) | M | H1; `fix/qa7-weather`, `fix/qa7-pictures` |

`layout/AreaFrame` is touched by H1, H4 and H6: never two of them at once. H2 and H3 touch the same module pages: one after the other.

## Prompts

Head line of each prompt: `Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text`.

### H1 · `fix/qa7-head-slots`

```
Routing: Claude Code · QA 7 Köpfe H1: feste Plätze im Kopf · Opus
Branch fix/qa7-head-slots von frischem develop. Lies docs/design/qa7-heads/README.md („What is the same in every direction“ 1–2) und MODULE-IDENTITY „Identity 4.0“.
Pflicht: layout/AreaFrame: Plätze von rechts fest – Zahnrad, ⋯, Hauptknopf, Kennzahl. Zahnrad in jedem Modul (auch Gerätestatus, Dieser PC). Der ⋯-Platz bleibt frei, wenn die Seite kein ⋯ hat, damit das Zahnrad nie wandert. Der Kopf reicht bei jeder manifest.layout bis zum Rahmenrand (reading-Seiten: Chat, Gerätestatus, Feeds, Routinen); die Textspalte bleibt schmal. Wächter in e2e/seed/head-height.seed.spec.ts: Zahnrad in jedem Modul am selben x (1440 und 1920), ⋯ direkt links davon oder Platz leer. Keine Modulseite ändern.
Abnahme: check, test, e2e, e2e:seed (Kopf-Wächter) grün; Vorher/Nachher-Tabelle Zahnrad-x je Modul im PR.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### H2 · `fix/qa7-head-figure`

```
Routing: Claude Code · QA 7 Köpfe H2: eine Kennzahl-Form · Opus
Branch fix/qa7-head-figure von frischem develop (nach H1 und fix/qa7-planner-calm). Lies docs/design/qa7-heads/README.md (Punkt 3, Messzeile K3).
Pflicht: HeroFigure und contributions.headline: Wert = Zahl, Betrag oder Zeit mit Einheit, darunter genau eine Zeile. Keine Zeile über dem Wert (label entfällt im Kopf), kein Steuerelement in der Kennzahl (Finanzen: Heute/Woche/bis … unter den Kopf), kein Satz und kein Name als Wert (Gerätestatus, Personen, Kalender: in die Zeile darunter oder in die Seite). Einheit am Handy mindestens 12 px. „Werte ausblenden“ bleibt. Wächter: Seed-Spec prüft je Modul höchstens zwei Zeilen, Wert ohne Leerzeichen-Satz (≤ 12 Zeichen), kein button in module-figure.
Abnahme: check, test, e2e, e2e:seed grün; Tabelle Kennzahl je Modul vorher/nachher im PR; check:i18n.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### H3 · `fix/qa7-head-actions`

```
Routing: Claude Code · QA 7 Köpfe H3: Hauptknopf und ⋯ je Modul · Opus
Branch fix/qa7-head-actions von frischem develop (nach H2). Lies docs/design/qa7-heads/README.md (Punkte 1 und 4, Messzeilen K1, M8) und web/src/modules/CLAUDE.md.
Pflicht: Jede Seite meldet ihre Aktion als PageAction, Seltenes im ⋯ des Kopfes. Planer: Hauptknopf „Einplanen“ (öffnet die vorhandene Eingabe, P33). Passwörter: „Zugang eintragen“ und ⋯ (Sperren); keine Zahl, kein Eintrag im Kopf (exclusion.test.ts bleibt grün). Chat: „Neuer Chat“ gefüllt, ⋯. Karten: ⋯. Downloads: „Zielordner zeigen“ ins ⋯. E-Mail: „Mail-Einstellungen“ ins ⋯. Notizen (M8): Verlauf, Schreibmodus, Vollbild, „Schmierzettel leeren“ ins ⋯ des Kopfes; in der Seite bleiben Liste/Karten und Suche. Wetter, Musik, Gerätestatus, Dieser PC, Browser, Austausch: bewusst kein Hauptknopf.
Abnahme: check, test, e2e grün; Tabelle Modul × Hauptknopf/⋯/Zahnrad im PR (30 Zeilen); Klicks vorher/nachher für die Notiz-Aktionen.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### H4 · `fix/qa7-phone-head`

```
Routing: Claude Code · QA 7 Köpfe H4: kurzer Handy-Kopf · Opus
Branch fix/qa7-phone-head von frischem develop (nach H1). Entscheidungs-PR (Identity-4.0-Regel ändert sich). Lies docs/design/qa7-heads/README.md (Richtung B), MODULE-IDENTITY „Identity 4.0“, FOCUS-GUIDELINES.
Pflicht: Handy: die Modulzeile im Kopf entfällt; der Titel ist der Umschalter (Knopf mit Namen „<Modul>, Modul wechseln“, öffnet ein Blatt mit den Modulen des Bereichs, aktuelles markiert, 44 px Zeilen). Reiter: passen alle, stehen sie nebeneinander; sonst die ersten, die passen, und „Mehr ▾“ mit dem Rest (der offene Reiter ist immer sichtbar). Nichts im Kopf scrollt seitwärts. Kopf ≤ 96 px mit Reitern, ≤ 52 px ohne. Wächter in head-height.seed.spec.ts anpassen (144 → 96, kein Scroller im Kopf; „kein Steuerelement in der Titelzeile“ nennt den Umschalter als die eine Ausnahme). MODULE-IDENTITY und DESIGN-SPEC § 2 nachziehen, Bullet in docs/decisions/ui-shell.md.
Abnahme: check, test, e2e, e2e:seed grün; axe hell/dunkel; Bilder 412 hell/dunkel im PR; Tabelle Kopfhöhe und erste Zeile je Modul vorher/nachher.
Skills: council, file-pr, babysit-pr. Full stop.
```

### H5 · `fix/qa7-phone-density`

```
Routing: Claude Code · QA 7 Köpfe H5: Handy-Dichte ToDos, Kalender, Suche · Opus
Branch fix/qa7-phone-density von frischem develop (nach H4, fix/qa7-todos, fix/qa7-pictures). Lies docs/design/qa7-heads/README.md (Punkte 5 und 6, Frage 4).
Pflicht: ToDos am Handy: „Als Nächstes“ einzeilig mit „Anfangen“ (Später im ⋯), kein Bild neben der Liste, Filter und „Auswählen“ in einer Zeile; erste Aufgabe bei y ≤ 360 (412 × 915, Seed small). Kalender Monat: ein bis drei Punkte, ab vier die Zahl allein, kein „+n“; Name der Zelle nennt die Anzahl. „Mehr“-Blatt: erste Zeile „Suchen“ (öffnet die Suche). Finanzen, Budgets, Personen, Karten: erste Zeile messen und im PR nennen, nur ändern, wenn derselbe Griff reicht.
Abnahme: check, test, e2e grün; Seed-Spec pinnt y ≤ 360 für ToDos; check:stimulus (Werte dürfen nur sinken).
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### H6 · `fix/qa7-stage-head`

```
Routing: Claude Code · QA 7 Köpfe H6: Wetter und Musik mit Standardkopf · Opus
Branch fix/qa7-stage-head von frischem develop (nach H1, fix/qa7-weather, fix/qa7-pictures). Entscheidungs-PR (Kopfvariante stage entfällt). Lies docs/design/qa7-heads/README.md (Frage 2), MODULE-IDENTITY „Identity 4.0“ und „Pictures“, docs/decisions/weather.md.
Pflicht: Wetter und Musik bekommen den Standardkopf (Titel bei y 100 wie überall, Kennzahl: Temperatur + Ort · Lage bzw. keine). Das Bild steht als Band in der Seite: Desktop ≤ 200 px, Handy 132 px, im Leerzustand 132 / 96 px; das lose Symbol unter dem Titel entfällt; Text steht nur auf freiem Himmel. „Bilder: Aufgeräumt“ zeigt kein Band. HEAD_VARIANTS ohne stage, Wächter und checkIdentity nachziehen, Bullet in docs/decisions/ui-shell.md.
Abnahme: check, test, e2e, e2e:seed grün; Wetterbilder nach docs/howto/pr-screenshots.md (1440 und 412, hell/dunkel, mit und ohne Ort) im PR.
Skills: council, file-pr, babysit-pr. Full stop.
```

## If the answer differs

- **Direction A:** H4 becomes "fade, chevron and a cut entry of 40–60 % on every strip" (S, review loop); H5 targets y ≤ 400.
- **Direction C:** H4 also moves the tabs and the search into a bar above the bottom bar and the desktop tabs into the title row (L, two packages: phone, desktop); the toast, keyboard and Dev-Preview hint positions are part of it.
- **Question 2, stage stays:** H6 only drops the lone icon and lowers the empty stage to 132 px (S).
- **Question 3, no new buttons:** H3 without the planner and passwords buttons.
- **Question 4, search stays:** H5 without the "Mehr" row.
