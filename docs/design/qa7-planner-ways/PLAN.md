# QA 7 · D3 – fix packages (prompts)

Source: [README](README.md) (directions, figures, recommendation). The prompts are written for direction **B** with the recommended answers; [Other answers](#other-answers) says what changes otherwise. Each prompt is its own branch and PR and starts when its condition holds („gemergt“ = PR in `develop`). Package numbers 1–10 are those of [qa/round-7/PLAN.md](../../qa/round-7/PLAN.md).

| #   | Branch                      | Findings            | Size | Starts when                                                               |
| --- | --------------------------- | ------------------- | ---- | ------------------------------------------------------------------------- |
| W1  | `feat/qa7-planner-suggest`  | P15                 | M    | question 1 answered; 3 and 9 gemergt (same planner files)                 |
| W2  | `feat/qa7-planner-field`    | P6, D3, P27 (field) | M    | question 2 answered; W1 gemergt                                           |
| W3  | `feat/qa7-planner-row-menu` | P14, P27 (words)    | S    | W1 gemergt                                                                |
| W4  | `feat/qa7-planner-steps`    | P7                  | M    | question 3 answered; W3 gemergt; no other chat on `core/modules/types.ts` |
| W5  | `fix/qa7-planner-paste`     | P9                  | S    | 3 gemergt (P8 changes the same dialog)                                    |
| W6  | `fix/qa7-plan-entries`      | T9, P23, M4         | S    | question 4 answered; 5 gemergt (ToDo row menu)                            |

One planner implementer at a time: W1 → W2 → W3 → W4; W5 and W6 touch other files and may run beside them. Every prompt: repro (test or seed picture) before the fix, tokens, de/en, FOCUS checklist, `.changes/` note, finding ids and before/after pictures in the PR text.

## W1 · one proposal, at the place · `feat/qa7-planner-suggest`

```
Routing: Claude Code · QA 7 Planer: ein Vorschlag, am Ort · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa7-planner-suggest von frischem develop. Unbeaufsichtigt. Lies docs/design/qa7-planner-ways/README.md (Richtung B, Tabelle „Today, measured“ Zeile P15) und PLAN.md W1, docs/design/FOCUS-GUIDELINES.md.
Pflicht: Verteilen heißt überall „Vorschlag ansehen“ und steht nur dort, wo etwas zu verteilen ist: am zu vollen Tag (Hinweiszeile im Tagesraum, Zeile „mehr als planbar“ in der Woche), an der Gruppe „Noch ohne Tag“, im Reiter „Noch offen“ (statt „Verteilen …“), im Wochen-Widget (?rest=1 bleibt). Aus dem Seitenmenü gehen „Woche vorschlagen“, „Tage einteilen“ und „Nur das hier …“ (steht seit Paket 3 in der Warnzeile); im Tagesfuß gehen „Rest verteilen“ und „Tage einteilen“. „Einmal durchgehen“ heißt „Durchgehen“ und bleibt der eine Menübefehl. „Tage einteilen“ bleibt nur als erster Start (Leerzustand, Willkommenskarte). Die Vorschau öffnet in der Seite über dem Tag, nie als Dialog und nie unter einem Feld; „Übernehmen“ gefüllt, daneben „Lassen“. „Noch ohne Tag“ steht zugeklappt auch im Tagesraum. Keine neue Logik: showPreview, showRest, showSpread, spreadOpen bleiben, nur Einstieg und Wort ändern sich; die Sätze im Feld („Rest verteilen“, „neu verteilen“) gelten weiter.
Abnahme: Test, der die Einstiege je Ansicht zählt (Woche 1440 ≤ 3, 412 ≤ 3; Seitenmenü Woche ≤ 5); planner-hub.spec.ts: Schranken nur senken; check:stimulus: zwei neue Bedienelemente im Tagesraum gegen die entfallenen aufrechnen, sonst Label stimulus-raise mit Begründung; check, test, e2e grün; Bilder 1440 und 412 im PR-Text.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## W2 · the field · `feat/qa7-planner-field`

```
Routing: Claude Code · QA 7 Planer: ein Ort für das Eingabefeld · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa7-planner-field von frischem develop. Unbeaufsichtigt. Lies docs/design/qa7-planner-ways/README.md (P6, Frage 2) und PLAN.md W2, docs/decisions/plan-hub.md (D3), docs/design/planner-hub/README.md „Waits on the maintainer“.
Pflicht: PC: das Feld ist in Tagesraum und Woche das Erste in der Spalte (die angeheftete Zeile .roomField entfällt), Fokus bei Ankunft mit Tastatur wie in der Woche. Handy: kein Feld im Fluss; das Plus („Ding“) öffnet das Blatt, es bleibt nach „Eintragen“ offen, zeigt je Zeile, wo sie liegt („Liegt auf Do – heute ist voll“) mit „Rückgängig“, und schließt mit „Fertig“. Beschriftung „Was steht an?“, Platzhalter „z. B. Steuer 2 Std bis Do“ (de/en), „Eintragen“ ist der eine gefüllte Knopf der Ansicht. Rückmeldungen liegen nie über dem Feld. Entscheidung als Bullet in docs/decisions/plan-hub.md (D2 bestätigt, D3 ohne Abweichung am Handy), Zeile „D2 and D3“ in docs/design/planner-hub/README.md und Punkt 9 in docs/CHATS.md streichen.
Abnahme: planner-hub.spec.ts Pfad E am Handy 0 → 1 Tipp (von Sven mit Frage 2 freigegeben, im PR-Text nennen), Feldoberkante am PC ≤ 260 px in beiden Ansichten; Test: zwölf Zeilen nacheinander im offenen Blatt; kein Element unter der unteren Leiste (412 × 915); check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## W3 · row menu and words · `feat/qa7-planner-row-menu`

```
Routing: Claude Code · QA 7 Planer: Zeilenmenü kurz, klare Wörter · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa7-planner-row-menu von frischem develop. Unbeaufsichtigt. Lies docs/design/qa7-planner-ways/README.md (P14, P27) und PLAN.md W3, docs/howto/list-actions.md.
Pflicht: Zeilenmenü (modules/planner/components/rowMenu.ts): oben das Aktionswort der Quelle („Bezahlt …“), „Los“, „Verschieben …“, „Später“, „Dauer …“, „Aufteilen …“; alles andere hinter „Mehr …“ als zweite Ebene mit „Zurück“ (Tastatur: → öffnet, ← zurück, Fokus auf dem ersten Eintrag). „Fokus starten“ entfällt, wo die Zeile „Anfangen“ zeigt. Wörter (de/en): „Kleiner machen …“ → „Aufteilen …“ (Dialogtitel und Knopf mit), „Fest an diesem Tag“ → „Bleibt am {Tag}“, Marke „fest“ → „bleibt“ (der feste Zeitblock „18:00–19:00 · fest“ bleibt), Vorschau „1 bleibt: fest“ → „1 bleibt am {Tag}“. Kürzel M aus Paket 9 unverändert.
Abnahme: Test: normale Zeile zeigt ≤ 6 Einträge auf der ersten Ebene, kein Eintrag geht verloren (Liste vorher/nachher im PR-Text); check:i18n; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## W4 · steps in the planner · `feat/qa7-planner-steps`

```
Routing: Claude Code · QA 7 Planer: Schritte abhaken und anlegen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa7-planner-steps von frischem develop. Unbeaufsichtigt. Entscheidungs-PR (Quell-Vertrag): core/modules/types.ts ist Hotspot – erste Zeile des Draft-PR-Texts sagt es. Lies docs/design/qa7-planner-ways/README.md (P7, Frage 3) und PLAN.md W4, docs/decisions/plan-hub-2.md (Paket 5a), web/src/modules/CLAUDE.md.
Pflicht: Das aufgeklappte Ding zeigt seine Schritte (PlannableEntry.steps) zum Abhaken (onStepDone, wie „Los“) und ein Feld „Schritt dazu“. Dafür eine neue optionale Methode der Quelle, onStepAdd(id, title); ToDos schreiben in ihre Checkliste, andere Quellen bieten das Feld nicht an. Keine Planer-Sammlung, kein neues Feld im Planer; Schritte bleiben außerhalb des Eingabe-Hashes; STEPS_MAX gilt. „Aufteilen …“: der erste Schritt fragt seine Dauer (5 / 15 / 30 Min, vorgewählt 15), der Rest behält den Rest der Schätzung; die Frist steht nur am Rest. accounts bleibt ausgeschlossen (exclusion.test.ts).
Abnahme: Tests für onStepAdd (ToDos), für die Dauer nach „Aufteilen“ und dafür, dass eine Quelle ohne die Methode kein Feld zeigt; check:modules; check, test, e2e grün; Bullet in docs/decisions/plan-hub.md.
Skills: council, file-pr, babysit-pr. Full stop.
```

## W5 · paste preview · `fix/qa7-planner-paste`

```
Routing: Claude Code · QA 7 Planer: „Plan einfügen“ kurz und klar · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-planner-paste von frischem develop. Unbeaufsichtigt. Lies docs/design/qa7-planner-ways/README.md (P9) und PLAN.md W5; modules/planner/components/PasteDialog.tsx.
Pflicht: Je Ziel eine aufklappbare Zeile („Heute · Mi 2. · 2 Dinge“), das erste Ziel offen, die Zeilen je Ding erst darin. „Nicht im eingefügten Plan“ heißt „Steht nicht im Text · n Dinge · bleiben, wie sie sind“ und ist zugeklappt. Das Kästchen heißt „Was nicht im Text steht, auf später legen“ mit der Beschreibung „n Dinge wandern zu ‚Nächste Wochen‘. Was am Tag bleibt, bleibt.“ (ChoiceList-Muster, description). „Übernehmen“ ist der gefüllte Knopf; ist er gesperrt, nennt die Zeile daneben den Grund („Noch nichts zu legen.“). Die Zählzeile aus Paket 3 (P8, „1 abgehakt“) bleibt.
Abnahme: Test: 12 eingefügte Zeilen auf 4 Ziele ergeben ≤ 8 sichtbare Zeilen vor dem Aufklappen; Dialog bei 1440 × 900 ohne Scrollen bis „Übernehmen“; check:i18n; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## W6 · one plan entry in the modules · `fix/qa7-plan-entries`

```
Routing: Claude Code · QA 7 ToDos, Listen, Routinen: ein Weg in den Plan · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-plan-entries von frischem develop. Unbeaufsichtigt. Lies docs/design/qa7-planner-ways/README.md (T9, P23, M4, Frage 4) und PLAN.md W6. Module importieren einander nicht; nur core/entitylinks/planRow.ts verwenden.
Pflicht: T9 (todos/routes/TodosPage.tsx, Zeilenmenü): solange der Planer an ist, genau ein Plan-Eintrag je Zustand – „In den Plan …“ (erste Wahl im Dialog: heute) oder „Im Planer zeigen“; „Auf heute“ wird „Heute“ bei den Fälligkeiten (setzt weiter nur das Datum). Ohne Planer bleibt „Auf heute“. P23 (lists/routes/ListsPage.tsx): „In den Plan“ / „Im Plan · Di“ als sichtbarer Knopf im Kopf einer Einkaufs- oder Packliste mit offenen Einträgen, der Menüeintrag entfällt dort; keine neue Quelle. M4: die Beschreibungen von Routinen („Abläufe mit Schritten zum Abhaken, die wiederkehren“) und Gewohnheiten („Ziele zum Zählen, täglich oder wöchentlich“) nennen den Unterschied und verweisen in der Bibliothek aufeinander (de/en); Bereiche bleiben.
Abnahme: Test: ToDo-Zeilenmenü zeigt mit Planer nie zwei Plan-Einträge; Listen-Kopf am Handy ohne Überlauf (layout-overflow); check:i18n; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## Other answers

| Answer          | What changes                                                                                                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 = A           | W1: the two commands „Durchgehen“ and „Verteilen …“ stay in the page ⋯; one dialog with the three scopes and the preview replaces the entries at the place. W3: „Mehr“ unfolds in place (5 first). W2 only gives the field a strip of its own and clearance on the phone. |
| 1 = C           | W1 becomes two packages (the view „Einteilen“; the pass as its first section) and needs a hand-off with states first – a new prompt, not this one. W3: three buttons in the opened row.                                                                                   |
| 2 = last row    | W2 keeps the phone's field as the last row and adds the clearance to the bottom bar; path E stays 0.                                                                                                                                                                      |
| 2 = docked      | W2 docks the field in every view; the room loses 60 px on the phone; `planner-hub.spec.ts` rows-in-view bounds must be re-read.                                                                                                                                           |
| 3 = repair only | W4 shrinks to „Aufteilen …“ (duration, deadline), no contract change, `review loop` instead of `council`.                                                                                                                                                                 |
| 3 = leave       | W4 is dropped.                                                                                                                                                                                                                                                            |
| 4 = move        | W6: `routines/manifest.ts` `area: 'plan'`; `check:modules` (one hue per area: cobalt is taken by Wetter – a new hue is needed), sidebar and phone module row re-shot.                                                                                                     |
