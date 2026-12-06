# QA-Runde 7 · T1-BILDER

## 1. Wer ich bin und was ich getan habe
- Neuer Nutzer am PC, 1440 × 900, Seed-Preview (`build:e2e-seed`, erfundene Daten), Skalierung 1, 24 Bilder angesehen.
- Einstellung „Bilder: Verspielt“ (Einstellungen → Darstellung); sie war schon der Standard und wurde nicht geändert.
- Etappen 1–4: Übersicht (Ruhig, Ausführlich, Cockpit) · Wetter, Gewohnheiten, Uhr, ToDos, Personen, Musik · drei Alltagsaufgaben · Nacht und Regen.
- Grenze: Open-Meteo ist aus der Sandbox nicht erreichbar. Ich habe die Wetter-Antworten im Browser simuliert (nur Netzwerk, kein Eingriff ins Produkt). Die Tag/Regen-Varianten sind damit nur bedingt belastbar: der Wetter-Cache hielt den ersten Abruf fest, ein echtes „klar“ gab es nicht.
- Uhr: echte Nacht (23:xx); „Tag“ über die Browser-Uhr gestellt.

## 2. Die fünf wichtigsten Dinge
1. „Ort wählen“ im Wetter schickt in die Einstellungen (Verbindungen) und braucht dort ca. 6 Griffe; die Seite selbst hat kein Suchfeld.
2. Das Wochenende steht erst nach 1–2 Bildschirmen im Block „7 Tage“ und ist nicht hervorgehoben.
3. Die Geld-Karte widerspricht sich: „bis 31. Dez.: 2.379,37 €“, darunter „Heute ist nichts mehr frei“.
4. Bilder neben Text (ToDos, Gewohnheiten, Personen, Packlisten) machen Karten und Seiten höher und schieben Detailfelder um ca. 250 px nach unten.
5. Gut: Uhr-Streifen und Wetter-Kopf erklären Tageszeit und Wetter sofort; Ruhig ist wirklich ruhig.

## 3. Funde
| Nr. | Ort | Was ich sah | Warum es stört | Art | Vorschlag | Bild |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Wetter, Leerzustand | „Ort wählen“ öffnet Einstellungen → Verbindungen, dort Einwilligung, Suche, Treffer anklicken | Umweg aus dem Modul, ca. 6 Griffe, Rückweg unklar | A | Suchfeld und Einwilligung direkt auf der Wetter-Seite | 60-ortwahl, 61-ortsuche |
| 2 | Wetter, 7 Tage | Liste unter dem 24-h-Diagramm (Scroll ca. 685 px), Sa/So nur ganz unten, nicht markiert | „Regnet es am Wochenende?“ dauert zu lang | A | Wochenend-Zeile oder 7 Tage direkt unter „Nächste Stunden“ | 63-7tage |
| 3 | Übersicht, Geld „Noch frei“ | Bei „bis 31. Dez.“ 2.379,37 €, Text darunter „Heute ist nichts mehr frei“ | Zahl und Satz passen nicht zum gewählten Reiter | H | Text je Reiter ändern | 40-ausgabe |
| 4 | Übersicht, ToDos-Karte | „Alles für heute erledigt. Schönen Abend!“ neben „Routinen · 3 offen“, „2 ToDos heute fällig“ oben, ToDos-Seite „1 heute“ | Drei Zahlen, drei Aussagen zu „heute“ | H | Eine Quelle für „heute“, Abschlusstext nur bei 0 offen | 20-aus-1, 30-todos |
| 5 | ToDos, neue Aufgabe | Neue Aufgabe landet unten unter „Ohne Datum“ in ca. 55 Zeilen, keine Markierung | Ich sehe nicht, ob es geklappt hat; Suchen nötig | A | Neue Zeile kurz hervorheben und ins Bild scrollen | 51-nach-anlegen |
| 6 | Übersicht, Ausführlich | 26 Karten, 5.700 px hoch; Musik („Spotify nicht verbunden“), Tresor „Gesperrt“, Wetter „Noch kein Ort“ | Neuer Nutzer sieht viele leere Karten | F (zu viel) | Leere Karten erst nach Einrichtung zeigen | 20-aus-1…6 |
| 7 | Übersicht, Kartenhöhen | Kontostand, Notizen, Merkliste, Feeds halb leer neben hohen Bildkarten (ToDos ca. 590 px) | Leere weiße Flächen, unruhig | H | Bildhöhe begrenzen, Karten oben ausrichten ohne Strecken | 20-aus-1, 20-aus-3 |
| 8 | ToDos, Gewohnheiten, Personen (Seite) | Motiv (352 × 250) über dem Detailfeld; Detailfeld öffnet von selbst und wird unten abgeschnitten | Das Nützliche rutscht nach unten, Deko steht vorn | H | Motiv unter das Detailfeld oder weglassen | 30-todos, 30-habits, 30-people |
| 9 | Cockpit | Bleibt nach Neuladen aktiv, Rückweg („Esc/F10“) nur in kurzem Toast, Seitenleiste weg | Orientierung: ich weiß nicht, wie ich zurückkomme | H | Dauerhafter „Beenden“-Knopf im Cockpit | 10-uebersicht-Cockpit |
| 10 | Übersicht, Kopf | „Cockpit“ steht neben dem Schalter Ruhig/Ausführlich, ist aber ein dritter Modus | Gleiche Optik, andere Wirkung | H | Cockpit als eigener Knopf absetzen | 12-normal-start |
| 11 | Übersicht, Ausführlich, Kopfbild | Aktiver Reiter nur fett, ohne Pille; über dem Bild kaum zu erkennen | Ich sehe nicht, welcher Modus gilt | K | Aktive Pille auch über dem Bild | 14-Ausführlich |
| 12 | Wetter, Musik (Seitenkopf) | Band 320 bzw. 130 px, darunter ein loses Symbol links; Leerseite, Knopf erst bei y ≈ 620 | Verschenkter Platz, Symbol ohne Funktion | K | Symbol in die Leiste, Band im Leerzustand niedriger | 30-weather, 30-music |
| 13 | Wetter ohne Ort | Blauer Tageshimmel um 23:36, Übersicht zeigt zur selben Zeit Nacht | Bilder widersprechen sich | K | Gleiche Tageszeit-Logik | 30-weather, 14-Ausführlich |
| 14 | Übersicht, Gewohnheiten | „+1 Wasser trinken“ steht unter „Medikament nehmen“, weit vom Wasser-Ring | Zuordnung unklar | H | Knopf an den Ring | 20-aus-2 |
| 15 | Übersicht, Wochenlast | Vier gleich volle lila Balken; „Fr · frei“ mit „40 Min mehr als planbar“ | Balken sagen nichts, Wort „frei“ und „mehr als planbar“ widersprechen sich | H | Balken nach Auslastung füllen, Text vereinheitlichen | 20-aus-1, 20-aus-2 |
| 16 | Übersicht, Hinweiskarte | „Kann warten · 9 · Gehalt ist da. Etwas für Neues Fahrrad zurücklegen?, 8 ToDos warten …“ | Zwei Themen in einem abgeschnittenen Satz | H | Getrennte Zeilen | 12-normal-start |
| 17 | Geld, nach „Erfassen“ | Kategorien „Lebensmittel · Rechnungen · Freizeit“ sehen aus wie Text, keine Vorwahl | Nicht erkennbar anklickbar | K | Als Chips mit Rand, eine vorgewählt | 40-ausgabe |
| 18 | Dev-Preview | Dauer-Toast und Banner verdecken die unteren 100 px jeder Seite | Verdeckt Inhalt (nur Dev) | K | Nach erstem Schließen merken | alle |
| 19 | Wetter/Übersicht bei Regen | Hero zeigt Sonne hinter dem Regen, obwohl 23:30 (möglich Folge der Simulation) | Unklar, ob Tag/Nacht bei Regen stimmt | K | Mit echter Wetter-Verbindung prüfen | 70-nacht-regen-top |

## 4. Klickwege
- Ausgabe erfassen (Übersicht): Feld, tippen, „Erfassen“ = 3 Griffe plus Scrollen zur Geld-Karte (Kartenreihe 8 von 26). Rückgängig sichtbar.
- Was ist noch frei: 0 Griffe (steht in der Karte); „bis 31. Dez.“ 1 Griffe, Herleitung 2 Griffe.
- Aufgabe anlegen und auf morgen: Eintragen, Titel, Enter, scrollen, ⋯, „Morgen“ = 4 Griffe + Scrollen (Umweg). Mit „morgen“ im Titel (Hinweis im Dialog) 2 Griffe.
- Wochenende-Regen: Ort einmalig ca. 6 Griffe über Einstellungen (Umweg); danach Wetter öffnen + 1–2 Bildschirme scrollen.

## 5. Reicht es / ist es zu viel
- Übersicht: reicht, Ausführlich ist zu viel für den Einstieg (26 Karten).
- Geld „Noch frei“: reicht, die Texte widersprechen sich.
- ToDos: reicht, die Eingabe mit „morgen“ ist stark; Liste zu lang für „neu angelegt“.
- Wetter: reicht inhaltlich (Stunden, Tage, Mond); Einrichtung und Wochenende zu umständlich.
- Gewohnheiten: reicht, schlicht.
- Uhr: reicht, ist am besten gelöst.
- Personen: reicht; Bild ohne Nutzen.
- Musik: ohne Spotify nur Leerseite; zu wenig für eine Karte.

## 6. Was gut ist und bleiben soll
- Ruhig als Standard für Ruhe; „Jetzt wichtig“ ganz oben.
- Uhr-Streifen je Ort (Sonne/Mond, „Tag · morgen · +9 h“).
- Wetter-Kopf mit Wetter, Regen und Pillen mit Text.
- Eingabe mit Sprache („morgen 15 min“), Rückgängig-Toast.
- Einwilligungsdialog zum Wetter-Ort in klaren Worten.

## Zusatz: Bilder einzeln
Spalten: erkenne ich es · schneller · Text/Unruhe · Platz → Urteil.
| Bild | Erkennbar | Schneller | Text / Unruhe | Platz | Urteil |
| --- | --- | --- | --- | --- | --- |
| Übersicht-Kopf (Berge, Tag/Nacht/Regen) | ja, Tageszeit und Regen | wenig | Titel und Schalter liegen darüber, lesbar | 240 px (ca. 27 % Höhe) | ändern (niedriger, Schalter-Zustand sichtbar) |
| ToDos-Karte (See, Mond) | See, nicht Aufgaben | nein | Karte wirkt unruhiger | 185 px Breite, 590 px Höhe | ändern (schmaler) |
| Gewohnheiten (Garten, Karte und Seite) | Garten, ohne Bezug | nein | schiebt Detailfeld | 352 × 250 | weg (Seite), ändern (Karte) |
| Wetter-Kopf mit Ort | ja, Regen/grau | ja | Pillen mit Text, gut lesbar | 320 px | bleibt |
| Wetter-Kopf ohne Ort | Tagesbild bei Nacht | nein | – | 320 px für leere Seite | ändern |
| Wetter-Karte Übersicht | ja | ja | gut | ca. 120 px | bleibt |
| Uhr-Streifen | ja | ja (Tag/Nacht je Ort) | Text auf Bild lesbar | rechts 450 px | bleibt |
| Personen (Lampions) | nein | nein | neutral | 352 × 250 | weg |
| Packlisten (Zelt) | ja, passt | nein | etwas Unruhe | 112 px | ändern (nur bei leerem Platz) |
| Musik (Muster, Sterne) | Muster, Sterne halb sichtbar | nein | – | 130 px | ändern |
