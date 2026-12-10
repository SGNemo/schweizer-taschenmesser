# Heimnetz-Sync

_Beide Geräte: zusammen oder je einmal · [index](../../MANUAL-TESTS.md)_


### Sync im Heimnetz: PC und Handy koppeln (Pakete 3a/3b) – nur mit Windows-PC und Android-Handy prüfbar

- **HN-L6 Koppeln:** PC: Einstellungen → Synchronisation → „Gerät koppeln“ → QR erscheint (Firewall-Abfrage beim ersten Mal: „Zulassen“). Handy: Einstellungen → Synchronisation → „Mit PC koppeln“ → Kamera-Erlaubnis → QR scannen. Beide zeigen denselben 6-stelligen Code; PC: „Koppeln“. Handy: „Abgeglichen · Mit deinem PC gekoppelt“; PC listet das Gerät. Nichts eingetippt. ☐
- **HN-L7 Abgleich hin und zurück:** ToDo am Handy anlegen → am PC „Jetzt abgleichen“ → erscheint; am PC ändern → Handy „Jetzt abgleichen“ → geändert. Dasselbe Feld auf beiden geändert: die spätere Änderung gewinnt. ☐
- **HN-L8 PC aus:** Nemo am PC beenden → Handy „Jetzt abgleichen“: ruhige Zeile „Gleicht ab, sobald dein PC im selben WLAN erreichbar ist“, kein Rot, keine Meldung; Nemo wieder starten → nächster Abgleich klappt. Neue IP des PCs: siehe HN-L17. ☐
- **HN-L9 Handy kommt heim** (WLAN-Auslöser `lan-watch`; Abgleich ganz im Hintergrund ist nicht gebaut). Jeweils: am Handy unterwegs (WLAN aus, Mobilfunk) eine Änderung, dann WLAN an im Heimnetz, Uhr starten:
  - **a) App offen** (Sync-Seite sichtbar): ohne WLAN ist „Jetzt abgleichen“ grau mit „Nur im WLAN“; WLAN an → innerhalb weniger Sekunden „Abgeglichen“, „Noch nicht abgeglichen“ verschwindet, Knopf wieder aktiv, ohne Tippen. ☐
  - **b) App im Hintergrund** (Home-Taste, 1 / 5 / 15 Minuten warten, dann WLAN an): am PC prüfen, ob die Änderung ankommt, ohne die App zu öffnen; Zeit bis zum Einfrieren notieren (Android friert Apps im Hintergrund nach Minuten ein, CONCEPT §6/F8) → Messwert in CONCEPT §9 nachtragen. ☐
  - **c) App geschlossen** (aus „Zuletzt verwendet“ weggewischt): WLAN an → nichts passiert (erwartet); App öffnen → gleicht nach wenigen Sekunden ab. ☐
- **HN-L10 Kopplung lösen:** am PC „Kopplung lösen“ → Handy „Jetzt abgleichen“: „Diese Kopplung wurde gelöst.“ mit „Neu koppeln“. Am Handy „Kopplung lösen“ → am PC verschwindet das Gerät beim nächsten Kontakt. ☐
- **HN-L11 Abbruch / alter Code:** am PC beim Code „Abbrechen“: Handy zeigt sofort (nicht erst nach Minuten) „Kopplung abgebrochen.“ mit „Neu versuchen“; einen alten QR (Foto) scannen: „Kopplung nicht möglich – am PC neu zeigen.“ mit „Neu scannen“. Am Handy während „Verbindet …“ „Abbrechen“: Dialog schließt sofort. Nach „Kopplung lösen“ am PC: am Handy „Neu koppeln“ → klappt (frischer Geräteschlüssel). ☐
- **HN-L12 Kopfleiste unterwegs:** Handy im Mobilfunk: das Sync-Symbol oben ist grau (kein Rot), Tooltip „Synchronisation: wartet auf deinen PC“. ☐
- **HN-L13 Öffentliches Netz / Kamera:** Windows-Netz auf „Öffentlich“ → PC „Gerät koppeln“: kein QR, stattdessen die Schritte zu „Privat“ und „Windows-Einstellungen öffnen“ (öffnet Netzwerkstatus); auf „Privat“ stellen → QR erscheint nach wenigen Sekunden von selbst. Handy „Mit PC koppeln“: Kamera-Dialog in der App mit „Abbrechen“, Android fragt einmal nach der Kamera; ablehnen → ruhige Zeile „Kamera ist aus …“, kein Absturz; erlauben → QR wird erkannt. ☐
- **HN-L14 PC neu gestartet:** gekoppelt, am Handy eine Änderung → Nemo am PC beenden und neu starten (auch: am nächsten Tag) → Handy „Jetzt abgleichen“: gleicht ab, „Noch nicht abgeglichen“ verschwindet. Ist der PC aus: Zeile „Eben versucht – der PC hat nicht geantwortet …“. ☐
- **HN-L15 Umstieg vom Server:** PC und Handy am eigenen Server → „Vom Server auf das Heimnetz umstellen“: „Vom Server trennen“ erst nach „Sicherung speichern“; die Liste zeigt das andere Gerät mit „Am Server sperren“; nach dem Trennen bleiben alle Einträge, dann koppeln → beide gleichen im Heimnetz ab, nichts doppelt, nichts weg. ☐
- **HN-L17 PC neue IP → Handy findet ihn wieder:** gekoppelt; am Router dem PC eine andere IP geben (DHCP-Reservierung ändern oder PC an anderen Port/Switch, `ipconfig` prüfen), Nemo am PC läuft → Handy „Jetzt abgleichen“: nach höchstens ein paar Sekunden „Abgeglichen“, ohne neu zu koppeln; nächster Abgleich ist wieder sofort (neue Adresse gemerkt). Gegenprobe: Gäste-WLAN oder Netz mit Client-Isolation → ruhige Zeile, kein Rot, kein zweiter Versuch innerhalb von 30 s. ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H10. _Handy und PC:_ ToDo am Handy anlegen und auf morgen planen: am PC erscheinen ToDo und Planer-Tag gleich; am PC erledigen, am Handy ist es erledigt. ☐
