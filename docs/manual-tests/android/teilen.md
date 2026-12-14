# Teilen

_Android · [index](../../MANUAL-TESTS.md)_


### Links, Teilen, Lesezeichen (Phase 13, Schritt 6)

LT-L3. _Teilen (Android, PWA in Chrome installiert):_ in einer anderen App „Teilen“ → Nemo → Seite „Teilen“ mit den Zielen (nur eingeschaltete Module); Merkliste/Notiz/ToDo öffnen vorbefüllt. Die **APK** hat kein Teilen-Ziel (nicht gebaut). ☐

### Teilen → Planer (Planer-Zentrale 2, Paket 1, `feat/share-planner`)

PZ2-S1. _Teilen in den Planer, echtes Handy:_ Planer an. (1) Aus dem Browser eine Seite teilen → Nemo → „Teilen“: das Formular steht auf „Planer“, darunter „Landet im Planer unter „Noch ohne Tag“.“ und „Der Link wird mit abgelegt: ‹Host›“; „Speichern“ → „Abgelegt.“ mit „Ansehen“, „Rückgängig“, „Fertig“. „Ansehen“ → Planer, „Noch ohne Tag“ aufgeklappt, die Zeile mit Chip „Im Browser öffnen · ‹Host›“; Chip → der Systembrowser öffnet die Seite. (2) Aus einem Messenger einen Text ohne Link teilen → kein Link-Satz; „Text als Notiz“ ankreuzen, „Speichern“ → die Notiz des ToDos ist der Rest. (3) Aus einer Notiz-App einen langen Text teilen → mit Haken „Gekürzt auf 4 000 Zeichen.“ (4) Nach „Speichern“ einmal den „Rückgängig“ der Seite, einmal den des Hinweises unten tippen → die Seite sagt „Zurückgenommen.“, kein „Ansehen“. (5) Mit TalkBack: nach „Speichern“ wird „Abgelegt.“ gesprochen und der Fokus steht auf „Fertig“; nach dem „Rückgängig“ der Seite wird „Zurückgenommen.“ gesprochen und der Fokus steht auf der Überschrift „Teilen“. (6) Im Formular „ToDo“ wählen → die Sätze verschwinden; „Speichern“ → Hinweis und Startseite wie bisher. (7) „Fertig“ oder „Ansehen“ → Planer; die Zurück-Geste führt zur vorher offenen Nemo-Seite oder aus der App, nie zurück auf die Teilen-Seite (kein zweites Speichern möglich). (8) Nach dem „Rückgängig“ der Seite ist der Hinweis unten mit seinem „Rückgängig“ verschwunden. ☐

### Mit Partner teilen: QR-Bilder (Kamera) – nur von Hand prüfbar

QR-Q5. _Android-App:_ QR-Lesen braucht Kamera-Berechtigung und eine WebView mit QR-Erkennung; wenn das Lesen nicht startet, gilt der Dateiweg. ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H8. _Android:_ Link aus dem Browser in die Merkliste teilen; in Unterlagen ein Foto mit der Kamera und eine Datei anhängen. ☐
