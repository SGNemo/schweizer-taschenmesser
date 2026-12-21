[English](ai-assistant.md) | **Deutsch**

# Suche, KI-Assistent und KI-Import

## Suche und KI-Assistent

Strg+K (Handy: das Suchfeld oben) öffnet die Suche: springen, in allen Modulen suchen und Fragen stellen.
Freien Text, der keine Frage ist, übergibt Enter an „Neu eintragen“; mit „?“ am Anfang oder Ende stellst du ihn als Frage.

- **Lokal, ohne Kosten:** einfache Fragen versteht die App selbst – „Was steht heute an?“, „Termine morgen“, „offene Rechnungen“,
  „überfällige Aufgaben“, „Kontostand“, „Was kosten meine Abos?“, „Wie viel muss ich noch bezahlen?“, „suche Zahnarzt“.
  Kurze Stichworte starten die Volltextsuche.
- **Mit KI (optional):** komplexere Fragen („Wie viel habe ich im September für Lebensmittel ausgegeben?“) und Sätze wie
  „Erinnere mich jeden 1. an Miete“ kann die App an KI-Anbieter geben. _Einstellungen → KI_: Anbieter hinzufügen –
  **Claude**, **OpenAI**, **Google Gemini**, **Groq**, **OpenRouter** (auch kostenlose Modelle), **Mistral**, **Ollama** (lokal) oder ein
  eigener OpenAI-kompatibler Server. Mehrere Anbieter werden **der Reihe nach** gefragt (lokal → kostenlos → bezahlt, per Pfeiltasten
  änderbar); ist einer erschöpft, gestört oder abgelehnt, springt der nächste ein. Pro Anbieter lassen sich Limits (Anfragen pro Tag, Kosten
  pro Monat) und Preise einstellen; die Einstellungen zeigen Anfragen, Fehler, Ersatz-Einsätze und geschätzte Kosten. „Verbindung testen“
  prüft einen Anbieter mit einer Minimal-Anfrage. Kostenlose Anbieter nutzen Eingaben teils für Training – die App weist darauf hin.
  In der installierten App (Windows/Android) gibt es keine CORS-Einschränkung; im Browser hängt die Erreichbarkeit vom Anbieter ab.
- **Datenschutz:** an die Anbieter gehen nur deine Frage, das heutige Datum und eine kurze Beschreibung der aktiven Module – **niemals deine
  Daten** (und nie der Passwort-Tresor „Passwörter“). Das Modell wählt nur eine strukturierte Abfrage; sie wird lokal geprüft und ausgeführt.
  API-Schlüssel bleiben verschlüsselt in der Datenbank dieses Geräts (nicht synchronisiert, nicht im Backup).
- **Kosten im Blick:** identische Fragen am selben Tag kommen aus dem Cache (0 Token); Verbrauch pro Antwort und insgesamt steht in der Antwort
  bzw. den Einstellungen.
- **Eintragen nur mit Bestätigung:** schlägt die KI einen neuen Eintrag vor, zeigt die App ihn erst an; gespeichert wird nach „Eintragen“.

## Eintragen per KI

Schreibe einfach in die Leiste, was du eintragen willst – zum Beispiel „Rechnung Stadtwerke 89,90 € fällig 15.10.“, „Abo Netflix 12,99 monatlich ab 1.11.“, „Lösche das Abo Spotify“ oder „Markiere die Stadtwerke-Rechnung als bezahlt“. Mehrere Einträge trennst du mit Zeilenumbruch oder Semikolon.

- **Immer erst eine Vorschau:** Felder lassen sich ändern, bei Änderungen und Löschungen siehst du Vorher/Nachher, fehlende Angaben fragt die Vorschau ab. Gespeichert wird erst mit „Eintragen“ (Enter), „Rückgängig“ im Hinweis macht alles wieder rückgängig.
- **Kostet fast nichts:** Zuerst versuchen feste Regeln den Satz zu verstehen (0 Token, nichts verlässt das Gerät). Nur wenn das nicht reicht und du es erlaubst, wird ein KI-Anbieter gefragt – mit dem Satz, dem Datum und den Feldnamen der Module, nie mit deinen Einträgen. Die Statistik unter _Einstellungen → KI_ zeigt, woher jede Antwort kam.
- **Steuerbar:** unter _Einstellungen → KI → Eintragen per KI_ global und pro Modul ausschaltbar. Im Modul gibt es oben „Mit KI eintragen“. Der Passwort-Tresor ist nie dabei.
- **Dein Claude-Abo:** Anthropic erlaubt Abo-Zugänge nur in Claude Code und claude.ai, nicht in anderen Apps. Wenn du dein Abo nutzen willst, lass Claude Code auf deinem PC Nemo befüllen (siehe unten).
- **Plan-Sätze bleiben im Planer:** „Donnerstag frei“ oder „schieb Steuer auf Freitag“ sagst du im Feld auf der Planer-Seite, nicht in der Leiste (dort werden sie ein ToDo). Feste Regeln lesen sie zuerst; in der Windows-App mit heruntergeladenem lokalem Modell bekommt ein Satz, den die Regeln nicht lesen können, dieses Modell – es sieht nur die Dinge deines Plans (Titel, Minuten, Priorität, Frist, geplanter Tag) und verlässt das Gerät nie; die Vorschau sagt dann „Vom lokalen Modell gelesen – bitte prüfen“. Esc bricht das Warten ab; nach „Verwerfen“ fragt derselbe Satz das Modell nicht noch einmal. Dein Plan erreicht nie die Suche oder die Assistenten-Leiste. In einem Chat hakst du den Planer selbst an, über den Modul-Knopf unter dem Nachrichtenfeld, oder du öffnest ihn über das Planer-Menü „Mit KI planen …“ (der Chat sieht dann den Planer); bei einem Cloud-Anbieter siehst du das Nachgeschlagene, bevor es dorthin geht, beim lokalen Modell bleibt es auf dem Gerät. Nachgeschlagene Daten werden bei späteren Fragen nicht wiederholt; wechselst du einen Chat vom lokalen Modell zu einem Anbieter, werden für das lokale Modell nachgeschlagene Daten nicht an den Anbieter gesendet. Blocker-Namen und Tagesnotizen sind nur dabei, wenn du sie einschaltest. Geschrieben wird erst, wenn du in der Vorschau „In den Planer übernehmen“ drückst, und es lässt sich rückgängig machen; mit „KI abschalten“ arbeiten die Regeln weiter wie bisher.

## Daten per KI importieren

Vorhandene Daten muss man nicht abtippen: Eine KI (Claude Code, ChatGPT …) liefert sie im Format der App, du bestätigst eine
Vorschau. In der Windows-App über eine lokale, abgesicherte Schnittstelle (_Einstellungen → Lokale Schnittstelle_, standardmäßig aus),
überall sonst per „JSON einfügen“ im Import-Assistenten. Anleitung, Beispiele und fertiger Prompt:
[`docs/AI-IMPORT.de.md`](../AI-IMPORT.de.md).

## Lokales Modell bekommen

Das eingebaute lokale Modell läuft nur auf deinem Gerät, offline und kostenlos. Ob du es hast, steht unter _Einstellungen → KI → Lokales Modell_:

- **Windows-App:** Der Abschnitt zeigt den nächsten Schritt – zuerst zwei, drei empfohlene Modelle mit Größe und „Herunterladen …“, dann den Fortschritt, danach „Testfrage stellen“. Nach dem Download wird die Prüfsumme geprüft.
- **Testversion (Dev-Preview):** Bauen wir sie ohne das Modell, steht dort „In der Testversion ist das lokale Modell nicht eingebaut“ mit „Normale Version holen“. Die normale Windows-App hat es immer.
- **Android:** Auf einem 64-Bit-Telefon bietet die Seite _Modelle_ die leichten Modelle (bis 2B) zum Herunterladen an, nach deiner Zustimmung wie unter Windows. Auf dem Telefon antworten sie nur im Chat; Einträge, Planer und Mail nutzen dort einen Anbieter. Eigene GGUF-Dateien gibt es nur in der Windows-App. Ein 32-Bit-Telefon hat kein lokales Modell.
- **Browser:** Hier gibt es kein lokales Modell. Für KI-Antworten richtest du unter _KI-Assistent_ einen Anbieter ein.

### Die Seite „Modelle“

Unter _KI-Chat → Modelle_ (und in _Einstellungen → KI → Lokales Modell_ über „Modelle“) siehst du, welche lokalen Modelle zu deinem Gerät passen: Arbeitsspeicher, Grafikkarte und freier Platz werden verglichen, ein Modell trägt die Marke „Empfohlen für dieses Gerät“. Du kannst nach Größe, Zweck und Deutsch filtern, mit Pause und Fortsetzen herunterladen und Modelle wieder löschen. Für einen einzelnen Chat wählst du ein Modell mit „In diesem Chat nutzen“; dein Standardmodell bleibt unverändert. Modelle, die du in Ollama installiert hast, stehen am selben Ort.

**Eigene GGUF-Datei (nur Windows-App):** Unter „Installiert“ → „Eigene GGUF-Datei hinzufügen …“ wählst du ein Modell, das du schon auf dem Rechner hast. Nemo prüft das Dateiformat, kopiert die Datei in den Modellordner und berechnet dabei die Prüfsumme; deine Originaldatei bleibt, wo sie ist. Danach wählst du die Vorlage (zum Beispiel „Llama 3“ oder „ChatML“), sonst antwortet das Modell nicht. Eigene Modelle gibt es nur für den Chat, nicht für das Eintragen oder den Planer, und Nemo schätzt ihr Deutsch nicht.

## KI-Chat

Das Modul **KI-Chat** (in der Modulbibliothek aktivieren) ist ein einfacher Chat mit mehreren Gesprächen. Jeder Chat antwortet entweder mit dem **eingebauten lokalen Modell** (nur Windows, offline, kostenlos) oder mit **deinen Anbietern** aus Einstellungen → KI.

- Standardmäßig sieht der Chat **keine Daten aus der App**. Der umrandete Knopf unter dem Nachrichtenfeld sagt, was die KI sieht („KI sieht: keine Daten“, „KI sieht: ToDos, Kalender“, „KI sieht: 5 Module“); tipp ihn an und hake die Module an, in denen sie nachschlagen darf. „Alle“ hakt jedes Modul an außer Unterlagen und Personen – die hakst du einzeln an. Der Passwort-Tresor ist nie dabei.
- Mit einem **Anbieter** schlägt die KI selbst nach, höchstens zweimal pro Frage. Jedes Ergebnis erscheint zuerst als Karte unter deiner Frage („Nachgeschlagen, noch nicht gesendet“); erst „Senden“ gibt es weiter, mit „Nicht senden“ antwortet die KI nur allgemein. Mit dem **lokalen Modell** schlägt die KI pro Frage in einem Modul auf dem Gerät nach, ohne Karte vorher (nichts verlässt das Gerät); die Antwort zeigt es als zugeklappte Karte. Jede Antwort behält eine zugeklappte Karte „Nachgeschlagen: …“, die sagt, wohin die Daten gingen.
- Die KI kann **Änderungen vorschlagen** (Einträge anlegen, ändern, löschen), wenn Schreiben durch die KI an ist: Eine Karte zeigt jede Änderung vorher → nachher, geschrieben wird erst mit „Übernehmen“, und die Meldung bietet „Rückgängig“. Mit dem **lokalen Modell** wird ein klarer Satz wie „Aufgabe Zahnarzt anrufen“ über die festen Regeln zu so einer Karte, ohne das Modell zu fragen; liest die Regel einen Auftrag wie „Notiere Reifenwechsel“ nicht, liest ihn das Modell des Chats einmal (auf dem Gerät) und schlägt die Karte vor. Nur für ein angehaktes Modul, in das geschrieben werden darf; eine Frage wird nie zur Karte.
- Antworten kannst du kopieren, neu erzeugen lassen; eigene Fragen lassen sich ändern. Chats lassen sich umbenennen, anheften, archivieren, als Markdown exportieren und endgültig löschen.
- Einstellungen → Module → KI-Chat: Standard-Antwortweg und „Alte Chats löschen nach“.
