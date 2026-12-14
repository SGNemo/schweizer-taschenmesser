# Logo und Icons

_Windows · [index](../../MANUAL-TESTS.md)_


### Nemo: Umbenennung und Design

N8. _Windows-Portable mit dem Logo „Welle“:_ Icon in Taskleiste, Titelleiste, Tray und Alt-Tab zeigt den neuen Fisch (7 ICO-Größen), Fenstertitel „Nemo“, Tray-Tooltip „Nemo“. ☐
CF-N11. _Neues Clownfisch-Icon (Branch `design/app-icon`), Windows-Portable:_ Taskleiste (hell/dunkel, 100–200 % Skalierung), Tray, Alt-Tab und Fenstertitel zeigen den geneigten Fisch auf der orangen Kachel, nicht unscharf bei 16/24/32 px. ☐

### Dieser PC → Optimieren (Runde `feat/disk-optimize-p3`) – nur auf echtem Windows prüfbar

DO3-1. _Gleicher Stand wie in Windows:_ Dieser PC → Optimieren: jeder Schalter zeigt denselben Stand wie Windows selbst. Dateiendungen und versteckte Dateien: Explorer → Anzeigen → Einblenden. Animationen: die Windows-App „Einstellungen“ → Barrierefreiheit → Visuelle Effekte → „Animationseffekte“ (bitte in beiden Richtungen prüfen und notieren, ob Nemo und dieser Schalter immer denselben Stand zeigen). Fensterinhalt beim Ziehen: Start → „Darstellung und Leistung von Windows anpassen“ eintippen und öffnen (das Fenster heißt „Leistungsoptionen“). Mauszeiger mit Strg: Start → „Maus“ → „Weitere Mauseinstellungen“ → Reiter „Zeigeroptionen“. Werbe-ID und App-Starts: die Windows-App „Einstellungen“ → Datenschutz und Sicherheit → Allgemein. Stimmt einer nicht, bitte mit Windows-Version notieren. ☐
DO3-2. _Umschalten wirkt:_ in Dieser PC → Optimieren jeden Schalter einmal umlegen: Windows zeigt danach an der genannten Stelle den neuen Stand (die Windows-App „Einstellungen“ dafür schließen und neu öffnen), und die Wirkung ist da (Endung hinter Dateinamen nach F5 im Explorer, Kreise um den Mauszeiger bei Strg, nur ein Rahmen beim Fensterziehen). Nach einem Neustart von Windows steht alles noch so. ☐
DO3-3. _Rückgängig:_ einmal „Rückgängig“ direkt im Hinweis nach dem Umschalten, einmal Dieser PC → Verlauf → „Rückgängig“: Nemo und Windows zeigen wieder den Stand von vorher. Stand bei „Werbe-ID“ oder „App-Starts“ vorher „Windows entscheidet selbst (Standard)“, steht das danach wieder da (zwei Knöpfe statt Schalter). Nach einem Wechsel mit der Tastatur bleibt der Fokus in der Zeile. ☐
DO3-4. _Alle zurücksetzen:_ in Dieser PC → Optimieren vier Einstellungen ändern, eine davon zweimal (im Verlauf bietet dann nur ihr neuerer Eintrag „Rückgängig“), Nemo beenden und neu starten, „Alle zurücksetzen“: die Rückfrage nennt die vier, danach haben alle den Stand von vor der ersten Änderung, in Nemo und in Windows, und Zähler samt Knopf „Alle zurücksetzen“ sind wieder weg. ☐
DO3-5. _Energiesparplan:_ Die Auswahl zeigt genau die Pläne aus Systemsteuerung → Energieoptionen (kein „Ultimative Leistung“, wenn Windows ihn dort nicht zeigt). Einen anderen wählen: es ändert sich noch nichts; erst „Übernehmen“ stellt um, Windows zeigt ihn dann als aktiv, der Verlauf nennt den Plan beim Namen; „Rückgängig“ stellt den alten wieder ein. Auf einem Gerät mit nur einem Plan fehlt die Zeile. ☐
DO3-6. _Keine Nebenwirkungen:_ Nach allen Schritten zeigt die Windows-App „Einstellungen“ nirgends „Einige dieser Einstellungen werden von Ihrer Organisation verwaltet“. Kein Schalter hat nach Adminrechten gefragt, der Explorer wurde nie neu gestartet. „Computerschutz öffnen“ (ganz unten in Dieser PC → Optimieren) öffnet den Windows-Dialog „Computerschutz“. ☐
DO3-7. _Inzwischen in Windows geändert:_ in Dieser PC → Optimieren den Energiesparplan wechseln („Übernehmen“). Dann in Windows (Systemsteuerung → Energieoptionen) einen dritten Plan wählen. Zurück in Nemo: Dieser PC → Verlauf → „Rückgängig“ meldet „Das wurde inzwischen in Windows geändert“, ändert nichts (Windows zeigt weiter den dritten Plan), und die Zeile bietet danach kein „Rückgängig“ mehr. Hat der PC nur zwei Pläne: dasselbe mit einem Schalter, den du nach dem Umlegen in Windows selbst noch einmal umstellst – „Alle zurücksetzen“ nennt ihn dann als „inzwischen in Windows geändert“. ☐
DO3-8. _Quellen:_ bei jeder der acht Einstellungen „Mehr dazu“ → „Quelle: Dokumentation von Microsoft“ öffnen: es erscheint eine erreichbare Seite von learn.microsoft.com oder support.microsoft.com, die genau diese Einstellung beschreibt. Eine tote oder unpassende Seite bitte mit dem Namen der Einstellung notieren. Per Remotedesktop verbunden: die drei Zeilen unter „Darstellung“ fehlen (Absicht). ☐

### Handtests aus gemergten PRs (aus CHATS.md gesammelt, 2026-11-10)

- **GM1 Eingeklappte Seitenleiste, Fisch v2.2:** bei 125 % Skalierung: Kachel und Symbole scharf, Tooltip mit Maus und Tab, Taskleisten-Icon zeigt den neuen Fisch. (PR #669) ☐

### Logo v2 (Branch `design/logo-v2`) – nur auf Geräten prüfbar

Neues Zeichen: orangefarbene Kachel mit weißem Fisch (App-Symbol), Pille „Mark + NEMO“ in der Seitenleiste; Farbe = Akzent-Token (`#b5430c` hell, `#ff9a57` dunkel).
- **LG1 Windows-Taskleiste:** Portable-App starten: Taskleisten-Symbol bei 100 % und 150 % Skalierung, mit heller und dunkler Taskleiste, zeigt die Kachel mit dem Fisch (Bänder und Auge erkennbar, Ecken nicht abgeschnitten); Alt+Tab und Fensterleiste dasselbe. ☐
- **LG2 Windows-Tray:** Tray-Symbol („Heute“) im Infobereich bei 16 und 24 px erkennbar, helle und dunkle Taskleiste. ☐
