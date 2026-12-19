/**
 * Fixed help about the app for the model (`app_help`): short German texts on things that exist today, taken from
 * `docs/user/*.de.md`. No user data, no UI strings (the model reads them, the person sees the model's answer).
 * Keep each topic at most `MAX_HELP_CHARS` and in step with the user docs.
 */

export const MAX_HELP_CHARS = 400;

export const HELP_TOPICS = {
  modules:
    'Module schaltest du in der Modul-Bibliothek ein und aus (nemo://library); beim Ausschalten wählst du, ob die Daten bleiben oder gelöscht werden. Jedes Modul hat eine eigene Seite und ein Widget für die Übersicht. Viele Module sind optional, etwa Vorräte, Gewohnheiten oder Zeiterfassung.',
  sync: 'Sync ist optional. Im Heimnetz koppelst du Handy und Windows-PC per QR-Code (Einstellungen → Sync & Backup → Gerät koppeln); die Daten bleiben Ende-zu-Ende verschlüsselt. Alternativ ein eigener Sync-Server (Node, Docker), den du selbst betreibst. Bei Konflikten gewinnt pro Feld die neuere Änderung.',
  backup:
    'Einstellungen → Sync & Backup: verschlüsselt exportieren (Passwort, empfohlen) oder als JSON herunterladen. Zugangsdaten sind nie im Backup. „Backup prüfen“ testet eine Datei, ohne Daten anzufassen. Wiederherstellen geht als Zusammenführen oder Ersetzen; vorher legt die App eine Sicherheitskopie an. Die Windows- und Android-App sichern auf Wunsch automatisch.',
  assistant:
    'Strg+K öffnet Suche und KI-Assistent. Einfache Fragen beantwortet die App selbst, ohne Kosten. Mit einem KI-Anbieter (Einstellungen → KI) gehen nur Frage, Datum und Feldnamen der Module hinaus, nie Einträge. Einträge per KI zeigt die App immer erst als Vorschau; gespeichert wird erst nach „Eintragen“, und „Rückgängig“ macht es wieder rückgängig.',
  chat: 'Das Modul KI-Chat führt Gespräche mit dem lokalen Modell oder deinen KI-Anbietern. Ein neuer Chat sieht keine Daten aus der App; Module schaltest du pro Chat ein. Daten zeigt die App vor dem Senden an einen Anbieter an. Der Passwort-Tresor ist nie dabei. Chats lassen sich umbenennen, anheften, archivieren und als Markdown exportieren.',
  providers:
    'Einstellungen → KI: Anbieter wie Claude, OpenAI, Gemini, Groq, OpenRouter, Mistral, Ollama oder ein eigener OpenAI-kompatibler Server. Sie werden der Reihe nach gefragt; fällt einer aus, springt der nächste ein. Pro Anbieter lassen sich Limits und Preise einstellen, „Verbindung testen“ prüft ihn. API-Schlüssel bleiben verschlüsselt auf dem Gerät.',
  localModel:
    'Das lokale Modell läuft nur auf dem Gerät, offline und kostenlos: in der Windows-App und auf 64-Bit-Android-Telefonen (leichte Modelle). Herunterladen unter KI-Chat → Modelle oder Einstellungen → KI → Lokales Modell; die Prüfsumme wird geprüft. Im Browser gibt es kein lokales Modell.',
  import:
    'Vorhandene Daten muss man nicht abtippen: eine KI liefert sie im Format der App, du bestätigst eine Vorschau. In der Windows-App über die lokale Schnittstelle (Einstellungen → Lokale Schnittstelle, standardmäßig aus), sonst per „JSON einfügen“ im Import-Assistenten. Kontoauszüge lassen sich in Finanzen importieren.',
  security:
    'Alle Daten liegen auf dem Gerät; es gibt kein Konto und keine Cloud von Nemo, keine Telemetrie, keine Werbung. Der Passwort-Tresor ist mit einem Master-Passwort verschlüsselt (Argon2id, AES-256), das sich nicht zurücksetzen lässt. KI, Suche und Import sehen nichts aus dem Tresor.',
  language:
    'Die App spricht Deutsch und Englisch und folgt der Gerätesprache; ändern unter Einstellungen → Allgemein. Eigene Einträge werden nie übersetzt. Nemo ist kostenlos (MIT-Lizenz); Kosten entstehen nur bei bezahlten KI-Anbietern, die du selbst einrichtest.',
} as const satisfies Record<string, string>;

export type HelpTopic = keyof typeof HELP_TOPICS;

export const HELP_TOPIC_IDS = Object.keys(HELP_TOPICS) as HelpTopic[];

/** The text of a topic, or undefined for an unknown id. */
export function helpText(topic: string): string | undefined {
  return Object.hasOwn(HELP_TOPICS, topic) ? HELP_TOPICS[topic as HelpTopic] : undefined;
}
