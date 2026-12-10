# Leistung

_Android · [index](../../MANUAL-TESTS.md)_


### Datenebene: Messung auf Geräten (Phase 1, [perf/DATA-BASELINE-2026-11-03.md](../../perf/DATA-BASELINE-2026-11-03.md))

- **PF2 Android-Gerät, große Datenmenge:** wie PF1 auf einem echten Gerät (oder Emulator): Start bis zur Übersicht, Modul öffnen, Suche, Schnellerfassung; Backup erstellen und wiederherstellen. Messwerte der Emulation (4× CPU) stehen in der Baseline. ☐

### Klick bis Inhalt (0b-8 Performance, [perf/CLICK-TO-CONTENT-2026-11.md](../../perf/CLICK-TO-CONTENT-2026-11.md))

Dev-Preview-APK auf dem eigenen Handy, Testdaten „Mittel“, Messung wie bei PF-K1 (Bildschirmaufnahme des Handys, dann Bild für Bild). Die Web-Ansicht von Android ist langsamer als Chromium im Container; diese Werte entscheiden, ob die Zielwerte auf dem Handy halten.
- **PF-K4 Module:** App frisch starten, über „Bereiche“ Finanzen öffnen; neu starten, ToDos; neu starten, Kalender; neu starten, Notizen. Je erster Inhalt und fertig; dann je einmal zurück zur Übersicht und wieder hinein (zweiter Besuch). ☐
- **PF-K5 Einstellungen und Übersicht:** nach dem Start Einstellungen öffnen (erster Inhalt, fertig, springen die Status-Zeilen?); aus ToDos zurück zur Übersicht (bis alle Widgets stehen). ☐
- **PF-K6 Eintragen über den Plus-Knopf:** auf ToDos und Finanzen den Plus-Knopf: Zeit bis das Blatt steht und die Tastatur offen ist; zweimal je Seite. ☐

### QA-Runde 8 · Tempo im echten Fenster (docs/qa/round-8/PLAN.md, „Tempo“)

Dev-Preview-APK, Testdaten „Mittel“ (wo nicht anders genannt). Messmodus: Einstellungen → Entwickler → Messung oder Befehlspalette „Messung starten/stoppen“; das Ergebnis landet als Text in der Zwischenablage (nur Zeiten, Modul-Ids, Dateinamen). Den Text in den Chat des genannten Pakets kopieren. Wo „3×“ steht: dreimal, den mittleren Wert notieren.

Q8-H22. _Android, Start, Drehen, 120 Hz (Pakete 26, 15):_ App aus dem Hintergrund entfernen und starten, 3×: Zeit bis die Übersicht bedienbar und ruhig ist; Übersicht und Kalender drehen: wie lange bis es steht? Wenn das Handy 120 Hz kann: wirken Seitenwechsel und Scrollen flüssig? Messmodus-Text an Paket 26. ☐
Q8-H23. _Android, lange Listen (Pakete 17, 23):_ Testdaten „Groß“: ToDos, Listen und Leute schnell scrollen: ruckelt es, bleibt die Liste kurz weiß? ☐
Q8-H24. _Android, Springen (Paket 17):_ Zeiterfassung und ToDos frisch öffnen (App neu starten, dann direkt dorthin): springt der Inhalt nach dem ersten Bild? ☐
Q8-H25. _Android, Testdaten (Paket 18):_ frisches Profil, „Mit Testdaten ansehen“: Zeit vom Tippen bis „Testdaten geladen“. ☐
