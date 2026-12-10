# QA-Runde 8 – Plan

Quelle: neun Berichte T1–T9 im Notes-Repo `SGNemo/nemo-scribble` unter `qa-round-8/` (bleiben dort, nicht kopiert). T8 (Tempo, `develop` @ `9858aeb`) steht unter [Tempo](#tempo). Getestet auf `develop` @ `4b9e04f` (T1–T3, T5, T7, T9) und `97bb23e` (T4, T6); nachgestellt am 2026-12-09 auf `97bb23e` (Produktions-Build und Seed-Vorschau). Alle Bündel der [Runde 7](../round-7/PLAN.md) waren beim Test schon auf `develop`. Kein Code geändert. Wartet auf Svens Antworten ([Fragen](#fragen-an-sven)).

**Lesehilfe:** Wert hoch = 3 (A, Kernaufgabe scheitert oder Einträge wirken verloren), mittel = 2 (B), niedrig = 1 (C). Rang = Wert × Zahl der Tester, +3, wenn ein Tester den Fund unter „Das würde ich Freunden so nicht zeigen“ nennt (wie [CONSOLIDATED](../CONSOLIDATED.md), dort „Grund zum Deinstallieren“). Stufe 1 = vor dem Zeigen an Freunde (A-Fund oder Rang ≥ 5 und in den ersten zehn Minuten einer Vorführung sichtbar; Kleines fährt im Paket mit), 2 = danach, 3 = später. Stand: ✔ nachgestellt · ◐ teils · C nur im Code geprüft · – nicht nachgestellt. Quelle `T5-F2` = Bericht T5, Fund F2.

## Die fünf wichtigsten Dinge

1. **Die Kernfrage „Was ist heute wichtig?“ wird falsch beantwortet (H1, H3):** Überfälliges steht unmarkiert unter „Kann warten · nichts davon muss heute sein“, ein Plan-Rest vom Montag verdrängt die Frist von heute.
2. **„Neu“ ist das Beste an der App und stolpert beim Einkauf (N1):** Typ „Einkauf“, drei Zeilen → drei ToDos. Dazu Titelreste („QA- heute“) und drei Tipps für eine Ausgabe (N2, N3).
3. **Der erste Eindruck bricht an vier Stellen:** Profil schaltet Finanzen samt Einträgen und den Planer ab (E1), Zähler „5 Fragen“/„14 Schritte“ (E2), Finanzen melden ohne Kontostand groß „12,50 € über“ (G1), das Badge „Neu“ zeigt Migrationswarnungen von 1.0.0 (R3).
4. **Der Vorführ-Stand ist nicht sauber:** „Mit Testdaten ansehen“ füllt die App erst nach 13–25 s ohne Hinweis (R2), jede Übersicht wirft einen Konsolenfehler und der Abo-Preishinweis fehlt deshalb (R4), der Download liefert 0.3.1 (Frage 1).
5. **Doppelklick auf Speichern legt in vier Modulen zwei Einträge an (F1);** lange Namen scheitern still (F3). Gut und zu behalten: siehe [Behalten](#behalten).

## Funde (offen, nach Rang)

| Id | Fund | Quelle | Tester | Wert | Rang | Stand | Stufe | Paket |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| N1 | „Neu“ mit Typ „Einkauf“ und mehreren Zeilen: gewählter Typ geht verloren, alles wird ToDo; „Milch, Brot, Eier“ wird ein Artikel; ändert eine Entscheidung (`decisions/focus-principles.md`: je Zeile ein eigenes Ziel), siehe Frage 4 | T1-F1 (A), T9-04, T6 §4 | 3 | 3 | 12 | ✔ | 1 | 2 |
| R2 | „Mit Testdaten ansehen“ (nur Dev-Preview): Karte verschwindet nach 8 s, Module füllen sich still bis 13 s, Bestätigung erst nach 25 s; kein Fortschritt | T5-F1 (A), T5-F13, T6-16, T2-F9 | 3 | 3 | 12 | ◐ | 1 | 6 |
| O10 | Modul-Bibliothek: graue Balken wirken wie „lädt“, Schalter heißt eingeschaltet „… einschalten“, „25 verfügbar“, Fachwörter (Argon2id, TOTP), Schalter 26 px hoch | T4-O18, T5-F14, T6-10, T7-04 | 4 | 2 | 11 | – | 1 | 12 |
| H1 | Überfälliges unmarkiert unter „Wartet noch“ / „Kann warten · nichts davon muss heute sein“; „1 ToDo für heute“ ohne Namen; Plan-Rest schlägt Frist heute | T9-01 (A), T3-C1, T3-C2 | 2 | 3 | 9 | ✔ | 1 | 1 |
| E1 | Profil („Studium“) schaltet Finanzen und Abos trotz Einträgen ab, ohne Hinweis; jedes Profil schaltet den Planer ab (widerspricht Runde-7-Antwort 2) | T1-F3, T9-15 | 2 | 3 | 9 | ✔ | 1 | 4 |
| E2 | Einrichtung zählt „Frage x von 5“, „2 von 14“, „3 von 12 Schritten“; nach Neuladen „Schritt 3 von 14“; Startkarte mit vier Wegen | T1-F7, T6-06, T9-15 | 3 | 2 | 9 | ◐ | 1 | 4 |
| G1 | Finanzen-Kopf „12,50 € über“ liest sich wie „übrig“; ohne Kontostand groß und früh; Startguthaben wird nie erfragt; Rechenweg-Satz bricht ab | T1-F8, T2-F8, T9-07 | 3 | 2 | 9 | ✔ | 1 | 3 |
| R3 | Badge „Neu“ auf frischer Installation zeigt den 1.0.0-Eintrag (DB v19, 0.3.x-Daten, „fünf Sprachen“, „Einstellungen → Backup“) | T1-F9, T3-G4, T3-G5, T5-F12 | 3 | 2 | 9 | C | 1 | 6 |
| R4 | Konsole auf jeder Übersicht: `[attention] source "subscriptions" failed` (Schreiben in liveQuery); Folge: Preishinweis fehlt in „Jetzt wichtig“ | T2-F7, T3-G1, T5-F20 | 3 | 2 | 9 | ✔ | 1 | 6 |
| O12 | Gerätestatus: „0 brauchen einen Blick“ neben „Noch kein Backup · 5 von 6 Zeilen in Ordnung“ | T1 §6, T2-F3, T4-O13 | 3 | 2 | 9 | ✔ | 1 | 8 |
| M2 | Kalender am Handy: Ansichtsleiste breiter als der Schirm („Jahr“ abgeschnitten), Wischen wechselt den Monat nicht, Tage 32 px, zu viele Ansichten | T2-F15, T7-05, T7-06, T6-09 | 3 | 2 | 9 | ✔ | 2 | D2 |
| O2 | Fehlerzustände: Wetter ohne Netz zeigt leeren Farbblock, Musik bei Fehler „Gerade läuft nichts.“; „Zu den Verbindungen“ führt ohne „In Arbeit anzeigen“ in eine Sackgasse | T4-O2, T4-O3, T3-B4, T3-B8, T9 §8 | 3 | 2 | 9 | ◐ | 2 | 13 |
| G5 | Finanzen schmal: Tabelle läuft bei 360 px über, ⋯ rutscht in eigene Zeile, Buchungsspalte bricht am PC um, Weg zu Abos nur über kleines ⌄ | T7-07, T7-10, T4-O16, T5-F7 | 3 | 2 | 9 | – | 2 | 14 |
| N6 | Suche: keine Synonyme (Einkaufsliste, Modul ausschalten, Ausgaben), unscharf („zahn“ → „Bahn“), Zeiteinträge nicht auffindbar, „(ohne Titel)“ bei Buchung und Notiz | T2-F6, T3-B3, T3-G6, T5-F3, T9-16 | 4 | 2 | 8 | ✔ | 1 | 7 |
| M1 | Zielgrößen unter 44 px am Handy: 40×40 (⋯, ‹ ›, ±), 36 px Segmente, 32 px Textknöpfe | T7-04, T2-F14, T3-C8, T4-O21 | 4 | 2 | 8 | – | 2 | 11 |
| M7 | Abgeschnittenes bei 360 px: Modulköpfe, Vorräte-Unterzeile, Zeitzone, KI-Segment, Favoriten, Hinweis „Schließen“ | T7-12, T7-14, T4-O9, T4-O20, T9-17, T3-A7 | 4 | 2 | 8 | – | 2 | 11 |
| F1 | Doppelklick auf Speichern legt zwei Einträge an: Feeds, Passwörter, Routinen, Unterlagen | T2-F1, T2-F2, T3-G3, T3-B1 | 2 | 2 | 7 | ✔ | 1 | 5 |
| O4 | Vorräte: loser „○“ an jeder Karte sieht aus wie Auswahl (Paket 8); Vorräte und Unterlagen mit dunklem Kartenrand (D3) | T4-O5, T7-15 | 2 | 2 | 7 | – | 1 / 3 | 8 / D3 |
| W1 | Ein Wort, mehrere Dinge: „Ruhig“ (3×), „Profil“ (2×), „Mehr“ (2× auf einem Handy-Schirm), „lokal“, Glocke „Erinnerungen“ gegen „Benachrichtigungen“, „Budgets“ gegen „Budgets & Sparziele“ | T5-F7–F10, T5-F16, T1-F15, T6 §2 | 3 | 2 | 6 | ◐ | 2 | D4 |
| F3 | Lange Eingaben: Routine über 120 Zeichen → ZodError ohne Meldung; Listenname mit 200 Zeichen überdeckt den Seitentitel | T3-G2, T3-A1 | 1 | 2 | 5 | ✔ | 1 | 5, 8 |
| N5 | Strg+K ohne Inhaltstreffer: „Neu eintragen“ ist vor den Einstellungs-Treffern vorgewählt, Enter und Enter legt ein Müll-ToDo an | T5-F2 | 1 | 2 | 5 | ✔ | 1 | 7 |
| H2 | Planer-Vorschlag kennt Fristen nur weich: Aufgabe kann hinter ihre Frist rutschen, keine Warnung; „Noch ohne Tag · Nichts davon muss heute sein“ trotz Frist heute | T3-C3 | 1 | 2 | 5 | ◐ | 2 | 9 |
| H12 | Gewohnheits-Vorlage „Wasser trinken“ legt sechs Erinnerungen am Tag an | T9-09 | 1 | 2 | 5 | C | 1 | 8 |
| E3 | Einrichtung Frage 4: rund 200 Wörter (T1 zählt 170, die Texte in `strings.ts` rund 220), Schalter mit doppelter Verneinung („Keine …“ = an) | T1-F11 | 1 | 2 | 5 | C | 1 | 4 |
| G2 | Finanzen › Monat: die Monatsausgaben stehen erst ganz unten | T5-F4 | 1 | 2 | 5 | – | 1 | 3 |
| O1 | Feeds mit Bildern „Aufgeräumt“: Titel brechen mitten im Wort („Tagesberic ht“) | T4-O1 | 1 | 2 | 5 | ✔ | 1 | 8 |
| M3 | Handy quer (915×412): PC-Layout, feste Köpfe, Speichern im Dialog nicht fixiert | T7-01, T7-03 | 1 | 2 | 5 | – | 3 | – |
| W8 | Zu viel auf einmal: rund 280 Regler, ToDos sechs Reiter, Rechner sieben Reiter, Überschneidungen zwischen Modulen | T6 §2, §5, §6 | 1 | 2 | 5 | – | 3 | Ideen |
| M4 | Blätter bei 360×640 mit Tastatur: getipptes Feld liegt hinter der Fußleiste (nur simuliert) – bleibt Stufe 3, bis der Handtest es am Gerät bestätigt | T7-02 | 1 | 2 | 5 | – | 3 | Handtest Q8-H3 |
| X6 | Wetter ohne Ort: leere Seite „Wähle deinen Ort“; weder Einrichtung noch Testdaten setzen einen (der Leerzustand selbst ist gut, T1) | T6-11 | 1 | 2 | 5 | – | 3 | – (vor der Vorführung Ort von Hand wählen) |
| H8 | Planer: „Heute“ in der Woche springt in den Tag; Handy-Woche ohne Pfeile; Woche bei 360 px gequetscht | T5-F5, T5-F6, T7-11 | 2 | 2 | 4 | – | 2 | 9 |
| N2 | Ausgabe über „Neu“: „Speichern“ bucht nicht, zweiter Kasten „Buchen“ (drei Tipps); so entschieden, siehe Frage 4 | T6-04, T9-04 | 2 | 2 | 4 | ✔ | 1 | 2 |
| N3 | Schnelleingabe lässt Reste im Titel: „QA- heute“, „… fertig bis wichtig“ (ohne Priorität); Planer-Feld legt „… 1 Std Sa“ auf heute mit „Sa“ im Titel | T3-C5, T9-03, T9-02 | 2 | 2 | 4 | ✔ | 1 / 2 | 2 / 9 |
| H5 | Leeres grünes Kästchen auf der Heute-Karte wirkt wie eine Checkbox | T1-F12, T6-05 | 2 | 2 | 4 | – | 1 | 1 |
| F4 | Zeiten: Zeiterfassung Ende vor Beginn → „Etwas ist schiefgelaufen.“; Termin über Nacht ohne Hinweis; neuer Termin um 15:30 startet 09:00 | T3-B2, T3-C4, T6-14 | 2 | 2 | 4 | C | 2 | 5 |
| M10 | Merkliste: Kartenreihen am Rand abgeschnitten, kein Pfeil; „Link“ doppelt | T7-13, T4-O7 | 2 | 2 | 4 | – | 3 | D3 |
| O13 | Chat ohne KI (Knopf 30 px, Handy-„Neu“ grau) und Passwörter gesperrt (Kopf links, Formular mittig) | T4-O17, T4-O21 | 1 | 1 | 4 | – | 3 | D3 |
| H3 | Plan-Rest: am Di/Do sagt die Wochenlast „Noch nichts geplant“, der Planer-Tag zeigt das Offene von Mo nicht, ToDos zeigt „Im Plan · war Mo“ | T9-05, T9-06 | 1 | 2 | 2 | ✔ | 2 | 9 |
| H4 | Übersicht „Ruhig“ zeigt den Termin von morgen nicht; „Mehr anzeigen“ schaltet dauerhaft auf „Ausführlich“, kein „Weniger“ (Doku-Widerspruch: `decisions/core-app.md` gegen `focus-todos-home.md`) | T1-F5 | 1 | 2 | 2 | ✔ | 2 | D1 |
| E4 | Name in der Einrichtung wirkt nirgends; Hinweis „Nur für Begrüßungen“ stimmt nicht (Begrüßung ist ohne Namen entschieden) | T1-F4 | 1 | 2 | 2 | ✔ | 1 | 4 |
| F2 | Leeres Formular speichern: keine Meldung (Passwörter, Rechnungen, Kalender, Gewohnheiten, Merkliste, ToDos) oder nur englische Browser-Blase | T2-F10, T3-C6, T3-B10 | 2 | 1 | 2 | – | 2 | 5 |
| F6 | Fitness: Einheit älter als 90 Tage wird gespeichert, steht aber in keiner Liste | T2-F4 | 1 | 2 | 2 | ✔ | 3 | – |
| M5 | Notizen am Handy: Liste scrollt in der scrollenden Seite; Navigation bleibt über der Tastatur | T7-08, T7-09 | 1 | 2 | 2 | – | 3 | – |
| N4 | „Neu“ am Handy: Hinweis „Strg+Enter …“, Beispiel „Tanken 62,40“ ohne Finanzen; Mittelknopf heißt im Planer „Neu: Ding“ | T1-F13, T6-15 | 2 | 1 | 2 | C | 1 / 2 | 2 / 10 |
| W4 | Glocke: kein Weg zur Einstellung; „Nächste Erinnerung zeigen“ unklar | T5-F9 | 1 | 2 | 2 | – | 2 | 10 |
| W6 | `/browser` und `/exchange` im Web: „Seite nicht gefunden“ statt „nur in der App“; Toast sagt „Aktivieren“, sonst heißt es „Einschalten“ | T2-F16, T7 §5 | 2 | 1 | 2 | ✔ | 2 | 10 |
| X5 | Einkaufsliste: „In Vorräte übernehmen“ nur im ⋯ (8. von 11), der sichtbare Knopf entfernt nur | T9-12 | 1 | 2 | 2 | C | 1 | 8 |
| O8 | Doppeltes und Kleines: Zeiterfassung „2:00“ zweimal, Planer „Routinen · 3 offen“ zweimal, ToDos ▲ auf dem Kreis, Notizen leer mit zwei Aussagen, Abo öffnet gleich Bearbeiten | T4-O12, O14, O15, O19, T5-F17 | 2 | 1 | 2 | – | 3 | – |
| G4 | Budget-Limit ohne Obergrenze (99999999999 wird gespeichert) | T2-F13 | 1 | 1 | 1 | C | 2 | 14 |
| E5 | Einrichtung Frage 3 am PC: „unter Mehr →“ (Handy-Wort) | T1-F14 | 1 | 1 | 1 | C | 1 | 4 |
| E6 | Leere Seiten ohne „was und wie“: Routinen, Personen, Kalender | T1-F16 | 1 | 1 | 1 | – | 1 | 8 |
| R6 | Werkzeug-Suche kennt nur Name und Beschreibung: „Screenshot“ findet „Bildschirmfoto“ nicht | T6-01 | 1 | 1 | 1 | ✔ | 2 | 10 |
| X1 | Beispieldaten Notizen: zwei Notizen mit vertauschtem Text | T3-A3 | 1 | 1 | 1 | – | 1 | 8 |
| X2 | „1 Unterlagen“ | T3-G7 | 1 | 1 | 1 | C | 1 | 8 |
| M9 | Sehr lange Seiten ohne „nach oben“ (Bibliothek 8 743 px); Häufiges außerhalb der Daumenzone | T7-16, T7-17 | 1 | 1 | 1 | – | 3 | – |

Nicht einzeln geführt (Stufe 3, je C, ein Tester): T2-F11 (Fitness-Meldung ohne Feld), T2-F12 (Merkliste-Titel abgeschnitten), T3-A4/A6/A8, T3-C7, T3-C9–C11, T5-F15, T5-F19, T6-12 (Rechner-Reiter).

## Aussortiert (je eine Zeile mit Grund)

| Fund | Quelle | Grund |
| --- | --- | --- |
| Download liefert 0.3.1, App nennt sich 1.0.0 | T1-F2 (A) | bekannt: [STATUS](../../STATUS.md) „Versionsnummern“ und „Offen – macht Sven“ 3; Frage 1 |
| Bildschirmfoto und „In Arbeit“-Module unsichtbar | T6-01 (A), T9-14 | entschieden: `decisions/modules-catalogue.md` (`preview` erst nach „In Arbeit anzeigen“); nachgestellt: 3 Klicks; Rest ist R6 |
| „Mama anrufen 18 Uhr“ wird Termin | T6-03 | Spezifikation `features/quick-capture.md`: Datum + Uhrzeit → Termin |
| „Neu“ deckt die Seite ab, Geburtstag unter „Mehr (8)“ | T5-F18 | entschieden: `decisions/focus-principles.md` (fünf Chips), `features/quick-capture.md` |
| Feeds nicht in der Suche | T2-F5 (Teil) | entschieden: `decisions/core-data-ai.md` (Feeds ohne `aiSchema`) |
| Fitness nicht in der Suche | T2-F5 (Teil) | entschieden: `decisions/modules-household-knowledge.md` (Fitness: nichts `searchable`, gesundheitsnahe Daten) |
| Wochenrückblick trotz Schalter unsichtbar | T9-11 | nicht reproduzierbar: Übersicht zeigt „Diese Woche · 3 Aufgaben erledigt“ |
| „Fortsetzen“ zeigt erledigte Schritte erneut | T1-F7 (Teil) | nicht reproduzierbar (setzt bei Frage 3 fort); die Zähler bleiben als E2 |
| Willkommenskarte weg nach erstem Eintrag; Einrichtungskarte groß am Handy | T1-F10, T9-13 | entschieden und gebaut: `decisions/features-setup.md` (Willkommenskarte nur in der leeren App), schmale Einrichtungszeile aus [Runde 7](../round-7/PLAN.md) Ü3; T9-13 prüft D1 mit |
| ToDo-Menü mit zweimal „Morgen“, zwei Daten je Zeile | T6-02 | entschieden: `decisions/focus-todos-home.md` (#1263, #1393) |
| Empfehlung ohne Morgen-Übersicht und Rückblick | T9-10 | entschieden: `decisions/focus-principles.md` (ruhige Vorauswahl) |
| Abo wird am Abbuchungstag nicht gebucht | T9-08 | entschieden: `decisions/modules-money.md` (Einstellung, Vorgabe aus); Idee 21 |
| Budget-Balken in absoluten Euro | T4-O11 | entschieden: `decisions/modules-money.md`; Umbauvorschlag geht in D3 |
| Termin mit Ende vor Beginn wird gespeichert | T3-C4 | Absicht (Termin über Nacht); der fehlende Hinweis steht in F4 |
| Person ohne Geburtstag landet in „Später“ | T3-A5 | behoben in #1423 (Gruppe „Kein Geburtstag“; im Code geprüft) |
| Karten: „Als Ort speichern“ unsichtbar, Name mit Koordinate | T3-B5–B7 | behoben in #1432 (nachgestellt) |
| Fünf Taps bis zur Notiz am Handy | T6-07 | entschieden: `decisions/ui-shell.md` (HD4, Modulwechsel in zwei Taps) |
| Zeile nur mit „⋯“ unter dem Handy-Kopf | T4-O8 | entschieden: `decisions/ui-shell.md` (HD4, kein ⋯ im Handy-Kopf) |
| „Planen“ am Handy öffnet ToDos | T1-F6 | nachgestellt: öffnet den Planer; ToDos nur, wenn ein Profil den Planer abschaltet → E1 |
| Schrift-Mix Mono/Serif | T4-O4, T6-13 | entschieden: [MODULE-IDENTITY](../../design/MODULE-IDENTITY.md), `decisions/ui-shell-identity-pages.md` |
| Kalender-Kopf „13:00“ wirkt wie die Uhrzeit | T4-O6 | entschieden: `decisions/ui-shell.md` (HD2, nächste Zeit als Kennzahl) |
| „Verspielt“ und „Dezent“ in „Ruhig“ gleich | T4-O10 | entschieden: `decisions/ui-shell.md` (QA7 B3) |
| „Verlängert“ klingt wie ein Zustand | T3-B9, T4-O22 | entschieden: `decisions/ui-shell-identity-40-household-vault.md` |
| Einordnung der Bereiche (Unterlagen im Tresor, neun Module in „Planen“) | T5-F11, T6-08 | entschieden: `decisions/ui-shell-areas-cockpit.md` |
| „KI abschalten“ steht zuerst | T5-F8 | entschieden: `decisions/ai-off.md`; das Wortpaar „lokal“ geht in D4 |
| Dev-Sätze nur deutsch | T2-F17, T4 §6 | Absicht (`strings.dev.ts`, nur Dev-Preview) |
| Backup wiederherstellen ohne Ergebnis | T2 §1 | von T3 vollständig bestanden; nicht gewertet, Handtest Q8-H11 |
| Ausgeschaltetes Modul leitet wortlos um | T2-F16 (Teil) | behoben in #1254 (Toast mit Knopf); Rest ist W6 |
| Ganztägige Termine blocken im Planer keine Zeit | T3 §Zusammenspiel | kein Fund; Vertragsfrage des Planers, nicht gewertet |
| „8.12.“ zwei Tage nach dem 8.12. wird nächstes Jahr | Nebenfund beim Nachstellen | Absicht: vergangenes Datum ohne Jahr rollt ins nächste Jahr und sagt es (`quickCapture/parser/dates.ts`, Test in `parser.test.ts`) |

## Pakete – ein Paket = ein Branch = ein Chat

Pakete teilen keine Dateien; Ausnahme sind die Textdateien (`web/src/strings*.ts`, `web/src/i18n/locales/en/`), dort ändert jedes Paket nur seine eigenen Schlüssel. Pfade unter `web/src/`. Größe S/M/L wie [WORK-ROUTING](../../meta/WORK-ROUTING.md).

| # | Branch | Funde | Dateien | Größe | Startmodell | Stufe · Start |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `fix/qa8-due-today` | **H1** · H5 | `modules/todos/views.ts`, `modules/todos/widgets/NextWidget.tsx`, `home/AttentionStrip.tsx`, `ui/DoneTick.tsx`; `core/time/due.ts` nur lesen | M | Opus | 1 · nach Antwort 2 |
| 2 | `fix/qa8-capture` | **N1** · N2 · N3 (Parser) · N4 (Hinweis, Beispiel) | `quickCapture/ui/CaptureForm.tsx`, `quickCapture/ui/batch.ts`, `quickCapture/ui/draft.ts`, `quickCapture/parser/**` | M | Opus | 1 · sofort (N1 und N2 nach Antwort 4) |
| 3 | `fix/qa8-money-start` | **G1** · G2 | `modules/finance/free.ts`, `freeView.ts`, `components/FreeBlock.tsx`, `components/FormulaSheet.tsx`, `components/OverviewTab.tsx`, `modules/finance/emptyHead.ts`, `modules/finance/widgets/FreeWidget.tsx`, `modules/finance/routes/FinancePage.tsx` (nur der Kopf) | M | Opus | 1 · sofort |
| 4 | `fix/qa8-setup` | **E1** · **E2** · E3 · E4 · E5 | `core/setup/profiles.ts`, `core/setup/checklist.ts`, `core/setup/focusAids.ts`, `layout/setup/SetupWizard.tsx`, `layout/setup/WelcomeCard.tsx`, `layout/setup/steps/**` | M | Opus | 1 · nach Antwort 3 |
| 5 | `fix/qa8-forms` | **F1** · F3 (Routinen) · F2 · F4 | `ui/Patterns.tsx`, `ui/Fields.tsx`, `modules/editorSubmit.test.ts`, `modules/accounts/components/EntryForm.tsx`, `modules/routines/components/RoutineEditor.tsx`, `modules/routines/schema.ts`, `modules/vault/components/DocumentEditor.tsx`, `modules/feeds/routes/MainPage.tsx`, `modules/calendar/components/EventEditor.tsx`, `modules/timetrack/components/SessionEditor.tsx` | M | Opus | 1 · sofort |
| 6 | `fix/qa8-demo-clean` | **R2** · **R3** · **R4** | `layout/setup/TestDataOffer.tsx`, `core/seed/dev.ts`, `core/changelog/**`, `modules/subscriptions/attention.ts` | S | Opus | 1 · sofort |
| 7 | `fix/qa8-search` | **N5** · N6 | `layout/CommandPalette.tsx`, `core/ai/search/index.ts`, `core/settings/registry/search.ts`, `core/ai/query/rows.ts` | S | Sonnet | 1 · sofort |
| 8 | `fix/qa8-modules-small` | **O12** · O1 · H12 · F3 (Listenkopf) · X5 · O4 („○“) · E6 · X1 · X2 | `modules/device/**` (Kopf), `modules/feeds/routes/FeedTile.module.css`, `modules/habits/components/GoalEditor.tsx`, `modules/lists/routes/**`, `modules/pantry/routes/**`, `modules/notes/seed.ts`, Leerzustände in `modules/{routines,people,calendar}/routes/*Page.tsx` | S | Sonnet | 1 · sofort |
| 9 | `fix/qa8-planner` | H2 · H3 · H8 · N3 (Planer-Feld) | `modules/planner/**`, `modules/todos/plannable.ts`, `core/plan/engine.ts` | L | Opus (council: Plan-Vertrag) | 2 · wenn 1 gemergt |
| 10 | `fix/qa8-shell-small` | W4 · W6 · R6 · N4 („Neu: Ding“) | `router.tsx`, `core/modules/available.ts`, `pages/ToolLibrary.tsx`, `layout/BottomNav.tsx`, `layout/NotificationCenter*.tsx` | S | Sonnet | 2 · wenn Stufe 1 durch ist (`router.tsx` ist Hotspot) |
| 11 | `fix/qa8-touch-360` | M1 · M7 | `ui/Button.module.css`, `ui/Tabs.module.css`, `ui/HeadSurface.module.css`, `layout/AreaFrame*` | M | Opus (council: Tokens) | 2 · nach Handtest Q8-H5 |
| 12 | `fix/qa8-library` | O10 | `ui/LibraryCard.tsx`, `ui/LibraryCard.module.css`, `pages/library/**` | S | Sonnet | 1 · sofort |
| 13 | `fix/qa8-errors` | O2 | neue Fehlerkarte in `ui/`, `modules/weather/routes/WeatherPage.tsx`, `modules/music/components/NowPlayer.tsx`, `modules/music/components/SourceView.tsx` | M | Opus | 2 |
| 14 | `fix/qa8-money-phone` | G5 · G4 | `modules/finance/routes/**` (ohne den Kopf in `FinancePage.tsx`), `modules/finance/components/Tabs.tsx`, `modules/budgets/schema.ts`, `modules/budgets/components/Editors.tsx` | S | Sonnet | 2 · wenn 3 gemergt |

Reihenfolge Stufe 1: 6 und 2 zuerst (Vorführ-Stand, A-Fund), dann 3, 5, 7, 8, 12; 1 und 4 starten mit Svens Antwort. Höchstens vier Umsetzer gleichzeitig. Paket 14 fasst `FinancePage.tsx` erst an, wenn Paket 3 gemergt ist. Stufe 3 bekommt kein Paket: M3, M4 und M5 warten auf die Handtests, F6 auf Fitness „stable“.

## Fable-Design-Aufträge (Gestaltung neu entscheiden)

| # | Branch | Funde | Stufe | Warum kein Fix |
| --- | --- | --- | --- | --- |
| D1 | `design/qa8-today` | H4 · T9-13 · Ideen 6 | 2 · nach Paket 1 | Was „Ruhig“ morgens zeigt (Termine, Fristen mit Namen, ein Vorschlag) und wie man von „Ausführlich“ zurückkommt; zwei Entscheidungen widersprechen sich |
| D2 | `design/qa8-calendar-phone` | M2 | 2 | Sechs Ansichten auf 412 px, Wischen, Tageszelle als Ziel: neue Aufteilung, kein Einzelfix · Entwurf: [design/qa8-calendar-phone](../../design/qa8-calendar-phone/README.md) |
| D3 | `design/qa8-weak-pages` | O4 · O13 · M10 · Budgets-Balken (T4 §4) | 3 | Die fünf schwächsten Seiten aus T4 (Budgets, Vorräte, Passwörter gesperrt, Chat, Merkliste) berühren entschiedene Identität |
| D4 | `design/qa8-words` | W1 · „lokal“ (T5-F8) · Umbenennungen T5 §5 · Fachwörter T6 §2 | 2 | Ein Wörterbuch für die ganze App ([GLOSSARY](../../i18n/GLOSSARY.md)); jede Umbenennung trifft de und en und die Doku → [Wörterbuch und Pakete W1–W4](../../design/qa8-words/README.md) |

## Tempo

Quellen: Bericht T8 (Seed-Vorschau, Chromium, je 3 Läufe Median, CPU 1× und 4×; „Groß“ = 10 550 Einträge), die frühere Tabelle dieses Abschnitts (T1, T2, T3, T4, T9, Nachstellen) und die Rangliste in [perf/README](../../perf/README.md#open-points-ranked-2026-12-08) (dort „R3“ = Rang 3). Gegen `develop` @ `e9a23c6` geprüft (2026-12-10): seit T8 sind die Pakete 1–8 und 12 gemergt; Pakete 1, 4, 6, 7 und 8 haben Dateien von Z3, Z6–Z8, Z12 und Z16 geändert (ohne Tempo-Absicht): diese Pakete messen ihre Vorher-Zahl neu. Alle anderen Stellen stehen unverändert wie in T8. Stufen wie oben, Maßstab ist das Gefühl: Stufe 1 = in den ersten zehn Minuten einer Vorführung bei CPU 1× oder am Handy sichtbar, oder ein T8-Punkt unter „so nicht zeigen“ mit kleinem Aufwand; ein Fund einer anderen Stufe fährt mit, wenn er dieselbe Datei braucht (Stufe in Klammern); 2 = spürbar, aber nur gedrosselt, mit vielen Daten oder erst nach Svens Messung zu entscheiden; 3 = klein oder nur Werkzeug.

### Funde (zusammengelegt)

| Id | Fund | Quelle | Stufe | Paket |
| --- | --- | --- | --- | --- |
| Z1 | Start bis ruhig: Übersicht „Ausführlich“ fertig nach 2,4 s (1×); 4×: Raster 5,9 s, ruhig 10,8 s, Phone 6,5 s; etwa 300 Widget-Dateien vor dem Raster | T8-2, T8-3, R3 | 1 | 15 |
| Z2 | Zurück zur Übersicht: Ladekarte 0,7 s (1×), 1,3 s (4×), fertig 1,9 s (4×) | T8-4 | 1 | 15 |
| Z3 | Willkommenskarte erscheint erst nach etwa 1,5 s und springt nach (erster Inhalt nach 0,5 s) | T1 §1 | 1 | 15 |
| Z4 | Zwölf Module beim ersten Öffnen (Budgets, Mail, Leute, Karten, Tresor, Platte, Geräte, Downloads, Musik, Konten, Chat, Austausch): ~330 ms leer, dann Ladekarte, 56–61 Skriptdateien nacheinander (1×); Kalender, Finanzen, Fitness, Budgets, Einstellungen 1,06–1,19 s (4×); `/accounts` direkt 1,6–1,7 s | T8-7, T8-6, T8-14 | 1 | 16 |
| Z5 | Ein Start-Chunk statt 107 Dateien, Vites Preload-Helfer (71 / 504 ms), Precache 784 Dateien / 8,4 MB | R4, R7, T9 §1 | 2 (nach Q8-H16) | 16 |
| Z6 | Layoutsprung am Phone beim Laden: Zeiterfassung 0,20 (~660 ms), ToDos 0,128 (~1 000 ms) | T8-11, T8-12 | 1 | 17 |
| Z7 | ToDos am Phone scrollen (4×): 21 Bilder über 33 ms, Spitze 333 ms; 274–330 Zeilen im DOM | T8-10, R14 | 2 (fährt mit in 17, gleiche Datei) | 17 |
| Z8 | Testdaten „Mittel“ brauchen 13–25 s, bis alle Module gefüllt sind (seit Paket 6 mit Fortschritt) | T2-F9, Nachstellen B1 | 1 | 18 |
| Z9 | Erster Aufruf von `/planner` oder `/device` auf frischem Profil landet in der Bibliothek, der zweite klappt | Nachstellen (Nebenfund) | 1 | 19 |
| Z10 | Messung im echten Fenster (WebView2, Android) fehlt; sie entscheidet Z5, Z13, Z14 | R1 | 2 (nach Q8-H16) | 26 |
| Z11 | Finanzen-Suche: „mi“ tippen bei 5 228 Buchungen friert 1,55 s (1×), 6,05 s (4×); „Mittel“: 135–166 ms je Zeichen (4×), 69 Komponenten je Zeichen | T8-1, R12 | 1 (nach Tempo-Frage A) | 20 |
| Z12 | Befehlspalette: Filter, Einstellungssuche und Absichtserkennung bei jedem Zeichen (74 ms p95 bei 4×) | R13 | 3 (fährt mit in 20) | 20 |
| Z13 | Fenster ziehen, Übersicht: 1,1 s (1×), 4,5 s (4×) bis ruhig, 115 Layoutläufe; Kalender 2,7 s (4×) | T8-8 | 2 (nach Q8-H20) | 21 |
| Z14 | Cockpit an: erstes Bild 925 ms, ruhig 1,76 s (4×; 1×: 141 ms) | T8-9 | 2 | 21 |
| Z15 | Arbeit vor dem ersten Bild (`checkDb` liest etwa 80 Tabellen nacheinander, 128 / 229 ms) und das Fenster wird vor dem ersten Bild gezeigt | R5, R6 | 2 (nach Q8-H17) | 22 |
| Z16 | Listen (220 Zeilen, 19 Bilder über 33 ms) und Leute (390 Zeilen, ab 12) am Phone scrollen (4×), Spitze bis 333 ms | T8-10 | 2 | 23 |
| Z17 | Kleine Layoutsprünge: Browser (Phone 0,097, Desktop 0,029), Platte (Desktop 0,078), Routinen und Mail (Phone ~0,05) | T8-13 | 3 | 24 |
| Z18 | Große Daten: Merkliste mit 200 Einträgen lädt 2,4 s neu, große Seed-Profile etwa 3 s; Fühl- und Klickmessung nur mit „Mittel“ | T2 §4, T3 §1, R10 | 3 | 25 |
| Z19 | Messwerkzeug: `measure:click` ohne Zahl für 13 „+“-Dialoge; `clickProbe.ts` zählt offene Anfragen unter null | T8-15, R20 | 3 | 25 |
| Z20 | Planer, erstes Öffnen: 425 ms (1×), 2,0 s (4×), Ladekarte 1,5 s (Phone 1,1 s) | T8-5, R11 | 3 | – (Dateien gehören Paket 9; nach dessen Merge mit `measure:click` neu messen, über 1 s bei 4× wird es ein Paket) |
| Z21 | Seitenwechsel absichtlich gebremst (120 ms Überblendung, Halten bis 600 ms) | R9 | 2 | – (Entscheidung Sven, Q8-H21; Umschalter seit #1430) |
| Z22 | Gefühl bei 120 Hz, Drehen (4×: ruhig nach 1,6 s), 41 Tauri-Befehle auf dem Hauptthread | T4 §7, T8 §3, R16 | 2 | – (nur am Gerät: Q8-H22; Windows-Punkte „Keine Rückmeldung“ stehen schon in den Listen) |

### Aussortiert

- Start-JS 2,6 MB / 915 KB gzip (T9 §1) und die Frage „T1 nennt 260 KB“: erledigt mit #1418 und #1431. `check:bundle` misst jetzt den kritischen Pfad (107 Dateien, 737,7 KB gzip) und blockiert PRs über dem Budget; T9 hatte alles JS gezählt, auch das später geladene. Der Rest (Precache) steht in Z5.
- Bibliothek, erster Klick (R8), Budget nur Warnung (R15): erledigt (perf/README, „Done 2026-12-08“ und „2026-12-09“).
- IndexedDB-Anfragen beim Start (R17), Leerlauf (R18), Einstellungen beim zweiten Besuch (R19): kein spürbarer Gewinn gemessen.
- Zweites Öffnen von Merkliste+ (802 ms) und Rechnungen+ (618 ms) bei 4×: Einzelwerte, alle anderen Dialoge 100–250 ms; Paket 25 misst sie mit.
- Kalender mit 545 Zeilen (T8-6): die Handy-Aufteilung entscheidet D2 neu; danach mit Paket 25 messen.
- Erstes Öffnen von Notizen (361 / 590 ms, R11), Handy-Scrollen in Mail und Übersicht (Einzelbilder 75–247 ms bei 4×, R14) und `measure:click` bei 1440×900 (T8 Idee 7): klein oder Werkzeug; Paket 25 misst sie mit.

### Pakete Tempo – ein Paket = ein Branch = ein Chat

Nummern laufen hinter Paket 14 weiter. Keine Datei teilt sich ein Tempo-Paket mit einem offenen Paket dieses Plans (9, 10, 11, 13, 14, D1–D4) oder mit einem anderen Tempo-Paket; Dateien der gemergten Pakete 1–8 und 12 sind frei; „nur lesen“ heißt: nicht ändern. Messergebnisse stehen im PR-Text, `docs/perf/README.md` ändert nur Paket 26. Messen, Vorher und Nachher auf demselben Rechner: zwei Builds `npx vite build --mode e2e-seed --outDir <dir>` (Vorher aus einem Worktree des Basis-Commits), dann `FEEL_RATE=1` bzw. `4`, `FEEL_PHONE=1` für die Handy-Szenarien, `FEEL_ONLY=<Szenarien> npm run measure:feel:ab -- <vorher> <nachher> 15`. Szenarien in `e2e/perf/feel.spec.ts`: `start-overview`, `module-switch`, `resize-drag-overview`, `cockpit-on`, `scroll-<id>`, `type…`; Handy mit Vorsilbe `phone-` (`phone-start-overview`, `phone-scroll-todos`, `phone-rotate`). `measure:click` mit `CLICK_RATES=1,4` (Standard 4,6); es misst Klicks in der Seite, keinen direkten URL-Aufruf.

| # | Branch | Funde | Dateien | Größe | Startmodell | Messung vorher → Ziel | Stufe · Start |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 15 | `perf/qa8-overview-start` | **Z1** · **Z2** · Z3 | `home/Home.tsx`, `home/AutoWidget.tsx`, `home/shown.ts`, `core/modules/registry.ts` (Widget-Laden), `layout/setup/WelcomeCard.tsx`; `home/masonry.ts` und `home/AttentionStrip.tsx` nur lesen; `web/vite.config.ts` und `web/scripts/lib/chunkGroups.ts` nur lesen (Paket 16): Widget-Code nur früher anstoßen (Vorladen aus `home/`), nicht neu bündeln | L | Opus | `FEEL_PHONE=1 FEEL_ONLY=start-overview,phone-start-overview,module-switch npm run measure:feel:ab` (Desktop und Phone): Raster gebaut / ruhig, Zurück zur Übersicht bis fertig; Willkommenskarte auf frischem Profil: Zeit bis sichtbar, Layoutsprung → Raster ≥ 25 % früher bei 1× und 4×, Ladekarte beim Zurück < 300 ms (1×), Willkommenskarte im ersten Bild der Übersicht, Sprung < 0,02, `check:bundle` ok | 1 · sofort |
| 16 | `perf/qa8-module-code` | **Z4** · Z5 · T8-6 | `web/vite.config.ts`, `web/scripts/lib/chunkGroups.ts` (+ Test), `web/scripts/bundle-budget.json`, `layout/Sidebar.tsx` (Vorladen bei Zeigen und Fokus); `router.tsx` nur lesen (Paket 10) | L | Opus | `CLICK_RATES=1,4 npm run measure:click` (3 Läufe, Desktop und Phone) erstes Öffnen der zwölf Module aus Z4 plus Kalender, Finanzen, Fitness, Einstellungen; `/accounts` direkt per Messmodus „Neu laden und Start messen“ oder einem gemessenen `page.goto` im PR (`measure:click` kann das nicht); `npm run check:bundle`; `FEEL_ONLY=start-overview npm run measure:feel:ab`, auch mit `FEEL_LATENCY=5` → erster Inhalt der zwölf ≤ 100 ms bei 1× ohne Ladekarte, die vier aus T8-6 < 1 s bei 4×; Start nicht langsamer; Budget hält oder sinkt. Z5 (ein Start-Chunk) nur, wenn Paket 26 es empfiehlt | 1 · sofort |
| 17 | `perf/qa8-phone-todos` | **Z6** · Z7 | `modules/todos/routes/TodosPage.tsx`, `modules/todos/routes/todos.module.css`, `modules/timetrack/routes/TimetrackPage.tsx`, `modules/timetrack/timetrack.module.css`, `layout/PageLoadingCard.tsx` (+ CSS), neu `e2e/perf/shift.spec.ts` (Seitenliste per Umgebungsvariable), `web/playwright.shift.config.ts` (neu) und das Skript `measure:shift` in `web/package.json`; `layout/AreaFrame.tsx` nur lesen (Paket 11) | M | Opus | `npm run measure:shift` (neu, PerformanceObserver `layout-shift`, 412×915 und 1440×900, 3 Läufe) auf `/timetrack` und `/todos`: 0,20 / 0,128; `FEEL_PHONE=1 FEEL_ONLY=phone-scroll-todos` Phone 4× ToDos: 21 Bilder > 33 ms, Spitze 333 ms → Sprung < 0,05; ToDos ≤ 5 Bilder > 33 ms, Spitze < 100 ms (4×); Wischen und „Rückgängig“ bleiben | 1 · sofort |
| 18 | `perf/qa8-seed-speed` | **Z8** | `core/seed/dev.ts`, `core/seed/load.ts`, `core/seed/context.ts` | S | Opus | Zeit von „Mit Testdaten ansehen“ bis alle Module geschrieben, „Mittel“, 3 Läufe, 1× und 4× (Seed-Vorschau): 13–25 s → ≤ 5 s bei 1×; Fortschritt aus Paket 6 bleibt | 1 · sofort |
| 19 | `fix/qa8-first-route` | **Z9** | `core/modules/activation.ts`, `core/modules/defaults.ts`; `router.tsx` nur lesen (Paket 10) | S | Opus | e2e auf frischem Profil: `/planner` und `/device` direkt laden → URL bleibt, Überschrift sichtbar (vorher: `/library`); zuerst als roter Test nachstellen | 1 · sofort |
| 26 | `perf/real-window-readout` | **Z10** | nur `docs/perf/README.md` | S | Opus | Eingabe: Messmodus-Texte aus Q8-H16 (Windows) und Q8-H22 (Android); Vergleich mit dem Labor, neue Rangliste, Entscheidung zu Z5, Z13, Z15 | 2 · nach Q8-H16 |
| 20 | `perf/qa8-typing` | Z11 · Z12 | `modules/finance/components/Tabs.tsx` (nur Suche und Trefferliste), `modules/finance/logic.ts`, `layout/CommandPalette.tsx` | S | Sonnet | `FEEL_PHONE=1 FEEL_ONLY=type,phone-type npm run measure:feel:ab` (Finanzen, Palette); „Groß“ laden, in Finanzen „mi“ tippen: größte Bildlücke 1 550 / 6 050 ms → p95 < 50 ms je Zeichen bei 4× („Mittel“), mit „Groß“ keine Lücke über 200 ms bei 1× | 1 · nach Tempo-Frage A |
| 21 | `perf/qa8-resize-cockpit` | Z13 · Z14 | `home/masonry.ts`, `home/pack.ts`, `home/collision.ts`, `home/widePlace.ts`, `home/layout.ts`, `home/CockpitStats.tsx`, `layout/CockpitPanel.tsx`, `layout/CockpitBar.tsx`, `layout/useCockpit.ts`; `home/Home.tsx` nur lesen | M | Opus | `npm run measure:layout`; `FEEL_ONLY=resize-drag-overview,cockpit-on npm run measure:feel:ab`: ziehen 1,1 s (1×) / 4,5 s (4×) bis ruhig, Cockpit erstes Bild 925 ms (4×) → ziehen ≤ 0,5 s (1×) und ≤ 2 s (4×), Cockpit < 300 ms (4×); Kalender (2,7 s) nur über Q8-H20, das Labor misst nur die Übersicht | 2 · wenn 15 gemergt und Q8-H20 da |
| 22 | `perf/qa8-boot` | Z15 | `main.tsx`, `core/db/health.ts`, `web/src-tauri/src/lib.rs` | M | Opus | `FEEL_ONLY=start-overview npm run measure:feel:ab` (erstes Bild), Messmodus „Neu laden und Start messen“ in der Exe: 128 / 229 ms zwischen Skripten und erstem Bild → 50 ms früher, kein leeres Fenster; Tests der Datenbank-Prüfung und des abgesicherten Modus bleiben grün | 2 · nach Q8-H17 |
| 23 | `perf/qa8-long-lists` | Z16 | `modules/lists/routes/ListsPage.tsx`, `modules/lists/routes/lists.module.css`, `modules/people/routes/PeoplePage.tsx`, `modules/people/routes/people.module.css`, `e2e/perf/feel.spec.ts` (nur `SCROLL_PAGES`: Einträge `lists` und `people`) | M | Opus | `FEEL_PHONE=1 FEEL_ONLY=phone-scroll-lists,phone-scroll-people` (vorher erst mit den neuen Einträgen messen), Phone 4× Listen (220 Zeilen, 19 Bilder > 33 ms) und Leute (390 Zeilen, ab 12), Spitze bis 333 ms → ≤ 5 Bilder, Spitze < 100 ms | 2 · wenn 17 gemergt (gleiches Muster) |
| 24 | `perf/qa8-small-shifts` | Z17 | `modules/browser/routes/BrowserPage.tsx` (+ CSS), `modules/disk/routes/DrivesPage.tsx` (+ CSS, nur Kopf und Platzhalter; [disk-pc-care](../../rules/disk-pc-care.md) lesen), `modules/routines/routes/RoutinesPage.tsx` (+ CSS), `modules/mail/routes/MailPage.tsx` | S | Sonnet | Sprung-Messung aus Paket 17 mit eigener Seitenliste: 0,029–0,097 → < 0,02 | 3 · wenn 17 gemergt |
| 25 | `test/qa8-perf-tools` | Z18 · Z19 | `e2e/perf/click.spec.ts`, `e2e/perf/clickProbe.ts`, `e2e/perf/feelProbe.ts`, `e2e/perf/data.spec.ts` | M | Opus | Fühl- und Klickmessung mit „Groß“ wie T8 (10 550 Einträge; die 33 000-Zeilen-Skala `xl` gibt es nur in `measure:data`), `feel.spec.ts` bleibt unverändert (1×): jedes Szenario über 1,5 × „Mittel“ mit Ursache (CPU-Profil); 13 Dialoge mit Zahl; Merkliste 200 neu laden 2,4 s und großes Profil 3 s nachmessen | 3 |

**Reihenfolge:** Stufe 1 = 19, 18, 15, 16, 17 (19 und 18 zuerst, klein, Vorführung; dann 15, 16, 17 parallel, höchstens vier Umsetzer gleichzeitig, wie oben), dazu 20 nach Tempo-Frage A; 26 sobald Q8-H16 da ist (Stufe 2, ordnet die übrigen). Stufe 2 nach Svens Messung; 21 erst nach 15 (beide nah an der Übersicht, aber getrennte Dateien), 23 nach 17. Z20 und Z21 haben kein Paket (siehe Tabelle).

### Tempo-Frage an Sven

A. **Finanzen-Suche (Z11) braucht `modules/finance/components/Tabs.tsx`, das Paket 14 gehört** (Paket 20 ist Stufe 1, Paket 14 Stufe 2, keines begonnen). (a) Paket 20 bekommt die Datei nur für Suche und Trefferliste, Paket 14 startet erst nach dessen Merge – **empfohlen** (kleiner Eingriff, Paket 20 ist früher dran); (b) Paket 14 nimmt Z11 mit, Paket 20 macht nur die Palette; (c) Z11 wartet bis nach Paket 14.

### Für Sven von Hand (Tempo)

Zehn Messungen im echten Fenster, einsortiert in die vorhandenen Listen [Windows · Leistung](../../manual-tests/windows/leistung.md) und [Android · Leistung](../../manual-tests/android/leistung.md) (Ids `Q8-H16` bis `Q8-H25`). Jede nennt das Paket, dem sie die Vorher-Zahl liefert.

| Gerät | Ids | Liefert für |
| --- | --- | --- |
| Windows | Q8-H16 – Q8-H21 | 26 (Messmodus-Text), 15, 16, 18, 20, 21, 22; Entscheidung Z21 |
| Android | Q8-H22 – Q8-H25 | 26, 15, 17, 23, 18 |

### Start-Prompts Tempo

Stufe 1: 19, 18, 15, 16, 17, 20 (nach Tempo-Frage A); 26 ist Stufe 2, steht hier, weil er nur auf Svens Messung wartet.

Wie die Prompts oben: Repro oder Vorher-Messung vor dem Fix, Zahlen vorher/nachher im PR-Text, `.changes/`-Notiz (de/en), Fund-Ids (Z…, T8-…) im PR-Text. Bericht T8 liegt im Notes-Repo unter `qa-round-8/T8.md`.

#### 19 · Erster Aufruf · `fix/qa8-first-route`

```
Routing: Claude Code · QA 8 Tempo: erster Aufruf von /planner und /device · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-first-route von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (Tempo, Z9, Paket 19).
Pflicht: Z9 auf frischem Profil landet der erste direkte Aufruf von /planner oder /device in der Bibliothek, der zweite klappt. Zuerst als roten e2e-Test nachstellen (frischer Kontext, URL direkt laden). Ursache in core/modules/activation.ts (loadModuleStates, useModuleStates) und core/modules/defaults.ts suchen: die Routen dürfen erst aus vollständigen Modulzuständen gebaut werden (Standard-Set inklusive). router.tsx nur lesen (gehört Paket 10). Die Regeln aus defaults.test.ts (Standard wird nie zur synchronisierten _modules-Zeile) bleiben grün.
Abnahme: der neue e2e-Test ist vorher rot, nachher grün (URL bleibt, Überschrift sichtbar); check, test:changed, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

#### 18 · Testdaten schneller · `perf/qa8-seed-speed`

```
Routing: Claude Code · QA 8 Tempo: Testdaten in Sekunden · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch perf/qa8-seed-speed von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (Tempo, Z8, Paket 18); Bericht T2 (F9) im Notes-Repo qa-round-8/.
Pflicht: Z8 „Mit Testdaten ansehen“ braucht mit „Mittel“ 13–25 s, bis alle Module gefüllt sind. Vorher messen: Seed-Vorschau (build:e2e-seed, preview:e2e-seed), frisches Profil, Zeit vom Klick bis alle Module geschrieben, 3 Läufe bei 1× und 4×. Mit einem CPU-Profil die Ursache finden (Schreiben je Eintrag, Transaktionen je Modul, Warten zwischen Modulen) und in core/seed/dev.ts, load.ts, context.ts beheben: alles über createRepo, keine Nicht-Dexie-awaits in Transaktionen, gleiche Daten wie vorher (Zahl je Tabelle im Test). Der Fortschritt aus Paket 6 bleibt.
Abnahme: ≤ 5 s bei 1× (Zahlen vorher/nachher im PR-Text); check, test:changed, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

#### 15 · Übersicht: Start und Rückkehr · `perf/qa8-overview-start`

```
Routing: Claude Code · QA 8 Tempo: Übersicht schneller fertig · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch perf/qa8-overview-start von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (Tempo, Z1–Z3, Paket 15), docs/perf/README.md (Rang 3), docs/design/FOCUS-GUIDELINES.md; Berichte T8 und T1 (§1) im Notes-Repo qa-round-8/.
Pflicht: Z1 etwa 300 Widget-Dateien werden geladen, bevor das Raster steht: den Code der Widgets, die die Standard-Übersicht zeigt, früh und gebündelt anstoßen (parallel zum Start, nicht nach dem ersten Bild); Karten unterhalb des sichtbaren Bereichs dürfen später kommen, aber mit reservierter Höhe. Z2 Zurück zur Übersicht ohne lange Ladekarte. Z3 die Willkommenskarte steht im ersten Bild der Übersicht und springt nicht. Dateien: home/Home.tsx, home/AutoWidget.tsx, home/shown.ts, core/modules/registry.ts, layout/setup/WelcomeCard.tsx; nur lesen: home/masonry.ts, home/AttentionStrip.tsx, web/vite.config.ts, web/scripts/lib/chunkGroups.ts (Bündeln gehört Paket 16, hier nur früher anstoßen). Vorher/Nachher nach PLAN „Pakete Tempo“ (zwei e2e-seed-Builds): FEEL_PHONE=1 FEEL_ONLY=start-overview,phone-start-overview,module-switch npm run measure:feel:ab -- <vorher> <nachher> 15, einmal mit FEEL_RATE=1, einmal mit 4; check:bundle.
Abnahme: Raster ≥ 25 % früher bei 1× und 4×; Ladekarte beim Zurück < 300 ms (1×); Willkommenskarte ohne Sprung (< 0,02); Budget hält; check, test:changed, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

#### 16 · Modul-Code · `perf/qa8-module-code`

```
Routing: Claude Code · QA 8 Tempo: Module beim ersten Öffnen ohne Wartezeit · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch perf/qa8-module-code von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (Tempo, Z4, Z5, Paket 16), docs/perf/README.md (Ränge 4 und 7, Budget); Bericht T8 (T8-6, T8-7, T8-14) im Notes-Repo qa-round-8/.
Pflicht: Z4 (T8-7) zwölf Module (Budgets, Mail, Leute, Karten, Tresor, Platte, Geräte, Downloads, Musik, Konten, Chat, Austausch) sind beim ersten Öffnen ~330 ms leer, weil 56–61 Skriptdateien nacheinander laden. Den Code eines Moduls in wenige Chunks bündeln (web/scripts/lib/chunkGroups.ts mit Test, web/vite.config.ts) und beim Zeigen oder Fokus in der Seitenleiste vorladen (layout/Sidebar.tsx); router.tsx nur lesen (gehört Paket 10). Z5 (ein Start-Chunk, Preload-Helfer) nur, wenn Paket 26 es empfiehlt; sonst im PR-Text als offen nennen. Vorher/Nachher nach PLAN „Pakete Tempo“: CLICK_RATES=1,4 npm run measure:click (3 Läufe, Desktop und Phone) für die zwölf Module und Kalender, Finanzen, Fitness, Einstellungen (T8-6); /accounts direkt (T8-14) mit Messmodus „Neu laden und Start messen“ oder einem gemessenen page.goto; check:bundle; FEEL_ONLY=start-overview npm run measure:feel:ab -- <vorher> <nachher> 15, auch mit FEEL_LATENCY=5.
Abnahme: erster Inhalt der zwölf ≤ 100 ms bei 1× ohne Ladekarte, die vier aus T8-6 < 1 s bei 4×; Start nicht langsamer; Budget hält oder sinkt (senken braucht kein Label); ganzes e2e-Set grün (Label full-ci); check, test:changed grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

#### 17 · ToDos und Zeiterfassung am Handy · `perf/qa8-phone-todos`

```
Routing: Claude Code · QA 8 Tempo: ToDos und Zeiterfassung am Handy ohne Springen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch perf/qa8-phone-todos von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (Tempo, Z6, Z7, Paket 17), docs/design/FOCUS-GUIDELINES.md; Bericht T8 (T8-10 bis T8-12) im Notes-Repo qa-round-8/.
Pflicht: zuerst die Sprung-Messung: neue Datei e2e/perf/shift.spec.ts (PerformanceObserver layout-shift, 412×915 und 1440×900, 3 Läufe, Seitenliste per Umgebungsvariable, damit Paket 24 sie nutzen kann), web/playwright.shift.config.ts wie die anderen perf-Configs und das Skript measure:shift in web/package.json. Z6 /timetrack springt am Handy um 0,20 (~660 ms), /todos um 0,128 (~1 000 ms): Ladezustand mit der echten Höhe (layout/PageLoadingCard.tsx) oder ein Platzhalter in der Seite (modules/timetrack/routes/TimetrackPage.tsx, modules/todos/routes/TodosPage.tsx); layout/AreaFrame.tsx nur lesen (gehört Paket 11). Z7 ToDos am Handy (4×) ruckeln bei 274–330 Zeilen: Zeilen außerhalb des Bildschirms nicht rendern oder billiger machen; Wischen, „Rückgängig“, Tastatur und Fokus bleiben. Vorher/Nachher nach PLAN „Pakete Tempo“: npm run measure:shift; FEEL_PHONE=1 FEEL_RATE=4 FEEL_ONLY=phone-scroll-todos npm run measure:feel:ab -- <vorher> <nachher> 15. Z7 ist Stufe 2 und fährt nur mit, weil es dieselbe Datei ist: wird es groß, Z6 allein liefern und Z7 im PR-Text als offen nennen.
Abnahme: Sprung < 0,05 auf beiden Seiten; ToDos ≤ 5 Bilder über 33 ms, Spitze < 100 ms (4×); check, test:changed, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

#### 20 · Tippen · `perf/qa8-typing` (nach Tempo-Frage A)

```
Routing: Claude Code · QA 8 Tempo: Tippen in Finanzen-Suche und Befehlspalette · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch perf/qa8-typing von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (Tempo, Z11, Z12, Paket 20, Tempo-Frage A), docs/perf/README.md (Ränge 12, 13); Bericht T8 (T8-1) im Notes-Repo qa-round-8/.
Pflicht: Z11 die Finanzen-Suche filtert und rendert bei jedem Zeichen alle Treffer über alle Monate (modules/finance/components/Tabs.tsx, nur Suche und Trefferliste; modules/finance/logic.ts filterTransactions): das Feld bleibt sofort, die Liste folgt verzögert (useDeferredValue oder memoisierte Zeilen), vorbereiteter Suchtext statt Umwandeln je Zeichen. Z12 (fährt mit) layout/CommandPalette.tsx: Filter, Einstellungssuche und Absichtserkennung nicht synchron bei jedem Zeichen; das Verhalten aus Paket 7 (Treffer vor „Neu eintragen“, zweites Enter) bleibt, seine Tests bleiben grün. Vorher/Nachher nach PLAN „Pakete Tempo“: FEEL_PHONE=1 FEEL_ONLY=type,phone-type npm run measure:feel:ab -- <vorher> <nachher> 15 bei FEEL_RATE=1 und 4; dazu „Groß“ laden, in Finanzen „mi“ tippen, größte Bildlücke (vorher 1 550 / 6 050 ms).
Abnahme: p95 < 50 ms je Zeichen bei 4× („Mittel“), mit „Groß“ keine Lücke über 200 ms bei 1×; check, test:changed, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

#### 26 · Echtes Fenster auswerten · `perf/real-window-readout` (Stufe 2, nach Q8-H16)

```
Routing: Claude Code · QA 8 Tempo: Messung im echten Fenster auswerten (Stufe 2) · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch perf/real-window-readout von frischem develop. Lies docs/qa/round-8/PLAN.md (Tempo, Z10, Paket 26) und docs/perf/README.md. Eingabe: die Messmodus-Texte aus Q8-H16 (Windows) und, falls da, Q8-H22 (Android), unten eingefügt.
Pflicht: mit dem Laborstand vergleichen: welche Kategorie verliert Bilder, gibt es verlorene Bilder ohne lange Animation (Malen, GPU), wie viele Resize-Ereignisse je Maximieren, wie lange brauchen Module gegen das Labor, wie viele Dateien laden beim Start. Die Rangliste in docs/perf/README.md neu ordnen und zu Z5 (ein Start-Chunk), Z13 (Fenster ziehen) und Z15 (erstes Bild, Fenster) je eine Empfehlung mit Zahl geben. Nur docs/perf/README.md ändern, kein Code.
Abnahme: Tabelle „echtes Fenster gegen Labor“ in docs/perf/README.md; check:docs grün; Label no-changelog.
Skills: review loop, file-pr, babysit-pr. Full stop.

<Messmodus-Texte hier einfügen>
```

## Ideen

| # | Idee | Quelle | Empfehlung |
| --- | --- | --- | --- |
| 1 | Gewählter Typ gilt für alle Zeilen; Kommas im Einkauf = mehrere Artikel | T1, T9, T6 | machen (Paket 2): das ist der A-Fund N1 |
| 2 | Doppelklick-Schutz einmal zentral im Formular | T2, T3 | machen (Paket 5): `Form` kann es schon, vier Module umgehen es |
| 3 | Finanzen fragt zuerst den Kontostand; vorher keine „über“-Zahl | T1, T9 | machen (Paket 3): nimmt den schlechtesten ersten Eindruck weg |
| 4 | Finanzen › Monat: oben „Ausgegeben … · Eingenommen …“ | T5, T2 | machen (Paket 3): die häufigste Frage in 30 s nicht beantwortbar |
| 5 | Profilwahl lässt an, was Einträge hat | T1 | machen (Paket 4, Frage 3): sonst wirken Daten verloren |
| 6 | Morgenkarte „Heute“ in drei Zeilen; „Ruhig“ zeigt den nächsten Termin; Wetter als eine Zeile | T1, T9 | machen als D1: zwei Tester, braucht eine Gestaltungsentscheidung |
| 7 | Überfällig sichtbar („seit 4 Tagen“), „heute fällig“ in „Jetzt wichtig“ | T3 | machen (Paket 1, Frage 2) |
| 8 | Testdaten laden mit Fortschritt, danach „geladen · entfernen unter …“ | T2, T5 | machen (Paket 6): der Demo-Einstieg wirkt sonst kaputt |
| 9 | Gemeinsame Fehlerkarte mit „Erneut versuchen“ | T4, T3 | machen (Paket 13): vier Module zeigen Fehler je anders |
| 10 | Längenbegrenzung an Namensfeldern | T3 | machen (Paket 5) als `maxLength`; den Zähler nicht, er ist Reiz ohne Nutzen |
| 11 | Ein Maß für 44 px an Icon- und Segmentknöpfen | T7 | machen (Paket 11): `--touch` gibt es, die Knöpfe nutzen es nicht überall |
| 12 | Kalender am Handy: wischen, Tageszelle ganz tippbar, Ansichten als Menü | T7 | machen über D2 |
| 13 | „Heute“ im Planer behält die Ansicht | T5 | machen (Paket 9): kleine Änderung, klarer Fund |
| 14 | Drei Kacheln statt Profil-Liste beim ersten Start | T1 | später: erst Paket 4, dann sehen, ob die Liste noch stört |
| 15 | Nach dem Anlegen den neuen Eintrag markieren und ins Bild holen, überall | T3 | später: ToDos hat es seit QA7, als Muster in `@/ui` nachziehen |
| 16 | Schnelleingabe zeigt erkannten Titel und Datum als Chip | T3 | später: erst die Titelreste beheben (N3) |
| 17 | Wischgesten auch in Rechnungen, Routinen, Einkauf | T7 | später: gut, aber neue Geste je Modul braucht den Handtest |
| 18 | Handy quer als eigenes Layout; Fußleiste überall fixieren | T7 | später: nach den Handtests Q8-H3 und Q8-H6 |
| 19 | Ein „Tun“-Begriff: Erinnerung = ToDo mit Uhrzeit | T6 | später: greift in Planer-Vertrag und Kalender, eigenes Konzept |
| 20 | Einstellungen in zwei Stufen (die zehn wichtigsten oben) | T6 | später: Einstellungen v3 sind gerade gebaut, erst nutzen |
| 21 | Abo fragt am Abbuchungstag leise „abgebucht?“ | T9 | später: die Einstellung gibt es (Vorgabe aus), die Frage wäre ein neuer Hinweis |
| 22 | Kategorie-Vorschlag bei Ausgaben | T9 | später: lohnt erst mit mehr Buchungen im Alltag |
| 23 | Brücken zwischen Modulen: Termin → Training, „Anfangen“ → Zeiterfassung, Vertrag → Abo, Geburtstag → Geschenkideen | T9 | später: je Brücke ein Ereignis im Vertrag; nur X5 (Einkauf → Vorrat sichtbar) jetzt |
| 24 | „Tag abschließen“ abends, Rückblick über alle Module, Montag-Ritual | T9 | später: das Konzept Wochenrückblick steht laut STATUS noch aus |
| 25 | Öffentliche Probier-Adresse der PWA mit Beispieldaten | T1, T9 | später: nach dem Release, braucht Hosting und den rechtlichen Rahmen |
| 26 | Hilfe in der App statt GitHub-Seite; Suche versteht Fragen ohne KI | T1, T5, T9 | später: beides ist ein eigenes Vorhaben |
| 27 | Bankimport nennt vorab Zeilenzahl und Zeitraum; Abbrechen mit Eingaben fragt nach | T2 | später: sinnvoll, kein Fund dahinter |
| 28 | Gewohnheit direkt aus der Benachrichtigung abhaken | T9 | später: Benachrichtigungs-Aktionen gibt es auf keiner Plattform ([Ernte](../harvest-2026-11.md)) |
| 29 | Freunde-Modus oder Start mit fünf Modulen | T6 | nicht: Profile und „In Arbeit anzeigen“ leisten das, ein dritter Schalter macht es komplizierter |
| 30 | Rundgang mit drei Hinweisen für Erstnutzer | T5 | nicht: mehr Reiz beim Start ([FOCUS-GUIDELINES](../../design/FOCUS-GUIDELINES.md)); Leerzustände erklären besser |
| 31 | Nach dem ersten Eintrag „Backup sichern?“ anbieten | T2 | nicht: ungefragtes Nachhaken; der Gerätestatus zeigt es (O12) |
| 32 | Handy-Leiste nach Nutzung umsortieren | T6 | nicht: eine Navigation, die sich bewegt, findet niemand wieder |
| 33 | „Verspielt“ zeigt auch in „Ruhig“ eine Szene | T4 | nicht: in Runde 7 anders entschieden |

## Behalten

Schnelleingabe („Zahnarzt morgen 10 Uhr“, „schieb Präsentation auf Mo“) · Sicherung und Wiederherstellen samt falschem Passwort (T3) · Finanz-Zahlen stimmen über Finanzen, Übersicht, Budgets und Rechnungen (T2) · Löschen mit „Rückgängig“ · Leerzustände und Dunkelmodus einheitlich (T4) · Wischen in ToDos mit Tipp und „Rückgängig“, Blätter statt Dialoge am Handy (T7) · 18 von 20 Aufgaben am PC in 30 s gefunden (T5).

## Für Sven von Hand

Fünfundzwanzig Punkte aus allen Berichten, einsortiert in [MANUAL-TESTS](../../MANUAL-TESTS.md) (Ids `Q8-H1` bis `Q8-H25`, finden mit `grep -rn "Q8-H" docs/manual-tests`). Was dort schon steht (Tresor-Sperre, TOTP, SmartScreen, Erinnerungen EG-E1–E6), ist nicht doppelt aufgenommen.

| Gerät | Ids | Worum es geht |
| --- | --- | --- |
| Windows | Q8-H1, Q8-H2 | Schriften und Skalierung im echten Fenster; Bildschirmfoto finden und auslösen |
| Android | Q8-H3 – Q8-H9 | Tastatur über Feldern, Zurück- und Wischgesten, Zielgrößen, Querformat und große Systemschrift, Benachrichtigungen der Woche, Teilen und Kamera, Text zum lokalen Modell |
| Beide zusammen | Q8-H10 | ToDo und Planer-Tag über Sync auf beiden Geräten |
| Egal welches | Q8-H11 – Q8-H14 | Backup auf frischem Gerät, Wetter/Karten/Feeds mit Netz, Abo über Mitternacht, 5-Sekunden-Test mit einer fremden Person |
| Konten | Q8-H15 | Chat mit KI-Anbieter, Musik mit Spotify, Mail mit Gmail |
| Tempo | Q8-H16 – Q8-H25 | Messmodus im echten Fenster, Start, Wechsel, Suche, Fenster ziehen, Seitenwechsel, Scrollen und Springen am Handy ([Tempo](#tempo)) |

## Fragen an Sven

1. **Was bekommen die Freunde?** (a) Die Dev-Preview nach den Paketen der Stufe 1; Release 1.0 erst nach der Tempo-Runde – **empfohlen**; (b) erst 1.0 veröffentlichen, dann zeigen; (c) den Download bei 0.3.1 lassen und nur am eigenen Gerät vorführen.
2. **Fristen in „Heute“ (H1, ändert `decisions/focus-todos-home.md`):** (a) Was heute fällig oder überfällig ist, steht mit Namen in „Heute“ und „Jetzt dran“, ruhig markiert („seit 2 Tagen“, ohne Rot); „nichts davon muss heute sein“ nur, wenn es stimmt – **empfohlen**; (b) Überfälliges bleibt unter „Wartet noch“ und bekommt nur die Markierung; (c) wie jetzt.
3. **Profile in der Einrichtung (E1):** (a) Ein Profil schaltet nie ab, was Einträge hat, und nie den Planer – **empfohlen**; (b) es fragt vorher mit der Liste der betroffenen Module; (c) wie jetzt.
4. **„Neu“, zwei Änderungen an Entschiedenem (N1, N2; `decisions/focus-principles.md`, `decisions/features-capture-spotify.md`):** (a) Ein von Hand gewählter Typ gilt für alle Zeilen, und bei erkannter Ausgabe heißt der Hauptknopf gleich „Buchen“, der zweite Kasten entfällt (gebucht wird weiter nur nach diesem einen Tipp) – **empfohlen**; (b) nur der Typ für alle Zeilen; (c) wie jetzt.

„ok“ = alle Empfehlungen.

## Start-Prompts Stufe 1

**Vorher einmal:** diesen PR mergen – die Prompts lesen PLAN.md von `develop`. Jeder Prompt: Repro (Test oder Seed-Bild) vor dem Fix, Tokens, de/en, Fokus-Checkliste, `.changes/`-Notiz, Fund-Ids im PR-Text, Bilder nur im PR-Text. Die Berichte liegen im Notes-Repo unter `qa-round-8/`. Prompts für Stufe 2 und D1–D4 entstehen, wenn Stufe 1 gemergt ist.

### 1 · Fristen in „Heute“ · `fix/qa8-due-today` (nach Antwort 2)

```
Routing: Claude Code · QA 8 Fristen: heute fällig und überfällig sichtbar · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-due-today von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (H1, H5, Antwort 2), docs/decisions/focus-todos-home.md, docs/design/FOCUS-GUIDELINES.md; Bericht T9 (T9-01) im Notes-Repo qa-round-8/.
Pflicht (Antwort 2 a): H1 Was heute fällig oder überfällig ist, zählt zu „Heute“ (modules/todos/views.ts, isLaterInPlan darf eine Frist von heute nicht nach „bald“ schieben) und steht mit Namen in „Jetzt dran“/„Jetzt wichtig“ (todos/widgets/NextWidget.tsx, home/AttentionStrip.tsx); Überfälliges trägt Text „seit n Tagen“ (core/time/due.ts lesen, nicht ändern), ohne Rot; „Kann warten · nichts davon muss heute sein“ nur, wenn nichts Fälliges darin liegt; ein Plan-Rest („war Mo“) steht hinter der Frist von heute. H5 das leere Kästchen der Heute-Karte sieht nicht bedienbar aus oder entfällt. Entscheidungs-Bullet in decisions/focus-todos-home.md anpassen. Nur die in PLAN.md Paket 1 genannten Dateien; Planer-Dateien gehören Paket 9.
Abnahme: Unit-Tests für views.ts (Frist heute, überfällig, Plan-Rest); Seed-Bild Übersicht 1440 und 412 im PR-Text; Reiz-Budget nicht erhöhen; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 2 · Schnelleingabe · `fix/qa8-capture` (N1 und N2 nach Antwort 4)

```
Routing: Claude Code · QA 8 Neu: Einkauf mehrzeilig, Titelreste, Buchen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-capture von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (N1–N4, Antwort 4), docs/features/quick-capture.md; Berichte T1 (F1), T9 (T9-03, T9-04) im Notes-Repo qa-round-8/. Vorher Board-Notiz im Notes-Repo (quickCapture/**).
Pflicht: N1 (Antwort 4 a oder b) ein von Hand gewählter Typ gilt für alle Zeilen (quickCapture/ui/CaptureForm.tsx:252-262, ui/batch.ts), die Chips bleiben sichtbar; mit Typ „Einkauf“ trennen auch Kommas („Milch, Brot, Eier“ = drei Artikel). Bullet in decisions/focus-principles.md (je Zeile ein eigenes Ziel) anpassen: automatisch erkannte Zeilen behalten ihr Ziel, eine Wahl von Hand gilt für alle. N3 keine Reste im Titel: „QA-Heute heute“ → „QA-Heute“, „Präsentation fertig bis Freitag wichtig“ → Titel „Präsentation fertig“, Frist Fr (parser/**); je Satz ein Parser-Test. N4 der Hinweis „Strg+Enter …“ nur mit Tastatur, das Beispiel „Tanken 62,40“ nur, wenn Finanzen an ist. N2 nur bei Antwort 4 a: bei erkannter Ausgabe heißt der Hauptknopf „Buchen“ und bucht mit diesem einen Tipp, der zweite Kasten entfällt (ui/draft.ts); Bullets in decisions/features-capture-spotify.md und features-kopf-leer.md anpassen. Ohne Antwort bleiben N1 und N2 offen und stehen im PR-Text; N3 und N4 gehen sofort.
Abnahme: Parser-Tests; e2e für drei Zeilen mit Typ „Einkauf“ bei 412 px; check:i18n; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 3 · Finanzen-Start · `fix/qa8-money-start`

```
Routing: Claude Code · QA 8 Finanzen: Kontostand zuerst, Monatssumme oben · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-money-start von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (G1, G2), docs/decisions/modules-money.md (QA7 G1, G2); Berichte T1 (F8), T2 (F8), T5 (F4), T9 (T9-07) im Notes-Repo qa-round-8/.
Pflicht: G1 solange kein Kontostand eingetragen ist (Konto bei 0,00 € und nie gesetzt), zeigt der Kopf keine „über“-Zahl, sondern einen Satz mit einem Knopf „Kontostand eintragen“ (finance/free.ts, freeView.ts, emptyHead.ts, components/FreeBlock.tsx, Kopf in routes/FinancePage.tsx); das gilt auch für die Karte der Übersicht (widgets/FreeWidget.tsx). Statt „12,50 € über“ heißt es „12,50 € fehlen“ (de und en), der Satz darunter bleibt; Bullet in modules-money.md anpassen. Der Rechenweg-Satz („geteilt durch 23 Tage“) nennt immer beide Zahlen (components/FormulaSheet.tsx). G2 Reiter „Monat“: oben eine Zeile „Ausgegeben im <Monat> … · Eingenommen …“ (components/OverviewTab.tsx), „Noch frei“ darunter. Geld nur in Cent, Zahlen über core/i18n/format. In routes/FinancePage.tsx nur den Kopf ändern (der Rest gehört Paket 14).
Abnahme: Unit-Tests für jeden Kopf-Satz (kein Kontostand, im Plus, fehlt); Seed-Bild und leere App 1440 und 412 im PR-Text; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 4 · Einrichtung · `fix/qa8-setup` (nach Antwort 3)

```
Routing: Claude Code · QA 8 Einrichtung: Profile, ein Zähler, Frage 4 · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-setup von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (E1–E5, Antwort 3), docs/decisions/focus-principles.md, docs/rules/core-privacy.md (Einrichtung), docs/design/FOCUS-GUIDELINES.md; Berichte T1 (F3, F4, F7, F11, F14), T6 (T6-06), T9 (T9-15) im Notes-Repo qa-round-8/.
Pflicht (Antwort 3 a): E1 ein Profil schaltet kein Modul ab, das Einträge hat, und nie den Planer (core/setup/profiles.ts, layout/setup/steps/ProfilesStep.tsx); die Karte nennt, was an bleibt („Finanzen bleibt an: 2 Einträge“). E2 ein Maß: die Einrichtung zählt nur „Frage x von 5“; die Schrittliste danach heißt nicht „x von 14“, sondern nennt, was offen ist (core/setup/checklist.ts, SetupWizard.tsx, WelcomeCard.tsx); nach Neuladen setzt sie bei derselben Frage fort. E3 Frage 4: zwei Wege „Empfohlen übernehmen“ und „Einzeln einstellen“, je Schalter ein Satz, Schalter positiv benannt (an = die Hilfe ist an); Skill design:ux-copy. E4 das Namensfeld verlässt die Einrichtung; in den Einstellungen stimmt der Hinweis (Begrüßung bleibt ohne Namen, decisions/ui-shell-identity.md). E5 „Seitenleiste → Modul-Bibliothek“ am PC.
Abnahme: Tests für profiles (Modul mit Einträgen bleibt an, Planer bleibt an) und den Zähler; e2e Einrichtung 1440 und 412; check:i18n; check, test, e2e grün.
Skills: design:ux-copy, review loop, file-pr, babysit-pr. Full stop.
```

### 5 · Formulare · `fix/qa8-forms`

```
Routing: Claude Code · QA 8 Formulare: Doppelklick, lange Namen, Meldungen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-forms von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (F1–F4); Berichte T2 (F1, F2, F10), T3 (G2, G3, B2, C4) im Notes-Repo qa-round-8/. accounts: nur der Absende-Weg des Formulars, nichts am Tresor.
Pflicht: F1 Speichern sperrt nach dem ersten Klick: ui/Patterns.tsx Form sperrt auch, wenn onSubmit kein Promise zurückgibt, oder die vier Editoren geben es zurück (accounts/components/EntryForm.tsx:125, routines/components/RoutineEditor.tsx:204, vault/components/DocumentEditor.tsx:161); Feeds nutzt Form statt des eigenen <form> (feeds/routes/MainPage.tsx:334-349); modules/editorSubmit.test.ts deckt accounts, routines, vault und feeds ab. F3 Namensfelder tragen maxLength passend zum Schema (routines/schema.ts:24), kein ZodError ohne Meldung. F2 leeres Formular: Meldung am Pflichtfeld statt Browser-Blase, zentral in ui/Patterns.tsx und ui/Fields.tsx, damit alle Module mit Form sie bekommen; keine weiteren Modul-Editoren anfassen. F4 Zeiterfassung: Ende vor Beginn mit klarem Satz; Termin über Nacht zeigt „endet am nächsten Tag“; neuer Termin beginnt zur nächsten vollen Stunde (calendar/components/EventEditor.tsx:141, now() aus core/time/now.ts).
Abnahme: Doppelklick-e2e für die vier Module; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 6 · Vorführ-Stand · `fix/qa8-demo-clean`

```
Routing: Claude Code · QA 8 Vorführ-Stand: Testdaten, „Neu“-Badge, Abo-Hinweis · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-demo-clean von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (R2, R3, R4); Berichte T5 (F1, F12, F13), T2 (F7, F9), T3 (G1) im Notes-Repo qa-round-8/.
Pflicht: R4 modules/subscriptions/attention.ts:55 schreibt in einer liveQuery nach _meta (setMeta) und lässt die Quelle „Abos“ ausfallen: Lesen und Schreiben trennen (Schreiben außerhalb der Abfrage), der Preishinweis erscheint in „Jetzt wichtig“; Test, der den Konsolenfehler fängt. R2 „Mit Testdaten ansehen“ (nur Dev-Preview, layout/setup/TestDataOffer.tsx, core/seed/dev.ts): Fortschritt wie der Lader in den Einstellungen (busy(done,total)), die Karte bleibt, bis alle Module geschrieben sind, danach sofort „Testdaten geladen · entfernen unter Einstellungen → Entwickler“. R3 eine frische Installation gilt für den aktuellen Changelog-Eintrag als gelesen (core/changelog/**), das Badge „Neu“ erscheint erst nach einem Update; strings.ts:978 „Einstellungen → Sync & Backup“. Den veröffentlichten CHANGELOG nicht umschreiben. Tempo des Ladens ist nicht Teil dieses Pakets (PLAN „Tempo“).
Abnahme: e2e Seed-Vorschau: Knopf drücken, nach dem Verschwinden der Karte sind Finanzen und Notizen gefüllt; keine Konsolenfehler auf der Übersicht; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 7 · Suche · `fix/qa8-search`

```
Routing: Claude Code · QA 8 Suche: Enter legt nichts an, Synonyme · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-search von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (N5, N6), docs/qa/round-7/PLAN.md Paket 6 (S1, S4); Berichte T5 (F2, F3), T2 (F5, F6) im Notes-Repo qa-round-8/. KI-Regel: aiSchema bleibt kompakt, accounts, feeds und fitness bekommen kein searchable (entschieden).
Pflicht: N5 jeder Treffer (auch Einstellungen und Module) steht vor „Neu eintragen“ und ist vorgewählt (layout/CommandPalette.tsx:577-603); ohne Treffer ist „Neu eintragen“ sichtbar, aber Enter legt erst nach einer zweiten, benannten Bestätigung etwas an. N6 Synonyme auch für Module und Seiten (Einkaufsliste → Listen, Modul ausschalten → Modul-Bibliothek, Ausgaben → Finanzen; core/settings/registry/search.ts als Vorbild); Unschärfe strenger für kurze Wörter (core/ai/search/index.ts:39, „zahn“ findet nicht „Bahn“); „(ohne Titel)“ fällt auf die erste Textzeile bzw. den Buchungstext zurück (core/ai/query/rows.ts:32).
Abnahme: Tests für die Reihenfolge und die Synonyme; check:i18n; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 8 · kleine Modulfunde · `fix/qa8-modules-small`

```
Routing: Claude Code · QA 8 kleine Modulfunde · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-modules-small von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (O12, O1, H12, F3, X5, O4, E6, X1, X2), docs/design/FOCUS-GUIDELINES.md (H12); Berichte T2 (F3), T4 (O1, O5), T9 (T9-09, T9-12), T3 (A1, A3, G7), T1 (F16) im Notes-Repo qa-round-8/.
Pflicht: O12 Gerätestatus: Kopfzahl und Karte zählen gleich, „Noch kein Backup“ zählt als eine Zeile, die einen Blick braucht (Kennzahl bleibt wie in decisions/ui-shell.md HD2). O1 Feed-Kacheln in „Aufgeräumt“ brechen an Wortgrenzen (feeds/routes/FeedTile.module.css:92-96, :134). H12 Vorlage „Wasser trinken“ legt keine Erinnerungen an; wer welche will, schaltet sie sichtbar ein (habits/components/GoalEditor.tsx:37-41). F3 Listenname: Reiter kürzen mit „…“, der Seitentitel bleibt frei, maxLength am Feld (modules/lists/routes/**). X5 nach dem Abhaken steht „In Vorräte übernehmen“ neben „Gekauftes entfernen“ (ListsPage.tsx:436). O4 der lose „○“ an den Vorräte-Karten entfällt oder wird im Auswahlmodus zur Auswahl (modules/pantry/routes/**); den Kartenrand nicht ändern (D3). E6 Leerzustände Routinen, Personen, Kalender: ein Satz „was und wie anfangen“, ein Knopf. X1 Beispieldaten Notizen (modules/notes/seed.ts) richtig zuordnen. X2 „1 Unterlage“ (Plural über core/i18n).
Abnahme: je Fund ein Test oder ein Seed-Bild; check:i18n; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### 12 · Modul-Bibliothek · `fix/qa8-library`

```
Routing: Claude Code · QA 8 Modul-Bibliothek: Schalter, Wörter, Vorschau · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-library von frischem develop. Unbeaufsichtigt. Lies docs/qa/round-8/PLAN.md (O10), docs/decisions/modules-catalogue.md; Berichte T4 (O18), T5 (F14), T6 (T6-10), T7 (T7-04) im Notes-Repo qa-round-8/.
Pflicht: O10 der Schalter heißt nach seinem Zustand („Kalender ist an“ / „Kalender einschalten“), auch für Screenreader (ui/LibraryCard.tsx); Trefferfläche des Schalters ≥ 44 px (ui/LibraryCard.module.css, Token --touch); „25 verfügbar“ → „x von 25 an“; Kartentexte in Alltagssprache, höchstens zwei Sätze, keine Fachwörter wie „Argon2id, AES-256, TOTP“ (die stehen in der Nutzer-Doku); die grauen Vorschau-Balken sehen nicht wie ein Ladezustand aus (ruhige Skizze oder weg). „In Arbeit“ bleibt wie entschieden.
Abnahme: Seed-Bild Bibliothek 1440 und 412 im PR-Text; check:i18n; check, test, e2e grün.
Skills: design:ux-copy, review loop, file-pr, babysit-pr. Full stop.
```
