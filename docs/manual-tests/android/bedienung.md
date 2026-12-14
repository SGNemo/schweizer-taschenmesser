# Bedienung

_Android · [index](../../MANUAL-TESTS.md)_


### Komfort-Review (`docs/product/comfort/`) – nur im Alltag und am Handy prüfbar

KO-K1. _Eine Woche echte Nutzung:_ ToDos, Termine und Geld nur über Zeilenaktionen (Wischen, ⋯-Menü) bedienen. Fehlt eine Aktion, die du ständig suchst? Löst ein Wisch versehentlich etwas aus? ☐
KO-K2. _Wischen am Handy:_ ToDo erledigen, Rechnung bezahlen, Buchung umkategorisieren, Termin „+1 Tag / +1 Woche“. Fühlt sich die Trefferfläche (≥ 44 px) und der Rückgängig-Hinweis gut an, auch einhändig? ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H3. _Android, echte Tastatur:_ Termin, Buchung, Routine und Liste über „Neu“ anlegen: bleibt das getippte Feld sichtbar und „Speichern“ erreichbar (kleines Gerät, 360 px breit, wenn vorhanden)? Notiz schreiben: verschwindet die untere Leiste beim Tippen? Enter im Neu-Feld: neue Zeile oder Speichern? ☐
Q8-H4. _Android, Gesten:_ Zurück-Geste schließt zuerst das offene Blatt, Menü oder „Mehr“-Blatt und verlässt nicht die Seite; Wischen in ToDos vom linken Rand kollidiert nicht mit der System-Geste; im Planer zwischen Wochen wechseln. ☐
Q8-H5. _Android, Daumen:_ ⋯ im Modulkopf, ‹ › im Kalender, Kalendertage, Umschalter „Ruhig/Ausführlich“, „Erledigt“ und ± in Vorräten mit dem Daumen treffen: welche verfehlst du? (Grundlage für Paket 11.) ☐
Q8-H26. _Android, Kalender wischen (QA 8 K2):_ im Kalender „Monat“ waagrecht über das Raster wischen (nach links = nächster Monat, auch wenn der Finger auf einem Tag beginnt; der Tag öffnet sich dabei nicht), in „Woche“ über den Wochenstreifen (nächste Woche). Kein Streit mit der Zurück-Geste vom Rand und mit dem senkrechten Scrollen (schräg oder senkrecht ziehen scrollt nur); über einer Zeile der Tagesliste wechselt die Woche nicht. Dasselbe mit großer Systemschrift (Einstellungen → Anzeige → Schriftgröße, größte Stufe); Titel antippen öffnet „Monat wählen“. ☐
Q8-H27. _Android, Daumenzone (QA 8 D5, vor der Entscheidung):_ Handy nur in der rechten Hand, normal gehalten, auf dem aktuellen Stand. Je Schritt ✓ (Daumen kommt hin), ~ (gestreckt) oder ✗ (umgreifen oder zweite Hand): ToDos Reiter „Heute“ → „Demnächst“ → „Alle“; ToDos ⋯; Finanzen Vormonat und zurück, ⋯; Kalender nächster Monat per Wischen und per ›, danach „Heute“; Planer nächster Tag per Wischen, zurück zu „Heute“; Notizen ⋯; ganz unten „Nach oben“. Einmal mit links wiederholen. Zum Schluss: welche dieser Schritte machst du täglich (Reiter, Zeitraum, ⋯)? Ergebnis entscheidet zwischen C allein und C + B ([Entwurf](../../design/qa8-thumb-zone/README.md)). ☐
