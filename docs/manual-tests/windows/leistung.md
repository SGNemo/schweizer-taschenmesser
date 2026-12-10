# Leistung

_Windows · [index](../../MANUAL-TESTS.md)_


### Datenebene: Messung auf Geräten (Phase 1, [perf/DATA-BASELINE-2026-11-03.md](../../perf/DATA-BASELINE-2026-11-03.md))

- **PF1 Portable-Exe, große Datenmenge:** Dev-Preview-Build, Einstellungen → Entwickler → Testdaten „Groß“ laden (die Skala `xl` gibt es nur in `npm run measure:data`). Übersicht öffnen, Kalender, Budgets, Finanzen öffnen, in der Befehlspalette „tankstelle“ suchen: Zeiten notieren (Stoppuhr), Speicher im Task-Manager. ☐
- **PF3 Festplatte-Modul (Rust):** „Dieser PC“ → Löschen-Plan und Details eines großen Ordners: bleibt das Fenster bedienbar (Ziel: ja)? Zeiten in die Baseline eintragen. ☐

### Klick bis Inhalt (0b-8 Performance, [perf/CLICK-TO-CONTENT-2026-11.md](../../perf/CLICK-TO-CONTENT-2026-11.md))

Dev-Preview-Exe, Einstellungen → Entwickler → Testdaten „Mittel“, alle Module an. Gemessen wird mit der Handy-Stoppuhr oder einer Bildschirmaufnahme (30 fps reichen): vom Klick bis die Überschrift steht („erster Inhalt“) und bis nichts mehr nachrückt („fertig“: Zahlen, Zeilen, Widgets stehen, kein „…“, keine grauen Platzhalter). Jeden Punkt zweimal: direkt nach dem App-Start (erster Besuch) und noch einmal nach einem Wechsel zur Übersicht (zweiter Besuch). Werte in den Bericht (Tabelle „Geräte“) eintragen.
- **PF-K1 Module:** je Modul die App neu starten und es in der Seitenleiste öffnen: Finanzen, Kalender, ToDos, Notizen, Budgets, Gerätestatus. Notieren: erster Inhalt, fertig. Fällt ein Modul mit über 1 s „fertig“ auf, den Namen dazuschreiben. ☐
- **PF-K2 Einstellungen, Bibliothek, Übersicht:** nach dem Start Einstellungen öffnen, dann Module-Bibliothek, dann von ToDos zurück zur Übersicht: je erster Inhalt und fertig; dazu, ob die Status-Zeilen der Einstellungen springen (sechs → drei Zeilen). ☐
- **PF-K3 Eintragen-Dialoge:** auf Finanzen, ToDos und Kalender den Haupt-Knopf („… eintragen“) drücken: Zeit bis der Dialog steht und das erste Feld den Cursor hat; zweimal je Seite. ☐

### QA-Runde 8 · Tempo im echten Fenster (docs/qa/round-8/PLAN.md, „Tempo“)

Dev-Preview-Exe, Testdaten „Mittel“ (wo nicht anders genannt). Messmodus: Einstellungen → Entwickler → Messung, Strg+Umschalt+F8 oder Befehlspalette „Messung starten/stoppen“; das Ergebnis landet als Text in der Zwischenablage (nur Zeiten, Modul-Ids, Dateinamen). Den Text in den Chat des genannten Pakets kopieren. Wo „3×“ steht: dreimal, den mittleren Wert notieren.

Q8-H16. _Windows, Messmodus-Lauf (für Paket 26):_ „Neu laden und Start messen“; dann „Messung starten“: fünf Module aus der Seitenleiste öffnen und jedes Mal zurück zur Übersicht, Übersicht und eine lange Liste scrollen, ein Wort in die Befehlspalette und in ein Suchfeld tippen, Fenster zweimal maximieren und zurück, Seitenleiste ein- und ausklappen, stoppen. Beide Texte in den Chat von Paket 26. ☐
Q8-H17. _Windows, Kaltstart (Pakete 15, 22):_ Exe beenden und neu starten, 3×: Zeit bis die Übersicht bedienbar ist und bis nichts mehr nachrückt; ist vor dem ersten Bild ein leeres oder weißes Fenster zu sehen (wie lange)? Einmal mit frischem Profil: wann steht die Willkommenskarte, springt etwas? ☐
Q8-H18. _Windows, Wechsel und erstes Öffnen (Pakete 15, 16):_ ToDos → Übersicht → Planer → Kalender → Finanzen, je bis der Inhalt steht; nach einem Neustart Mail, Karten, Musik und Chat zum ersten Mal öffnen: ist die Seite kurz leer oder steht eine Ladekarte? ☐
Q8-H19. _Windows, Testdaten und Suche (Pakete 18, 20):_ frisches Profil, „Mit Testdaten ansehen“: Zeit vom Klick bis die Karte „Testdaten geladen“ zeigt. Dann Einstellungen → Entwickler → Testdaten „Groß“, Finanzen öffnen, ins Suchfeld „mi“ tippen: steht die Eingabe still (wie lange)? ☐
Q8-H20. _Windows, Fenster (Paket 21):_ Übersicht und Kalender: maximieren und zurück, 2×; Fensterrand langsam ziehen: wie lange bis die Karten ruhig stehen, wirkt es hängend oder ruckelnd? Cockpit ein- und ausschalten: Zeit bis es steht. Messmodus dabei an, Text an Paket 21. ☐
Q8-H21. _Windows, Seitenwechsel (Entscheidung Z21):_ Einstellungen → Entwickler → Seitenwechsel: je zehn Modulwechsel mit Überblendung „120 ms (Standard)“, „60 ms, weich“ und „Ohne“; Schalter „Wetter und Musik erst zeigen, wenn die Werte da sind“ an und aus. Was fühlt sich ruhig und trotzdem schnell an? Antwort an Sven/Plan. ☐
