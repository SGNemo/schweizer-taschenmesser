# QA-Runde 7 – T3-PLAN-NEU: Planer, voller Kopf, wenig Geduld

## 1. Wer ich bin und was ich getan habe
- Rolle: jemand mit vollem Kopf und wenig Geduld, der den Planer zum ersten Mal öffnet. Kein Vorwissen, keine Testdaten (leere App, Uhr 1.12.2026).
- Einstellung: PC 1440 × 900, deutsch, Bilder „Dezent“, Seed-Preview (`preview:e2e-seed`, Port 4174), Skript je Etappe (Playwright), 22 Bilder angesehen, alle in `web/.screens/qa7/t3-plan-neu/`.
- Etappen 1–6 der Reihe nach; Zwischenstand je Etappe im Scribble-Repo (`rounds/2026-12-qa7/T3-PLAN-NEU.md`).
- Daten erfunden (Wäsche, Steuer, Strom-Rechnung, Zahnarzt …). Nur Oberfläche bedient, nichts am Code geändert.

## 2. Die fünf wichtigsten Dinge
1. Der Planer ist beim ersten Mal unsichtbar: nicht in der Seitenleiste, `/planner` landet in der Bibliothek; nur der Knopf „Tage einteilen“ auf der Willkommenskarte führt hinein.
2. Alles Abgeladene landet auf heute (Fund 2): nach dem siebten Eintrag steht „3 h 36 mehr als planbar“ in Groß und ein Warnbalken da, obwohl Mi–Sa leer sind.
3. „Nur diese zwei bleiben, der Rest geht weg“ ist kein Zug (Fund 3): „Rest verteilen“ räumt nur den Überlauf weg, und „Übernehmen“ liegt halb unter dem festen Eingabefeld.
4. Schritte gibt es im Planer nicht (Fund 5): „Kleiner machen“ hilft, behält aber „2 h“ und „Frist Do“; eine Checkliste gibt es nur über „Ganz öffnen“ in den ToDos.
5. Die Grundstimmung ist gut: ruhige Rückmeldungen, überall „Rückgängig“, „Geschafft · 2 Dinge“ klappt zu, der Fünf-Minuten-Anfang ist beruhigend.

## 3. Funde (schwerste zuerst)
| Nr. | Ort | Was ich sah | Warum es stört | Art | Vorschlag | Bild |
|---|---|---|---|---|---|---|
| 1 | Planer, Zugang | Planer aus, Seitenleiste zeigt Kalender/ToDos/Wetter; `/planner` führt zur Bibliothek. Weg: Übersicht → „Tage einteilen“ (Willkommenskarte) → Dialog mit 3 Schritten. | Wer „Planer“ sucht, findet ihn nicht. | A | Planer mit „Tage einteilen“ für alle sichtbar; ein Eintrag „Planer“ in der Seitenleiste und im „Neu“-Menü. | 01-start-sidebar, 04-planer-leer |
| 2 | Planer, Tag | Zwölf Zeilen eingetragen: jede „Liegt auf Di“, ab Zeile 7 „Jetzt ist mehr geplant als planbar“, Kopfzeile „3 h 36 mehr als planbar“, Warnbalken. Mi–Sa frei. | Die App erzeugt den Druck selbst; Abladen soll beruhigen. | A | Beim Abladen auf den nächsten freien Tag legen („Liegt auf Mi“), heute höchstens drei. | 11-nach-zwoelf, 12-woche-nach-abladen |
| 3 | Planer, Tag kippt | Zwei Schlösser + „Rest verteilen“ → Vorschau → „Übernehmen“. Es zog nur 3 von 6 Dingen weg, das dritte (Fahrrad) blieb, weil Platz war. | „Nur zwei bleiben“ geht nicht in einem Zug; wer es will, muss pro Ding „Später“. | A | In der Warnzeile „Nur das Feste behalten“ anbieten. | 27-kippt-vorher, 28-nach-rest-verteilen |
| 4 | Planer, unten | Das feste Eingabefeld liegt über den Listenzeilen; Toast und „Übernehmen“ der Vorschau liegen darunter. | Wichtiger Knopf verdeckt, Scrollen nötig. | H | Eingabefeld nicht über Inhalt legen; Vorschau oben im Tag. | 11-nach-zwoelf, 28-nach-rest-verteilen |
| 5 | Planer, Schritte | Aufgeklappt zeigt ein Ding nur „Ganz öffnen“ (→ ToDos). „Kleiner machen …“ teilt, behält aber „2 h“ und „Frist Do“ am kleinen Schritt. | Schritte sind kein Planer-Begriff; Dauer/Frist stimmen nicht mehr. | F | Checkliste im aufgeklappten Ding; beim Teilen Dauer des Schritts neu setzen (5 Min). | 23-kleiner-machen, 25-anfangen |
| 6 | Plan einfügen | Mit „- [x]“ (Chat-Häkchen) wird nichts übernommen, nur das Ungehakte; kein Hinweis. | Vorschau wirkt falsch, ich dachte, ich hätte etwas kaputt gemacht. | A | „[x]“ wie „[ ]“ behandeln oder Hinweis „Abgehakt = schon erledigt“. | 15-plan-eingefuegt |
| 7 | Plan einfügen | Vorschau ist lang: unter den Tagen die Liste „Nicht im eingefügten Plan“ (9 Zeilen) und das Kästchen „Diese auch für die nächsten Wochen“. „Übernehmen“ sieht grau aus wie gesperrt. | Unklar, was das Kästchen tut; Knopf wirkt nicht klickbar. | H | Liste zuklappen, Kästchen erklären, „Übernehmen“ gefüllt. | 16-plan-vorschau-unten, 17-plan-uebernommen |
| 8 | Planer, Kopf | „3 h 36 mehr als planbar“ groß rechts oben, Warnbalken bleibt, bis aufgeräumt ist. | Zahl wächst nur und verschwindet nicht; passt nicht zu den Fokus-Regeln. | H | Ruhige Kopfzeile („Heute ziemlich voll“), Balken nur einmal zeigen. | 12-woche-nach-abladen |
| 9 | Routinen/Gewohnheiten | Beide aus; Gewohnheiten unter „Planen“, Routinen unter „Haushalt“ (zugeklappt). „Heute dran“ und „Heute geschafft“ liegen auf der Übersicht erst nach „Mehr anzeigen · 8 Karten“, hinter 10 Karten. | Ich sehe „was heute dran ist“ nicht auf einen Blick; die Einrichtung (14 Schritte) steht oben. | H | Übersicht „Ruhig“: eine Karte „Heute“ aus Planer + Routinen + Gewohnheiten. | 39-uebersicht-heute, 41-heute-dran-karte |
| 10 | Planer, Rechnung | „Strom-Rechnung 84,50 € bis 10.12.“ wurde angelegt, taucht aber nur als „Noch ohne Tag · 1“ auf, nicht bei „Nächste Fristen“. | Die Frist ist weg, obwohl sie wichtig war. | A | Rechnungen mit Frist unter „Nächste Fristen“. | 12-woche-nach-abladen |
| 11 | Routinen einschalten | Einschalten öffnet „Importieren“ mit „Typische Routinen / JSON einfügen / Überspringen“; erst Vorschau, dann „3 Einträge importieren“, dann Bestätigung. | Fünf Griffe für drei Routinen; „JSON“ schreckt ab. | F | Typische Routinen als Standard, JSON unter „Erweitert“. | 31-routinen-import, 33-routinen-vorschau |
| 12 | Gewohnheiten | Neue Gewohnheit zeigt sofort „Letzte 30 Tage – 0 von 29 geplanten Tagen“ und „Pro Wochentag 0 %“ je Tag. | Nullen am ersten Tag wirken wie Schuld. | H | Statistik erst nach einer Woche zeigen. | 38-gewohnheiten-heute |
| 13 | Planer, Tag | Landschaftsbild neben der Liste; Liste scrollt, Platz ungenutzt. | Schmuck statt Information. | K | Termine/Fristen dorthin. | 11-nach-zwoelf |
| 14 | Planer, Wochenleiste | „Mo 30“ ohne Zahl, „3 h 12 frei von 3 h 12 – warum?“ | Das „warum?“ macht neugierig, zeigt aber die Zahl nur doppelt. | K | „frei“ ohne Wiederholung. | 07-planer-erstansicht |
| 15 | Texte | „Eintragen oder sagen“ (kein Mikrofon), „Fest an diesem Tag“ (Schloss) und „fest“, „Kleiner machen“, „Tage einteilen“ dreimal (Karte, Leerzustand, Menü). | Ich verstehe die Wörter erst nach dem Klicken. | K | „Eintragen“, „Auf heute festhalten“, „Aufteilen“. | 07-planer-erstansicht, 23-kleiner-machen |
| 16 | Toast | Rückmeldungen und Dev-Hinweis liegen über dem Eingabefeld. | Verdeckt, was ich gerade tippe. | K | Toast oben oder über der Leiste. | 11-nach-zwoelf |

## 4. Klickwege
| Aufgabe | Griffe | Umweg |
|---|---|---|
| Planer erreichen (Start leer) | 2 („Tage einteilen“ → Dialog zu) | Dialog mit 3 Schritten vor dem Planer; kein Seitenleisteneintrag |
| Zwölf Dinge abladen | 24 (12 × Text + Enter) | Kein Mehrzeilenfeld im Planer selbst; dafür gibt es den Dialog „Tage einteilen“ |
| Plan als Text einfügen | 4 (⋯ → „Plan einfügen …“ → Text → scrollen → „Übernehmen“) | Mit „[x]“ zweiter Versuch (Fund 6) |
| Drei Dinge erledigen (2 einfach, 1 mit Schritt) | 2 + 6 (⋯ → „Kleiner machen …“ → Text → Knopf → „Anfangen“ → „Fertig“) | Echte Checkliste nur über „Ganz öffnen“ → ToDos |
| Nur zwei Dinge behalten | 4 (zwei Schlösser, „Rest verteilen“, „Übernehmen“) | Das dritte Ding bleibt; +2 Griffe pro Ding („Später“) |
| Was ist heute dran? | Routinen 4 (Seitenleiste „Haushalt“ aufklappen, „Routinen“, ggf. Import 5), Gewohnheiten 1 | Übersicht erst nach „Mehr anzeigen“ |

Je Etappe (nicht verstanden · wo ratlos · Druck/Ruhe):
1. Wort „sagen“ · wo ist der Planer · Ruhe: „Eine Sache reicht.“
2. Wort „Liegt auf Di“ · warum nicht Mi · Druck: Balken nach Zeile 7. Ruhe: „Rückgängig“ bei jedem Eintrag.
3. Wort „Nicht im eingefügten Plan“ · warum bleibt alles leer bei „[x]“ · Ruhe: Vorschau vor dem Speichern.
4. Wort „Kleiner machen“, „Fest“ · wo sind die Schritte · Ruhe: Timer 05:00, „Geschafft“ zugeklappt.
5. Wort „fest“ · warum bleibt eins · Ruhe: „später, weil der Tag voll ist“ je Ding, Warnbalken verschwindet.
6. Wort „Routinen“ vs „Gewohnheiten“ · wo ist Routinen · Ruhe: „Heute ist nichts dran.“

## 5. Reicht es / ist es zu viel
- Planer: Das Eintragen reicht, die Wochenleiste und „Wochenlast“ sind schön; zu viel Druck bei Überlauf, zu wenig bei Verteilung und Schritten.
- Plan einfügen: Funktion stark, Vorschau etwas zu lang.
- Routinen: Reicht für den Haushalt, der Import beim Einschalten ist zu schwer.
- Gewohnheiten: Reicht, Statistik am ersten Tag ist zu viel.
- Übersicht: Zu viel Einrichtung oben, „Heute dran“ zu tief.

## 6. Was gut ist und bleiben soll
- Jede Eingabe wird in einer Zeile bestätigt, immer mit „Rückgängig“.
- Der Fünf-Minuten-Anfang mit großem Timer und „Fertig / Pause / +5 Min“.
- Vorschau mit Grund vor dem Verschieben („später, weil der Tag voll ist“).
- „Geschafft · n Dinge“ zugeklappt statt Zähler.
- Beispiel-Chips unter dem Feld („Steuer 2 Std bis Do“) lehren die Sprache ohne Handbuch.
