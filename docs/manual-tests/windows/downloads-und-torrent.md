# Downloads und Torrent

_Windows · [index](../../MANUAL-TESTS.md)_


### Datenträger, Systeminfo (diese Runde) – nur auf echtem Windows prüfbar

Alles mit einem **Testordner** mit erfundenen Dateien, nie mit echten Nutzerdaten:
ZO-D13. _Zuordnung (Windows, aus):_ Downloads → BitTorrent → „Bei Windows eintragen“. Windows-Einstellungen → Standard-Apps zeigt Nemo für „magnet“ und „.torrent“; ein bestehender Standard bleibt unverändert, bis du Nemo wählst. „Eintrag entfernen“ → Nemo verschwindet aus der Liste (Registry: `HKCU\Software\Classes\Nemo.Magnet`, `Nemo.Torrent`, `HKCU\Software\Nemo`, Wert unter `RegisteredApplications` weg). Beim Dev-Preview heißen die Einträge `NemoDev…`. ☐
ZO-D14. _Magnet-Link öffnen:_ Nemo als Standard für magnet wählen, in einem Browser einen (Test-)Magnet-Link anklicken: Nemo kommt nach vorn (auch bei schon laufender App), der Dialog „Torrent hinzufügen“ ist vorbefüllt, nichts startet vor „Herunterladen“. Bei ausgeschaltetem Torrent-Teil: Hinweis „Ein Magnet-Link wartet“, nach dem Einschalten (mit Hinweis) öffnet sich der Dialog. Downloads-Modul aus: Angebot zum Einschalten. ☐
ZO-D15. _.torrent-Datei öffnen:_ Doppelklick auf eine Test-.torrent (und eine fehlende/über 10 MB große) → Dialog zeigt die erste Datei, die zweite wird stumm ignoriert; mit „Öffnen mit“ gestartet funktioniert dasselbe bei kaltem Start. ☐

### Downloads (Desktop, nur mit echtem Netz und Fenster prüfbar)

DL-D1. _Download und Prüfsumme:_ Modul „Downloads“ einschalten, eine kleine Datei von einer Seite mit veröffentlichter SHA-256 hinzufügen (Prüfsumme einfügen): läuft, wird „Fertig“, „Stimmt überein“. Eine falsche Prüfsumme: „Fehlgeschlagen – Prüfsumme stimmt nicht, Datei wurde gelöscht“. ☐
DL-D2. _Pausieren, Fortsetzen, Neustart:_ großen Download starten, pausieren, Nemo beenden, neu starten: Eintrag steht „Pausiert“ mit dem alten Stand, nichts läuft von selbst; „Fortsetzen“ macht dort weiter (kein neuer Anfang). Auch beim Beenden mitten im Download (Task-Manager): nach dem Start „Pausiert“. ☐
DL-D3. _Limit:_ Einstellung „Tempolimit“ auf 200 KB/s: die Anzeige bleibt darunter; auf 0: wieder volle Geschwindigkeit. ☐
DL-D4. _Ordner und Dateien:_ Ordner wählen (Dialog), gleichnamige Datei vorhanden: neue heißt „name (1).ext“, die alte bleibt. „Im Ordner zeigen“ markiert die Datei im Explorer, öffnet sie nicht. Eine ausführbare Datei wird nie gestartet. ☐
DL-D5. _Aus dem Browser:_ im Browser auf einen Download-Link klicken: nichts wird gespeichert, Hinweis mit „Im Download-Manager öffnen“; Modul aus: „Aktivieren“-Hinweis. Der Dialog erscheint vorausgefüllt und lädt erst nach „Herunterladen“. Hinweis: ohne die Cookies des Browsers (Seiten mit Anmeldung liefern ggf. nur eine Fehlerseite). ☐
DL-D6. _Entfernen:_ „Aus der Liste entfernen“ lässt die Datei liegen, „Mit Datei löschen“ fragt nach und löscht Datei und `.part`. ☐

### Torrent (Desktop, nur mit echtem Netz prüfbar; nur legale Inhalte, z. B. eine Linux-Distribution von deren Download-Seite)

TO-D7. _Aus und Hinweis:_ Downloads-Seite, „BitTorrent ist aus“; „Torrent-Teil einschalten“ zeigt den Hinweis (legale Inhalte, hochladen beim Herunterladen, Abmahnung); erst nach „Verstanden“ startet die Engine. Aus- und wieder Einschalten: kein zweiter Hinweis. ☐
TO-D8. _Magnet und Datei:_ Magnet-Link einer Linux-Distribution einfügen → „Dateien ansehen“ (kann etwas dauern) → Dateien wählen, Ordner wählen → lädt; dasselbe mit der `.torrent`-Datei der Distribution („.torrent-Datei öffnen“). Mehrere Dateien landen in `Ordner/<Name>/`. ☐
TO-D9. _Anzeige und Limits:_ Zustand, Fortschritt, Verbindungen, Laden/Teilen pro Sekunde, Verhältnis; Einstellungen → Torrent-Limits setzen: die Anzeige bleibt darunter. ☐
TO-D10. _Teilen und Neustart:_ nach dem Download „Teilt“; Verhältnis 1,0 gesetzt → nach Erreichen „Fertig, Teilen beendet“. Nemo beenden und neu starten (auch hart per Task-Manager): alle Torrents stehen „Pausiert“, nichts lädt oder teilt von selbst. ☐
TO-D11. _Entfernen:_ „Aus der Liste entfernen“ lässt die Dateien, „Mit Dateien löschen“ fragt nach und löscht sie. ☐
TO-D12. _IP und Ausschalten:_ „IP-Adresse anzeigen“ fragt erst auf den Klick (api.ipify.org). „Torrent-Teil ausschalten“ beendet die Engine; kein Netzverkehr der Torrents mehr (Ressourcenmonitor). Rechner ohne IPv6 (selten): „konnte nicht starten“. ☐

### Wissen, Medien, Dienste (Branch `feat/knowledge-media-depth`) – nur auf Geräten prüfbar

- **W4 Downloads (Windows):** laufende Downloads: Band und Prozent stimmen, Restzeit in der Zeile, „Fertig“/„Probleme“-Filter, „Zielordner zeigen“ öffnet den Explorer am letzten Download. ☐

### Identität v3: Medien und Dienste (Paket 3) – nur von Hand prüfbar

- **MD4 Downloads:** leere Ansicht zeigt den Pfeil in der Ablage; ein laufender Download zeigt Zahl und Band im Kopf.

### Hauptthread frei halten (UI-Audit 4.0, Paket 0a-4 Teil 2) – nur auf Windows prüfbar

Dev-Preview-Exe. Bei jedem Punkt gilt zusätzlich: das Fenster lässt sich währenddessen verschieben, in der Titelleiste steht nie „Keine Rückmeldung“, und ein Wechsel zu einem anderen Modul zeigt dessen Inhalt statt „…“. Hintergrund und Einordnung je Command: [perf/MAIN-THREAD-COMMANDS-2026-11.md](../../perf/MAIN-THREAD-COMMANDS-2026-11.md).
- **MT-H3 Downloads:** einen großen Download starten, schnell hintereinander Pause → Fortsetzen → Pause klicken: der Eintrag steht am Ende auf „Pausiert“ und zeigt nach „Fortsetzen“ wieder Tempo; Limit setzen und wieder auf 0; „Im Ordner zeigen“; „Aus der Liste entfernen“. Nemo beenden und neu starten: die Liste ist dieselbe wie vorher (kein leerer Stand, kein doppelter Eintrag). Wenn möglich einmal mit einem USB-Stick oder Netzlaufwerk als Zielordner. ☐
