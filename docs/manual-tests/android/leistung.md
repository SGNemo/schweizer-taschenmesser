# Leistung

_Android · [index](../../MANUAL-TESTS.md)_


### Datenebene: Messung auf Geräten (Phase 1, [perf/DATA-BASELINE-2026-11-03.md](../../perf/DATA-BASELINE-2026-11-03.md))

- **PF2 Android-Gerät, große Datenmenge:** wie PF1 auf einem echten Gerät (oder Emulator): Start bis zur Übersicht, Modul öffnen, Suche, Schnellerfassung; Backup erstellen und wiederherstellen. Messwerte der Emulation (4× CPU) stehen in der Baseline. ☐

### Klick bis Inhalt (0b-8 Performance, [perf/CLICK-TO-CONTENT-2026-11.md](../../perf/CLICK-TO-CONTENT-2026-11.md))

Dev-Preview-APK auf dem eigenen Handy, Testdaten „Mittel“, Messung wie bei PF-K1 (Bildschirmaufnahme des Handys, dann Bild für Bild). Die Web-Ansicht von Android ist langsamer als Chromium im Container; diese Werte entscheiden, ob die Zielwerte auf dem Handy halten.
- **PF-K4 Module:** App frisch starten, über „Bereiche“ Finanzen öffnen; neu starten, ToDos; neu starten, Kalender; neu starten, Notizen. Je erster Inhalt und fertig; dann je einmal zurück zur Übersicht und wieder hinein (zweiter Besuch). ☐
- **PF-K5 Einstellungen und Übersicht:** nach dem Start Einstellungen öffnen (erster Inhalt, fertig, springen die Status-Zeilen?); aus ToDos zurück zur Übersicht (bis alle Widgets stehen). ☐
- **PF-K6 Eintragen über den Plus-Knopf:** auf ToDos und Finanzen den Plus-Knopf: Zeit bis das Blatt steht und die Tastatur offen ist; zweimal je Seite. ☐
