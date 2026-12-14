# Google

_Konten nötig (Google, Spotify, Ko-fi) · [index](../../MANUAL-TESTS.md)_


### Verbindungen, Kalender, Kontoauszug (Phase 13, Schritt 3)

Braucht ein echtes Google-Konto bzw. eine echte Bankdatei – bitte nur mit eigenen Daten, nichts davon in den Chat kopieren:
GV-C1. _Kalender-Abo (ICS):_ Einstellungen → Verbindungen → Kalender-Abo: „Geheime Adresse im iCal-Format" deines Google-Kalenders eintragen. Im Browser (PWA) braucht das den Sync-Server (Proxy), in der Windows-App geht es direkt. Termine erscheinen im Kalender mit Badge „Extern", sind nur lesbar; Adresse entfernen → Termine verschwinden. ☐
GV-C2. _Google-Login (nur Windows-App):_ eigene Client-ID/Secret eintragen (siehe unten), „Verbinden" → der Browser öffnet die Google-Anmeldung → nach „Zulassen" erscheint die Seite „Die Anmeldung ist abgeschlossen" und die Karte zeigt „Verbunden". Bei einer unverifizierten App zeigt Google eine Warnung („Google hat diese App nicht überprüft" → „Erweitert" → „… öffnen"). ☐
GV-C3. _Kalender-Sync:_ nach dem Login erscheint die Liste deiner Kalender (nur der Hauptkalender ist angehakt); „Jetzt abgleichen" holt die Termine. Termin in Google ändern/löschen → nach „Jetzt abgleichen" (oder spätestens nach 30 min) auch hier. Zeiten stimmen (Zeitzone!), ganztägige und mehrtägige Termine ebenfalls. ☐
GV-C4. _Ablauf des Tokens:_ Status „Testing" in der Google Cloud Console → nach 7 Tagen zeigt die Karte „Abgelaufen" + „Neu anmelden"; lokale Termine bleiben. („In Produktion" vermeidet das.) ☐
GV-C5. _Gmail-Scan:_ Feature „E-Mails" einschalten (neuer Login mit mehr Rechten), dann in Rechnungen/Abos/Unterlagen/Kalender „… aus E-Mails erkennen" → Zeitraum wählen → Vorschau prüfen. Es darf nur passieren, was du bestätigst; der Vorschau-Text nennt „N Mails gelesen (Absender, Betreff, Datum, Vorschauzeile)". Prüfe, ob die Erkennungsquote brauchbar ist (Heuristiken sind auf erfundenen Beispielen getestet, nicht auf echten Mails). ☐
GV-C6. _Trennen:_ „Trennen" → Dialog „Termine behalten / löschen"; danach ist der Zugriff in deinem Google-Konto unter „Sicherheit → Drittanbieter-Zugriff" verschwunden. ☐

### E-Mail lesen (Modul „E-Mail“, `feat/mail-read`) – nur mit echtem Google-Konto auf Windows prüfbar

ML-M1. In Einstellungen → Verbindungen Google verbinden, Funktion „E-Mails" einschalten; Modul „E-Mail" in der Bibliothek aktivieren. Der Posteingang zeigt deine Threads, die Ordnerliste (Posteingang, Markiert, eigene Labels) hat Ungelesen-Zahlen. ☐
ML-M2. Suche mit Gmail-Syntax (`from:… has:attachment newer_than:7d`) liefert dasselbe wie in Gmail. ☐
ML-M3. Eine HTML-Mail öffnen (Newsletter): Bilder sind blockiert („N externe Bilder blockiert"), „Bilder laden" lädt sie; ein Link öffnet im Standardbrowser, nicht im Fenster. Prüfe, dass die Mail im Gmail-Web weiterhin **ungelesen** ist (Nemo ändert nichts). ☐
ML-M4. Anhang herunterladen und öffnen (PDF, Bild). Mail mit eingebettetem Logo (`cid:`) zeigt das Logo. ☐
ML-M5. Zweites Google-Konto hinzufügen (Verbindungen → „Weiteres Konto hinzufügen"): im Mail-Modul erscheint eine Kontoauswahl. ☐
ML-M6. Netz aus: die zuletzt gesehenen Köpfe erscheinen mit dem Hinweis „Kein Netz". Token widerrufen (Google-Kontoeinstellungen): Hinweis „abgelaufen" mit Link zu den Verbindungen. ☐
ML-M7. Mail-Einstellungen → „Zwischenspeicher leeren"; danach ist die Liste erst nach dem Laden wieder gefüllt. Der Cache ist nicht im Sync (zweites Gerät zeigt nichts davon) und nicht im Backup. ☐
ML-M8. Das HTML-Fenster funktioniert im Windows-Fenster (WebView2) wie im Browser: Mail wird angezeigt, kein Skript läuft. ☐
ML-M9. (Paket 2, `feat/mail-link`) Eine echte Rechnungsmail öffnen → „Aus dieser Mail anlegen" → Rechnung: Empfänger, Betrag und Fälligkeit sind vorbefüllt (stimmen sie bei deinen Mails?). Es wird erst mit „Rechnung eintragen" etwas angelegt; die Rechnung enthält den Link zur Mail (öffnet die Mail im Browser). ☐
ML-M10. Dasselbe für Termin (Datum/Uhrzeit aus einer Einladung), ToDo, Erinnerung (morgen 9:00), Merkliste, Notiz. Bei der Notiz kommt der Mailtext nur mit dem Häkchen hinein. In der Mail steht danach „Aus dieser Mail angelegt" mit Link in das Modul; löschst du den Eintrag, verschwindet der Verweis. ☐
ML-M11. (Paket 3, `feat/mail-write`) Verbindungen → Google: „E-Mails verwalten" und „E-Mails senden" sind aus, jede mit Erklärung. Nur „verwalten" einschalten, „Neu anmelden": Google zeigt die zusätzliche Berechtigung an. Im Mail-Modul erscheinen Archivieren, Papierkorb, „Weitere Aktionen"; Antworten und „Neue Mail" nur mit Entwurf (kein Senden-Knopf). ☐
ML-M12. Als gelesen/ungelesen markieren wirkt sofort (in Gmail prüfen) und lässt sich in den 6 s zurücknehmen. Archivieren, Label setzen, Papierkorb fragen vorher; „Rückgängig" holt den Verlauf zurück (Papierkorb: auch in Gmail wieder im Posteingang). ☐
ML-M13. „E-Mails senden" zusätzlich einschalten, neu anmelden. Neue Mail an dich selbst: „Weiter zum Senden" → Prüfansicht → „Senden bestätigen" → 10 s Wartefenster: „Zurückziehen" bringt den Text zurück (nichts gesendet, in Gmail prüfen); beim zweiten Mal bis zum Ende warten, die Mail kommt an. Antworten bleibt im selben Verlauf (Gmail zeigt es als Antwort), Umlaute und Anhang (PDF, Bild) kommen richtig an. ☐
ML-M14. Entwurf speichern → erscheint in Gmail unter „Entwürfe"; im Mail-Modul „Entwurf bearbeiten", ändern, speichern (kein zweiter Entwurf), senden (der Entwurf verschwindet). ☐
ML-M15. Berechtigung in den Google-Kontoeinstellungen widerrufen: jede Aktion meldet „Dafür fehlt eine Berechtigung" mit Link zu den Verbindungen, es wird nichts geändert oder gesendet. ☐
ML-M16. (Paket 4, `feat/mail-notify`) Modul-Einstellungen E-Mail: „Bei neuen Mails benachrichtigen" ist aus. Einschalten (Windows-Benachrichtigungen für Nemo erlauben), Abstand 5 Minuten. Nach dem ersten Nachsehen kommt **keine** Meldung für alte Mails. Schick dir eine Mail: nach spätestens 5–6 Minuten erscheint „1 neue E-Mail" (ohne Absender, ohne Betreff). Mit „Absender zeigen" steht der Name dabei. ☐
ML-M17. Mail anderswo lesen, bevor die Meldung kommt: es kommt keine. Mehrere Mails in einem Abstand: eine Meldung mit der Anzahl. In den Ruhezeiten (Einstellungen → Benachrichtigungen) kommt sie erst nach deren Ende. Nur die gewählten Labels zählen (Dialog „Mail-Einstellungen" → Labels). Bei ausgeschalteter App/Netz kommt nichts, und es entsteht kein Stau von Meldungen beim Wiedereinschalten (höchstens eine). ☐
ML-M18. Einstellungen → Mail → „Lokales Modell darf Mails lesen" einschalten, ohne geladenes Modell: „Kurz zusammenfassen" zeigt „Kein lokales Modell bereit" mit Link zu den KI-Einstellungen, es geht nichts ins Netz. Eingebautes Modell laden: Zusammenfassung erscheint, Hinweis „Wird nicht gespeichert", nach „Schließen" und Neuöffnen ist sie weg. ☐
ML-M19. Nur Ollama auf `localhost` konfiguriert: Zusammenfassung funktioniert. Ollama-Eintrag auf eine LAN-Adresse oder Cloud-Preset: keine Antwort, Hinweis „Kein lokales Modell bereit"; im Netzwerk-Mitschnitt keine Anfrage an einen fremden Host. „Aus dieser Mail anlegen" → „Vorschlag vom lokalen Modell": Feld ändert sich erst nach „Übernehmen". ☐
ML-M20. (Planer-Hub S1, `feat/links-invoice-mail`) _Mahnkette mit echtem Gmail-Konto (Windows-App):_ In der Mail-Liste unter einer echten Rechnungsmail „Anlegen“ (ein Tipp). Rechnungen → die Rechnung: „Aus Mail“ nennt den Betreff, ein Klick öffnet die Mail in Nemo; die Notiz enthält keine Mail-Adresse und keinen Link mehr. Zurück in der Mail steht „Aus dieser Mail angelegt · Rechnung: …“ und öffnet genau diese Rechnung (nicht nur die Seite). Unter einer echten Mahnung zur selben Rechnung „Mahnung vermerken“ (ein Tipp): die Rechnung zeigt „Mahnung aus Mail vom <Tag>“, Betrag und Fälligkeit der Rechnung sind unverändert; mit eingeschaltetem Planer steht in der Rechnung „Im Plan“ mit dem Tag (Klick öffnet den Planer), die Plan-Zeile nennt „Mahnung · <neuer Betrag> bis <neue Frist>“. „Rückgängig“ im Hinweis nimmt Mahnstufe und Verknüpfung zurück. _Zweites Gerät:_ nach dem Sync zeigt ein zweiter PC (gleiches Gmail-Konto verbunden, Mail nie dort angelegt) dieselbe Rechnung mit „Aus Mail“ und in der Mail „Aus dieser Mail angelegt“; ohne die Mail im dortigen Zwischenspeicher und auf dem Handy steht der Betreff mit „Nicht auf diesem Gerät.“ und „Im Browser öffnen“ (öffnet Gmail, ohne Adresse im Link). Adresse `/invoices?open=<Id>&do=pay` von Hand öffnen: nur der Dialog „… bezahlt?“ erscheint, bezahlt ist erst nach „Bezahlt“. ☐

### Einrichtungsassistent

EA-E5. _Google-Verbindung im Assistenten (Windows):_ Schritt „Konten verknüpfen“ → Anmeldung starten und im Browser abbrechen bzw. den Assistenten schließen: kein Token gespeichert, Status bleibt „Nicht verbunden“. ☐

### Sprachen (App auf Deutsch und Englisch; es/fr/pt-BR eingefroren)

- **SP-S4 – native Texte (Windows):** Google-Anmeldung abschließen → die Ergebnisseite im Browser erscheint in der Browsersprache; ohne WebView2 erscheint der Hinweis in der Windows-Sprache.

### Wissen, Medien, Dienste (Branch `feat/knowledge-media-depth`) – nur auf Geräten prüfbar

- **W1 E-Mail echt (Windows):** mit einem echten Gmail-Konto (`mail-modify` an): ab 1200 px stehen Ordner, Liste und Lesebereich nebeneinander; „Als gelesen markieren“ und „Archivieren“ aus dem Zeilenmenü, „Rückgängig“ im Hinweis; Suchfeld schlägt frühere Suchen und Absender vor. ☐

### Automatisierungen (Handtest)

- AU5 · Mail-Konto verbunden und „Neue Mails melden“ an, Vorlage „Rechnung per Mail“ ein: eine Rechnungs-Mail erzeugt unter „Vorschläge“ einen Eintrag; „Prüfen“ zeigt die Vorschau, erst „Eintragen“ speichert.

### Identität v3: Medien und Dienste (Paket 3) – nur von Hand prüfbar

- **MD1 Mail-Spalten (Windows-App):** E-Mail mit verbundenem Konto: bei breiter Seite stehen Ordner, Liste und Lesefenster nebeneinander, beim Verkleinern des Fensters oder Einblenden der Seitenleiste wechselt es zur Liste mit Mail darüber; der offene Ordner ist ein gefüllter Chip.
- **MD2 Umschlag:** der Umschlag im Kopf zeigt keine Zahlen und keinen Mailtext; die Briefmarke daneben trägt die Zahl der ungelesenen Mails.
