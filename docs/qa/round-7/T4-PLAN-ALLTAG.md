# QA-Runde 7 – T4-PLAN-ALLTAG

Planer im Alltag, Seed-Vorschau (`build:e2e-seed`, Port 4174), Uhr = Dienstag 1. Dez. 2026. Bilder liegen lokal in `web/.screens/qa7/t4/` (nicht im Repo).

## 1. Wer ich bin und was ich getan habe
- Rolle: Planer-Vielnutzer, will schnell sein, viel Tastatur. Einstellung „Dezent“, Breite 1440 × 900, Skalierung 1, Seed-Daten „Testdaten ansehen“.
- Etappe 1 „Einmal durchgehen“ (3 Schritte); 2 Woche (Sperren, Verschieben, Woche vorschlagen, Rest verteilen, Überbuchung); 3 vier Wochen und Mi 23. Dez. belegen.
- Etappe 4 Rechnung bezahlen, Liste, ToDos; 5 ToDos/Rechnungen/Notizen/Kalender → Plan und Marke „Im Plan“; 6 nur Tastatur.
- Nicht prüfbar: Mail (kein Modul in der Web-Vorschau); „Neues sichten“ gibt es nicht als eigene Ansicht, ich habe den Durchgang dafür genommen. Eine 10-Tage-Pause ließ sich nicht herstellen (Uhr nicht verstellt); die Seed-Daten mit Fristen vom 23.–29. Nov. dienten als Ersatz.
- Zwischenstände stehen im Scribble-Repo (`rounds/2026-12-qa7/T4-PLAN-ALLTAG.md`).

## 2. Die fünf wichtigsten Dinge
1. Der Planer widerspricht sich selbst: Kopf „4 Min mehr als planbar · heute ist frei“, Hinweis „43 Min mehr als planbar“, Text „Heute ist frei“ – für denselben Tag (F1, F2).
2. „Woche vorschlagen“ schlägt nichts vor („Bleibt ohne Tag 12“), bietet aber „Übernehmen“ an (F3).
3. „Einmal durchgehen“ verteilt im letzten Schritt auf Tage mit „0 Min frei“ und macht Mi/Do überbucht (F4).
4. Die Marke „Im Plan“ sieht klickbar aus, bewirkt nichts; der Weg zurück in den Plan fehlt (F5).
5. Mit der Tastatur geht j/k durch Zeilen, aber Verschieben endet bei „Schließen“ + Tab-Kette; Tag/Woche wechseln und Erledigt haben kein Kürzel (F11, F12).

## 3. Funde
Art: A Aufgabe bricht ab/dauert unnötig · H Übersicht/Orientierung · K Kosmetik · F Funktion fehlt/zu viel.

| Nr | Ort | Was ich sah | Warum es stört | Art | Vorschlag | Bild |
|---|---|---|---|---|---|---|
| F1 | Planer, Kopf + Heute | „4 Min mehr als planbar · morgen, Mi. 2. · heute ist frei“, darunter „43 Min mehr als planbar“ | Zwei Zahlen, Kopf meint morgen, ohne es zu sagen; „heute ist frei“ bei vollem Tag | H | Kopf nennt den heutigen Tag oder sagt „morgen“ vorn; eine Zahl pro Tag | 02, 08 |
| F2 | Planer, Heute/Woche/Tag | „Heute ist frei.“ und „Für diesen Tag ist nichts geplant“ mit drei Terminen darüber | Text meint „keine Dinge“, liest sich wie „nichts los“ | H | „Keine ToDos geplant“ statt „frei“ | 08, 19 |
| F3 | Planer, Woche vorschlagen | Vorschlag „Bleibt ohne Tag 12“, Hauptknopf „Übernehmen“, danach „Vorschlag übernommen“ | Leerer Vorschlag mit Hauptaktion; kein Grund, kein nächster Schritt (3 Wochen weiter sind Tage frei) | A | Leeren Vorschlag nennen („Diese Woche ist voll“) und spätere Wochen anbieten | 15 |
| F4 | Planer, Einmal durchgehen, Schritt 3 | „Auf die nächsten Tage verteilen“ mit Mi/Do/Fr/So „0 Min frei“, fünf Dinge auf Do | Übernehmen erzeugt neue Überbuchung (Mi +4, Do +13 Min) | A | Nur auf Tage mit Platz verteilen, sonst „Ohne Tag lassen“ vorwählen | 06, 08 |
| F5 | Rechnungen, ToDos: Marke „Im Plan · Do · fest“ | Marke ist ein Knopf, Klick ohne Wirkung | Der „Zurück“-Weg in den Plan fehlt; Orientierung bricht ab | F | Marke öffnet den Planer auf dem Tag | 28 |
| F6 | Übersicht (Cockpit) ↔ Planer | Cockpit „Heute: Fenster putzen, Zahnbürsten kaufen“; Planer heute ohne beides, ToDos: „Im Plan · Mo 14.12.“ | Plan und Modul sagen Verschiedenes zu „heute“ | H | Cockpit aus dem Plan speisen oder Quelle benennen | – |
| F7 | ToDos, Kopf | „5 heute“, Abschnitt „Heute 2“, Cockpit „2 heute fällig“ | Drei Zahlen für „heute“ | H | Eine Definition, Zahl mit Beschriftung | 25, 26 |
| F8 | ToDos, Auswählen-Modus | Je Zeile Kästchen und runder Kreis, dazu „Auf heute“ | Unklar, welches erledigt; mein Klick auf ein Kästchen hakte ab statt zu markieren | H | Ein Steuerelement je Zeile; Auswahlleiste mit „In den Plan“ | 25, 26 |
| F9 | Planer, Zeilenmenü | 12 Einträge (Verschieben, Erledigt, Später, Dauer, Kleiner machen, Thema, Nicht planen, Als Frist, Als Pause, Warum hier?, Öffnen) | Alltagsaktionen und Seltenes in einer Liste | H | Erledigt/Verschieben/Später oben, Rest unter „Mehr“ einklappen | 10 |
| F10 | Planer, Verteilen | Vier Wege: Einmal durchgehen, Tage einteilen, Woche vorschlagen, Rest verteilen | Gleiches Ziel, vier Namen und Orte | F | Auf zwei bündeln („Durchgehen“, „Woche vorschlagen“) | 08, 09 |
| F11 | Planer, Tastatur | M öffnet Verschieben, Fokus auf „Schließen“, Tag erst nach Tab-Kette; ←/→ klappen Zeilen auf; Space klappt auf statt abzuhaken | Schnell geht nur Maus; Zeile abhaken = Space laut Kürzelblatt, hier nicht | A | Fokus auf heutigen Tag, Pfeiltasten im Tagesraster, Space = Erledigt | 31 |
| F12 | Kürzelblatt (?) | Kein Planer-Eintrag; kein Kürzel für Tag/Woche vor/zurück, Erledigt, Hierher legen | Tastaturnutzer raten | F | Planer-Abschnitt im Blatt, `[`/`]` für Woche | 12 |
| F13 | Planer, Mehrfachauswahl | In der Woche nicht zu finden (nur ToDos/Rechnungen „Auswählen“) | Fünf Dinge von „Noch ohne Tag“ legen = fünfmal ⋯ | F | „Auswählen“ in „Noch ohne Tag“, Sammelaktion „Auf Tag …“ | 13 |
| F14 | Planer, Durchgang Schritt 2 | „Was ist heute dran?“ zeigt nur schon Gelegtes, Knopf „Auf heute legen“; „3 stehen unter ‚Frist vorbei‘“ in allen Schritten | Schritt ohne Kandidaten; Satz passt nicht zu Schritt | H | Schritt überspringen, wenn nichts zu legen ist; Satz nur in Schritt 1 | 03, 06 |
| F15 | Planer, Durchgang Schritt 1 | „Von vorher“ nennt 2 Zahlungen, das Feld „Frist vorbei“ hat 3 Dinge (mit Kündigungen) | Zwei Listen für Liegengebliebenes | H | Beide Quellen gleich | 03, 08 |
| F16 | Planer, 4 Wochen | Kopf „Mo 30. – So 27. Dez.“ ohne Monat; Kacheln nur „n Dinge“; Tagesblatt unter dem Raster | Orientierung, Scrollen nach jedem Klick | K | „30. Nov. – 27. Dez.“, Auslastung als Balken, Tagesblatt rechts | 18 |
| F17 | ToDos ↔ Planer | „Im Plan · Mo“ neben „Im Plan · Mo 14.12.“ | Welcher Montag? | K | Immer mit Datum | 25 |
| F18 | Plan ↔ Rechnungen | Planer „Zahnarztpraxis bezahlen · Frist war Sa“, Modul „Teilweise bezahlt, 82,50 € offen von 132,50 €“ | Plan zeigt weder Betrag noch Teilzahlung | H | Betrag/„Rest“ in der Plan-Zeile | 21 |
| F19 | Mail | `/mail` „Seite nicht gefunden“, nicht in der Bibliothek | „Mail beantworten“ aus dem Plan nicht prüfbar | F | In der Web-Vorschau fehlendes Modul als solches nennen | – |
| F20 | Listen → Plan | Keine Aktion „In den Plan“ gesehen; Einkauf/Wochenaufgaben liegen außerhalb | Listen und Plan getrennt | F | Offene Liste als eine Plan-Zeile anbieten | 32 |
| F21 | Rechnungen → Plan | Zeilenmenü ohne „In den Plan“ (kommt über Frist von selbst) | Wunsch S05 teils erfüllt, nicht erklärt | F | In „Warum hier?“ die Quelle nennen | – |
| F22 | Dev-Hinweis | Toast „Dev-Preview …“ liegt auf dem Eintragsfeld | Verdeckt die Hauptaktion | K | Hinweis oben | 02 |

## 4. Klickwege
| Aufgabe | Griffe | Umweg |
|---|---|---|
| Durchgang (3 Schritte) | Menü ⋯ → Einmal durchgehen (2), Schritt 1 abhaken+weiter (2), Schritt 2 (1), Schritt 3 Übernehmen (1) = 6 | Schritt 2 ohne Wirkung |
| Ding auf Tag legen (Verschieben) | ⋯, Verschieben, Tag = 3; per Taste M + Tab-Kette + Enter | Tab-Kette bis zu 28 Tage |
| Tag in 3 Wochen belegen | 4 Wochen (1), Tag (1), Eintrag „… am 23.12.“ + Enter (2) = 4 | Tagesblatt unter dem Raster |
| Rechnung bezahlen | ⋯, Bezahlt …, Bezahlt = 3 | – |
| Sperren | Schloss = 1, mit Rückgängig | – |
| ToDo → Plan | ⋯ → In den Plan … (3), „Auf heute“ = 1 | zwei Menüpunkte für Ähnliches |
| Mehrere ohne Tag legen | n × 3 | keine Mehrfachauswahl |
| Mail beantworten | nicht prüfbar | – |

## 5. Reicht es / ist es zu viel
- Planer: reicht für den Alltag, aber vier Verteil-Wege und ein 12-Punkte-Menü sind zu viel, Erledigt/Mehrfachauswahl/Tastatur zu knapp.
- ToDos: reicht; Kopfzahlen, Doppel-Steuerelement und „Auf heute“/„In den Plan …“/„Im Planer zeigen“ sind zu viel.
- Rechnungen: reicht (Teilzahlung, Rückgängig); Plan-Zeile zeigt zu wenig.
- Notizen: „In den Plan“ im Seitenmenü reicht, gut auffindbar.
- Kalender: Termin öffnet gleich den Editor; „Als ToDo merken“ ist da, kein Planbezug nötig.
- Listen: keine Plan-Anbindung, für Alltag zu wenig.

## 6. Zusatzfragen
- **Doppelt/zu viel:** vier Verteil-Wege; „Auf heute“ / „In den Plan …“ / „Im Planer zeigen“; zwei Steuerelemente je ToDo-Zeile im Auswählen-Modus; drei Zahlen für „heute“.
- **Fehlt im Alltag:** Mehrfachauswahl im Planer, Tastatur für Tag/Woche/Erledigt, Plan-Zeile mit Betrag, Rückweg über die Marke „Im Plan“, Listen im Plan, Vorschlag für spätere Wochen.
- **Wandert ohne mein Zutun:** „Woche vorschlagen“ und „Einmal durchgehen“ erzeugten ohne Warnung Überbuchung (F4); das Zahlungsdatum „Heute“ ist vorbelegt (gewollt, gut); sonst nichts Ungefragtes gesehen.
- **Plan ≠ Modul:** F6 (Cockpit), F7, F17, F18.

## 7. Was gut ist und bleiben soll
1. Rückgängig-Toast bei Sperren, Bezahlt, Vorschlag, Verschieben.
2. Freitext „… am 23.12.“ legt direkt auf den Tag („Liegt auf Mi“).
3. „Warum hier?“ und Kürzel (M) im Zeilenmenü.
4. Zahlung mit Teilzahlung in einem Dialog, Plan-Zeile verschwindet.
5. Tagesbalken der Woche (gestreift = überbucht, ruhig, mit Text).
