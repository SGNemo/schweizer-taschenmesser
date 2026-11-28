# Planner day room – packages (order, common block, prompts, "as built")

Strictly one after another: every package edits `web/src/modules/planner/**`. Behaviour: this folder. Look: the design chat ([handoff/00-common](handoff/00-common.md) „Two sources of truth“).

| # | Package | Branch | Needs | Review |
| --- | --- | --- | --- | --- |
| 1a | Day room and overview | `feat/plan-day-room` | – | review loop |
| 1b | The round runs in the room | `feat/plan-room-round` | 1a | review loop |
| 2 | Routines in the plan | `feat/plan-routines-group` | 1b | council |
| 3 | The pass and „schon erledigt“ for several | `feat/plan-pass` | 2 | council |
| 4 | Smaller link gaps | `feat/plan-links-2` | 3 | review loop |
| 5 | Done is visible, closing a day | `feat/plan-done-close` | 4 | council |
| M | Measure again, tidy | `chore/plan-day-room-measure` | 5 | review loop |

Changed against the brief's proposal, with reasons:
- **Package 1 is two.** URL and modes (1a) and moving the focus page into the room (1b) both rewrite large parts of `PlannerPage.tsx` (2498 lines); apart, each can be paused and judged alone.
- **Package 5 is „done and closing“, without the picture.** The way picture is living scenes' package 3 (`feat/planner-way`, [handoff there](../living-scenes/handoff/03-planner.md)). It stays its own package and **comes after this round's package 5**: its strip belongs in today's room (1a), its flags need the done count (5, `doneToday` in the plan contribution), and it must not run beside any package here (same files). If the maintainer wants the picture earlier: after 1b, without flags – its module page allows that.
- **Council also for 5** (it adds two members to the plan contract).

## common

Every prompt starts with the two head lines and ends with the closing line:

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Routing: Claude Code · Planer-Arbeitsraum, Paket <n>: <Titel> · Opus
```

```
Gemeinsame Regeln: docs/design/planner-day-room/PACKAGES.md#common und handoff/00-common.md („Every package proves“, Punkt für Punkt im PR unter „Abnahme“). Lies zuerst „as built“ der Vorgänger und trage deinen Absatz nach. Skills: <council | review loop>, design:accessibility-review, file-pr, babysit-pr, leaving-pr-comments. Full stop.
```

- **Unattended.** Decisions you had to make go into the PR under „Für dich entschieden“, what stays unclear under „Noch offen“. No question to the maintainer unless a hard rule or the stimulus budget is at stake.
- **Behaviour is decided – build it, do not redesign it.** Words from [COPY](COPY.md) literally, German and English, unless the design chat's copy names the same id.
- **Look:** the design chat's documents if they exist for your surface; otherwise existing planner building blocks only ([handoff/00-common](handoff/00-common.md)).
- **Never loosen a figure.** `IST` is re-measured and written down; a worse figure is fixed or is a `PRICE` this folder names.
- **Heads-up first** in the notes repo for the hotspot `core/modules/types.ts` (packages 2, 5).
- **Done:** `npm run check`, `test`, `e2e`, `check:i18n`, `check:stimulus` green; change note (de, en); bullets in `docs/decisions/plan-day-room.md`; your „as built“ paragraph below.

## Prompts

### Paket 1a

```
# Planer-Arbeitsraum, Paket 1a: Ein aufgerufener Tag ist ein Arbeitsraum (nur dieser Tag, nächster Schritt, der ganze Rest), Woche und 4 Wochen sind Übersicht (sehen, legen, schieben – kein Haken, kein Fach). `/planner` öffnet im Tag von heute. Unbeaufsichtigt.

Branch `feat/plan-day-room` von frischem `develop`. Konzept: CONCEPT.md §1, §2. Übergabe: handoff/00-common.md, handoff/01a-room.md. Wörter: COPY.md R1–R13. A11Y.md.

## Pflicht
1. URL-Modi nach der Tabelle der Übergabe (`planner/room.ts` `modeOf`, Weiterleitungen, `day`/`week`/`span`/`at` bleiben in der URL). 2. Raum: Aufbau in der DOM-Reihenfolge der Übergabe, Deckel `ROOM_ROWS = 7`, höchstens ein Hinweis (`RoomHint` mit Rang), Plätze für Routinen-Gruppe und „Geschafft“. 3. Übersicht: Zeilen in Übersichtsform (Link in den Tag, kein Haken, kein Fach, kein Start), „Tag öffnen“. 4. Einstellung „Planer öffnet mit: Heute · Woche“. 5. Alle Planer-Mess-Skripte auf den neuen Weg umstellen und neu messen.

## Nicht in diesem Paket
Fokus-Runde im Raum (1b) · Routinen-Gruppe (2) · Durchgang (3) · „Geschafft“, „Tag abschließen“ (5) · neue Daten, `db:bump` · das Weg-Bild.

## Abnahme
Raum-DOM enthält nichts von anderen Tagen (Test) · Übersichtszeilen ohne Checkbox (Test) · Neuladen behält den Tag · `staysPut.test.ts` unverändert grün, Schreib-Spion: Moduswechsel schreibt nichts · `wiedereinstieg.spec.ts`: `rowsDom1920`/`rowsDom412` erreichen ihr TARGET · Reiz-Zähler `d1920--planner`, `p412--planner` steigen nicht.
```

### Paket 1b

```
# Planer-Arbeitsraum, Paket 1b: Die Fokus-Runde läuft im Arbeitsraum am nächsten Schritt („Anfangen · 5 Min“, „Los“); die Fokus-Seite wird zur Weiterleitung. Unbeaufsichtigt.

Branch `feat/plan-room-round` von frischem `develop`, nach 1a. Konzept: CONCEPT.md §1. Übergabe: handoff/00-common.md, handoff/01b-round.md. Wörter: COPY.md R9. A11Y.md (Esc beendet keine Runde).

## Pflicht
1. `RoundStage` an der Stelle der Zeilen-Aktionen, `StepStage` ebenso. 2. „Anfangen · 5 Min“ am nächsten Schritt. 3. `/planner/focus/:item` leitet auf `?day=<heute>&item=<key>&run=1` um; alle Aufrufer umstellen. 4. Laufende Runde überlebt Verlassen und Rückkehr; der globale Runden-Hinweis führt in den Raum.

## Nicht in diesem Paket
Änderungen an `core/focus` oder an der Zeitmessung · neue Runden-Arten · alles aus 2–5.

## Abnahme
„Erledigt“ in der Runde schreibt über die Quelle wie bisher, gemessene Minuten wie bisher · Start und Einklappen einer Runde schreiben nichts in Planer-Tabellen · Weiterleitung mit und ohne `step` · Fokus-e2e auf dem neuen Weg grün.
```

### Paket 2

```
# Planer-Arbeitsraum, Paket 2: Routinen stehen im Plan – eine einklappbare Gruppe je Tag statt Zeilen hinter dem Rest; Gewohnheiten lassen sich dort abhaken (je Gewohnheit einschaltbar); „Im Plan zeigen …“ ohne Modulwechsel. Unbeaufsichtigt.

Branch `feat/plan-routines-group` von frischem `develop`, nach 1b. Konzept: CONCEPT.md §3, CONCEPT-LINKS.md L4, L5. Übergabe: handoff/00-common.md, handoff/02-routines.md. Wörter: COPY.md G1–G12. Vorab: Hinweis-Zeile im Notiz-Repo für `core/modules/types.ts`.

## Pflicht
1. Vertrag: `PlannableItem.recurring`, `PlannableSource.onShowInPlan`, `planSwitches` (alle optional). 2. `BoardDay.routines`, „Als Nächstes“ (`asThing`). 3. Routinen: `recurring`, Schalter-Schritte, neue tägliche Starter mit `planner: true`, Marken-Rückfall. 4. Gewohnheiten: `planner?` (aus, bis eingeschaltet) mit `manifest.version` + Migration, Züge je geplantem Tag und Wochenziel, `onDone` = Eintrag, Block-oder-Zeile. 5. Gruppe im Raum, Zahl je Tag in der Übersicht, Auswahl „Im Plan zeigen …“, Angebotszeile.

## Nicht in diesem Paket
Bestehende Routinen oder Gewohnheiten beim Start umschreiben · Serien, Zähler über Tage · Routinen im Durchgang oder in „Rest verteilen“ · `accounts`.

## Abnahme
`staysPut.test.ts:833, 912` (ein datierter Zug wird nie geschrieben) unverändert grün · Schreib-Spion: Zeigen, Falten, Abhaken schreiben keine Planer-Tabelle außer `asThing` · Gewohnheit standardmäßig nicht im Plan · Konvergenz-Tests für `asThing` und `habits.planner` · `wiedereinstieg.spec.ts`: `routinesVisible412` = 4.
```

### Paket 3

```
# Planer-Arbeitsraum, Paket 3: Wiedereinstieg „Einmal durchgehen“ – drei Schritte, je eine Entscheidung: schon erledigt (mehrere, ein Undo, gilt im Quellmodul), heute, der Rest (Vorschau ab morgen). Rechnungen bekommen den Haken im Plan. Unbeaufsichtigt.

Branch `feat/plan-pass` von frischem `develop`, nach 2. Konzept: CONCEPT.md §4, CONCEPT-LINKS.md L1, L3. Übergabe: handoff/00-common.md, handoff/03-pass.md. Wörter: COPY.md P1–P20.

## Pflicht
1. `doneMany` (alles oder nichts, ein Undo-Eintrag), „Erledigt“ in der Auswahlleiste. 2. `invoices` `onDone` über die vorhandene Ein-Tipp-Zahlung. 3. `planner/pass.ts` (`passLists`, `tickable`, `offered`), Schnappschuss `planner.passKnown` beim Verlassen. 4. Ansicht `?pass=1` mit drei Schritten, Entwurf gerätelokal, `proposeDays` mit `from: morgen`. 5. Angebotszeile mit ✕, Eintrag im ⋯, Einstellung „Durchgang anbieten“.

## Nicht in diesem Paket
Ein Dialog, eine Benachrichtigung oder ein Zähler für den Durchgang · eine Zahl der Tage seit dem letzten Besuch · Haken für Abos, Unterlagen, Personen, Listen · Routinen in den Listen.

## Abnahme
Jeder Schritt: Schließen schreibt nichts; Bestätigen ist ein Undo-Eintrag (Aktionsliste in `staysPut.test.ts`) · `doneMany` schreibt keine Planer-Tabelle · Schreib-Spion kennt genau `planner.passKnown`, `passDraft`, `passDismissed` · Durchgang auf Gerät A → kein Angebot auf B · `wiedereinstieg.spec.ts` geht den Durchgang und prüft TARGET für `taps` (≤ 16), `perThingMax` (1), `screens` (4), `tapsToFirstDone` (3, PRICE).
```

### Paket 4

```
# Planer-Arbeitsraum, Paket 4: Verbindungen – Rückweg in den Plan aus jedem Modul, die „Heute“-Karte liest den Plan statt nur ToDos, Marke in der ToDos-Liste anklickbar, Marke in der Rechnungsliste, Erledigtes verschwindet sofort. Unbeaufsichtigt.

Branch `feat/plan-links-2` von frischem `develop`, nach 3. Konzept: CONCEPT-LINKS.md L6–L10. Übergabe: handoff/00-common.md, handoff/04-links.md.

## Pflicht
L6 `core/entitylinks/returnTo.ts` + Rückweg je Zielmodul · L7 „Heute“-Karte aus dem Plan-Beitrag · L8 `PlanMarkLink` in der ToDos-Liste · L9 Marke in der Rechnungsliste nur, wenn `check:stimulus` hält · L10 Test je Quelle, sofort verborgen ohne Schreiben.

## Nicht in diesem Paket
Neue Vertragsmitglieder · Marken oder Fächer für Fitness und Personen · ein Import des Planers in ToDos.

## Abnahme
`returnTo` liest nur das eine Wort und schreibt nichts · Karte zeigt eine Routine und eine Rechnung von heute, Planer aus = Karte wie bisher · L10 je Quelle · Reiz-Zähler der berührten Seiten steigen nicht.
```

### Paket 5

```
# Planer-Arbeitsraum, Paket 5: Geschafftes ist sichtbar („Geschafft“ im Tag, wieder öffenbar) und der Tag hat ein Ende („Tag abschließen“ mit einer Entscheidung zum Offenen). Keine Serien, keine Zahl über Tage. Unbeaufsichtigt.

Branch `feat/plan-done-close` von frischem `develop`, nach 4. Konzept: CONCEPT.md §5, CONCEPT-LINKS.md L2. Übergabe: handoff/00-common.md, handoff/05-done.md. Wörter: COPY.md D1–D8. Vorab: Hinweis-Zeile im Notiz-Repo für `core/modules/types.ts`.

## Pflicht
1. Vertrag `listDone`, `onReopen` in todos, routines, invoices, bookmarks, fitness, habits. 2. `BoardDay.done`, Gruppe „Geschafft“. 3. `doneToday` im Plan-Beitrag. 4. „Tag abschließen“ mit drei Wegen, `planner.closedDay`; ersetzt die Abend-Zeile im Raum.

## Nicht in diesem Paket
Das Weg-Bild (Lebendige Bilder, Paket 3 – kommt danach) · Summen über Tage, Vergleich mit gestern, Lob-Texte · eine Erinnerung ans Abschließen.

## Abnahme
`listDone` je Quelle samt Tagesgrenze · Abschließen: drei Wege, je ein Undo, Schließen schreibt nichts, Routinen werden nie verschoben · kein String zählt über Tage (Test) · Unterlagen-Titel nur als Kategorie.
```

### Paket M

```
# Planer-Arbeitsraum, Paket M: nachmessen, Ziele festschreiben, Arbeitsdokumente aufräumen. Unbeaufsichtigt.

Branch `chore/plan-day-room-measure` von frischem `develop`, nach 5. Übergabe: handoff/M-measure.md.

## Pflicht
Die sechs Punkte der Übergabe.

## Nicht in diesem Paket
Verhaltensänderungen.

## Abnahme
Kein `null` in TARGET, alle TARGETs geprüft · ANALYSIS mit der dritten Spalte · Entscheidungen und Karte der Architektur nachgetragen · `check:docs` grün.
```

## as built

(Each package adds its paragraph here: what was built, what differs from the hand-off and why, the figures measured.)
