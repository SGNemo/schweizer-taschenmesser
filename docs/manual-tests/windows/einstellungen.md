# Einstellungen

_Windows · [index](../../MANUAL-TESTS.md)_


### Einstellungen neu (Kategorien, Über Nemo) – nur auf echter Hardware prüfbar

EN-E1. _Windows-Portable:_ Einstellungen durchklicken – Kategorien-Leiste links, Auswahl markiert, Zurück/Vor des Fensters, Suche („Hotkey“ springt zu Schnellerfassung und hebt die Zeile hervor). ☐

### Einstellungen v2 (Paket 1) – nur von Hand prüfbar

- **SO3 Breites Fenster (2560 px):** Inhaltsverzeichnis rechts folgt dem Scrollen, kein Zittern; Lesbarkeit der Karten hell und dunkel. ☐

### Einstellungen in Identität v3 (Paket 1) – nur von Hand prüfbar

- **SV3 Breite Fenster (2560 px) und 1280 × 720:** Kopf und Liste zentriert, nichts läuft über; hell und dunkel. ☐

### Hauptthread frei halten (UI-Audit 4.0, Paket 0a-4 Teil 2) – nur auf Windows prüfbar

Dev-Preview-Exe. Bei jedem Punkt gilt zusätzlich: das Fenster lässt sich währenddessen verschieben, in der Titelleiste steht nie „Keine Rückmeldung“, und ein Wechsel zu einem anderen Modul zeigt dessen Inhalt statt „…“. Hintergrund und Einordnung je Command: [perf/MAIN-THREAD-COMMANDS-2026-11.md](../../perf/MAIN-THREAD-COMMANDS-2026-11.md).
- **MT-H6 Einstellungen und „Über Nemo“:** „Mit Windows starten“ ein und aus: der Schalter bleibt nach erneutem Öffnen der Seite auf dem gewählten Stand (Task-Manager → Autostart zeigt Nemo bzw. nicht). „Datenordner öffnen“ öffnet den Explorer. Im Systemmonitor „Task-Manager öffnen“ startet ihn. ☐

### Geheimnis nur abfragen, nicht lesen (`fix/secret-store-has`) – nur auf Windows prüfbar

- **SH1 Backup-Passphrase da/fehlt:** Portable-Exe. Einstellungen → Sync & Backup → Backup → „Automatisch sichern“ an, ohne Passphrase: Hinweis unter dem Passwortfeld „Mindestens 8 Zeichen …“, Gerätestatus → Nächstes Backup „Passphrase fehlt“. Passphrase speichern: Hinweis „Passwort gespeichert …“, Gerätestatus zeigt den Termin; nach Neustart der App beides unverändert. Konnektor mit eigener Client-ID (z. B. Spotify): nach Neustart zeigt das Feld Client-ID weiter `••••••••`. ☐
