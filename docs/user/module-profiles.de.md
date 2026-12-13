[English](module-profiles.md) | **Deutsch**

# Modulporträts

Kurze Porträts von Modulen, die die [Modulübersicht](modules.de.md) in einer Zeile aufführt. Jedes sagt, wofür das Modul da ist, wo die wichtigen Dinge liegen und was dein Gerät verlässt (meist nichts). Module schaltest du in der Modulbibliothek ein und aus.

## Vorräte

Was im Kühlschrank, im Tiefkühler und im Vorratsschrank liegt, mit Anzahl, Einheit und einem optionalen **Haltbar bis**-Datum. Standardmäßig aus.

- Die Seite filtert nach **Alle**, **Läuft bald ab** und **Nachkaufen**. **Vorrat eintragen**, oder einen Barcode mit der Kamera **Scannen** (oder die Nummer eintippen).
- Gib einem Vorrat eine Anzahl bei „Nachkaufen ab“, dann landet er auf der Einkaufsliste, wenn er knapp wird; **Auf die Einkaufsliste** schickt, was du auswählst. Dafür braucht es das Modul **Listen**.
- Haltbarkeitsdaten erscheinen im Kalender und als Erinnerung (Standard: 1 Tag vorher, um 18:00 Uhr); „läuft bald ab“ beginnt 3 Tage vorher. Alles lässt sich in den Einstellungen des Moduls ändern.
- Nichts geht ins Netz.

## Routinen

Wiederkehrende Abläufe zum Abhaken – morgens, abends, Wochenputz, Wocheneinkauf – ohne Rückstand, der sich anhäuft. Bei Neuinstallationen an.

- **Routine eintragen**, oder mit **Womit anfangen?** eine Vorlage wählen. Lege fest, wie oft (jeden Tag, an bestimmten Tagen, einmal pro Woche, alle zwei Wochen, einmal im Monat), zu welcher Tageszeit, welche Schritte, welcher Raum und wer sich abwechselt (einfache Namen).
- **Dran** zeigt, was heute ansteht, **Alle nach Raum** den Rest. **Los** führt dich Schritt für Schritt durch den Ablauf; **Später** schiebt ihn auf, ohne dass dir etwas angekreidet wird.
- Eine Routine kann im [Planer](modules.de.md) erscheinen und dich erinnern (die Ruhezeit gilt). Ziele zum Zählen („8 Gläser“) gehören zu den **Gewohnheiten**.
- Nichts geht ins Netz.

## Feeds

Die Nachrichten, Blogs und Podcasts, denen du folgst, an einem Ort. Standardmäßig aus.

- **Feed eintragen:** suchen, eine Adresse einfügen oder aus dem **Startkatalog** wählen (deutsch oder englisch; Nachrichten, Technik, Wissenschaft, Sport, Gaming, Regional). Sortiere Feeds in Gruppen; **Als OPML exportieren** nimmt sie mit woandershin ([Import aus einer anderen App](modules.de.md)).
- Feeds laden **nur, wenn du es willst**: beim Öffnen eines Feeds, bei **Aktualisieren** oder bei **Ansehen** während des Eintragens. Nie im Hintergrund, und gespeichert wird nur die Liste der Feeds; die Schlagzeilen bleiben im Arbeitsspeicher.
- **In die Merkliste** legt den Link eines Artikels in die **Merkliste**.
- In der Windows- und der Android-App fragt die App den Server des Feeds direkt ab; im Browser läuft die Anfrage über deinen eigenen [Sync-Server](sync.de.md), und ohne ihn sagt Feeds, dass es die App oder einen Server braucht.

## Fitness (in Arbeit)

Ein grobes Protokoll für Training (Übungen, Sätze, Wiederholungen, Kilogramm) und Essen (Kilokalorien). Standardmäßig aus; kein Coach.

- Reiter **Training**, **Essen** (versteckt, wenn du das Erfassen von Kalorien ausschaltest), **Woche**, **Übungen**. **Einheit eintragen** oder **Einheit starten** für die Live-Ansicht mit Pausen-Timer zwischen den Sätzen (Standard 90 s, leises Ende, 0 = kein Timer).
- Der **Trainingsplan** legt Einheiten auf Wochentage, mit Vorlagen; geplante Einheiten erscheinen im Planer und im Kalender. Das **Tagesziel** schätzt ein Kilokalorienziel; es wird nur gespeichert, wenn du eines festlegst.
- Die Schnellerfassung versteht „training Bankdrücken 3×8 60“ und „kcal 650 Döner“.
- Nichts geht ins Netz.

## Uhr (in Arbeit)

Die Zeit anderswo: Trag Orte ein und sieh immer ihre Uhrzeit, den Zeitunterschied und ob es dort Nacht, Morgen, Tag oder Abend ist. Standardmäßig aus.

- **Ort eintragen** durchsucht eine eingebaute Liste von Städten und Zeitzonen, ohne Internet. Pro Ort: bearbeiten, verschieben, entfernen, „Erinnern um …“ und die Arbeitszeit dieses Ortes.
- **Planen** findet Stunden, die überall passen (deine Arbeitszeit ist standardmäßig 9–17 Uhr), und legt einen Termin im Kalender an. **Timer** öffnet den Timer aus den Werkzeugen.
- Optional **Wetter bei Orten zeigen** (aus): schickt die auf etwa 10 km gerundete Position jedes Ortes, nie den Namen, an open-meteo.com, höchstens einmal pro Stunde und Ort und nur, solange die Uhr-Seite offen ist. Dafür muss auch „Wetter auf der Übersicht“ unter *Einstellungen → Verbindungen → Wetter* eingeschaltet sein.

## Wetter

Eine Seite für das Wetter an deinem Ort: jetzt, die nächsten Stunden, sieben Tage, Luft und Pollen, Mond und Himmelsereignisse, eine Wochenendzeile und eine Karte „Regen in den nächsten zwei Stunden“. Standardmäßig an, aber sie fragt nichts ab, bis du einen Ort wählst.

- Ort und Schalter findest du unter *Einstellungen → Verbindungen → Wetter*: „Wetter auf der Übersicht“, „Amtliche Warnungen (Deutschland)“, „Mond und Himmelsereignisse“ und das Bild im Kopf („Bild im Wetter-Kopf“, mit Bewegung, als Standbild oder schlicht). **Ort eintragen** speichert bis zu vier weitere Orte als Chips.
- Moduleinstellung „Bei Unwetter benachrichtigen“ (aus): eine Benachrichtigung bei Sturm, Starkregen, Glätte, Hitze oder Frost an deinem Hauptort – aus der Vorhersage berechnet, **keine** amtliche Warnung; sie funktioniert, solange die App läuft.
- Was das Gerät verlässt, steht in [Sicherheit und Datenschutz](security.de.md): open-meteo.com (der Ortsname beim Suchen, danach die gerundete Position, etwa alle 30 Minuten, solange die Übersicht oder die Wetterseite offen ist), der Deutsche Wetterdienst für amtliche Warnungen (nur wenn dein Ort in Deutschland liegt) und eine allgemeine NOAA-Datei für das Polarlicht (kein Ort wird gesendet).

## Browser (in Arbeit, Windows- und Android-App)

Ein einfacher Browser mit Tabs, Lesezeichen und privatem Modus. Er ist nicht für Online-Banking gedacht – nimm dafür den Systembrowser. Standardmäßig aus.

- **Windows-App:** eingebauter Browser mit Tabs, einem **Privat**-Tab, dem **Lesemodus**, Verlauf, Zoom und einem Werbe- und Tracker-Blocker (an; pausiere ihn pro Seite oder füge Regeln hinzu). Die Startseite zeigt Lesezeichen und zuletzt besuchte Seiten. **In Merkliste speichern**, **Als Notiz speichern**, **Im Systembrowser öffnen**.
- **Android-App:** Adressen öffnen im Browser des Geräts; Nemo behält nur Lesezeichen und Verlauf.
- Einstellungen: Suchmaschine (standardmäßig DuckDuckGo; Startpage, Brave Search, Ecosia oder eine eigene), Verlauf speichern (an), vor unverschlüsselten HTTP-Seiten warnen (an), Vorschaubilder für Tabs (aus). **Browserdaten löschen** entfernt Cookies, Cache, Webseitendaten und Vorschaubilder und schließt alle Tabs; Lesezeichen und Verlauf bleiben.
- Lesezeichen, Verlauf und Vorschaubilder bleiben auf diesem Gerät und werden nicht synchronisiert. Beim Surfen werden die Seiten kontaktiert, die du besuchst; der Lesemodus lädt die Seite noch einmal ohne Anmeldung und ohne Cookies. Eine Datei, die eine Seite anbietet, kann in die **Downloads** gehen.

## Downloads und Torrent (Windows-App)

Ein Download-Manager: Fortschritt, Pausieren und Fortsetzen, Tempolimit und Prüfsummen-Vergleich. Er speichert nur in Ordnern, die du auswählst, und öffnet nie etwas von selbst. Bei Neuinstallationen der Windows-App an.

- **Download eintragen:** Adresse, Ordner, optional eine SHA-256- oder SHA-512-Prüfsumme. Bereiche **Kommt an**, **Nicht angekommen**, **Angekommen**; filtere nach **Aus dem Netz** und **Vom Handy** (Dateien, die über den [Austausch](exchange.de.md) kamen). Pro Datei: **Im Ordner zeigen**, **Prüfsumme vergleichen**, **Zu Unterlagen …**, aus der Liste entfernen oder mit der Datei löschen. Adressen in deinem Heimnetz oder auf diesem PC werden abgelehnt.
- **BitTorrent auf diesem PC** ist **standardmäßig aus**, ein Schalter auf der Downloads-Seite, der nur für diesen PC gilt und nicht synchronisiert wird. Zuerst kommt ein Hinweis: Solange es an ist, lädst du beim Herunterladen zugleich hoch, und andere im Torrent-Netz sehen deine IP-Adresse und was du lädst. Nemo sucht nichts und empfiehlt keine Seiten; du fügst Magnet-Links oder `.torrent`-Dateien hinzu, die du schon hast.
- Limits für Tempo und Upload; „Teilen beenden bei diesem Verhältnis“ (standardmäßig 1) oder nach einer bestimmten Zeit.
- „IP-Adresse anzeigen“ fragt api.ipify.org ab, nur wenn du darauf klickst.

## Gerätestatus

Eine Seite über **dieses Gerät**: Backup, Sync, Speicher und Updates, dazu ein Steckbrief. Bei Neuinstallationen an. Sie ändert nichts; jede Zeile führt zur passenden Einstellung.

- Die Zahl oben zählt die Zeilen, die **einen Blick brauchen**. Karten für **Backup** (mit dem nächsten Backup), **Sync** (mit dem Heimnetz), **Speicher** und **App**. **Backup herunterladen** gibt dir die Backup-Datei.
- **Windows-App:** zusätzlich Live-Werte (Prozessor, Arbeitsspeicher, Netzwerk, Akku, Laufwerke), alle drei Sekunden gelesen und nur, solange die Seite offen ist; du kannst das anhalten. Ein Link führt zu **Dieser PC** zum Aufräumen. **Android:** Fakten über das Handy.
- Die Seite sendet nichts.

## Abos

Abos und wiederkehrende Zahlungen: die nächste Abbuchung, die Kündigungsfrist, die Summe pro Monat und pro Jahr und das Ende einer Probezeit. Standardmäßig an.

- **Abo eintragen:** Preis, Intervall, „Kündigungsfrist (Tage vor Abbuchung)“, „Probezeit endet am“, Art des Dienstes, bezahlt mit. Die Liste sortiert nach **Fällig**, **Pro Jahr** oder **Name**; der Reiter **Übersicht** zeigt die Summen, **Nächste 30 Tage**, was ansteht.
- **Kündigen …** führt dich durch das Beenden; dazu **Pausieren**, **Als kaum genutzt markieren** und der Preisverlauf. Eine Preiserhöhung wird einmal angekündigt.
- Erinnerungen vor dem Ende der Kündigungsfrist und vor dem Ende einer Probezeit (standardmäßig 3 Tage, 09:00 Uhr) kommen als Benachrichtigung; Fristen erscheinen auch im Planer und im Kalender.
- **Finanzen** zählt Abos bei „Was noch kommt“ und kann die Abbuchungen als Ausgaben buchen (Einstellung „Abo-Abbuchungen als Ausgabe buchen“, standardmäßig aus). Ein Bankdatei-Import kann „Im Abo übernehmen?“ anbieten.
- Nichts geht ins Netz.

## Rechnungen

Offene Rechnungen mit Empfänger, Betrag, Fälligkeit und Verwendungszweck. Standardmäßig an; braucht **Finanzen**.

- Reiter **Offen**, **Bezahlt**, **Alle**, **Überblick** (Frist vorbei, bezahlt pro Monat und pro Empfänger), mit Suche und Mehrfachauswahl. **Rechnung eintragen**, auf Wunsch monatlich, vierteljährlich oder jährlich wiederkehrend.
- **Als bezahlt markieren** (Teilzahlungen sind möglich) bucht die Ausgabe in den Finanzen – außer es gibt schon eine passende Buchung. Einstellung „Bezahlte Rechnung als Ausgabe buchen“ (an).
- IBAN und BIC mit **Zahlungsdaten kopieren**; **PDF oder Foto anhängen** – die Datei bleibt auf diesem Gerät. Eine Mail, in der du eine Rechnung gefunden hast, lässt sich von der Rechnung aus wieder öffnen.
- Erinnerung vor der Fälligkeit (standardmäßig 2 Tage, 09:00 Uhr); offene Rechnungen erscheinen im Planer als „… bezahlen“ und im Kalender.
- Nichts geht ins Netz.
