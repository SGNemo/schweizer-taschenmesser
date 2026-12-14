# QA-Runde 7 · T5-ORIENT (ordnungsliebender Büromensch am PC)

## 1. Wer ich bin und was ich getan habe
- Rolle: Büromensch, den Uneinheitliches stört. Einstellung: Bilder „Dezent“ (Subtle) gesetzt, Oberfläche Englisch, Seed-Vorschau (`build:e2e-seed`, Uhr 1. Dez. 2026).
- Breite: 1440 × 900 (alle 25 Module), 1920 × 1080 (Kopfmaße aller Module, 4 Bilder). 11 Bilder angesehen, Kopfmaße je Modul gemessen (Position von Kante, Überschrift, Hauptknopf, ⋯, Zahnrad).
- Etappen: (1) Modulköpfe, (2) zwölf Suchaufgaben, (3) Suche und „Neu“ von zehn Seiten, (4) Einstellungen, (5) Leerzustände in frischer Installation (6 Module aktiv, geprüft: To-dos, Finanzen, Rechnungen, Abos, Kalender, Wetter).
- Erster Eindruck: ruhig und aufgeräumt; Kopf, Reiter und Zahnrad sitzen fast überall auf dem Pixel gleich. Dann fallen die Ausnahmen doppelt auf.

## 2. Die fünf wichtigsten Dinge
1. Die Suche (Strg+K) wählt „Neuer Eintrag: …“ vorab statt eines Treffers und öffnet bei Treffern nur die Modulliste, nie den Eintrag.
2. Gleich heißende Treffer („Musterstadt Utilities“ ×5) sind ohne Datum/Betrag nicht zu unterscheiden; Typnamen stehen deutsch in der englischen Oberfläche.
3. Die Kopfzeile ist in 19 von 25 Modulen identisch; Wetter, Musik, Notizen, Geräte-Status, Passwörter, Planer, Chat weichen ab (Banner, kein Hauptknopf, kein ⋯/Zahnrad).
4. Routinen, Chat und Feeds haben eine schmalere Spalte; bei 1920 bleiben rechts gut 600 px leer und das Zahnrad sitzt 626 px weiter links als sonst.
5. Budgets zeigt „€1.445 übrig“ und zugleich eine Monatsprognose von €32.623 bei €1.515 Limit – widersprüchlich.

## 3. Funde (schwerste zuerst)
Art: A Aufgabe bricht ab/dauert unnötig · H Übersicht/Orientierung · K Kosmetik · F Funktion fehlt/zu viel. Bilder liegen lokal in `web/.screens/qa7/t5/`.

| Nr | Ort | Was ich sah | Warum es stört | Art | Vorschlag | Bild |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Suche, überall | Bei jeder Eingabe steht „New entry: “…”“ ganz oben und ist vorgewählt, Treffer folgen darunter | Enter legt einen Eintrag an oder fragt die KI, statt den Treffer zu öffnen | A | Treffer zuerst, „Neu“/„Fragen“ als letzte Zeilen | t1-search.png |
| 2 | Suche → Rechnung, Notiz | Treffer „Musterstadt Utilities · Rechnung“ öffnet nur `/invoices`; „Ideas for the balcony“ nur `/notes` | Ich muss den Eintrag in der Liste noch einmal suchen (zwei gleich benannte Rechnungen) | A | Treffer öffnet den Eintrag oder markiert ihn in der Liste | t1-invoice.png |
| 3 | Suche | Fünf Zeilen „Musterstadt Utilities“, davon drei „Finances · Buchung“, ohne Datum, Betrag, Absender; Dubletten „… (2)“, „… (3)“ | Nicht unterscheidbar, Auswahl ist Raten | H | Zweite Zeile mit Datum und Betrag je Treffer | t1-search.png |
| 4 | Suche, Willkommen, „Neu“ | Typen deutsch in englischer Oberfläche („Buchung“, „Rechnung“, „Termin“, „Abo“, „Aufgabe“, „Merkzettel“, „Unterlage“); Willkommenskasten und „Mit Testdaten ansehen“ deutsch; Platzhalter „(German for now)“ | Uneinheitlich, wirkt unfertig | K | Typnamen aus dem Katalog der Oberfläche | 00-start.png, new-notes.png |
| 5 | Suche | „Benachrichtigung“, „Geburtstag“, „Samstag“, „Balkon“ finden nichts, nur die zwei Aktionszeilen; „Saturday“ liefert Planer-Einstellungen vor Inhalten | Keine Meldung „nichts gefunden“; Einstellungen schlagen Inhalte | F | Leertreffer erklären; Inhalte vor Einstellungen | – |
| 6 | Wetter | „Wetter am Samstag“ nicht erreichbar: Seite verlangt Ort, „Choose a place“ springt in Einstellungen › Verbindungen (4 Griffe, kein Ergebnis) | Aufgabe bricht ab; Ortseingabe gehört auf die Wetterseite | A | Ort direkt auf der Wetterseite eingeben | m-1920-weather.png |
| 7 | Budgets | Kopf „€1,445.24 Left · 1 over“, daneben „Forecast €32,623.78 … €31,108.78 over the limit“, Wohnen „€27,415 over“ am 1. Dez. | Zahlen widersprechen sich, Angst ohne Grund | H | Prognose erst ab einigen Tagen im Monat zeigen | t5-budgets.png |
| 8 | Routinen, Chat, Feeds | Schmalere Spalte als alle anderen; Zahnrad bei 1440 auf x=1146 statt 1370, bei 1920 auf 1217 statt 1843 | Wechsel zwischen Modulen lässt Kopf springen; rechts Leerraum | H | Alle Module auf dieselbe Breitenregel | m-1920-routines.png |
| 9 | Wetter | Großes Bergbanner trotz „Pictures: Subtle (keine Szenen)“; Überschrift y=88 statt 100, nur Zahnrad | Einstellung wirkt nicht, Kopf anders | H | Banner bei „Dezent“ weglassen, Kopf wie sonst | m-1920-weather.png |
| 10 | Planer, Passwörter, Musik, Wetter, Geräte-Status | Kein Hauptknopf; Geräte-Status auch ohne Zahnrad und ⋯; Passwörter ohne ⋯; Chat und Karten ohne ⋯ | Rechts oben ist nicht überall dieselbe Stelle für „Neu“ | H | Jedes Modul: Hauptknopf (oder bewusst keiner) + ⋯ + Zahnrad an gleicher Stelle | sheetA/B |
| 11 | Notizen | Zweite Werkzeugleiste im Inhalt: Liste/Karten, Suche, ⋯, „Clear scratchpad“, Verlauf, Schreibmodus, Vollbild (acht Elemente); Kopf ohne ⋯ | Zwei Ebenen „Mehr“, viel auf einmal | F | Seltenes (Verlauf, Vollbild, Schreibmodus) in ein ⋯ | m-1440-notes.png |
| 12 | Kopf, rechts | Rechts steht je Modul etwas anderes in anderer Größe: „Nothing more today“, „4 min more than fits“, „€0.00“, „3 due“, „No backup yet“, Personenname; Finanzen zusätzlich Today/Week/until 31 Dec | Kein Muster, was die große Zahl bedeutet | H | Eine Kennzahl-Zeile mit festem Platz und fester Größe | sheetC.png |
| 13 | „Neu“ (Kopf) | Dialog beginnt auf jeder Seite mit „To-do“ (auch in Finanzen, Notizen, Vorräten); „Or with the full form“ ohne sichtbaren Knopf; „More (8)“ versteckt Rest | Kontext geht verloren: in Finanzen erwarte ich Buchung | A | Typ nach aktuellem Modul vorwählen; Vollformular als Knopf | new-notes.png |
| 14 | Einstellungen | „Pictures“ steht hinter einem aufklappbaren „Change“ (4 Griffe: Settings, Appearance, Change, Subtle); Barrierefreiheit wiederholt Teile von Darstellung | Zwei Orte für dasselbe; Begriff „Bilder“ taucht nicht auf | H | Bilder-Auswahl offen zeigen; Doppelungen verlinken | set-pictures2.png |
| 15 | Einstellungen | Punkt neben „Appearance“ und „Settings“ ohne Erklärung | Unklar, was er sagt | K | Beschriften oder weglassen | set-pictures2.png |
| 16 | Einstellungen, Adressen | `/settings/benachrichtigungen`, `/einrichtung`, `/ueber` in englischer Oberfläche | Uneinheitlich | K | Sprachneutrale Adressen | – |
| 17 | Ausgeschaltetes Modul | Adresse (z. B. `/notes`) leitet wortlos zur Modulbibliothek | Ich weiß nicht, warum ich dort lande | H | Hinweis „Notizen ist aus – einschalten?“ | e-pantry.png |
| 18 | Leerzustände | Kopfknopf und Mittelknopf doppeln dieselbe Aktion in anderen Worten („Add task“/„Add a task“, „Add transaction“/„Add your first transaction“); Rechnungen: „Nothing open“ und „No open invoices“ doppelt; Finanzen leer zeigt „€0.00 Left to spend“ und Today/Week | Wiederholung, kein Satz, wozu das Modul dient | H | Ein Knopf, ein Satz mit Nutzen („Rechnungen, Fristen, Mahnungen“) | sheetF.png |
| 19 | Seitenleiste | Favoriten als drei Symbole ohne Namen; Gruppen klappen einzeln, jedes Modul braucht 2 Griffe | Ohne Maus-Hover unklar, welches Symbol was ist | K | Tooltips/Namen oder Namen bei breiter Leiste | 00-start.png |
| 20 | Alle Seiten | Hinweis „Dev preview …“ liegt unten mittig über Inhalt (auch über Listen) | Verdeckt Zeilen | K | Hinweis in die Kopfzeile (Badge „Dev“ existiert schon) | sheetC.png |

## 4. Klickwege (Griff = Klick oder Tastenkombi; Tippen zählt 1)
| Aufgabe | Beste Route | Griffe | Umweg |
| --- | --- | --- | --- |
| Rechnung von „Musterstadt“ | Geld › Rechnungen › Suchfeld tippen | 3 | Strg+K: 3 Griffe, landet nur in der Liste |
| Einstellung Benachrichtigungen | Settings › Notifications | 2 | Suche 3 |
| Nächster Geburtstag | Übersicht-Hinweis; Planen › Personen (Reiter Geburtstage steht vorn) | 1 / 2 | Suche „birthday“ liefert Einstellung zuerst |
| Wetter am Samstag | Planen › Wetter › „Choose a place“ › Einstellungen | 4, nicht erreicht | Ort fehlt, Netz nötig |
| Offenes Budget | Übersicht-Hinweis „Budget Leisure exceeded“; Geld › Budgets | 1 / 2 | – |
| Notiz zu „balcony“ | Strg+K, tippen, Treffer | 3 + Suche in Liste | Wissen › Notizen › Suche › tippen = 4 |
| Nächster Termin | Kalender-Symbol (Favorit), rechts „Agenda“ | 1 | – |
| Abo-Summe pro Monat | Geld › Abos (Kopf „€100.82/month“) | 2 | – |
| Bald ablaufende Vorräte | Übersicht-Hinweis; Haushalt › Vorräte (Kopf nennt es) | 1 / 2 | Reiter „Expiring soon“ +1 |
| Ablaufendes Dokument | Tresor › Dokumente (Kopf „3 expired · 6 …“) | 2 | Reiter „Deadlines“ +1 |
| To-dos heute | To-do-Symbol › Reiter „Today“ | 2 | Übersicht „2 to-dos due today“ = 1 |
| Backup | Settings › Sync & backup | 2 | Suche 3 |
Bilder auf „Dezent“: Settings › Appearance › Change › Subtle = 4.

## 5. Reicht es / ist es zu viel (je Modul, ein Satz)
- Kalender: reicht; Monat mit Mini-Chips dicht (bekannt). To-dos: reicht, Reiter klar. Finanzen: viel auf einer Seite (Heute/Woche, Formular, Liste), aber nützlich.
- Rechnungen/Abos/Dokumente: Kopf nennt die Kennzahl, reicht. Budgets: Zahlen gut, Prognose irreführend.
- Planer: reicht, aber kein Hauptknopf; Eingabe unten versteckt. Personen: Geburtstage vorn, reicht.
- Wetter, Musik: ohne Einrichtung nur eine Leerseite mit Banner. Notizen: zu viele Knöpfe auf einmal. Chat: Hinweis „No AI set up“ größer als der Chat selbst.
- Passwörter: Formular schlicht, passt zur Sicherheit. Geräte-Status: Liste klar, aber ohne Zahnrad.

## 6. Tabelle Modul × Einheitlichkeit
✓ gleich · ✗ weicht ab · – nicht geprüft (in frischer Installation aus).

| Modul | Kante/Breite | Kopf | Hauptaktion | Leerzustand hilft |
| --- | --- | --- | --- | --- |
| Kalender | ✓ | ✓ | ✓ | ✓ („Free today“) |
| Planer | ✓ | ✓ | ✗ keine | – |
| To-dos | ✓ | ✓ | ✓ | ✓ |
| Gewohnheiten, Zeit, Uhr, Karten, Personen | ✓ | ✓ (Karten ohne ⋯) | ✓ | – |
| Wetter | ✓ | ✗ Banner, y=88 | ✗ keine | ✗ braucht Netz/Einstellungen |
| Finanzen | ✓ | ✓ (+Zeitchips) | ✓ | ✓ (doppelt) |
| Rechnungen | ✓ | ✓ | ✓ | ✓ (Satz doppelt) |
| Abos | ✓ | ✓ | ✓ | ✓ |
| Budgets, Listen, Vorräte, Fitness, Gemerktes, Dokumente | ✓ | ✓ | ✓ | – |
| Routinen | ✗ schmal | ✓ | ✓ | – |
| Notizen | ✓ | ✗ ohne ⋯, Werkzeugleiste | ✓ | – |
| Chat | ✗ schmal | ✗ ohne ⋯ | ✗ nur Umriss | – |
| Feeds | ✗ schmal | ✓ | ✓ | – |
| Musik | ✓ | ✗ Banner | ✗ keine | ✗ „Go to Connections“ |
| Passwörter | ✓ | ✗ nur Zahnrad | ✗ keine | – |
| Geräte-Status | ✓ | ✗ kein Zahnrad | ✗ keine | – |

## 7. Was gut ist und bleiben soll
1. Gleicher Kopf in 19 Modulen: Icon-Platte, Überschrift, Reiter immer auf derselben Höhe.
2. Kennzahl im Kopf („3 expired · 6 with a deadline ahead“, „€100.82/month“) beantwortet viele Fragen ohne Klick.
3. Einstellungen: Seitenliste mit Statuszeilen (Off / Not set up), Suchfeld und Seiten-Gliederung rechts.
4. Strg+K funktioniert auf jeder Seite; Übersichts-Hinweise führen mit einem Klick zur Sache.
5. Leerzustände sind ruhig und gleich aufgebaut (Symbol, ein Satz, ein Knopf).
