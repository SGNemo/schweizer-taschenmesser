# QA-Runde 7 · T2-OHNE – neuer Nutzer am PC, „Bilder: Aufgeräumt“

## 1. Wer ich bin und was ich getan habe
- Neuer Nutzer am PC, 1440 × 900, hell (Etappe 4 auch dunkel), Seed-Build (`preview:e2e-seed`, Port 4174), Testdaten über „Mit Testdaten ansehen“.
- Einstellung **„Bilder: Aufgeräumt“** zuerst gesetzt: Einstellungen → Darstellung → Bilder „Ändern“ → Aufgeräumt (4 Griffe vom Start).
- Etappe 1 Übersicht (ruhig, Cockpit, ausführlich) · 2 Wetter, Gewohnheiten, Uhr, ToDos, Personen, Musik · 3 Ausgabe erfassen, ToDo auf morgen, Regen am Wochenende · 4 Übersicht dunkel/„Nacht“.
- Nicht prüfbar: Regen (kein Wetterort ladbar, Ortssuche liefert in dieser Umgebung nichts) und Musik mit Verbindung. „Regen“ in Etappe 4 deshalb nur als leere Wetterkarte gesehen. Bilder lokal in `web/.screens/qa7/t2-ohne/` (16 angesehen).

## 2. Die fünf wichtigsten Dinge
1. Die Frage „regnet es am Wochenende?“ ließ sich nicht beantworten: „Ort wählen“ wirft aus dem Wetter-Modul in die Einstellungen, die Suche schweigt, wenn nichts kommt.
2. Die Geld-Karte zeigt „Noch frei 0,00 €“ vor und nach einer erfassten Ausgabe – ich sehe nicht, was meine 12,90 € bewirkt haben.
3. Oben auf der Übersicht steht ein großer Einrichtungs-/Willkommenskasten und schiebt „Jetzt wichtig“ unter die erste Bildschirmhöhe.
4. Ohne Bilder sehen die Karten fast gleich aus (weiß, gleiche Kopfzeile, kleine Farbplatte); die Wochenlast-Balken sind alle gleich lang und tragen keine Information.
5. ToDos: Ganz oben stehen acht alte „Wartet noch“-Einträge, „Heute“ liegt weiter unten; „Auf heute“ wiederholt sich an jeder Zeile.

## 3. Funde (schwerste zuerst)
Art: A Aufgabe bricht ab/dauert unnötig · H Übersicht/Orientierung · K Kosmetik · F Funktion fehlt/zu viel.

| Nr. | Ort | Was ich sah | Warum es stört | Art | Vorschlag | Bild |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Wetter, „Ort wählen“ (Seite und Karte) | Knopf springt nach Einstellungen → Verbindungen#weather; Ortssuche ohne Treffer zeigt keinerlei Meldung | Ich verlasse das Modul, komme ohne Ort nie zum Wetter und weiß nicht, ob die Suche kaputt ist | A | Ortssuche direkt im Wetter-Modul; bei leerer Antwort „Kein Ort gefunden / keine Verbindung“ | 37-weather-dialog.png |
| 2 | Übersicht, Karte Geld | „Noch frei 0,00 €“ bleibt nach „12,90 € erfasst“ bei 0,00 €; nur ein Hinweis „Noch frei heute: 0,00 €“ | Ich sehe nicht, dass die Ausgabe zählt oder ob ich im Minus bin | A | Bei 0 oder Überzug die Differenz zeigen („12,90 € über“) | 31-geld-nachher.png |
| 3 | Übersicht, Kopf | Nach Testdaten bleibt ein großer Willkommens- bzw. Einrichtungskasten (bis 400 px) vor „Jetzt wichtig“ | Das Wichtigste liegt unter dem ersten Bildschirm; der Kasten ist mit Daten überholt | H | Einrichtung als schmale Zeile; mit Daten ausblenden | 10-home-normal.png, 40-home-nacht.png |
| 4 | Übersicht, Karte Wochenlast | Alle vier Balken (voll, voll, voll, frei) gleich lang; „Fr · frei“ mit „40 Min mehr als planbar“ | Balken sagen nichts, Text widerspricht sich | H | Balken nach Auslastung füllen; „frei“ nur mit freier Zeit | 13-home-normal-s2.png |
| 5 | ToDos, Alle | Zuerst „Wartet noch“ (8 alte Einträge), „Heute“ erst weiter unten; „Auf heute“ an jeder Zeile | Das Heutige ist nicht auf einen Blick da; Wiederholung ist Lärm | H | „Heute“ zuerst, „Wartet noch“ eingeklappt; „Auf heute“ nur im ⋯ | 20-page-todos.png |
| 6 | Übersicht, Karte Geld, Tab „Woche“ | Unter der Zahl bleibt „Heute ist nichts mehr frei“ | Satz gehört zu „Heute“, nicht zu „Woche“ | H | Satz je Tab | – |
| 7 | ToDos, neue Aufgabe | Neue Aufgabe erscheint am Ende von „Ohne Datum“ (8 Zeilen lang), ohne Hervorhebung | Ich muss suchen, was ich gerade angelegt habe | A | Kurz hervorheben oder zur Zeile scrollen | 35-todo-menu.png |
| 8 | Übersicht, Kopf „Jetzt wichtig“ | Zeile „Kann warten · 9 · Gehalt ist da. Etwas für Neues Fahrrad zurücklegen?, 8 ToDos warten …“ | Zwei Dinge in einem Satz, abgeschnitten mit „…“ | H | Einträge als Liste statt Fließtext | 10-home-normal.png |
| 9 | Übersicht, Kartenreihen | Hohe leere Flächen: Kontostand (rechts neben ToDos), Wetter (Noch kein Ort), Notizen | Gleiche Zeilenhöhe zieht leere Karten auf 300–600 px | K | Karten nach Inhalt, leere Karten klein | 13-home-normal-s1.png, 13-home-normal-s2.png |
| 10 | Übersicht, Karten allgemein | Ohne Bild: gleiche weiße Karten, gleiche Kopfzeile, nur eine kleine Farbplatte | Auf einen Blick nicht zu unterscheiden; 26 Karten lang | H | Modulfarbe als feine Kopfleiste oder Titelfarbe | 13-home-normal-s3.png |
| 11 | Geld-Karte, nach Erfassen | Kategorien „Lebensmittel · Rechnungen · Freizeit“ stehen ohne Rahmen im grauen Streifen | Sieht wie Text aus, nicht wie wählbar | K | Als Chips mit Rand | 31-geld-nachher.png |
| 12 | Uhr | Sechs gleiche Zeilen; Tag/Nacht nur am kleinen Symbol; „Deine Zeit · UTC“ | Tageszeit bei den Orten fällt nicht ins Auge | H | Nacht-Zeilen gedämpft; eigene Zeit mit Ortsnamen | 20-page-clock.png |
| 13 | Gewohnheiten | Rechtes Feld zeigt immer die erste Gewohnheit; Zeilenknöpfe „+1“, „Zurücknehmen“, „Erledigt“ gleich gestaltet | Erledigt oder offen sieht man nur am Ring | K | Erledigt-Zeile ruhiger/farbig + Haken in der Zeile | 20-page-habits.png |
| 14 | Personen | 18+ Zeilen, fast jede mit „1 Geschenk offen“; Geburtstage in 75–237 Tagen gleichrangig | Das Nahe geht in der langen Liste unter | H | „Diese Woche“ abheben, später einklappen | 20-page-people.png |
| 15 | Musik | Ohne Verbindung nur ein Satz und „Zu den Verbindungen“ | Seite ist leer, keine Vorschau, was kommt | F | Beispielansicht oder kurze Aufzählung | – |
| 16 | Einstellungen → Verbindungen#weather | Wetter-Abschnitt ohne Kartenrahmen, Überschrift und Texte in uneinheitlichen Größen, Eingabefeld und „Suchen“ versetzt | Sieht unfertig aus; ich komme hierher aus dem Wetter | K | Wie übrige Einstellungs-Abschnitte stylen | 37-weather-dialog.png |
| 17 | Alle Seiten | „Dev-Preview“-Hinweis (Toast) bleibt stehen und überdeckt die untersten Zeilen | Verdeckt Inhalt in jedem Bild | K | Nur in Dev-Builds, selbstschließend | 20-page-todos.png |
| 18 | Übersicht, Cockpit | Hinweis „Esc oder F10 führt zurück“ steht als Toast und verschwindet; Kopf „Cockpit“ fehlt | Ich weiß danach nicht mehr, wie ich zurückkomme | H | Dauerhaft kleiner „Zurück“-Knopf | 12-home-Cockpit.png |

## 4. Klickwege
- **Bilder auf „Aufgeräumt“:** Einstellungen (1) → Darstellung (2) → „Ändern“ bei Bilder (3) → Aufgeräumt (4). Kein Umweg.
- **Ausgabe erfassen:** Übersicht, Betrag + Text tippen (1), „Erfassen“ (2) = 2 Griffe, Rückgängig im Toast. Umweg: Ergebnis nicht an der Zahl sichtbar (Fund 2). Wo „noch frei“ steht, liegt die Karte erst nach dem Scrollen (ca. 3 Bildschirmhöhen).
- **ToDo auf morgen:** Seitenleiste ToDos (1) → „Aufgabe eintragen“ (2) → Text „… morgen 15 min“ (3) → Bestätigen (4) = 4 Griffe, Datum wird verstanden. Ohne Stichwort: ⋯ (5) → „Morgen“ (6) = 6.
- **Regen am Wochenende:** nicht erreicht; Wetter → „Ort wählen“ (1) → Einstellungen, Feld (2), Suchen (3), kein Ergebnis. Kein Weg zurück ins Wetter ohne Seitenleiste.

## 5. Reicht es / ist es zu viel
- **Übersicht:** reicht und ist zu lang – 26 Karten, Wichtiges oben nur ohne den Einrichtungskasten.
- **Geld-Karte:** reicht im Umfang, zeigt aber den Effekt einer Ausgabe nicht.
- **Wetter:** reicht nicht, solange der Ort nicht im Modul gewählt wird.
- **Gewohnheiten:** reicht, ruhig und klar.
- **Uhr:** reicht; sechs Orte wirken gleichförmig.
- **ToDos:** reicht und ist beim ersten Blick zu viel (Reihenfolge, Wiederholung).
- **Personen:** reicht; Liste zu lang für „wer hat bald Geburtstag“.
- **Musik:** ohne Verbindung nichts zu beurteilen.

## 5a. Je Karte und Seite (Stand auf einen Blick · von anderen zu unterscheiden · leer/gleichförmig · fehlende Angabe)
- **Jetzt wichtig:** ja · ja (rote Rahmen) · nein · Satz „Kann warten“ unklar.
- **ToDos-Karte:** ja · nein (viele Zeilen) · lang · Heute-Zahl fehlt im Titel.
- **Kontostand:** ja (Zahl) · ja · leer rechts · Veränderung zum Vormonat fehlt.
- **Wochenlast:** nein (Balken gleich) · mittel · gleichförmig · Ist/Soll pro Tag nur im Text.
- **Heute geschafft:** ja (Ringe) · ja · nein · Titel „1 von 4“ ist klar.
- **Geld:** ja bis auf Fund 2 · ja · nein (gefüllt, zu hoch) · Überzug fehlt.
- **Wetter heute:** nein · ja · leer · ohne Bild gar nichts (kein Ort, keine Temperatur/Regen als Text).
- **Merkliste / Notizen:** mittel · ähnlich · ruhig · Art (Film/Lesen) nur als Randtext.
- **Seite Wetter:** nein (nur „Wähle deinen Ort“) · – · leer · Ort, Regen, Wochenende.
- **Gewohnheiten:** ja · ja · nein · –.
- **Uhr:** ja (große Zeit) · mittel · gleichförmig · Tag/Nacht als Text statt Symbol.
- **ToDos:** mittel · ja · nein · Heute-Block zuerst.
- **Personen:** ja · mittel · gleichförmig · Wer zuerst dran ist.
- **Musik:** nein · – · leer · was läuft (nur nach Verbindung).
- **Wo ein Bild helfen würde:** Wetterkarte (Himmel/Regen schnell), Musik (Cover), Wochenlast (Tagesform). **Ohne besser:** ToDos, Geld, Gewohnheiten, Personen – dort tragen Zahlen und Text, ein Bild würde die Karte nur verlängern.

## 6. Was gut ist und bleiben soll
1. Aufgabe mit „morgen 15 min“ im Satz anlegen – versteht Datum und Dauer selbst.
2. „Noch frei … So entsteht die Zahl“ und die Rückgängig-Meldung nach dem Erfassen.
3. Gewohnheiten-Ringe mit Wochentage-Auswertung ohne Bild.
4. Uhr: große Zeiten mit „Tag · morgen · +9 h“.
5. Calm wording: „Kann warten · nichts davon muss heute sein“, „3 Dinge reichen für heute.“
