import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `backup` texts that only pages loaded on demand read, so they stay off the start path.
 * English stays in the catalog part `i18n/locales/en/backup.ts`.
 */
export const deBackup = {
  deletedCount: (n: number) => ` (+${n} gelöscht)`,
  title: 'Backup',
  intro:
    'Sichere alle Daten als Datei oder spiele ein Backup wieder ein. Zugangsdaten (Sync-Token, Schlüssel) sind nie im Backup enthalten.',
  export: 'Backup herunterladen',
  /** Dialog title on Gerätestatus and its readable-file button: never the opener's words again. */
  exportTitle: 'Backup sichern',
  exportPlain: 'Ohne Passwort herunterladen',
  exported: 'Backup heruntergeladen.',
  file: 'Backup-Datei',
  mode: 'Wiederherstellung',
  merge: 'Zusammenführen',
  mergeHint: 'Es geht nichts verloren; bei Konflikten gewinnt die jeweils neuere Änderung.',
  replace: 'Ersetzen',
  replaceHint: 'Das Backup wird zum Stand: Einträge, die nicht im Backup sind, werden gelöscht.',
  doImport: 'Importieren',
  contains: (records: number, tables: number) =>
    `${records} ${records === 1 ? 'Eintrag' : 'Einträge'} in ${tables} ${tables === 1 ? 'Tabelle' : 'Tabellen'}`,
  confirmTitle: 'Backup ersetzen?',
  confirmText:
    'Alle Einträge, die nicht im Backup stehen, werden gelöscht – auch auf anderen Geräten, sobald sie synchronisieren.',
  done: (records: number, removed: number) =>
    removed > 0
      ? `${records === 1 ? '1 Eintrag' : `${records} Einträge`} wiederhergestellt, ${removed} entfernt.`
      : `${records === 1 ? '1 Eintrag' : `${records} Einträge`} wiederhergestellt.`,
  encryptedExport: 'Verschlüsselt exportieren',
  encryptedExported: 'Verschlüsseltes Backup heruntergeladen.',
  exporting: 'Wird gesichert …',
  exportFailed:
    'Das Backup ließ sich gerade nicht sichern. Deine Daten sind unverändert – versuch es gleich noch einmal.',
  exportHint:
    'Empfohlen: mit Passwort sichern. Dann ist die Datei verschlüsselt und eine Änderung fällt auf. Ohne Passwort liegen alle Einträge lesbar in der Datei.',
  exportPassphrase: 'Passwort für das Backup',
  exportPassphraseHint:
    'Mindestens 8 Zeichen. Ohne dieses Passwort lässt sich das Backup nicht öffnen – es gibt keine Rücksetzung.',
  passphraseTooShort: 'Das Passwort braucht mindestens 8 Zeichen.',
  openPassphrase: 'Passwort des Backups',
  unlock: 'Öffnen',
  verify: 'Backup prüfen',
  verifyHint:
    'Prüft die Datei und spielt sie zur Probe in eine temporäre Datenbank ein. Deine Daten bleiben unberührt.',
  verifying: 'Prüfe …',
  verifyOk: 'Das Backup ist in Ordnung und lässt sich wiederherstellen.',
  verifyFailed: 'Das Backup ist nicht in Ordnung.',
  verifyExported: (when: string) => `Erstellt am ${when}`,
  verifyTotals: (records: number, tombstones: number) =>
    `${records === 1 ? '1 Eintrag' : `${records} Einträge`}, ${tombstones === 1 ? '1 gelöschte Markierung' : `${tombstones} gelöschte Markierungen`}`,
  droppedOnRestore:
    'Diese Bereiche gibt es in dieser App-Version nicht mehr. Ihre Einträge werden nicht wiederhergestellt:',
  droppedInCheck:
    'Diese Bereiche gibt es in dieser App-Version nicht mehr und würden beim Wiederherstellen übersprungen:',
  droppedRow: (name: string, n: number) => `${name}: ${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`,
  droppedOlder: (name: string) => `${name} (frühere Version)`,
  droppedUnknown: (id: string) => `Unbekannter Bereich „${id}“`,
  retiredModules: {
    birthdays: 'Geburtstage',
    contracts: 'Verträge & Garantien',
    gifts: 'Geschenke',
    launcher: 'Apps & Links',
    news: 'Nachrichten',
    packing: 'Packlisten',
    reminders: 'Erinnerungen',
    shopping: 'Einkaufsliste',
  },
  steps: {
    format: 'Dateiformat',
    checksum: 'Prüfsumme (SHA-256)',
    decrypt: 'Entschlüsselung',
    structure: 'Inhalt gültig',
    restore: 'Probe-Wiederherstellung',
    counts: 'Anzahl je Modul stimmt',
  } as Record<string, string>,
  stepStatus: { ok: 'ok', failed: 'Fehler', skipped: '–' } as Record<string, string>,
  core: 'Einstellungen',
  previewTitle: 'Das passiert bei der Wiederherstellung',
  previewRow: (module: string, added: number, replaced: number, removed: number) =>
    `${module}: ${added} neu, ${replaced} ersetzt${removed > 0 ? `, ${removed} gelöscht` : ''}`,
  previewTotals: (added: number, replaced: number, removed: number) =>
    `Gesamt: ${added} kommen dazu, ${replaced} werden ersetzt, ${removed} werden gelöscht.`,
  previewNothing: 'Es ändert sich nichts.',
  safetyNote:
    'Vorher speichert die App eine Sicherheitskopie deiner aktuellen Daten. Im Browser kommt sie als Download in deinen Downloads-Ordner (mit Passwort verschlüsselt, wenn du eins eingegeben hast), in der App liegt sie im Datenordner. Bricht etwas ab, bleibt alles unverändert.',
  plainHint:
    'Ohne Passwort: lesbare Datei. Die Prüfsumme erkennt Beschädigung und versehentliche Änderungen, aber keine absichtlichen.',
  filesNote:
    'Nicht im Backup: Dokumentdateien (Dateien bei Unterlagen). Sie bleiben nur auf diesem Gerät.',
  noChecksum:
    'Diese Datei hat keine Prüfsumme (ältere Version). Ob sie verändert wurde, lässt sich nicht erkennen.',
  newerApp:
    'Dieses Backup stammt aus einer neueren App-Version. Felder, die diese App-Version nicht kennt, bleiben erhalten; Bereiche, die sie nicht kennt, werden übersprungen. Wer alles übernehmen möchte, aktualisiert Nemo zuerst.',
  droppedNewer:
    'Diese Bereiche kennt diese App-Version nicht. Ihre Einträge werden nicht wiederhergestellt:',
  droppedNewerVersion: (name: string) => `${name} (neuere Version)`,
  restoring: 'Stelle wieder her …',
  autoTitle: 'Automatische Backups',
  autoIntro:
    'Die App sichert regelmäßig verschlüsselt in ihren Datenordner und behält die neuesten Kopien. Das Passwort liegt im Schlüsselspeicher des Geräts.',
  autoUnsupported: 'Automatische Backups gibt es nur in der installierten App (Windows, Android).',
  autoEnable: 'Automatisch sichern',
  autoInterval: 'Rhythmus',
  autoDaily: 'Täglich',
  autoWeekly: 'Wöchentlich',
  autoKeep: 'Anzahl Kopien',
  autoPassphrase: 'Passwort für automatische Backups',
  autoPassphraseSet: 'Passwort gespeichert. Neues Passwort eingeben, um es zu ersetzen.',
  autoPassphraseHint:
    'Mindestens 8 Zeichen. Notiere es dir: Ohne das Passwort lassen sich die Kopien nicht öffnen.',
  autoSavePassphrase: 'Passwort speichern',
  autoRunNow: 'Jetzt sichern',
  autoLast: 'Letztes Backup',
  autoNever: 'noch keins',
  autoLastFailed: 'Das letzte Backup ist fehlgeschlagen.',
  autoNeedPassphrase: 'Lege zuerst ein Passwort fest.',
  autoCreated: 'Backup angelegt.',
  autoFiles: 'Vorhandene Kopien',
  autoNoFiles: 'Noch keine Kopien.',
  autoUse: 'Öffnen',
  autoSaveAs: 'Speichern unter …',
  errors: {
    'not-json': 'Die Datei ist keine gültige JSON-Datei.',
    'wrong-format': 'Das ist keine Nemo-Backup-Datei.',
    'newer-version': 'Das Backup stammt aus einer neueren App-Version.',
    invalid: 'Die Backup-Datei ist beschädigt.',
    'passphrase-required': 'Dieses Backup ist verschlüsselt. Gib das Passwort ein.',
    'wrong-passphrase': 'Falsches Passwort – oder die Datei wurde verändert.',
    'checksum-mismatch':
      'Die Prüfsumme stimmt nicht: Die Datei ist beschädigt, unvollständig oder wurde verändert.',
    'restore-failed': 'Die Probe-Wiederherstellung ist fehlgeschlagen.',
    'storage-full':
      'Der Speicher des Geräts ist voll, darum ließ sich die Probe nicht durchführen. Die Datei ist nicht schuld. Schaffe Platz und prüfe erneut.',
    'count-mismatch': 'Nach der Probe-Wiederherstellung fehlen Einträge.',
    'safety-failed': 'Die Sicherheitskopie konnte nicht angelegt werden. Es wurde nichts geändert.',
    'safety-cancelled':
      'Ohne Sicherheitskopie wird nicht wiederhergestellt. Es wurde nichts geändert.',
    'restore-error': 'Die Wiederherstellung ist fehlgeschlagen. Es wurde nichts geändert.',
  } as Record<string, string>,
} as const;

/** Shape of these texts in every language. */
export type BackupStrings = Shape<typeof deBackup>;

/** `backup` page texts in the current language (catalog part `backup`, then German). */
export const tBackup: typeof deBackup = localizeArea(deBackup, 'backup');
