# QA-Runde 7 – Plan

Quelle: [FINDINGS.md](FINDINGS.md) (Ids W, G, Ü, T, P, M, K, S, E, X, B). Sortierung: A-Funde und Funde mehrerer Tester zuerst, dann Orientierung, dann Kosmetik. Was Gestaltung neu entscheiden muss, geht als Fable-Design-Auftrag raus, nicht als Fix. Freigegeben am 2026-12-02 (Antworten unten); Reihenfolge im [Startplan](#startplan).

## Pakete – nach Bereich = Branch

| #   | Branch                  | Funde                                                                                                                                                                                                                                                                                     | Aufwand | Stufe / Hinweis                                                             |
| --- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------- |
| 1   | `fix/qa7-weather`       | **W1** Ort auf der Wetterseite · W3 Wochenend-Zeile · W2 nachstellen · W4 Einstellungs-Abschnitt · W5/B3 „Dezent“ ohne Szene · W7 Tageszeit ohne Ort · W9 Karte ohne Bild mit Text                                                                                                        | M       | 1; vorher Überschneidung mit offenem PR `feat/clock-weather` (#1234) prüfen |
| 2   | `fix/qa7-money`         | **G1** Satz je Reiter · **G2** Überzug zeigen · G3 Kategorie-Chips · G4 „Geht das?“ erklären · G5 Erfassungszeile erklärt Freitext · G6 Budget-Prognose erst ab Monatsmitte                                                                                                               | M       | 1                                                                           |
| 3   | `fix/qa7-planner-calm`  | **P2** Abladen ohne Tag (Frage 3) · **P3/P4** Kopf: eine Zahl, Termine zählen · **P5** „Nur das hier …“ in der Warnzeile · **P8** `[x]` · **P10** Fristen auch Tag/Handy · **P11** leerer Vorschlag · P12 nachstellen · P19 · P20 · P26 · P30                                             | L       | 1; einziger Planer-Umsetzer bis zum PR                                      |
| 4   | `fix/qa7-shell`         | **P1** Planer-Zugang nach Frage 2 · **X1** Dev-Hinweis einmal je Sitzung, oben · E3 Toast „Modul ist aus“ um „Einschalten“ erweitern · E1 Bilder-Auswahl offen · E2 Punkt beschriften · E5 Favoriten mit Namen · M13 Mail „nur am PC“ in der Web-Bibliothek                               | S       | 1; `AppShell.tsx`, `router.tsx` sind Hotspots (kleine lokale Änderungen)    |
| 5   | `fix/qa7-todos`         | **T1** neue Zeile markieren + ins Bild · **Ü6/T3** eine Definition „heute“ für Kopf, Abschnitt und Karte · T2 „Heute“ zuerst · T4 ein Steuerelement im Auswählen-Modus · T6 · T7 Wisch-Hinweis einmalig · T8 Datum in der Marke · **T10** „Auf morgen“ ohne Einstellung · P13 nachstellen | M       | 2 (nach 2)                                                                  |
| 6   | `fix/qa7-search-new`    | **S1** Treffer vor „Neu“ · **S6** Typ nach Modul vorwählen, Mittelknopf überall „Neu“ · S2 nachstellen · S3 zweite Zeile mit Datum/Betrag · S4 „nichts gefunden“, Inhalte vor Einstellungen · S5 Typnamen aus dem Katalog                                                                 | M       | 2 (nach 4); `quickCapture/**` war Tabu in Runde 6 – Board-Notiz vorher      |
| 7   | `fix/qa7-home`          | Ü3 Einrichtung als schmale Zeile · Ü4 Wochenlast-Balken nach Auslastung · Ü5 Hinweise als Liste · Ü7 Cockpit „Beenden“ dauerhaft · Ü8 · Ü9 · Ü10 · Ü13 · Ü14 Cockpit aus dem Plan · Ü2 Karten nicht strecken                                                                              | M       | 3 (nach 3; Wochenlast und Cockpit lesen den Plan)                           |
| 8   | `fix/qa7-pictures`      | Urteil je Bild (FINDINGS „Urteil je Bild“): B1 · B2 · P25 · Übersicht-Kopf niedriger · M5 Uhr-Nachtzeilen in „Aufgeräumt“ · M7 Musik-Band                                                                                                                                                 | M       | 3 (nach 1)                                                                  |
| 9   | `fix/qa7-planner-keys`  | **P16** Tastatur (Fokus, Space = Erledigt, `[`/`]` auch in der Woche) · P17 Kürzelblatt · P18 Mehrfachauswahl „Noch ohne Tag“ · P28 Termin verschieben · P31 · P21 · P22 Betrag in der Plan-Zeile · P24 Quelle in „Warum hier?“ · P29 leeres Band · P32 Haken 28 px                       | M       | 3 (nach 3 und 4)                                                            |
| 10  | `fix/qa7-modules-small` | M1 typische Routinen ohne JSON · M2 Statistik erst nach einer Woche · M3 · M6 „Diese Woche“ bei Personen · M9 · M11 · M12 · E4 Leerzustände ein Knopf, ein Satz                                                                                                                           | S       | 4 (nach 5)                                                                  |

Wann was startet: [Startplan](#startplan).

## Fable-Design-Aufträge (Gestaltung neu entscheiden)

| #   | Branch                    | Funde                                                   | Warum kein Fix                                                                                                                                                                                                                    |
| --- | ------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `design/qa7-heads`        | K1 · K2 · K3 · K4 · P33 · W6 · T5 · X5 · M8 · M10 · M14 | Kopf-Muster (Hauptknopf, ⋯, Zahnrad, Kennzahl) für 25 Module und Handy-Dichte; baut auf U41 Kopfbandhöhen auf: Branch `fix/ui6-head-heights` existiert – erst dessen Stand lesen und weiterführen, kein zweiter Kopf-Chat daneben |
| D2  | `design/qa7-home`         | Ü1 · Ü11 · Ü12 · G7                                     | Was „Ausführlich“ zeigt, wie Karten ohne Bild unterscheidbar bleiben, eine Karte „Heute“                                                                                                                                          |
| D3  | `design/qa7-planner-ways` | P15 · P14 · P7 · P9 · P27 · T9 · P6 · P23 · M4          | Vier Verteil-Wege → zwei, Zeilenmenü, Schritte im Planer, Ort des Eingabefelds (offene D2/D3 aus [planner-hub](../../design/planner-hub/README.md))                                                                               |

## Später

| Was                                                        | Grund                                              | Wohin                                       |
| ---------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------- |
| S5 Adressen sprachneutral (`/settings/benachrichtigungen`) | Lesezeichen und Links brechen; braucht Umleitungen | eigener Auftrag nach Runde 7                |
| G8 Kontostand: Veränderung zum Vormonat                    | neue Funktion, kein Fund im engen Sinn             | ROADMAP-Kandidat                            |
| W8 Sonne hinter Regen                                      | nur mit simuliertem Wetter gesehen                 | Handtest mit echtem Ort (Frage 1, Stelle 3) |
| P23 Listen → Plan, M13 Mail im Web                         | neue Quelle bzw. Plattformgrenze                   | D3 bzw. Hinweis in Paket 4                  |
| Funde aus D1–D3                                            | warten auf Svens Wahl im Design-PR                 | je ein Fix-Paket danach                     |

## Startplan

**Vorher einmal:** PR [#1249](https://github.com/SGNemo/schweizer-taschenmesser/pull/1249) mergen – die Prompts lesen FINDINGS.md und PLAN.md von `develop`. Danach gilt: ein Prompt startet, sobald seine Bedingung erfüllt ist („gemergt“ = PR in `develop`). Höchstens vier Umsetzer gleichzeitig; Design-Aufträge (nur Docs) zählen nicht mit.

| Stufe | Prompt                                        | Start, wenn                              | Warum warten                                       |
| ----- | --------------------------------------------- | ---------------------------------------- | -------------------------------------------------- |
| 1     | 1 Wetter · 2 Geld · 3 Planer ruhig · 4 Rahmen | sofort                                   | –                                                  |
| 1     | D1 Köpfe · D2 Übersicht · D3 Planer-Wege      | sofort                                   | nur Docs/Mockups                                   |
| 2     | 5 ToDos (→ B1)                                | 2 gemergt                                | Platz frei                                         |
| 2     | 6 Suche und Neu                               | 4 gemergt                                | beide ändern `layout/` (Mittelknopf, Seitenleiste) |
| 3     | 8 Bilder                                      | 1 gemergt                                | beide ändern `WeatherHero.tsx`                     |
| 3     | 7 Übersicht                                   | 3 gemergt                                | Wochenlast und Cockpit lesen den Plan              |
| 3     | 9 Planer-Tastatur                             | 3 und 4 gemergt                          | gleiche Planer-Dateien, `planner/manifest.ts`      |
| 4     | 10 kleine Modulfunde                          | 5 gemergt                                | Leerzustände (E4) berühren ToDos                   |
| 5     | Fix-Pakete aus D1–D3                          | Sven hat im jeweiligen Design-PR gewählt | Prompts entstehen dort                             |

**Bündel (2026-12-02, ersetzt Stufe 2–5).** Weniger Chats: Pakete, die dieselben Dateien ändern und ohnehin nacheinander laufen, gehen als ein Chat und ein PR (Abweichung von „ein Thema je PR“ auf Svens Wunsch). Der Bündel-Prompt zeigt auf die fertigen Prompt-Abschnitte; deren Pflicht und Abnahme gelten, Bedingungen innerhalb des Bündels entfallen. Höchstens drei Chats gleichzeitig.

| Bündel | Enthält                                       | Start, wenn        | Modell / Review      |
| ------ | --------------------------------------------- | ------------------ | -------------------- |
| B1     | 5 ToDos + W6 Plan-Einträge                    | 2 gemergt          | Opus / review loop   |
| B2     | 6 Suche und Neu                               | 4 gemergt          | Sonnet / review loop |
| B3     | 8 Bilder                                      | 1 gemergt          | Opus / review loop   |
| B4     | 7 Übersicht + H1 Reihenfolge                  | 3 gemergt          | Opus / review loop   |
| B5     | 9 Planer-Tastatur + W5 Plan einfügen          | 3 und 4 gemergt    | Opus / review loop   |
| B6     | HD1 Kopf-Plätze + HD6 Bühnen-Kopf             | 1 und B3 gemergt   | Opus / review loop   |
| B7     | W1 Vorschlag + W3 Zeilenmenü                  | B5 gemergt         | Opus / review loop   |
| B8     | HD2 Kennzahl + HD3 Hauptknopf/⋯ (mit M9, M11) | B6 und 3 gemergt   | Opus / review loop   |
| B9     | H3 Karte „Heute“                              | B1, B3, B4 gemergt | Opus / review loop   |
| B10    | W2 Eingabefeld                                | B7 gemergt         | Opus / review loop   |
| B11    | HD4 Handy-Kopf + HD5 Handy-Dichte             | B1, B3, B6 gemergt | Opus / council       |
| B12    | H2 Bereiche                                   | B9 gemergt         | Opus / review loop   |
| B13    | W4 Schritte                                   | B10 gemergt        | Opus / council       |
| B14    | 10 kleine Modulfunde ohne M9, M11 (optional)  | B1 gemergt         | Sonnet / review loop |

Quellen: Pakete 5–10 hier; HD1–HD6 [qa7-heads/PLAN.md](../../design/qa7-heads/PLAN.md); H1–H3 [qa7-home/PLAN.md](../../design/qa7-home/PLAN.md); W1–W6 [qa7-planner-ways/PLAN.md](../../design/qa7-planner-ways/PLAN.md).

Jeder Prompt: Repro (Test oder Seed-Bild) vor dem Fix, Tokens, de/en, Fokus-Checkliste, `.changes/`-Notiz, Funde-Ids im PR-Text, Vorher/Nachher-Bilder nur im PR-Text.

## Stufe 1 – sofort (nach Merge von #1249)

### 1 · Wetter · `fix/qa7-weather`

```
Routing: Claude Code · QA 7 Wetter: Ort auf der Seite, Wochenende · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-weather von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-7/FINDINGS.md (W1–W9, B3) und PLAN.md Paket 1. Vorher: Überschneidung mit PR #1234 (feat/clock-weather) prüfen.
Pflicht: W1 Ortssuche und Einwilligung direkt auf der Wetterseite (Logik aus pages/settings/WeatherSection.tsx wiederverwenden, keine zweite Kopie); Karte führt dorthin. W3 Wochenend-Zeile („Sa/So“) direkt unter „Nächste Stunden“. W2 nachstellen (hängende Anfrage → Zeitlimit + Meldung). W4 Abschnitt wie die übrigen Einstellungen. W5/B3 „Dezent“ zeigt keine Szene (WeatherHero.tsx:40-48). W7 Tageszeit aus der Uhr (core/weather/scene.ts:704). W9 Karte ohne Bild nennt Temperatur und Regen als Text.
Abnahme: check, test, e2e grün; Seed-Bilder 1440 und 412 im PR-Text.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 2 · Geld · `fix/qa7-money`

```
Routing: Claude Code · QA 7 Geld-Karte: Satz je Reiter, Überzug · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-money von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md G1–G6 und PLAN.md Paket 2.
Pflicht: G1 freeLine() bekommt den Reiter (FreeParts.tsx, FreeWidget.tsx). G2 bei 0/Überzug „12,90 € über“ statt geklemmter 0,00 € (free.ts:370) – ruhig, ohne Rot außer bei echtem Überzug. G3 Kategorien als Chips. G4 „Geht das?“ → „Passt das?“ mit Satz. G5 Platzhalter der Erfassungszeile zeigt Beispiel „Tanken 62,40“. G6 Budget-Prognose erst ab dem 10. Tag. Geld nur in Cent.
Abnahme: Unit-Tests für jeden Satz je Reiter; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 3 · Planer ruhig · `fix/qa7-planner-calm`

```
Routing: Claude Code · QA 7 Planer: Abladen ohne Druck, Kopf ruhig · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-planner-calm von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md P2–P30 (Spalte Code) und Abschnitt „Planer“, PLAN.md Paket 3, docs/design/FOCUS-GUIDELINES.md.
Pflicht: P2 Abladen ohne Tag (Svens Antwort 2026-12-02): heute nur, solange Platz ist, der Rest auf den nächsten freien Tag mit „Liegt auf Mi – heute ist voll“ (actions.ts:530-547). P3/P4 head.ts: eine Zahl, heute zuerst, Termine zählen, „keine ToDos geplant“ statt „frei“; Kopf ruhig („Heute ziemlich voll“). P5 „Nur das hier …“ in der Warnzeile. P8 [x] als „schon erledigt“ zählen und nennen. P10 Fristen auch im Tag und am Handy. P11 leerer Vorschlag: Satz + spätere Wochen, kein Hauptknopf. P12 nachstellen (veraltete „frei“-Anzeige). P19, P20, P26, P30.
Abnahme: Tests je Fund; Reiz-Budget nicht erhöhen; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 4 · Rahmen + Planer-Zugang · `fix/qa7-shell`

```
Routing: Claude Code · QA 7 Rahmen: Dev-Hinweis, ausgeschaltete Module · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-shell von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md P1, X1, E1–E5, M13, PLAN.md Paket 4. AppShell.tsx und router.tsx nur lokal ändern (Hotspot).
Pflicht: P1 (Svens Antwort 2026-12-02): Planer für neue Installationen an (planner/manifest.ts:85, bestehende Installationen unverändert), in der Seitenleiste, „Planen“ am Handy öffnet den Planer (core/modules/areas.ts:134). X1 Dev-Hinweis einmal je Sitzung (sessionStorage), danach nur das Badge; nie über Inhalt. E3 ausgeschaltetes Modul: den bestehenden Toast (router.tsx:69-75, t.errors.moduleDisabled) um „Einschalten“ erweitern, keine zweite Meldung. E1 Bilder-Auswahl offen. E2 Punkt beschriften oder weg. E5 Favoriten mit Namen/Tooltip. M13 Desktop-Module in der Web-Bibliothek als „nur am PC“.
Abnahme: check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### D1 · Köpfe · `design/qa7-heads`

```
Routing: Claude Code · QA 7 Design D1: Modulköpfe und Handy-Dichte · Fable
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch design/qa7-heads von frischem develop. Unbeaufsichtigt bis zur Fragerunde. Kein Produktcode. Lies docs/qa/round-7/FINDINGS.md (K1–K4, P33, W6, T5, X5, M8, M10, M14), docs/design/MODULE-IDENTITY.md, DESIGN-SPEC.md, FOCUS-GUIDELINES.md; dazu qa/round-6 U41 und den Stand von origin/fix/ui6-head-heights (weiterführen, nicht neu anfangen).
Pflicht: zwei bis drei Richtungen mit Mockups 1440 und 412 (nur im PR-Text), gemessen gegen die Funde; Empfehlung; Fix-Pakete als fertige Prompts in docs/design/qa7-heads/PLAN.md.
Abnahme: check:docs; höchstens vier Fragen an Sven, Empfehlung zuerst.
Skills: review loop, file-pr. Full stop.
```

### D2 · Übersicht · `design/qa7-home`

```
Routing: Claude Code · QA 7 Design D2: Übersicht · Fable
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch design/qa7-home von frischem develop. Unbeaufsichtigt bis zur Fragerunde. Kein Produktcode. Lies docs/qa/round-7/FINDINGS.md (Ü1, Ü11, Ü12, G7), docs/design/MODULE-IDENTITY.md, DESIGN-SPEC.md, FOCUS-GUIDELINES.md.
Pflicht: zwei bis drei Richtungen mit Mockups 1440 und 412 (nur im PR-Text), gemessen gegen die Funde; Empfehlung; Fix-Pakete als fertige Prompts in docs/design/qa7-home/PLAN.md.
Abnahme: check:docs; höchstens vier Fragen an Sven, Empfehlung zuerst.
Skills: review loop, file-pr. Full stop.
```

### D3 · Planer-Wege · `design/qa7-planner-ways`

```
Routing: Claude Code · QA 7 Design D3: Planer-Wege · Fable
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch design/qa7-planner-ways von frischem develop. Unbeaufsichtigt bis zur Fragerunde. Kein Produktcode. Lies docs/qa/round-7/FINDINGS.md (P15, P14, P7, P9, P27, T9, P6, P23, M4), docs/design/MODULE-IDENTITY.md, DESIGN-SPEC.md, FOCUS-GUIDELINES.md; dazu docs/design/planner-hub/README.md (offene D2/D3).
Pflicht: zwei bis drei Richtungen mit Mockups 1440 und 412 (nur im PR-Text), gemessen gegen die Funde; Empfehlung; Fix-Pakete als fertige Prompts in docs/design/qa7-planner-ways/PLAN.md.
Abnahme: check:docs; höchstens vier Fragen an Sven, Empfehlung zuerst.
Skills: review loop, file-pr. Full stop.
```

## Stufe 2 – wenn 2 bzw. 4 gemergt

### 5 · (wenn 2 gemergt) · ToDos · `fix/qa7-todos`

```
Routing: Claude Code · QA 7 ToDos: Neues sichtbar, eine Zahl für heute · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-todos von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md T1–T10, Ü6, P13, PLAN.md Paket 5.
Pflicht: T1 neue Zeile kurz markieren und ins Bild scrollen (nur transform/opacity). Ü6/T3 eine Funktion „heute“ für Kopf, Abschnitt und Karte; Geburtstage nicht in der ToDos-Karte; „Alles erledigt“ nur bei 0 offen. T2 „Heute“ zuerst, „Wartet noch“ eingeklappt. T4 ein Steuerelement je Zeile. T6, T7 (Hinweis einmal), T8 immer mit Datum, T10 „Auf morgen“ im Zeilenmenü oben. P13 nachstellen.
Abnahme: check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 6 · (wenn 4 gemergt) · Suche und Neu · `fix/qa7-search-new`

```
Routing: Claude Code · QA 7 Suche und Neu: Treffer zuerst, Kontext · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-search-new von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md S1–S6, PLAN.md Paket 6. quickCapture/** war Tabu: vorher Board-Notiz im Notes-Repo.
Pflicht: S1 Treffer vor „Neu“/„Fragen“ (CommandPalette.tsx:277, 440). S6 „Neu“ wählt den Typ nach Modul vor (QuickAdd.tsx initialType); Mittelknopf überall „Neu“. S2 mit Seed nachstellen (?open=). S3 zweite Zeile mit Datum/Betrag. S4 „Nichts gefunden“, Inhalte vor Einstellungen. S5 schema.label aus dem Katalog (de/en).
Abnahme: check, test, e2e grün; check:i18n.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## Stufe 3 – wenn 1 bzw. 3 (und 4) gemergt

### 8 · (wenn 1 gemergt) · Bilder · `fix/qa7-pictures`

```
Routing: Claude Code · QA 7 Bilder: nur wo sie Zustand zeigen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-pictures von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md „Mit und ohne Bilder“ (Urteil je Bild) (Sven hat das Urteil am 2026-12-02 freigegeben).
Pflicht: Urteil je Bild umsetzen (bleibt/ändern/weg); Motive neben Listen nur im Leerzustand; Übersicht-Kopf ≈ 160 px; „Aufgeräumt“ dämpft Nachtzeilen der Uhr; Musik-Band ohne Muster. Regel als Bullet in docs/decisions/ (Bereich Design).
Abnahme: Bilder je Stelle in „Verspielt“, „Dezent“, „Aufgeräumt“ im PR-Text; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 7 · (wenn 3 gemergt) · Übersicht · `fix/qa7-home`

```
Routing: Claude Code · QA 7 Übersicht: Einrichtung, Wochenlast, Cockpit · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-home von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md Ü2–Ü14, PLAN.md Paket 7.
Pflicht: Ü3 Einrichtung als schmale Zeile, mit Daten weg. Ü4 Balken nach Auslastung, „frei“ nur mit freier Zeit. Ü5 Hinweise als Liste. Ü7 dauerhafter „Beenden“-Knopf im Cockpit. Ü8 Cockpit abgesetzt. Ü9 aktive Pille. Ü10 „+1“ am Ring. Ü13 als Knopf. Ü14 Cockpit-„Heute“ aus dem Plan. Ü2 Karten oben ausrichten, nicht strecken.
Abnahme: check, test, e2e grün; Layout-Shift nicht schlechter (qa/round-6 U01).
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 9 · (wenn 3 und 4 gemergt) · Planer-Tastatur · `fix/qa7-planner-keys`

```
Routing: Claude Code · QA 7 Planer: Tastatur, Auswahl, Termine · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-planner-keys von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md P16, P17, P18, P21, P22, P24, P28, P29, P31, P32 und PLAN.md Paket 9.
Pflicht: P16 Fokus im Verschieben-Blatt auf heute (data-autofocus), Space = Erledigt, [/] auch in der Woche. P17 contributions.shortcuts für den Planer. P18 „Auswählen“ in „Noch ohne Tag“ + „Auf Tag …“. P28 Termin-⋯ „Verschieben …“. P31 eine Woche, 44 px, Heute/Morgen/Wochenende zuerst. P29 leeres Band weg. P32 Haken optisch 28 px. P21 Monat im Kopf. P22 Betrag/Rest in der Plan-Zeile. P24 Quelle in „Warum hier?“.
Abnahme: Tastatur-e2e; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## Stufe 4 – wenn 5 gemergt

### 10 · (wenn 5 gemergt) · kleine Modulfunde · `fix/qa7-modules-small`

```
Routing: Claude Code · QA 7 kleine Modulfunde · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa7-modules-small von frischem develop. Unbeaufsichtigt. Lies FINDINGS.md M1–M12, E4.
Pflicht: M1 typische Routinen als Standard, JSON unter „Erweitert“. M2 Statistik erst nach 7 Tagen. M3 Erledigt-Zeile ruhiger mit Haken. M6 „Diese Woche“ abheben. M9 ⋯ überall. M11 Kalender-Kopf zweizeilig. M12 Chat-Hinweis kleiner. E4 Leerzustand: ein Knopf, ein Satz mit Nutzen.
Abnahme: check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

## Antworten (2026-12-02, Sven)

1. Bilder: **Urteil je Bild wie in FINDINGS** (Paket 8; die drei Stellen sieht Sven selbst an).
2. Planer-Zugang: **an für neue Installationen, in der Seitenleiste, „Planen“ am Handy öffnet ihn** (Paket 4, P1 Variante a).
3. Abladen ohne Tag: **heute bis Platz, Rest auf den nächsten freien Tag mit „Liegt auf Mi – heute ist voll“** (Paket 3, P2).
4. Umfang: **alle zehn Pakete und drei Fable-Aufträge** (Reihenfolge: Startplan).

## Fragen an Sven (gestellt, beantwortet – siehe oben)

1. **Bilder:** (a) Urteil je Bild wie in FINDINGS – **empfohlen**; vorher siehst du dir die drei Stellen an; (b) nur „Dezent“ reparieren (B3), Motive bleiben; (c) Paket 8 wartet.
2. **Planer-Zugang (P1, planner-hub L11):** (a) Planer für neue Installationen an, in der Seitenleiste, „Planen“ am Handy öffnet ihn – **empfohlen**; (b) bleibt aus, nur „Einschalten“ im bestehenden Toast (E3).
3. **Abladen ohne Tag (P2):** (a) heute bis Platz, Rest auf den nächsten freien Tag mit „Liegt auf Mi – heute ist voll“ – **empfohlen**; (b) ohne Tag unter „Noch ohne Tag“; (c) wie jetzt.
4. **Umfang:** (a) zehn Pakete in drei Wellen und drei Fable-Aufträge – **empfohlen**; (b) nur A-Funde (Pakete 1–3, 5, 6) jetzt, Rest nach D1–D3.

„ok“ = alle Empfehlungen.
