import { defineBundle } from '@/core/i18n/bundle';

/**
 * One-sentence explanations for module settings whose manifest gives none (`SettingField.help`).
 * Keyed `<moduleId>.<fieldKey>`; a module's own `help` always wins. Kept here, not in the modules'
 * string blocks, so the settings chat can complete the pages without touching other chats' files.
 */
export const tFieldHelp = defineBundle(
  {
    'accounts.autoLockMinutes':
      'Nach dieser Zeit ohne Eingabe sperrt sich der Tresor und muss neu entsperrt werden.',
    'accounts.backgroundLock':
      'Legt fest, wie schnell der Tresor sperrt, wenn du zu einer anderen App wechselst.',
    'accounts.originMatch':
      'Bestimmt, wofür die Browser-Erweiterung Zugangsdaten anbietet: für die ganze Domain oder nur für genau diese Adresse.',
    'accounts.genLength': 'So lang sind Passwörter, die die Browser-Erweiterung neu erzeugt.',
    'accounts.genSymbols': 'Neue Passwörter enthalten auch Sonderzeichen wie ! oder #.',
    'accounts.genAvoidAmbiguous':
      'Lässt Zeichen weg, die sich leicht verwechseln lassen, etwa I, l, 1, O und 0.',
    'accounts.breachCheck':
      'Prüft deine Passwörter gegen bekannte Datenlecks; dabei verlässt nur ein kurzer Teil eines Hashes das Gerät, nie das Passwort.',
    'browser.engine': 'Mit dieser Suchmaschine suchst du aus der Adressleiste.',
    'browser.history': 'Merkt sich besuchte Seiten auf diesem Gerät, damit du sie wiederfindest.',
    'browser.httpWarning':
      'Zeigt einen Hinweis, bevor du eine Seite ohne Verschlüsselung (HTTP) öffnest.',
    'browser.blocker':
      'Blockiert bekannte Werbe- und Tracking-Adressen auf Seiten, die du öffnest.',
    'browser.hint': 'Zeigt oder verbirgt den Hinweis zum Systembrowser.',
    'calendar.defaultView': 'Mit dieser Ansicht öffnet sich der Kalender.',
    'chat.defaultEngine':
      'Bestimmt, ob neue Chats mit deinen eingerichteten Anbietern oder mit dem lokalen Modell antworten.',
    'downloads.limitKb': 'Begrenzt die Geschwindigkeit aller Downloads; 0 heißt ohne Limit.',
    'downloads.torrentUpKb':
      'Begrenzt die Upload-Geschwindigkeit bei Torrents; 0 heißt ohne Limit.',
    'downloads.torrentDownKb':
      'Begrenzt die Download-Geschwindigkeit bei Torrents; 0 heißt ohne Limit.',
    'downloads.seedRatio':
      'Beendet das Teilen, sobald du so viel hochgeladen hast wie dieses Vielfache des Heruntergeladenen; 0 heißt nie.',
    'downloads.seedMinutes': 'Beendet das Teilen nach dieser Zeit; 0 heißt nie.',
    'example.showDone': 'Zeigt erledigte Einträge weiter in der Liste.',
    'finance.forecastHorizon':
      'Wie weit der Ausblick vorausrechnet: bis Monatsende, 30 oder 90 Tage.',
    'mail.notifyEvery': 'So oft sieht die App nach neuen Mails, solange sie läuft.',
    'notes.width': 'Wie breit der Schreibbereich ist; schmal liest sich bequemer.',
    'notes.wordCount': 'Zeigt unter der Notiz, wie viele Wörter sie hat.',
    'pantry.soonDays':
      'Ab so vielen Tagen vor dem Ablaufdatum gilt ein Artikel als „läuft bald ab“.',
    'pantry.remindDaysBefore': 'So viele Tage vor dem Ablaufdatum bekommst du eine Erinnerung.',
    'todos.showDone': 'Zeigt abgehakte Aufgaben weiter in der Liste.',
    'vault.remindDaysBefore':
      'So viele Tage vor dem Ablauf eines Dokuments bekommst du eine Erinnerung.',
    'vault.remindDaysBeforeDeadline':
      'So viele Tage vor einer Kündigungsfrist bekommst du eine Erinnerung.',
  },
  {
    en: {
      'accounts.autoLockMinutes':
        'After this long without input the password vault locks and has to be unlocked again.',
      'accounts.backgroundLock':
        'Sets how quickly the password vault locks when you switch to another app.',
      'accounts.originMatch':
        'Decides where the browser extension offers logins: for the whole domain or only for exactly this address.',
      'accounts.genLength': 'The length of passwords the browser extension creates.',
      'accounts.genSymbols': 'New passwords also contain special characters such as ! or #.',
      'accounts.genAvoidAmbiguous':
        'Leaves out characters that are easy to mix up, such as I, l, 1, O and 0.',
      'accounts.breachCheck':
        'Checks your passwords against known data leaks; only a short part of a hash leaves the device, never the password.',
      'browser.engine': 'The search engine used from the address bar.',
      'browser.history': 'Remembers visited pages on this device so you can find them again.',
      'browser.httpWarning': 'Shows a notice before you open a page without encryption (HTTP).',
      'browser.blocker': 'Blocks known advertising and tracking addresses on pages you open.',
      'browser.hint': 'Shows or hides the note about the system browser.',
      'calendar.defaultView': 'The calendar opens with this view.',
      'chat.defaultEngine':
        'Decides whether new chats are answered by your providers or by the local model.',
      'downloads.limitKb': 'Limits the speed of all downloads; 0 means no limit.',
      'downloads.torrentUpKb': 'Limits the upload speed of torrents; 0 means no limit.',
      'downloads.torrentDownKb': 'Limits the download speed of torrents; 0 means no limit.',
      'downloads.seedRatio':
        'Stops sharing once you have uploaded this multiple of what you downloaded; 0 means never.',
      'downloads.seedMinutes': 'Stops sharing after this long; 0 means never.',
      'example.showDone': 'Keeps finished entries in the list.',
      'finance.forecastHorizon':
        'How far the outlook looks ahead: to the end of the month, 30 or 90 days.',
      'mail.notifyEvery': 'How often the app looks for new mail while it is running.',
      'notes.width': 'How wide the writing area is; narrow is easier to read.',
      'notes.wordCount': 'Shows how many words the note has below it.',
      'pantry.soonDays': 'An item counts as "expires soon" from this many days before its date.',
      'pantry.remindDaysBefore': 'You get a reminder this many days before the expiry date.',
      'todos.showDone': 'Keeps ticked tasks in the list.',
      'vault.remindDaysBefore': 'You get a reminder this many days before a document expires.',
      'vault.remindDaysBeforeDeadline':
        'You get a reminder this many days before a notice deadline.',
    },
  },
);

/** The explanation of a module setting that has no `help` of its own, if one is written. */
export function fieldHelpFor(moduleId: string, key: string): string | undefined {
  return (tFieldHelp.get() as Record<string, string>)[`${moduleId}.${key}`];
}
