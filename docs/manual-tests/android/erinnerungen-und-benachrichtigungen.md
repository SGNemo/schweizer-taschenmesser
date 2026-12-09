# Erinnerungen und Benachrichtigungen

_Android · [index](../../MANUAL-TESTS.md)_


### Stumm (Pause für Erinnerungen)

ST-M1. _Android:_ Erinnerung in 2 Minuten anlegen, Einstellungen → „Stumm“ → 1 Stunde: die Erinnerung kommt, aber ohne Ton und Vibration (Kanal „Stumm“ in den App-Benachrichtigungseinstellungen sichtbar). Danach „Aus“: nächste Erinnerung mit Ton. ☐

### Erinnerungen bei geschlossener App (P5) – nur auf Android prüfbar

Skript und Auswertung: [features/qa-reminders-safety.md](../../features/qa-reminders-safety.md). Je Zeile notieren: pünktlich / verspätet (Minuten) / nie; Gerät, Android-Version, Akkumodus.
EG-E1. _Android:_ Erinnerung in 3 Minuten, App aus den zuletzt benutzten Apps wegwischen, Bildschirm aus: kommt pünktlich. ☐
EG-E2. _Android, Ruhezustand:_ Gerät 30+ Minuten unberührt (nicht am Ladegerät), Erinnerung in 45 Minuten: kommt. ☐
EG-E3. _Android, Neustart:_ Erinnerung in 10 Minuten, Gerät neu starten, Nemo nicht öffnen: kommt. ☐
EG-E4. _Android, Akku „eingeschränkt“ für Nemo_ und _„Wecker & Erinnerungen“ entzogen_: jeweils wie EG-E1; Ergebnis dokumentieren. ☐
EG-E5. _Android, „Beenden erzwingen“ und Flugmodus:_ wie EG-E1 (Flugmodus muss gehen). ☐
EG-E6. _PWA in Chrome (gleiches Handy), mit und ohne Web Push:_ EG-E1 und EG-E3; ohne Push kommt nichts, mit Push kommt es. ☐

### Frist mit Uhrzeit (Wochenende retten, Paket 5b, #915)

FU-W1. _Android:_ ToDo mit Frist heute und „Uhrzeit der Frist“ in gut einer Stunde anlegen, im Bearbeiten-Dialog „Erinnern: 1 Std vorher“ einschalten (Vorgabe: aus), App schließen: genau eine Benachrichtigung eine Stunde vor der Frist, keine Wiederholung. Gegenprobe: ToDo vorher abhaken oder Schalter aus – es kommt nichts. ☐

### Erinnern-Zeile, Genommen, Ruhe (P5 Paket A)

EZ-A1. _Android:_ Termin mit Uhrzeit anlegen, „Erinnern → 1 h“ und „Als Vorgabe merken“; ein neuer Termin startet mit „1 h“, ein Termin ohne Uhrzeit bekommt nichts. Ohne Benachrichtigungs-Erlaubnis erscheint ein ruhiger Satz mit „Erlauben“ und „Nicht mehr zeigen“. ☐
EZ-A3. _Android:_ Erinnerung mit „Einnahme“ anlegen: Karte und Glocke zeigen „Genommen“, danach ist sie weg, nichts wird gezählt. ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H7. _Android, eine Woche Alltag:_ bei geschlossener App kommen an: Erinnerung einer Gewohnheit, fällige Rechnung, Geburtstag, Routine und (eingeschaltet) die Morgen-Übersicht; die Erlaubnis wird beim ersten Mal verständlich erfragt. Ergänzt EG-E1–E6. ☐
