[English](google.md) | **Deutsch**

# Google: deine eigene Client-ID (Kalender und Mail)

Nemo kann deine Google-Kalender zeigen und deine Mail lesen (Modul Mail, Suche nach Rechnungen, Abos, Terminen und Verträgen). Es bringt **keinen eigenen Google-Schlüssel** mit: Du legst einmal in deinem eigenen Google-Konto eine kostenlose „App“ an, und Nemo meldet sich darüber an. So läuft nichts über ein fremdes Konto, und du bestimmst, was erlaubt ist. Funktioniert vorerst nur in der **Windows-App** (die Anmeldung braucht eine Loopback-Adresse auf deinem PC); die Verbindung selbst ist noch in Arbeit.

Einmalig ein paar Minuten:

1. Öffne die [Google Cloud Console](https://console.cloud.google.com/) und melde dich mit dem Google-Konto an, dessen Kalender und Mail du nutzen willst. Lege ein **neues Projekt** an (Name frei, zum Beispiel „Nemo“).
2. Öffne **APIs & Services → Library**, suche **Google Calendar API** und **Gmail API** und klicke bei beiden auf *Enable*. Aktiviere nur, was du nutzen willst: Ohne Gmail API geht keine Mail, ohne Calendar API kein Kalender.
3. Richte den **Zustimmungsbildschirm** ein (in neueren Konsolen *Google Auth Platform*): Typ **Extern**, App-Name frei, deine eigene E-Mail-Adresse als Kontakt. Unter *Zielgruppe* (ältere Konsolen: *Testnutzer*) **trage dein eigenes Google-Konto ein**. Ein nicht veröffentlichtes Projekt funktioniert nur für die dort eingetragenen Konten.
4. Öffne **Credentials → Create credentials → OAuth client ID**, wähle den Typ **Desktop app**, Name frei. Kopiere die **Client-ID** und das **Client-Secret**. Für Desktop-Apps verlangt Google auch das Secret, behandelt es aber nicht als vertraulich.
5. In Nemo: *Einstellungen → Verbindungen → Google*, beide Werte einfügen und **Speichern**. Beide bleiben auf diesem Gerät im Geheimnisspeicher deines Systems und sind nie Teil eines Backups oder einer Synchronisierung.
6. Wähle, was Nemo darf (siehe unten), und klicke **Verbinden**. Der Browser öffnet Google. Weil deine App nicht von Google geprüft ist, erscheint eine Warnung („Google hat diese App nicht überprüft“): Das ist deine eigene App, klicke auf *Erweitert* und fahre fort. Erlaube den Zugriff; danach zeigt Nemo deine Kalender oder deine Mail.

## Was Nemo darf

Die Berechtigungen wählst du vor dem Verbinden je Funktion und kannst sie später ändern:

- **Kalender:** Termine deiner Google-Kalender anzeigen. Nur lesen.
- **E-Mails:** Mail im Modul Mail lesen und auf Wunsch nach Rechnungen, Abos, Terminen und Verträgen suchen. Nur lesen.
- **Mail verwalten** (standardmäßig aus): als gelesen markieren, archivieren, beschriften, in den Papierkorb verschieben, Entwürfe speichern – jeweils erst nach deiner Bestätigung, nichts wird endgültig gelöscht. Hinweis: Mit dieser Berechtigung erlaubt Google technisch auch das Senden; Nemo sendet trotzdem nur mit eingeschaltetem „Mail senden“ und nach deiner Bestätigung.
- **Mail senden** (standardmäßig aus): neue Mails, Antworten und Weiterleitungen in deinem Namen senden, nur wenn du „Senden“ bestätigst, mit kurzer Zeit zum Zurücknehmen.

„Berechtigungen dieser Verbindung“ (im Einrichtungsassistenten, Schritt *Konten verknüpfen*) listet die genauen Google-Berechtigungen je Funktion. Fehlt später eine Berechtigung, nutze **Neu anmelden**.

## Gut zu wissen

- **„Testing“ läuft nach 7 Tagen ab.** Steht dein Projekt auf dem Zustimmungsbildschirm im Status *Testing*, beendet Google die Anmeldung nach 7 Tagen. Stelle das Projekt auf **In Produktion** („Publish app“), damit du dich nicht jede Woche neu anmelden musst. Für den eigenen Gebrauch musst du es nicht zur Prüfung einreichen; die Warnung aus Schritt 6 bleibt.
- **Mehrere Konten** sind möglich: *Weiteres Konto hinzufügen* in der Google-Karte. Sie teilen sich dieselbe Client-ID.
- **Trennen** widerruft den Zugriff bei Google und löscht die gespeicherten Anmeldedaten von diesem Gerät. Deine eigene Google-App bleibt bestehen; du kannst sie in der Cloud Console löschen.
- **Was das Gerät verlässt:** nur Aufrufe an Google, für die Berechtigungen, die du gegeben hast. Von deiner Mail liest Nemo für die Suche Absender, Betreff, Datum und die Vorschauzeile; den Text einer Mail nur, wenn du sie öffnest. Der Mailtext wird von der Suche nie gespeichert und nie an eine KI gesendet.
- **Fehler:** „Der Dienst kennt diese Client-ID nicht“ bedeutet einen Tippfehler oder einen gelöschten Client; trage die ID neu ein. „Zugriff blockiert“ auf der Google-Seite: Schritt 3 – dein Konto muss in der Liste der Testnutzer stehen.

Auf dem Handy und im Browser funktioniert die Anmeldung nicht; Termine kommen dort per Synchronisierung oder per Kalender-Abo (ein iCalendar-Link, ohne Anmeldung).

Dazu: [Module](modules.de.md) · [Datenschutz und Sicherheit](security.de.md) · [Spotify](spotify.de.md) (gleiche Idee, eigene Client-ID)
