# Planner day room – packages (order, common block, prompts, "as built")

Strictly one after another: every package edits `web/src/modules/planner/**`. Behaviour: this folder. Look: the design chat ([handoff/00-common](handoff/00-common.md) „Two sources of truth“).

| #   | Package                                   | Branch                        | Needs | Review      |
| --- | ----------------------------------------- | ----------------------------- | ----- | ----------- |
| 1a  | Day room and overview                     | `feat/plan-day-room`          | –     | review loop |
| 1b  | The round runs in the room                | `feat/plan-room-round`        | 1a    | review loop |
| 2a  | Routines as a group                       | `feat/plan-routines-group`    | 1b    | council     |
| 2b  | Habits can be ticked in the plan          | `feat/plan-habits`            | 2a    | council     |
| 3   | The pass and „schon erledigt“ for several | `feat/plan-pass`              | 2b    | council     |
| 4   | Smaller link gaps, the „Heute“ card       | `feat/plan-links-2`           | 3     | council     |
| 5   | Done is visible, closing a day            | `feat/plan-done-close`        | 4     | council     |
| M   | Measure again, tidy                       | `chore/plan-day-room-measure` | 5     | review loop |

Changed against the brief's proposal, with reasons:

- **Package 1 is two.** URL and modes (1a) and moving the focus page into the room (1b) both rewrite large parts of `PlannerPage.tsx` (2498 lines); apart, each can be paused and judged alone.
- **Package 5 is „done and closing“, without the picture.** The way picture is living scenes' package 3 (`feat/planner-way`, [handoff there](../living-scenes/handoff/03-planner.md)). It stays its own package and **comes after this round's package 5**: its strip belongs in today's room (1a), its flags need the done count (5, `planToday.done`), and it must not run beside any package here (same files). If the maintainer wants the picture earlier: after 1b, without flags – its module page allows that.
- **Package 2 is two.** The group, the contract and `asThing` (2a) stand without habits; habits bring a schema change and privacy cases of their own (2b).
- **Council also for 4 and 5.** 4 adds a contribution kind (`planToday`), 5 two members to the plan contract.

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
- **Heads-up first** in the notes repo for the hotspot `core/modules/types.ts` (packages 2a, 3, 4, 5).
- **Done:** `npm run check`, `test`, `e2e`, `check:i18n`, `check:stimulus` green; change note (de, en); bullets in `docs/decisions/plan-day-room.md`; your „as built“ paragraph below.

## Prompts

### Paket 1a

```
# Planer-Arbeitsraum, Paket 1a: Ein aufgerufener Tag ist ein Arbeitsraum (nur dieser Tag, nächster Schritt, der ganze Rest), Woche und 4 Wochen sind Übersicht (sehen, legen, schieben – kein Haken, kein Fach). `/planner` öffnet im Tag von heute. Unbeaufsichtigt.

Branch `feat/plan-day-room` von frischem `develop`. Konzept: CONCEPT.md §1, §2. Übergabe: handoff/00-common.md, handoff/01a-room.md. Wörter: COPY.md R1–R13. A11Y.md.

## Pflicht
1. URL-Modi nach der Tabelle der Übergabe (`planner/room.ts` `modeOf`, Weiterleitungen, `day`/`week`/`span`/`at` bleiben in der URL; `item` allein → Übersicht, `new` → Raum von heute). 2. Raum: Aufbau in der DOM-Reihenfolge der Übergabe, Deckel `ROOM_ROWS = 7` (`planner.roomFold`), höchstens ein Hinweis (`RoomHint` mit Rang), Plätze für Routinen-Gruppe und „Geschafft“, Leerzustände R10/R10b/R10c. 3. Übersicht: Zeilen auf heute und später in Übersichtsform (Link in den Tag, kein Haken, kein Fach, kein Start), „Tag öffnen“; Zeilen auf vergangenen Tagen, in „Noch offen“ und unter „Noch ohne Tag“ bleiben wie gebaut. 4. Einstellung „Planer öffnet mit: Heute · Woche“. 5. Schreib-Spion je `_meta`-Schlüssel (`metaSpy.ts`). 6. Alle Planer-Mess-Skripte auf den neuen Weg umstellen und neu messen.

## Nicht in diesem Paket
Fokus-Runde im Raum (1b) · Routinen-Gruppe (2) · Durchgang (3) · „Geschafft“, „Tag abschließen“ (5) · neue Daten, `db:bump` · das Weg-Bild.

## Abnahme
Raum-DOM enthält nichts von anderen Tagen (Test) · Übersichtszeilen auf heute/später ohne Checkbox, kein Link führt auf einen Tag, der zurückleitet (Test) · Neuladen behält den Tag · `staysPut.test.ts` unverändert grün, Schreib-Spion: Moduswechsel schreibt nichts · `wiedereinstieg.spec.ts`: `rowsDom1920`/`rowsDom412` erreichen ihr TARGET · Reiz-Zähler `d1920--planner`, `p412--planner` steigen nicht.
```

### Paket 1b

```
# Planer-Arbeitsraum, Paket 1b: Die Fokus-Runde läuft im Arbeitsraum am nächsten Schritt („Anfangen · 5 Min“, „Los“); die Fokus-Seite wird zur Weiterleitung. Unbeaufsichtigt.

Branch `feat/plan-room-round` von frischem `develop`, nach 1a. Konzept: CONCEPT.md §1. Übergabe: handoff/00-common.md, handoff/01b-round.md. Wörter: COPY.md R9. A11Y.md (Esc beendet keine Runde).

## Pflicht
1. `RoundStage` an der Stelle der Zeilen-Aktionen, `StepStage` ebenso. 2. „Anfangen · 5 Min“ am nächsten Schritt. 3. `/planner/focus/:item` leitet auf `?day=<heute>&item=<key>&run=1` um (`#k` aus der Einheit abtrennen, als `part`); alle Aufrufer umstellen. 4. Laufende Runde überlebt Verlassen und Rückkehr; der globale Runden-Hinweis führt in den Raum.

## Nicht in diesem Paket
Änderungen an `core/focus` oder an der Zeitmessung · neue Runden-Arten · alles aus 2–5.

## Abnahme
„Erledigt“ in der Runde schreibt über die Quelle wie bisher, gemessene Minuten wie bisher · Start und Einklappen einer Runde schreiben nichts in Planer-Tabellen · Weiterleitung mit und ohne `step` · Fokus-e2e auf dem neuen Weg grün.
```

### Paket 2a

```
# Planer-Arbeitsraum, Paket 2a: Routinen stehen im Plan – eine eingeklappte Gruppe je Tag statt Zeilen hinter dem Rest; „Als Nächstes“ für einen Tag; „Im Plan zeigen …“ ohne Modulwechsel; die Marke „Im Plan · Di“ auch ohne gespeicherte Zeile. Unbeaufsichtigt.

Branch `feat/plan-routines-group` von frischem `develop`, nach 1b. Konzept: CONCEPT.md §3, CONCEPT-LINKS.md L5. Übergabe: handoff/00-common.md, handoff/02a-routines.md. Wörter: COPY.md G1–G12. Vorab: Hinweis-Zeile im Notiz-Repo für `core/modules/types.ts`.

## Pflicht
1. Vertrag: `PlannableItem.recurring`, `PlannableSource.onShowInPlan`, `planSwitches`, `fallbackDay` an der Marke (alle optional). 2. `planner_item.asThing` als Datum, `manifest.version` + Migration. 3. `BoardDay.routines`. 4. Routinen: `recurring`, Schalter-Schritte, neue tägliche Starter mit `planner: true`, `fallbackDay`. 5. Gruppe im Raum (standardmäßig zu), Zahl je Tag in der Übersicht, Auswahl „Im Plan zeigen …“ in Gruppe und Raum-⋯, Angebotszeile.

## Nicht in diesem Paket
Gewohnheiten (2b) · bestehende Routinen beim Start umschreiben · Serien, Zähler über Tage · Routinen im Durchgang oder in „Rest verteilen“ · `accounts`.

## Abnahme
`staysPut.test.ts:833, 912` (ein datierter Zug wird nie geschrieben) unverändert grün · Schreib-Spion je Schlüssel: Zeigen, Falten, Abhaken schreiben keine Planer-Tabelle; „Als Nächstes“ nur `asThing`; in `_meta` nur `planner.routinesFold`, `planner.routinesOffer` · `asThing` von gestern wirkt nicht · Konvergenz-Test für `asThing`.
```

### Paket 2b

```
# Planer-Arbeitsraum, Paket 2b: Gewohnheiten lassen sich im Plan abhaken – je Gewohnheit einschaltbar (standardmäßig aus), nur heute abhakbar, nicht verschiebbar; Wochenziele unter „Diese Woche“. Unbeaufsichtigt.

Branch `feat/plan-habits` von frischem `develop`, nach 2a. Konzept: CONCEPT.md §3 „Habits join“, CONCEPT-LINKS.md L4. Übergabe: handoff/00-common.md, handoff/02b-habits.md. Wörter: COPY.md G4, G5, G8.

## Pflicht
1. `habits.planner?` (aus, bis eingeschaltet) mit `manifest.version` + Migration und Schalter im Editor. 2. `list()`: Zug je geplantem Tag, Wochenziel auf heute. 3. `onDone` nur für heute (Zählziel auf Tagesziel heben, Wochenziel einmal je Tag), Undo stellt den Stand davor her; keine Fokus-Runde für Gewohnheiten. 4. `onShowInPlan`, `planSwitches`, `fallbackDay`. 5. Block und Zug nie doppelt: Zeit bleibt frei, Anzeige in der Routinen-Gruppe. 6. Datenschutz-Fälle der Übergabe.

## Nicht in diesem Paket
Verschieben oder Festmachen von Gewohnheiten · ein eigener Kalender-Block oder eine Planer-Benachrichtigung je Gewohnheit · Serien · Änderungen am `aiSchema` der Gewohnheiten.

## Abnahme
Gewohnheit standardmäßig nicht im Plan · `onDone` verweigert ein anderes Datum · Undo entfernt genau den geschriebenen Eintrag · kein Verschieben/Festmachen angeboten · `vaultPlanPrivacy.test.ts` um Gewohnheits-Titel erweitert (nicht in `calendarItems`, Benachrichtigungen, KI-Agenda) · Konvergenz-Test für `habits.planner`.
```

### Paket 3

```
# Planer-Arbeitsraum, Paket 3: Wiedereinstieg „Einmal durchgehen“ – drei Schritte, je eine Entscheidung: schon erledigt (mehrere, ein Undo, gilt im Quellmodul), heute, der Rest (Vorschau ab morgen). Rechnungen bekommen den Haken im Plan. Unbeaufsichtigt.

Branch `feat/plan-pass` von frischem `develop`, nach 2b. Konzept: CONCEPT.md §4, CONCEPT-LINKS.md L1, L3. Übergabe: handoff/00-common.md, handoff/03-pass.md. Wörter: COPY.md P1–P20. Vorab: Hinweis-Zeile im Notiz-Repo für `core/modules/types.ts` (`doneNote`).

## Pflicht
1. `doneMany` (alles oder nichts, ein Journal-Eintrag, eigener Fehlerfall), „Erledigt“ in der Auswahlleiste. 2. `invoices` `onDone` = `markPaid` (nicht `payWithUndo`), mit dem Undo-Test der Übergabe; Zeile behält Haken und Aktion (`ThingRow.tsx:254`); jeder Toast nennt „als heute bezahlt“ (`doneNote`); die zwei überholten Entscheidungen benennen. 3. `planner/pass.ts` (`passLists`, `tickable`, `offered` nur aus synchronisierten Daten: vergangene Tage und „Frist vorbei“). 4. Ansicht `?pass=1` mit drei Schritten, Entwurf gerätelokal, Vorschau über `previewUser(…, { loose, notBefore: morgen })`, `takeOffMany`; feste und geteilte Zeilen bleiben. 5. Angebot als erster Hinweis im Raum und Zeile in der Übersicht, ✕, Eintrag im ⋯, Einstellung „Durchgang anbieten“.

## Nicht in diesem Paket
Ein Dialog, eine Benachrichtigung oder ein Zähler für den Durchgang · eine Zahl der Tage seit dem letzten Besuch · Haken für Abos, Unterlagen, Personen, Listen · Routinen in den Listen · `planner.passKnown` schreiben, solange ein Angebot steht oder ein Durchgang läuft.

## Abnahme
Jeder Schritt: Schließen schreibt nichts; Bestätigen ist ein Journal-Eintrag (Aktionsliste in `staysPut.test.ts`) · `doneMany`: Quelle 3 von 7 wirft → alle Tabellen wie vorher, kein Journal-Eintrag · Rechnung: Undo nimmt Zahlung, Finanz-Buchung und Folgerechnung zurück – sonst kein `onDone` für Rechnungen · Schreib-Spion kennt genau `planner.passKnown`, `passDraft`, `passDismissed`; Verlassen schreibt `passKnown` nur ohne Angebot und ohne Entwurf · Durchgang auf Gerät A → `offered` auf B falsch · `wiedereinstieg.spec.ts` geht den Durchgang und prüft TARGET für `taps` (≤ 16), `perThingMax` (1), `screens` (4), `tapsToFirstDone` (10, PRICE).
```

### Paket 4

```
# Planer-Arbeitsraum, Paket 4: Verbindungen – Rückweg in den Plan aus jedem Modul, die „Heute“-Karte liest den Plan über einen eigenen Beitrag `planToday` statt nur ToDos, Marke in der ToDos-Liste anklickbar, Marke in der Rechnungsliste, Erledigtes verschwindet sofort. Unbeaufsichtigt.

Branch `feat/plan-links-2` von frischem `develop`, nach 3. Konzept: CONCEPT-LINKS.md L6–L10. Übergabe: handoff/00-common.md, handoff/04-links.md. Vorab: Hinweis-Zeile im Notiz-Repo für `core/modules/types.ts`.

## Pflicht
L6 `core/entitylinks/returnTo.ts` + Rückweg je Zielmodul · L7 Beitragsart `planToday` (nur der Planer liefert, nur die „Heute“-Karte liest) · L8 `PlanMarkLink` in der ToDos-Liste · L9 Marke in der Rechnungsliste nur, wenn `check:stimulus` hält · L10 Test je Quelle, sofort verborgen ohne Schreiben, Vorkommens-Schlüssel ausgenommen.

## Nicht in diesem Paket
Etwas an `calendarItems` anhängen · Marken oder Fächer für Fitness und Personen · ein Import des Planers in ToDos · `accounts`.

## Abnahme
`returnTo` liest nur das eine Wort und schreibt nichts · Karte zeigt als nächsten Schritt auch eine Routine oder Rechnung, Planer aus = Karte wie bisher · KI-Agenda und Tray rufen `planToday` nie · `accounts`-Ausschluss-Test kennt die Beitragsart · `vaultPlanPrivacy.test.ts` um die Karte erweitert · L10 je Quelle · Reiz-Zähler der berührten Seiten steigen nicht.
```

### Paket 5

```
# Planer-Arbeitsraum, Paket 5: Geschafftes ist sichtbar („Geschafft“ im Tag, wieder öffenbar) und der Tag hat ein Ende – „Tag abschließen“ bekommt eine Bedeutung: ein Blatt im Tag von heute mit einer Entscheidung zum Offenen. Keine Serien, keine Zahl über Tage. Unbeaufsichtigt.

Branch `feat/plan-done-close` von frischem `develop`, nach 4. Konzept: CONCEPT.md §5, CONCEPT-LINKS.md L2. Übergabe: handoff/00-common.md, handoff/05-done.md. Wörter: COPY.md D1–D10. Vorab: Hinweis-Zeile im Notiz-Repo für `core/modules/types.ts`.

## Pflicht
1. Vertrag `listDone` in todos, routines, invoices, bookmarks, fitness, habits; `onReopen` nur für todos, bookmarks und Rechnungen ohne Teilzahlung (genaue Umkehr des Hakens). 2. `BoardDay.done`, Gruppe „Geschafft“, Einstellung „Geschafft im Tag zeigen“. 3. `planToday.done`. 4. `CLOSE_PATH = /planner?close=1` (ohne Datum) → Blatt im Raum von heute; Knopf der „Heute“-Karte und Abend-Benachrichtigung landen dort und heißen „Tag abschließen“, das Wochen-Widget bleibt bei „Rest verteilen“; drei Wege (verteilen ab morgen · ohne Tag · liegen lassen), feste Zeilen bleiben und werden genannt; `planner.closedDay`; Einstellung „Tag abschließen anbieten“.

## Nicht in diesem Paket
Das Weg-Bild (Lebendige Bilder, Paket 3 – kommt danach) · Summen über Tage, Vergleich mit gestern, Lob-Texte · eine neue Erinnerung · „Rest verteilen“ der Übersicht ändern.

## Abnahme
`listDone` je Quelle samt Tagesgrenze · Abschließen: drei Wege, Schließen schreibt nichts, Routinen, feste und geteilte Zeilen werden nie verschoben · „Wieder öffnen“ lässt selbst Eingetragenes stehen (Test je Quelle) · Karte und Benachrichtigung landen im Blatt, auch am nächsten Morgen im neuen Heute · kein String zählt über Tage (Test) · `vaultPlanPrivacy.test.ts` um `listDone` erweitert.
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

**1a – day room and overview** (`feat/plan-day-room`). Built: `planner/room.ts` (`modeOf` with a table test, `roomParts`, `ROOM_ROWS = 7`, `pickHint`), `components/DayRoom.tsx` (head with previous / next day and „Zur Woche“, `RoomHint`, next step, „Heute noch“, fixed times, empty slots for routines and „Geschafft“; the field follows the card), `ThingRow` `overview` (a link `?day=&item=`, no tick, compartment, start or swipe), „Tag öffnen“ in the overview's day head and on a second tap of the picked tile, the setting `openWith`, `__tests__/metaSpy.ts` (used by `kindAction.test.ts`). Differs: the overview keeps its sheet's „Zuerst“ / „Danach“; „Das zuerst“ is not built (no move-to-top action exists); no hint candidate for a day off; `[`/`]` are not in a shortcut help (the app has none for page keys); the look of `planner-day-look` (merged while this package was built) ported for the room: room bar (‹ date · „Heute“ › … „Zur Woche“), two columns on the desktop, the next step as the large card, „Heute noch · n“ as a card, fixed times sunken without a card, one hint line, the field sticky at the foot, R10 final; overview: chevron on link rows, „Tag öffnen“ as a ghost button in the day head. Not yet from the look: the field's note „legt auf …“ (L3), the hero's „Anfangen · 5 Min“ / „Mehr“ (1b), fixed times as one-line rows (they keep the appointment's panel), the „Routinen“ line on tiles (2a). The React Compiler now compiles `PlannerPage` (it skipped it before), so the drag rows are looked up when a gesture starts instead of filling a map during render. Figures (`wiedereinstieg.spec.ts`): `rowsDom1920` 33 → 6, `rowsDom412` 32 → 6 (TARGET reached; 412's TARGET set to today's own rows, see decisions), `routinesVisible412` 1 → 4; prices: `taps` 38, `screens` 10 („Zur Woche“ and „open the day“), `rowsViewport412` and `rowsDomToday412` 6 (no phone fold). Sibling scripts walk the new path; every rise is a named price in its script: „Zur Woche“ +1 (`planner-counter`, `wochenende` C/F, `tag-kippt` T3, `planner-hub` C2/D/F, `planner-hub-2` B/D3/D4, `planner-rethink` U1), „Nächster Tag“ +1 where a scene's today is empty (`planner-hub` A/B/C1/C3), `planner-hub-2` D1 15 → 17 (two „Nächster Tag“ once: bare `/planner` returns to the room shown last today in this run). `kopf-leer` D (the room on first open): PC 23 controls, phone 22 (bounds 40, 28).

**1b – the round in the room** (`feat/plan-room-round`). Built: `components/RoundStage.tsx` (clock in tabular figures, a 4 px bar in the planner's hue, „Fertig“ filled, „Pause“ / „Weiter“, „+5 Min“, „Runde beenden“; another round running: replace-or-keep in place), `StepStage` `inline` (h3, „Später“ / done back to the row), „Anfangen · 5 Min“ / „Los“ under the next step on today only, `RoundLine` („Läuft: {title} · {time} · Zur Runde“) as the room's first hint when the round is folded, Esc folds (never ends), `/planner/focus/:item` → `planFocusPath` redirect, `run`/`part`/`step` read once. Differs: the start button's name keeps its visible words first (WCAG 2.5.3, see decisions); the round's view follows its row, so a running round of a later row shows in the next step's place as a view only. Figures: `planner-hub-2` C1 taps 8 → 7 (no „Aufklappen“ before „Los“). Tests: `roomRound.test.tsx` (redirect, write spy: start and Esc write only `focus.session`, „Fertig“ with measured minutes, later day no start, replace-or-keep), `stepMode.test.tsx` on the room path, `e2e/planner-round.spec.ts` (axe light/dark, 1920/412).

**2a – routines as a group** (`feat/plan-routines-group`). Built: contract (all optional) `PlannableItem.recurring`, `PlannableSource.onShowInPlan` / `planSwitches`, `PlanMarkInput.fallbackDay`; `planner_item.asThing` (v9, empty migration, convergence test); `BoardDay.routines` (+ `routinesDone` for today), members out of `rows`, minutes still in `planned`, never proposed (`withFold`); routines: `recurring`, the two switch steps, list order daypart → reminder → name, a turn done today listed `done`, daily starters shown, the mark from `turnDayOf` without a row. Room: `RoutinesGroup` (folded line G1/G2/G3, `_meta` `planner.routinesFold`, open tick rows; member ⋯ „Los“, „Als Nächstes“, „Verschieben …“, G6), `RoutinesChooser` (G7, group ⋯ and room ⋯), the offer G9/G10 with ✕ (`planner.routinesOffer`), G2b in the next step's place, `?item=` of a member unfolds the group unwritten; overview tiles G11. Differs: see decisions (done-today listing, „Als Nächstes“ leads the day, offer rank). Figures (`wiedereinstieg`): `taps` 38 → 34 („Nur das hier“ needs no pick for routines), today's rows 6 → 2, `routinesVisible…` 4 (the line names them). Stimulus: `p412--planner` lower; `routines` page links/icons +3 (the L5 mark on every shown routine) – needs approval.

**2b – habits in the group** (`feat/plan-habits-group`; `feat/plan-habits` held an older branch). Built: `habits_goal.planner?` (v3, empty migration, convergence test) and the switch G8 „Im Plan zeigen“ in the goal editor (only while the planner is on); `habits/plannable.ts` lists `recurring` turns – one per scheduled day (`<id>:<date>`, none on a rest day) and a weekly turn on today (`<id>:w<monday>`, with `PlannableItem.week` for G5 „{m} von {n}“, drawn by the planner) while the week is short, a turn done today `done`; `onDone` only for today's key (weekly: this week's), raises today's entry to the day's target, an entry at target stays; `onShowInPlan` / `planSwitches`; the mark from `nextTurnDay` in the editor. Planner: `days.ts` `isDayBound` (no move, lock, take-off, selection, „Später“, spread, sentence, engine item or run-record title, no round; tick on today only, also as „Als Nächstes“), a minute-less recurring turn takes no time and no run-record title, the kept-free block shows on its member (`BoardRow.kept`) instead of as a blocker row, weekly members under „Diese Woche“ (G4), the offer names routines only. Privacy pin `core/modules/habitPlanPrivacy.test.ts` (run record, rows, the planner's calendar items / the agenda, notifications).

**3 – the pass „Einmal durchgehen“** (`feat/plan-pass`). Built: `actions.ts` `doneMany` (one `act`, given order, own catch: rollback, `undoFailed` or P-failure toast; emitted events are not retracted), `takeOffMany`, `spreadRest` (the spread of `spreadOpen` from `notBefore`, things without a row too; fest and split stay, P17b); the single-tick toast reads `PlannableSource.doneNote` (`{ one, many }`: P18c and P18b differ); invoices `onDone` = `markPaid` with the undo test in `core/modules/invoicePlanTick.test.ts` (open again, booking and next invoice gone, part payment and defaults kept) – green with the recorder alone; `ThingRow` keeps tick and action (the action first in ⋯); the selection bars' „{n} erledigt“ (P20) in the room's day selection and in „Noch offen“; `planner/pass.ts` (`passLists`, `tickable`, `offered`, `listedKeys`, `leftKeys`, the checked readers of `_meta`); `routes/PassView.tsx` (`PlannerPage` renders it for `?pass=1`), LOOK §3 (h2, step dots, the question, list cards with caps legends, sticky 64 px foot, „Schon auf heute“ sunken, five day cards with „neu“); the offer as `HINT_RANK.pass` and one line above the band, ✕, ⋯ P1, setting P19 `passOffer`. Differs: `offered` takes no `today` (the board is already today's); steps 2 and 3 work on every open thing after „Alle offenen zeigen“ (the draft keeps `wide`; see decisions) – without it nothing without a day can be spread; things on a later day are never spread; no separate mail-pile line in step 2 (the pile is a row of „Noch ohne Tag“ and is listed as one thing); `doneNote` is an object. Figures (`wiedereinstieg.spec.ts`, now asserting TARGET for four): `taps` 34 → 15, `perThingMax` 3 → 1, `screens` 8 → 4, `tapsToFirstDone` 10 (PRICE), `parked` 10 → 0, `noDayLeft` 0, `todayThings` 3 (a new PRICE ≤ 5: step 2 lays three picks), two things from before find no room in the 7-day horizon and stay on their passed day (named, P17).

**4 – links between modules and plan** (`feat/plan-links-2`). Built: `core/entitylinks/returnTo.ts` (`returnRoute(from, day)`, `withReturn`, `usePlanReturn`/`useBackToPlan`; `invoices/returnTo.ts` re-exports), the fan's „Ganz öffnen“ appends `from=plan&day=<room>`, the exits of todos, invoices, subscriptions (editor and cancel step), vault, routines (editor and run), bookmarks, calendar, fitness, mail („Zur Liste“) and people („Alle Personen“, the wide panel's close) return once; lists get none (no exit). L7: `contributions.planToday` (types + `collectPlanToday`/`usePlanToday`, `accounts` skipped), the planner's `today.ts` (same collectors and `buildBoard`, sources read 28 days ahead), the „Heute“ card shows the room's next step (title → the row, „Anfangen · 5 Min“ → the round there) and „{n} Dinge heute · Routinen · {m} offen“; planner off = the card as before. L8 not built – a link per ToDos row breaks its stimulus budget (links 19 → 39, icons 87 → 107 at 1920); the maintainer chose to keep the words (see decisions). L9: the invoice row's meta names „Im Plan · Mi“ while it lies on a day. L10: `listingSources` + board rule, occurrence keys excluded. Differs: the card shows no „Später“/⋯ and no meta (minutes, time) for a plan step – the first needs a planner action from a module, the second a field `PlanToday` does not carry yet (both one tap away in the room); `done` waits for package 5; L10 only within the read's days, all readers on one reach (council, see decisions). Tests: `returnTo.test.tsx`, `plan-return.seed.spec.ts`, `planToday.test.ts`, `planTodayReaders.test.ts`, `nextWidgetPlan.test.tsx`, `goneAtOnce.test.ts` (fails without the board rule), the `accounts` guard (`accounts/__tests__/exclusionPlanToday.test.ts`, a file of its own: `exclusion.test.ts` is protected by the ratchet) and the vault privacy case. Stimulus: within budget after L8 was held back; `d1920--home-all` and `p412--home-calm` measured lower.

**5 – done and closing** (`feat/plan-done-close`). Built: `PlannableSource.listDone` / `onReopen` and `PlanDone` (`reopen: false`) in `core/modules/types.ts`; `listDone` in todos (`completedAt`), routines (`lastDoneOn`), invoices (`paidAt`), bookmarks (new `doneOn`, version 6), fitness (logged sessions), habits (target reached, plan goals only); `onReopen` in todos, bookmarks and invoices, refused where it would remove a changed next turn or with part payments. `collectPlanDone` / `usePlanDone` (core), `withDone` and `BoardDay.done` (today only), `components/DoneGroup.tsx` below the routines group (folded, the day's count, „Wieder öffnen“ in one `act`), `planToday.done`; settings `showDone`, `closeOffer`. `close.ts` (`CLOSE_PATH`, `closeLoose`, `closeStays`, `closeOffered`, `planner.closedDay`), `components/CloseSheet.tsx` (D4, D5, D6 with „Liegen lassen“ default, the pass's spread preview from tomorrow, „Bleibt auf heute:“), `modeOf` row for `close`, the room's closed state (D7, D8; no next step, no hint, no pass offer), the hint at rank 4 and the ⋯ entry; the card's button, the evening notification and its setting renamed (D3, D3b, D4b, D11, D11b), `plan.restRequested` → `CLOSE_PATH`; the head's day-end sentence removed. Differs: the board reads „Geschafft“ for today only; „nothing open any more“ offers the close only after something was done; the spread's toast is the pass's „Verteilt.“. Scripts: `planner.spec` („Tag abschließen“ from the card into the sheet), `wochenende` H (the hint instead of the head's sentence); stimulus within budget.
