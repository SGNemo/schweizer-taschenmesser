# Finanzen

_Android · [index](../../MANUAL-TESTS.md)_


### Geld-Gruppe: Finanzen (Paket 1)

- **GD-G6 Hell/dunkel/Ruhig:** Finanzen-Seite (Kopf, Karten, Ausblick) in Hell, Dunkel und „Ruhig“, Handy 412 px: lesbar, nichts läuft über. ☐

### Bank-Datei: Wege hinein (Finanzen und Sparen, Paket 4b – echtes Handy, echter PC)

Erfundene Daten (eine CSV mit zwei Zeilen reicht). Nichts darf vor „Übernehmen“ gebucht sein.

- **FW-A1 Teilen = 2 Griffe:** Android-APK, Banking- oder Datei-App → CSV „Teilen“ → Nemo. Nemo öffnet „Buchungen“ mit der Zeile, Kennzeichen „geteilt“; „Übernehmen“ → gebucht (Griff 1: Teilen → Nemo, Griff 2: Übernehmen; bei der ersten Datei dieses Formats zusätzlich „Auf welches Konto?“). Ebenso „Öffnen mit → Nemo“ aus „Dateien“. ☐
- **FW-A2 Abgelehnt ohne Lesen:** eine PDF als „Teilen“ (wenn die App sie anbietet) bzw. eine CSV über 5 MB → nur der Satz („Diese Datei kenne ich nicht …“ / „… größer als 5 MB …“), keine Kopie bleibt (`adb shell run-as io.github.sgnemo.taschenmesser ls files/intake` leer). ☐
- **FW-A3 Kopie gelöscht:** nach „Übernehmen“ bzw. „Nicht übernehmen“ ist `files/intake/` leer; App mit wartender Zeile wischen und neu öffnen → keine Zeile, Ordner leer. ☐
- **FW-A3b Finanzen aus:** Modul Finanzen ausschalten, CSV teilen → Nemo öffnet sich ohne Zeile (die Datei bleibt beim Plugin, der nächste Start löscht die Kopie); Finanzen wieder an → beim nächsten Vordergrund erscheint die Zeile, solange die App nicht neu gestartet wurde. ☐
- **FW-A4 Text-Teilen unverändert:** einen Link aus dem Browser teilen → `/share` wie bisher (Merkliste). ☐
- **FW-A5 Manifest:** `aapt dump xmltree` bzw. der Merged-Manifest-Schritt im Release-Testlauf: an `MainActivity` nur `SEND` (text/plain + sechs Bank-Typen) und `VIEW content` (sechs Typen), keine neue Berechtigung. ☐
- **FW-P1 PWA (Chrome Android / Desktop, installiert):** CSV teilen → Nemo → Zeile mit „geteilt“; ein Link teilen → landet weiter in der Merkliste. Eine Datei, die der Service Worker verloren hat (App vor dem Abruf beendet), zeigt keine Zeile: noch einmal teilen. Teilen geht nur, solange der Service Worker die App steuert (nach dem Löschen der Website-Daten einmal online öffnen). ☐
- **FW-D1 Ordner wählen:** Windows-Portable, Einstellungen → Finanzen → „Ordner für Bank-Exporte“ → „Ordner wählen“: Home, Downloads, Desktop, Dokumente, `C:\`, der Nemo-Datenordner und ein Ordner mit über 200 Einträgen → „Bitte einen eigenen Ordner nur für Bank-Exporte wählen.“, nichts gespeichert. Eine Verknüpfung (Junction, `mklink /J`) auf den Home-Ordner → ebenso abgelehnt. ☐
- **FW-D2 Ordner beobachten:** eigener Ordner `C:\Users\…\Bank` mit einer alten CSV → gewählt, die alte wird nicht eingelesen; eine neue CSV hineinkopieren → binnen einer Minute (oder beim Zurückholen des Fensters) die Zeile; nichts gebucht bis „Übernehmen“; die Datei liegt danach unverändert im Ordner. Dieselbe Datei mit neuem Inhalt überschreiben → neue Zeile. Ein Name mit Umlauten (`Umsätze_März.csv`) geht. ☐
- **FW-D3 Ordner weg / aus:** Ordner löschen → die Zeile sagt „Den Ordner gibt es nicht mehr.“, keine Fehlermeldungen; „Ordner nicht mehr beobachten“ → sofort aus, neue Dateien erscheinen nicht mehr. ☐

### Zahlungen aus Benachrichtigungen (Finanzen und Sparen, Paket 5 – echtes Handy)

Erst prüfbar, wenn mindestens eine App einen Parser hat (Beispieltexte von Sven, CONCEPT-INTAKE §4.5). Erfundene Zahlungen genügen nicht: eine echte kleine Kartenzahlung bzw. PayPal-Zahlung. Nichts darf ohne „Buchen“ gebucht sein.

- **PN-1 Aus und unsichtbar:** Web/PWA und Windows: keine Zeile „Zahlungen aus Benachrichtigungen“. Android-APK frisch: Zeile steht auf „Aus“; eine Zahlung erzeugt keinen Vorschlag. ☐
- **PN-2 Einschalten:** Schalter → Blatt Schritt 1 (was Android gewährt, was Nemo behält) → Schritt 2 nur installierte Apps der Liste → „Zugriff erlauben“ öffnet Androids Seite. Sideload-APK: Android blockiert zuerst; die drei Schritte „Eingeschränkte Einstellungen zulassen“ führen zum Ziel. Zurück ohne Erlaubnis: nichts ändert sich, kein Hinweis. Mit Erlaubnis: „Eingeschaltet. …“ wird vorgelesen (TalkBack) und hat den Fokus. ☐
- **PN-3 Vorschlag:** Zahlung mit einer angehakten App → zurück in Nemo: Gruppe „Vorschläge“ auf „Buchungen“ und „1 Vorschlag aus Zahlungen“ auf der Karte; gebucht ist nichts. „Buchen“ → Buchung mit Tag, Händler, geratener Kategorie, Toast mit „Ändern“ · „Rückgängig“; „Verwerfen“ → weg, Rückgängig holt ihn zurück. Eine Nachricht einer nicht angehakten App (Chat, Mail) → nichts. ☐
- **PN-4 Nur lesen:** die Zahlungs-Benachrichtigung bleibt in der Leiste stehen (nicht weggewischt, nicht geschlummert); `adb logcat | grep -i <Händler>` leer. ☐
- **PN-5 Ausschalten:** Schalter aus → „Ausgeschaltet. …“, wartende Vorschläge weg, „Android-Einstellungen öffnen“ solange Android den Zugriff noch gewährt; nächste Zahlung → kein Vorschlag. Eine App abwählen → nur ihre Vorschläge weg. ☐
- **PN-6 Neustart und Import:** Zahlung bei geschlossener App, Handy neu starten, Nemo öffnen → der Vorschlag ist da (Warteschlange überlebt). Danach den Kontoauszug mit dieser Zahlung einlesen → der Vorschlag verschwindet bzw. die mit „Buchen“ angelegte Buchung wird zusammengeführt (Fall 5). Release-Testlauf: der Merged-Manifest-Schritt zeigt den Dienst mit `BIND_NOTIFICATION_LISTENER_SERVICE` und genau die `<queries>`-Pakete. ☐
