# Browser

_Windows · [index](../../MANUAL-TESTS.md)_


### Browser (Desktop, nur mit echtem Fenster prüfbar)

BR-B1. _Tab sitzt im Nemo-Fenster:_ Modul „Browser“ in der Bibliothek einschalten, `/browser` öffnen, `example.org` eintippen: die Seite erscheint genau im grauen Rahmen, Fenster vergrößern/verkleinern: sie folgt. Menü: siehe BR-R1. ☐
BR-B2. _Isolation:_ auf einer beliebigen Seite die Entwicklerkonsole (F12 ist aus; Rechtsklick → Untersuchen nur im Debug-Build) – `window.__TAURI_INTERNALS__` ist nicht definiert, `fetch('http://ipc.localhost/…')` bleibt ohne Antwort. ☐
BR-B3. _HTTP-Warnung:_ `http://neverssl.com` → Warnseite mit „Zurück“/„Trotzdem öffnen“; Einstellung „Vor unverschlüsselten Seiten warnen“ aus: öffnet direkt. ☐
BR-B4. _Pop-ups, Downloads, Rechte:_ eine Seite mit `window.open` – kein Fenster, Hinweis „Ein Pop-up wurde blockiert“; ein Download-Link – nichts wird gespeichert, Hinweis mit „Im Systembrowser öffnen“; Kamera/Mikrofon/Standort-Abfrage einer Testseite wird ohne Rückfrage abgelehnt (Windows/WebView2; Linux/macOS: nicht gebaut). ☐
BR-B5. _Privat:_ privater Tab, auf einer Seite anmelden/Cookie setzen, Tab schließen, neuen privaten Tab: nicht mehr angemeldet; Verlauf bleibt leer. Normaler Tab: Anmeldung bleibt nach App-Neustart; „Browserdaten löschen“ entfernt sie. ☐
BR-B6. _Blocker (Windows):_ eine Seite mit vielen Anzeigen: Zähler im Menü „Blocker“ steigt, Fremdserver-Liste füllt sich, „Blocken“ legt eine eigene Regel an, nach „Neu laden“ fehlt dieser Server. Pausieren auf der Seite lädt alles wieder. ☐
BR-B7. _Suchen auf der Seite:_ Strg+F zeigt die Suchleiste von WebView2 (nicht von Nemo gebaut). ☐
BR-B8. _Merkliste/Notiz:_ „In Merkliste speichern“ (Modul an) legt den Eintrag an, „Als Notiz speichern“ öffnet eine neue Notiz mit Titel und Adresse. ☐

### Wissen, Medien, Dienste (Branch `feat/knowledge-media-depth`) – nur auf Geräten prüfbar

- **W3 Browser-Lesemodus (Windows):** auf einer echten https-Artikelseite Menü → Lesemodus; private Tabs und http-Seiten bieten ihn nicht an; „Vorschaubilder für offene Tabs“ einschalten und die Tab-Übersicht öffnen. ☐

### Identität v3: Wissen (Paket 2) – nur von Hand prüfbar

- **WK5 Browser-Pille:** Browser (Windows-App): die Pille zeigt nur den Host der offenen Seite; der aktive Tab ist als gefüllter Chip erkennbar, auch in „Ruhig“.

### Hauptthread frei halten (UI-Audit 4.0, Paket 0a-4 Teil 2) – nur auf Windows prüfbar

Dev-Preview-Exe. Bei jedem Punkt gilt zusätzlich: das Fenster lässt sich währenddessen verschieben, in der Titelleiste steht nie „Keine Rückmeldung“, und ein Wechsel zu einem anderen Modul zeigt dessen Inhalt statt „…“. Hintergrund und Einordnung je Command: [perf/MAIN-THREAD-COMMANDS-2026-11.md](../../perf/MAIN-THREAD-COMMANDS-2026-11.md).
- **MT-H7 Browser-Tabs (bleiben auf dem Hauptthread):** in einem Tab vier Seiten nacheinander öffnen, dann dreimal sehr schnell „Zurück“: der Tab steht auf der ersten Seite, „Vor“ dreimal: auf der vierten. Neu laden und Zoom (Strg +/−) reagieren sofort. Hängt das Fenster genau hier, bitte mit Seite und Uhrzeit notieren – das wäre ein Fall für WebView2 selbst. ☐

### Identity 4.0: Wissen (UI-Audit 4.0, Paket 0b-6a) – E-Mail nur in der Windows-App; Notizen auch im Browser, Musik überall mit verbundenem Spotify-Konto

- **W6-1 E-Mail, drei Spalten:** Fenster mindestens 1400 px breit, E-Mail öffnen (echtes Konto oder Testdaten): links die Ordner, in der Mitte die Liste, rechts „Wähle eine Mail aus der Liste.“ Nichts hat einen Rahmen oder Schatten; der offene Ordner ist grau hinterlegt und fett. Oben rechts im Kopf steht die Zahl mit „ungelesen“, darunter „Posteingang“ (bei 0 ungelesenen nichts). ☐
- **W6-2 E-Mail, Zeile und Lesen:** Eine Zeile zeigt Absender und Uhrzeit in einer Zeile, darunter höchstens zwei Zeilen Betreff und Text. Eine Mail anklicken: sie erscheint rechts, die Liste bleibt stehen; mehrere Nachrichten eines Threads sind nur durch eine Linie getrennt. Mit der Maus über einer Zeile erscheint „In den Plan“ (oder „Als ToDo“); dasselbe steht im „⋯“ der Zeile. ☐
- **W6-3 E-Mail, ein Einstieg:** Mit echtem Konto mit Senderecht: „Neue Mail“ ist der einzige gefüllte Knopf der Seite und öffnet das Schreibfenster. Neben dem Suchfeld: „Suchen“ (neutral), ein Pfeil-Kreis (Aktualisieren, lädt die Liste neu). Der Knopf „Mail-Einstellungen“ im Kopf öffnet die Einstellungen der Mails, auch ohne verbundenes Konto. ☐
- **W6-4 E-Mail, schmal:** Fenster auf etwa 1000 px ziehen: nur noch die Liste mit einer Ordner-Auswahl darüber; eine Mail ersetzt die Liste, „Zurück“ führt zur Liste. Unter 900 px steht „Mail-Einstellungen“ in einer eigenen Zeile über der Liste. Nichts läuft seitlich über. ☐
- **W6-4b E-Mail am Touch-Bildschirm:** Auf einem Gerät mit Touch (Laptop mit Touch, Tablet-Modus) im breiten Fenster: „In den Plan“ und „⋯“ stehen am Ende der Zeile neben dem Text und verdecken weder Absender noch Uhrzeit. ☐
- **W6-5 Notizen im Fenster:** „Neue Seite“ steht oben rechts im Kopf (Strg+N geht weiter). Liste und Seite liegen auf einer Fläche, die offene Seite ist in der Liste grau hinterlegt und fett; Karten-Ansicht: neutrale Blätter, das Notizbuch steht als Punkt mit Namen dabei. ☐
- **W6-6 Musik mit Spotify:** Mit verbundenem Konto: die Reiter „Start · Suchen · Lieblingssongs · Zuletzt gespielt · Warteschlange“ stehen unter der Bühne; ein Klick wechselt die Ansicht, in einer geöffneten Playlist ist kein Reiter markiert. Cover und Warteschlange haben keinen Schatten. ☐

### Identity 4.0: System und Browser (UI-Audit 4.0, Paket 0b-6b) – nur in der Windows-App prüfbar

- **S6-1 Browser, Startansicht:** Browser öffnen, ohne Tab: unter dem Kopf steht gleich die Tab-Leiste mit „+“, darunter die Adresszeile; keine Rahmen um die Seite, Lesezeichen-Kacheln als helle Flächen. ☐
- **S6-2 Browser, „Tab neu öffnen“ in der Sitzung:** Eine Seite öffnen (z. B. `example.org`), den Tab schließen: auf der Startansicht steht „Tab neu öffnen“ und daneben „Zuletzt offen: …“ mit dem Titel der Seite. Klick: die Seite lädt wieder in einem Tab. ☐
- **S6-2b Browser, kein Angebot bei offener Seite:** Eine Seite ist in einem Tab offen, mit „+“ einen neuen Tab öffnen: die Startansicht bietet diese Seite nicht als „Tab neu öffnen“ an. ☐
- **S6-3 Browser, nach Neustart:** Mit eingeschaltetem Verlauf eine Seite öffnen, Nemo beenden und neu starten, Browser öffnen: „Tab neu öffnen“ bietet die zuletzt besuchte Seite an. Mit ausgeschaltetem Verlauf (Einstellungen → Browser) steht nach dem Neustart kein Angebot da. ☐
- **S6-4 Browser, privat:** Einen privaten Tab öffnen, eine Seite laden, den Tab schließen: „Tab neu öffnen“ nennt diese Seite nicht. In einem leeren privaten Tab steht kein „Tab neu öffnen“. Nach „Daten löschen“ ist der zuletzt geschlossene Tab vergessen; bei eingeschaltetem Verlauf bietet die Startansicht dann die letzte Seite des Verlaufs an (Verlauf und Lesezeichen bleiben bei „Daten löschen“). Nach „Verlauf löschen“ steht kein Angebot mehr da. ☐
- **S6-5 Browser, Tabs:** Zwei Tabs öffnen: der offene Tab ist grau hinterlegt und fett, der andere ohne Fläche; in der Tab-Übersicht ebenso, ohne farbigen Rand. Die Webseite selbst liegt ohne Rahmen in der Fläche und folgt dem Fenster beim Vergrößern. ☐
- **S6-6 Dieser PC:** Oben rechts im Kopf steht der belegte Platz des Systemlaufwerks mit dem Laufwerksnamen darunter; darunter keine Ring-Leiste mehr. „Laufwerke · System“ sind Reiter am Kopf; „System“ zeigt die Live-Werte, „Laufwerke“ die Karten mit „Scannen“. Ein Scan startet wie bisher; Löschen fragt wie bisher (Plan, bei großen oder endgültigen Löschungen die zweite Bestätigung). ☐
- **S6-7 Downloads:** Läuft ein Download, steht oben rechts „1 läuft“ mit Prozent und Tempo; läuft keiner, steht dort nichts. „Download eintragen“ ist der eine gefüllte Knopf oben rechts; „Zielordner zeigen“ steht als neutraler Knopf daneben und öffnet mit einem Klick den Ordner des letzten Downloads. Der Satz „Dateien landen nur im gewählten Ordner. Nemo öffnet oder startet sie nie.“ steht weiter über der Liste. ☐
- **S6-8 Einstellungen, Startseite:** Einstellungen öffnen: im Kopf stehen sechs Zeilen (Sicherheit, Sync, Backup, Updates, KI, Speicher) in drei Spalten, je Name und Zustand in einer Zeile, darunter klein der Kontext; ohne Rahmen. Jede Zeile führt in ihre Kategorie. Darunter „Schnell umschalten“, dann (im breiten Fenster) drei gleiche Zeilen für Darstellung, Benachrichtigungen und Module. Beim Klick auf eine Kategorie links bleibt die Kategorien-Spalte an ihrem Platz. ☐

### Gerätestatus (UI-Audit 4.0, Modul-Paket S-b) – Desktop-Zeilen nur in der Windows-App, Handy am echten Gerät

- **GS-1 Neuinstallation:** Nemo frisch installieren (Windows und Android): in der Navigation steht „System“ mit „Gerätestatus“; am Handy: Mehr → System landet direkt auf der Seite. ☐
- **GS-2 Bestandsgerät:** Ein Gerät, das vor diesem Update installiert war, nach dem Update öffnen: „Gerätestatus“ ist nicht von selbst an; die Einstellungs-Startseite zeigt weiter sechs Zeilen. In der Bibliothek einschalten: die Einstellungen zeigen danach Sicherheit, Gerätestatus, KI. ☐
- **GS-3 Autostart:** Einstellungen → Schnellerfassung → „Mit Windows starten“ einschalten, Gerätestatus öffnen: Zeile „Autostart · An“; ausschalten, Seite neu öffnen: „Aus“. Ein Klick auf die Zeile führt zu dieser Einstellung. ☐
- **GS-4 Laufwerk:** Zeile „Laufwerk“ nennt freien und gesamten Platz des Systemlaufwerks (Vergleich mit dem Explorer), ohne Laufwerksbuchstaben oder Namen. ☐
- **GS-5 Heimnetz:** Mit eingerichtetem Heimnetz-Hub: „Heimnetz · Aktiv · n Geräte gekoppelt“; ohne: „Aus“. Nirgends auf der Seite stehen Port, IP-Adresse oder Gerätenamen. ☐
- **GS-6 Backup:** Automatische Backups einschalten und eines anlegen: „Backup · Gesichert“ mit Zeit, „Nächstes Backup“ mit dem Tag danach; ausschalten: „Nicht geplant“. Ohne gespeicherte Passphrase: „Passphrase fehlt“ mit Punkt, oben „1 braucht einen Blick“. ☐
- **GS-7 Updates und Netzwerk:** Liegt ein Update vor, steht „Update verfügbar“ mit Punkt davor und oben „1 braucht einen Blick“. Einstellungen → Verbindungen → „Netzwerk sperren“: Zeile „Netzwerk · Gesperrt“, ohne Punkt. ☐
- **GS-8 Verweis:** Unten steht der Satz „Aufräumen und große Ordner finden kannst du in „Dieser PC““; der Link öffnet „Dieser PC“ (ist es aus: die Bibliothek). Am Handy fehlt der Satz. ☐
- **GS-9 Handy:** Am Android-Gerät: Backup, Sync, Speicher, App; keine Zeilen Heimnetz, Laufwerk, Autostart (der Akku steht unter „Gerade jetzt“, GS-13); jede Zeile lässt sich mit dem Daumen treffen. ☐
- **GS-10 Gerade jetzt (Windows):** Gerätestatus öffnen: Kacheln Prozessor, Arbeitsspeicher, Netzwerk, (Laptop: Akku), Verbindung, Läuft seit; Werte wie im Task-Manager, Kurven wachsen alle 3 s. Fenster minimieren und zurück: keine Lücke voller Nullen. „Anhalten“: Werte stehen; nach Neustart der App bleibt es angehalten. ☐
- **GS-11 Programme und Laufwerke (Windows):** „Was gerade arbeitet“ nennt dieselben Programme wie der Task-Manager; „Nach Arbeitsspeicher“ sortiert um. „Laufwerke“: Systemlaufwerk zuerst, Zustand und Temperatur (ohne Admin ggf. „nur mit Administratorrechten“), keine Buchstaben, Namen oder Modelle. ☐
- **GS-12 Steckbrief:** „Als Text kopieren“, in einen Editor einfügen: System, Windows-Version, Prozessor, Grafik, Arbeitsspeicher, Mainboard, BIOS, Bildschirm, Nemo-Version; keine IP, kein WLAN-Name, kein Benutzername, kein Pfad, keine Audio-Gerätenamen. ☐
- **GS-13 Handy-Akku:** Am Android-Gerät: „Gerade jetzt“ zeigt den Akkustand wie die Statusleiste; Ladekabel ein/aus: „Lädt“ / „Im Akkubetrieb“ wechselt ohne Neuladen. „Steckbrief“: Android-Version und Nemo-Version. ☐
- **GS-14 Zustand (Windows):** Am Laptop: „Akku-Zustand“ nennt einen Anteil der ursprünglichen Kapazität und Ladezyklen ähnlich wie `powercfg /batteryreport`; am Desktop-PC fehlt die Kachel. „Unerwartete Neustarts“: nach einem harten Ausschalten (Ein-/Aus-Taste 5 s) steht beim nächsten Öffnen „Ohne Herunterfahren beendet“ mit Zeit; nur Zeit, Art und ggf. Stoppcode, kein Treiber- oder Dateiname. Ohne solche Ereignisse: „Keine“. ☐

### Gerätestatus als Bild (`feat(ui,device)` PR #1342) – Windows-App und Android-Gerät

- **GS-15 Ring oben:** Gerätestatus öffnen (Windows und Android): oben ein Ring mit einem Stück je Zeile der Seite; Stücke in Modulfarbe für Zeilen in Ordnung, ein Stück in Warnfarbe für eine Zeile, die einen Blick braucht (z. B. Backup ohne Passphrase, GS-6), gestrichelt für Nicht-Eingerichtetes. Sprachausgabe (Windows) bzw. TalkBack liest „x von y Zeilen in Ordnung“. ☐
- **GS-16 Karten und Balken (Windows):** je Bereich eine Karte; der Balken unter „Laufwerk“ passt zur Belegung im Explorer, „Nächstes Backup“ und „Speicher“ zeigen einen Balken neben den Worten; hell, dunkel und „Ruhig“ lesbar, kein Wert steht nur im Bild. ☐
- **GS-17 Akku und Signal:** Laptop und Android: Akku-Füllung folgt dem Prozentwert, beim Laden ein Blitz, unter 10 % Warnfarbe plus Symbol und Wort. WLAN: so viele Balken wie das Wort sagt; LAN-Kabel (PC): Netzwerk-Symbol; Flugmodus bzw. Kabel ab: durchgestrichene Wolke. ☐
- **GS-18 Handy-Layout und Bewegung:** Android mit Systemschrift 200 %: Ring und Karten ohne waagrechtes Scrollen, nichts abgeschnitten. Einstellungen → Darstellung → Bewegung reduziert bzw. System „Animationen entfernen“: Balken und Kurven springen ohne Übergang. ☐

### Browser schneller und klarer (`feat/browser-speed-start`) – nur in der Windows-App prüfbar

- **BR-R1 Seitenleiste neben der Seite:** Eine echte Seite öffnen (z. B. `wikipedia.org`), „⋯“ klicken: die Seitenleiste mit „Diese Seite“ und „Browser“ steht rechts neben der Seite, die Seite bleibt sichtbar und bricht schmaler um (kein Stück liegt unter der Leiste, nichts ragt über den Rand). Esc oder erneut „⋯“: die Leiste geht zu, die Seite nimmt wieder die volle Breite ein. ☐
- **BR-R2 Ladelinie:** Eine langsame Seite öffnen (z. B. über das Handy-Hotspot-Netz oder eine große Nachrichtenseite): unter der Adresszeile läuft eine dünne Ladelinie, solange die Seite lädt; danach ist sie weg. ☐
- **BR-R3 Tab-Wechsel:** Drei Tabs mit verschiedenen Seiten öffnen und schnell hin und her wechseln: jedes Mal erscheint sofort die richtige Seite, ohne Flackern einer anderen Seite und ohne leeren Rahmen. ☐
- **BR-R4 Scrollen einer echten Seite:** Auf einer langen Seite (z. B. ein langer Wikipedia-Artikel) mit Mausrad und Touchpad zügig hinunter und hinauf scrollen: flüssig, ohne Hänger; dasselbe bei geöffneter Seitenleiste. Fühlt es sich zäh an: notieren (Hinweis auf den nativen Anfragefilter, siehe [BROWSER-2026-12](../../perf/BROWSER-2026-12.md)). ☐
- **BR-R5 Acht Tabs:** Acht Tabs öffnen: die Tabs scrollen in ihrer Zeile, „+“ und „⋯“ bleiben immer sichtbar am Rand. Ein nicht aktiver Tab zeigt sein × nur beim Darüberfahren oder mit Tastaturfokus; Klick auf × schließt genau diesen Tab. ☐
- **BR-R6 Startansicht ohne Tabs:** Alle Tabs schließen: die Startansicht zeigt das Feld „Adresse oder Suchbegriff“ und Kacheln; „⋯“ steht in der Zeile der Überschrift, keine fast leere Tab-Zeile darüber. Am Fuß der Startansicht steht leise „Kein vollwertiger Browser …“, kein Banner über einer Seite. ☐
- **BR-R7 Vorschaubilder löschen:** Einstellungen → Browser → „Vorschaubilder für Tabs und Kacheln“ einschalten, zwei Seiten mit Vorschaubild öffnen: Kacheln und Tab-Karten zeigen Bilder. „Browserdaten löschen“: danach zeigen die Kacheln wieder die Buchstaben-Fläche statt der Bilder. Schalter aus: auch dann keine Bilder mehr. ☐
- **BR-R8 Anfragefilter messen (OFFEN, noch nie gemessen):** Auf einem Windows-PC drei Seiten (langer Artikel, Nachrichtenseite mit vielen Trackern, schlichte statische Seite) in Nemo und in Edge laden: Ladezeit und Scrollen vergleichen, einmal mit Blocker an, einmal aus, einmal ohne Filter. Vorgehen und Schwelle (> ca. 10 % langsamer) stehen in [BROWSER-2026-12](../../perf/BROWSER-2026-12.md), Abschnitt „Update 2026-12-07“. Werte dort eintragen; erst danach den Filter in `browser_win.rs` einengen und die `Blocked`-Ereignisse deckeln. ☐
