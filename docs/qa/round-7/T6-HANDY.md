# QA-Runde 7 – T6-HANDY

## 1. Wer ich bin und was ich getan habe
- Rolle: Nutzer, der Nemo nur am Handy bedient, einhändig, zwischendurch. Eingaben per Touch, Daumenreichweite im Blick.
- Einstellung „Verspielt" (Bilder mit Motiv), hell, Seed-Daten (`build:e2e-seed`, Uhr = 1. Dez. 2026), 412 × 915, Skalierung 1.
- Etappen 1–5 der Reihe nach, je Etappe ein Skript; 22 Bilder angesehen (`web/.screens/qa7/t6/`, nicht im Repo).
- Bewusst nicht geprüft: Ort wählen im Wetter (braucht Netz), echte Bildschirmtastatur (Höhe auf 560 px verkleinert nachgestellt), Daumen-Ermüdung (kein Mensch, nur Messung).
- Das Skill `design:design-critique` habe ich nicht geladen; die Funde H/K sind meine eigene Einschätzung.

## 2. Die fünf wichtigsten Dinge
1. Die Seitenköpfe fressen das Handy: Kopfzeile, Modul-Reiter, Unterreiter, Filter – auf ToDos beginnt die erste Aufgabe erst bei y ≈ 560 von 915.
2. „Planen" in der Tab-Leiste öffnet den Kalender, der Planer (der wichtigste Ort) ist ein halb versteckter Reiter in einer seitlich scrollenden Leiste.
3. Termine im Planer lassen sich am Handy nicht verschieben (⋯ bietet nur „Thema …"), ToDos schon.
4. Der Mittelknopf der Tab-Leiste heißt und tut je Seite etwas anderes (Neu, Termin, Ding, Seite, Buchung, Aufgabe).
5. Ein Mail-Modul gibt es nicht – weder Seite noch Eintrag unter Mehr.

## 3. Funde
| Nr. | Ort | Was ich sah | Warum es stört | Art | Vorschlag | Bild |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | ToDos, Kopf | Vor der ersten Aufgabe: Seitenkopf, Modul-Reiter, Alle/Heute/…, „Als Nächstes" + Anfangen/Später, Bild, Alle/Noch nicht im Plan/…, „Wartet noch"; erste Aufgabe bei y ≈ 560 | Auf dem ersten Bild sehe ich 2 Aufgaben; die Liste ist nicht der Hauptinhalt | H | Bild auf dem Handy weglassen, Filter in eine Zeile, „Als Nächstes" nur wenn nichts offen ist | e4-todos.png |
| 2 | Tab-Leiste → Planen | „Planen" öffnet den Kalender (Monat), Planer ist Reiter 2 in einer 831 px breiten Leiste | Planer ist laut Sven sehr wichtig, braucht 2 Taps + Suchen im Reiter | A | „Planen" öffnet zuletzt benutzte Ansicht oder den Planer | e2-planer-top.png |
| 3 | Planer, Tag | Termin-⋯ (Friseur) bietet nur „Thema …"; verschieben nur bei ToDos/Routinen | Einen Termin am Handy auf morgen zu legen geht nicht | F | Termin-⋯: „Verschieben …" wie bei Routinen | e2-menu2.png |
| 4 | Planer, Tag | ~100 px leeres Band zwischen Datumszeile und Warnhinweis | Wirkt kaputt, schiebt „Als Nächstes" nach unten | H | Band entfernen oder füllen | e2-planer.png |
| 5 | Planer, Kopf | „4 Min mehr als planbar · morgen" oben, darunter „43 Min mehr als planbar" für heute; Wert springt nach dem Eintragen auf „22 Min" | Zwei Zahlen für zwei Tage in einem Kopf, ohne dass klar ist, welcher Tag zählt; Hinweis ist Druck („mehr als planbar") | H | Im Kopf nur heute, morgen erst im Tag morgen | e2-eintragen-after.png |
| 6 | Planer, Eintragen | Eingabefeld liegt ganz unten, im ersten Bild halb hinter der Tab-Leiste; nach „Eintragen" deckt der Toast das Feld | Hauptaufgabe der Seite erst nach Scrollen greifbar | A | Eingabe oben oder angeheftet über der Tab-Leiste | e2-eintragen-after.png |
| 7 | Planer, Eintragen | „Blumen gießen morgen 18:00" wurde als Termin morgen eingetragen, ich blieb auf heute, nichts Sichtbares außer Toast | Ich sehe nicht, wo es gelandet ist | H | Toast mit „Anzeigen" oder kurz zu Morgen springen | e2-eintragen-after.png |
| 8 | Tab-Leiste, Mitte | Beschriftung: Neu / Termin / Ding / Seite / Buchung / Aufgabe | Gleicher Knopf, andere Namen, anderes Blatt (Schnellblatt, Buchungsformular, leere Notiz) | H | Überall „Neu"; Seitenkontext nur als Vorauswahl | e3-notes.png |
| 9 | Alle Seiten, Reiterleisten | Modul-Reiter 831 px, Kalender-Ansichten 681, ToDos 451, Finanzen 392, Notizen 648; angeschnittene Reiter („Erledig", „Kategorie", „Jahr") | Ich sehe nicht, was rechts noch kommt; angeschnitten ist hier Absicht, wirkt aber wie Fehler | H | Letzten Reiter immer halb zeigen und Fade, oder auf dem Handy in ein Auswahlmenü | e4-todos.png |
| 10 | Übersicht, erstes Bild | Dev-Preview-Hinweis (kommt nach jedem Neuladen) und Testdaten-Banner decken ~25 % ab | Erster Eindruck ist ein dunkler Block über den Karten | K | Hinweis nur einmal je Sitzung, über der Tab-Leiste nicht über Inhalt | e1-home-top.png |
| 11 | Übersicht, Ausführlich | 10 242 px lang = 11 Bildschirme, 30 Karten | Zu viel zum Wischen für „zwischendurch" | F | Auf dem Handy nach Bereichen einklappbar oder Standard weniger Karten | e1-ausf-top.png |
| 12 | Übersicht, Ruhig | ToDos-Karte mischt Geburtstag „Anna Beispiel wird 29 / Ganztägig", „Routinen · 3 offen" und Zähler; „Karte hinzufügen …" als bloßer Text | Unklar, was die Zeile „Anna Beispiel …" tut; Mischung | H | Termine/Geburtstage in eigener Karte oder Zeile mit Symbol | e1-home-clean-full.png |
| 13 | Finanzen, Monat | Größte Zahl „0,00 € Noch frei" plus Feld „Betrag / Erfassen / Geht das?"; Buchung eintragen erst über Mitte | Was „Geht das?" tut, errät man nicht; die Zahl ist heute 0 und sagt nichts | H | „Geht das?" erklären („Passt das ins Budget?") und Buchung nach oben | e4-finanzen.png |
| 14 | Finanzen, Buchung | Betrag-Feld nahm „Tanken 62,40" als Text an | Falsche Eingabe wird erst später sichtbar | A | Zahlenfeld mit Zahlentastatur und Prüfung | e3-ausgabe-kbd.png |
| 15 | Wetter | Reiterleiste liegt über dem Bild, Icon darunter allein, Kopf blau getönt | Wirkt durcheinander gelegt | K | Kopf wie auf den anderen Seiten, Bild darunter | e4-wetter.png |
| 16 | Kalender, Monat | Pro Tag drei Punkte + „+8"; Tageszahlen 32 px | Ich sehe nicht, was am Tag ist; „+14" sagt nichts | H | Zahl einmal als „8 Termine" oder Punkt nur bei Terminen | e2-planer-top.png |
| 17 | Kalender, Kopf | „Heute nichts mehr · Als Nächstes: Mi., 2. Dez. · MHD: Fri…" abgeschnitten | Info nicht lesbar | K | Zwei Zeilen oder weglassen | e2-planer-top.png |
| 18 | Planer, Verschieben-Blatt | Vier Wochen Tag-Chips (32 px hoch) wild umbrochen (5 + 2 je Woche) | Kleine Ziele, unruhig | K | Eine Woche, 44 px, „Heute/Morgen/Wochenende" zuerst | e2-verschieben.png |
| 19 | Planer, Zeilen | Haken 24 px, ⋯ 40 px, Aufklappen-Pfeil nur der Titel | Treffer klappen trotzdem (12–14 px daneben getestet), aber rein optisch klein | K | Haken optisch 28 px | e2-abgehakt.png |
| 20 | ToDos, Zeilen | Aufgabe mit Rand/Grau (fokussiert) hat kein ⋯, andere schon; „Anfangen/Später" 32 px | Zeilen sehen ungleich aus | K | Gleiche Zeilenhöhe, 44-px-Knöpfe | e4-todos.png |
| 21 | Notizen, Liste | Angeheftete Notiz „Schmierzettel" ohne ⋯, die anderen mit | Rechte Kante flattert | K | ⋯ überall oder nirgends | e3-notes.png |
| 22 | Alle Seiten | Suche, Werkzeuge, Erinnerungen und Reiter oben (y 12–160) | Mit dem Daumen nicht erreichbar | F | Suche auch als Tab-Leisten-Aktion oder bei Wischen nach unten | e1-home-top.png |
| 23 | Mehr | Mail gibt es nicht; `/mail` = „Seite nicht gefunden" | Ich konnte den Teil der Aufgabe nicht testen | F | Klar sagen, dass es kein Mail-Modul gibt (oder Eintrag in Bibliothek) | – |
| 24 | ToDos | Wischen links = „Auf morgen verschoben" mit Rückgängig; kein Hinweis, dass man wischen kann | Funktion bleibt unentdeckt | F | Einmaliger Hinweis oder ⋯-Eintrag benennen | e5-swipe-links.png |

## 4. Klickwege
Bildschirmlängen = Seitenhöhe ÷ 915 (so viel müsste ich scrollen).
| Aufgabe | Griffe | Umweg |
| --- | --- | --- |
| E1 Übersicht Ruhig anschauen | 0 Taps, 0,15 Bildschirme | Hinweise wegtippen (2 Taps) |
| E1 Übersicht Ausführlich | 1 Tap, 10 Bildschirme | – |
| E2 Planer öffnen | 2 (Planen → Reiter Planer) | Kalender kommt zuerst |
| E2 Etwas eintragen | 3 (scrollen, Feld, Eintragen) | Toast deckt Feld, bleibe auf heute |
| E2 Routine verschieben | 4 (Routinen auf, ⋯, Verschieben, Tag) | – |
| E2 Termin verschieben | nicht möglich | siehe Fund 3 |
| E2 Abhaken | 2 (Routinen auf, Haken) | Routinen sind eingeklappt |
| E2 Zeile aufklappen | 1 | – |
| E3 Aufgabe festhalten | 2 + Tippen | – |
| E3 Ausgabe festhalten | 2 + Tippen („Tanken 62,40" → Finanzen) | – |
| E3 Notiz von Übersicht | 4 (Neu, Mehr, Notiz, Speichern) | auf Notizen-Seite 1 Tap |
| E4 Wetter | 3 (Planen, Reiter Wetter, Ort wählen) | Reiter verdeckt |
| E4 Finanzen Buchung | 2 + 2,3 Bildschirme zum Verlauf | – |
| E4 ToDos | Liste ab 0,6 Bildschirm, gesamt 3,5 mehr | – |
| E4 Mail | nicht möglich | siehe Fund 23 |
Bildschirmlängen je Etappe: E1 0,15 / 10; E2 ≈ 0,5; E3 0; E4 Finanzen 2,3, ToDos 3,5, Wetter 0; E5 –.
Danebengetippt: kein echtes Danebentippen (Automat); abgeschnitten: Kalender-Kopf, Reiterleisten, Planer-Eingabe unter der Tab-Leiste, Notiz-Titel.

## 5. Reicht es / ist es zu viel
- Übersicht (Ruhig): reicht, ruhig. Ausführlich: zu viel für unterwegs.
- Planer: reicht für Tag, aber Termine verschieben fehlt, Kopf unruhig.
- ToDos: reicht, die Kopfleisten sind zu viel.
- Finanzen: reicht, aber die Hauptzahl und der „Geht das?"-Rechner sind unklar.
- Wetter: leer ohne Ort, Seite selbst nicht beurteilbar.
- Notizen: reicht, schnell (1 Tap in den Editor).
- Mail: nicht vorhanden.

## 6. Was gut ist und bleiben soll
- Schnellblatt „Neu eintragen": eine Zeile, erkennt Ziel selbst, Speichern bleibt bei Tastatur sichtbar.
- Rückgängig-Toast bei Erledigt, Wischen und Verschieben.
- Treffflächen großzügig: Tipps 12–14 px neben dem 24-px-Haken zählen noch.
- Kein waagerechtes Scrollen der Seite, nur der Reiter; Seitenbreite immer 412 px.
- Leere Zustände erklären einen Schritt (Wetter) und „Alles für heute erledigt." klingt freundlich.
