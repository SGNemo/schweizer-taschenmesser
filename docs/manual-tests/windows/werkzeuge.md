# Werkzeuge

_Windows · [index](../../MANUAL-TESTS.md)_


### Bildschirmfoto (Windows-App, Handy) – nur von Hand prüfbar

Werkzeug in Einstellungen/Werkzeuge einschalten (standardmäßig aus). Details: [features/screenshot.md](../../features/screenshot.md).
- **BF-B1 Windows-App, Ausschnitt:** Portable-EXE, Werkzeug „Bildschirmfoto“ → „Ausschnitt aufnehmen“: Bildschirm friert sofort abgedunkelt ein, Fadenkreuz, kein Dialog, Nemo selbst ist weg. Bereich ziehen: hell, Größe „B × H“ in Pixeln läuft mit. Loslassen: an Ecken/Kanten nachziehen, innen verschieben, Pfeiltasten (mit Umschalt: Größe); „Übernehmen“ oder Enter: Vorschau + Hinweis „in die Zwischenablage kopiert“; in Paint Strg+V zeigt genau den Ausschnitt. Esc, Rechtsklick, „Abbrechen“, Alt+Tab: „Nichts aufgenommen.“ ☐
- **BF-B2 Fenster und Kopieren:** Im Overlay über ein Fenster fahren: es ist hell umrandet; Klick nimmt es ganz auf (ohne unsichtbaren Rand), über dem Desktop den ganzen Monitor. „Kopieren“ danach, in Paint/Mail einfügen: das Bild erscheint. ☐
- **BF-B6 Mehrere Monitore, Skalierung, Verzögerung:** Zwei Monitore mit verschiedener Skalierung (z. B. 100 % und 150 %, einer links/oben versetzt): Overlay deckt beide, Bereich über die Grenze ziehen, Ergebnis ist pixelgenau (keine Verschiebung, keine Unschärfe), Größe stimmt mit dem eingefügten Bild in Paint überein. In den Entwicklertools (F12) an der Vorschau `data-capture-ms` und `data-shown-ms` ablesen (5 Versuche, Median) und im PR eintragen. ☐
- **BF-B7 Tastenkürzel:** Einstellungen → Werkzeuge: „Tastenkürzel für den Ausschnitt“ ist leer (aus). Ein Kürzel setzen (z. B. Strg+Umschalt+S), Nemo in den Infobereich schließen, in einem anderen Programm (Editor, Browser) das Kürzel drücken: Bildschirm friert sofort ein, Esc/Enter wirken ohne vorherigen Klick (Fokus), Nemo ist nicht auf dem Bild. Bereich nehmen: Windows-Hinweis „Ausschnitt liegt in der Zwischenablage.“, Strg+V in Paint zeigt ihn. Esc: kein Hinweis. Werkzeug ausschalten: Kürzel wirkt nicht mehr; Kürzel „Entfernen“: wirkt nicht mehr. ☐
- **BF-B8 Kürzel beim Start belegt:** Ein Kürzel setzen, das ein anderes Programm schon global belegt (z. B. dasselbe Kürzel vorher in einem anderen Tool wie ShareX/Greenshot vergeben), oder: Kürzel in Nemo setzen, Nemo beenden, das andere Programm mit demselben Kürzel starten, dann Nemo starten. Einstellungen → Werkzeuge: unter „Tastenkürzel für den Ausschnitt“ steht ein Satz „… ist schon von einem anderen Programm belegt …“, kein Toast, keine Wiederholung. Anderes Kürzel wählen oder „Entfernen“: Satz verschwindet. Dasselbe für die systemweite Sprach-Taste (SE-V3) und unter Einstellungen → Schnellerfassung für „Schnellerfassung“ und „Tresor-Suche“ (früher ein Toast beim Start, jetzt nur der Satz im Feld). ☐
- **BF-B3 Speichern:** „Speichern“: Windows-Dialog, Datei `bildschirmfoto-JJJJ-MM-TT-HHMM.png` öffnet sich als Bild. ☐
- **BF-B4 Pause:** „Nach 3 Sekunden aufnehmen“ an, zum Fenster wechseln: Zähler 3-2-1, dann friert der Bildschirm ein (Nemo bleibt sichtbar, falls vorne); „Abbrechen“ beim Zählen: „Nichts aufgenommen.“ ☐

### Handtests aus gemergten PRs (aus CHATS.md gesammelt, 2026-11-10)

- **GM4 Shell-Fixes:** Werkzeuge mit Strg+. und Alt+2; Lesehilfe 100 % in der Seitenleiste mit „Zurück“. (PR #481; vgl. TP3) ☐

### Rechner-Plotter (Branch `feat/calc-plotter`)

PL3. _Tastatur (Windows):_ Graph anklicken oder mit Tab erreichen, Pfeiltasten verschieben, + und − zoomen, 0 setzt zurück; der Fokusrahmen ist sichtbar. ☐

### Werkzeuge: Panel (Handtest)

- TP3 · Windows: Strg+. öffnet, Suchfeld hat den Fokus, Alt+1…9 wechselt, Pfeil runter/hoch geht durch die Liste, Esc leert die Suche, dann schließt es, der Fokus liegt wieder auf „Werkzeuge“; Alt+Zahl kollidiert mit keinem Windows-Kürzel.

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H2. _Windows:_ „Bildschirmfoto“ finden (Werkzeuge, Suche „Screenshot“ und „Bildschirm“, Alt+5) und auslösen; Klicks bis zum Bild zählen. Strg+K und „?“ im echten Fenster. ☐
