import type { BackupStrings } from '@/strings.backup';

export const backup: BackupStrings = {
  deletedCount: (n: number) => ` (+${n} deleted)`,
  title: 'Backup',
  intro:
    'Save all your data as a file or restore a backup. Credentials (sync token, keys) are never included in a backup.',
  export: 'Download backup',
  exportTitle: 'Save a backup',
  exportPlain: 'Download without password',
  exported: 'Backup downloaded.',
  file: 'Backup file',
  mode: 'Restore',
  merge: 'Merge',
  mergeHint: 'Nothing is lost; in a conflict, the newer change wins.',
  replace: 'Replace',
  replaceHint: 'The backup becomes the current state: entries not in the backup are deleted.',
  doImport: 'Import',
  contains: (records: number, tables: number) =>
    `${records} ${records === 1 ? 'entry' : 'entries'} in ${tables} ${tables === 1 ? 'table' : 'tables'}`,
  confirmTitle: 'Replace with backup?',
  confirmText:
    'All entries not in the backup will be deleted – on other devices too, as soon as they sync.',
  done: (records: number, removed: number) =>
    removed > 0
      ? `${records} ${records === 1 ? 'entry' : 'entries'} restored, ${removed} removed.`
      : `${records} ${records === 1 ? 'entry' : 'entries'} restored.`,
  encryptedExport: 'Export encrypted',
  encryptedExported: 'Encrypted backup downloaded.',
  exporting: 'Saving …',
  exportFailed:
    'The backup could not be saved just now. Your data is unchanged – please try again in a moment.',
  exportHint:
    'Recommended: back up with a password. The file is then encrypted and a change is noticed. Without a password, all entries are readable in the file.',
  exportPassphrase: 'Password for the backup',
  exportPassphraseHint:
    'At least 8 characters. Without this password the backup can’t be opened – there is no reset.',
  passphraseTooShort: 'The password needs at least 8 characters.',
  openPassphrase: 'Backup password',
  unlock: 'Open',
  verify: 'Check backup',
  verifyHint:
    'Checks the file and does a trial restore into a temporary database. Your data stays untouched.',
  verifying: 'Checking …',
  verifyOk: 'The backup is fine and can be restored.',
  verifyFailed: 'The backup is not OK.',
  verifyExported: (when: string) => `Created on ${when}`,
  verifyTotals: (records: number, tombstones: number) =>
    `${records} ${records === 1 ? 'entry' : 'entries'}, ${tombstones} deletion ${tombstones === 1 ? 'marker' : 'markers'}`,
  droppedOnRestore:
    'These areas no longer exist in this app version. Their entries won’t be restored:',
  droppedInCheck:
    'These areas no longer exist in this app version and would be skipped on restore:',
  droppedRow: (name: string, n: number) => `${name}: ${n} ${n === 1 ? 'entry' : 'entries'}`,
  droppedOlder: (name: string) => `${name} (earlier version)`,
  droppedUnknown: (id: string) => `Unknown area “${id}”`,
  retiredModules: {
    birthdays: 'Birthdays',
    contracts: 'Contracts & warranties',
    gifts: 'Gifts',
    launcher: 'Apps & links',
    news: 'News',
    packing: 'Packing lists',
    reminders: 'Reminders',
    shopping: 'Shopping list',
  },
  steps: {
    format: 'File format',
    checksum: 'Checksum (SHA-256)',
    decrypt: 'Decryption',
    structure: 'Content valid',
    restore: 'Trial restore',
    counts: 'Count per module matches',
  } as Record<string, string>,
  stepStatus: { ok: 'ok', failed: 'Error', skipped: '–' } as Record<string, string>,
  core: 'Settings',
  previewTitle: 'What the restore will do',
  previewRow: (module: string, added: number, replaced: number, removed: number) =>
    `${module}: ${added} new, ${replaced} replaced${removed > 0 ? `, ${removed} deleted` : ''}`,
  previewTotals: (added: number, replaced: number, removed: number) =>
    `Total: ${added} added, ${replaced} replaced, ${removed} deleted.`,
  previewNothing: 'Nothing changes.',
  safetyNote:
    'First, the app saves a safety copy of your current data. In the browser it arrives as a download in your Downloads folder (encrypted with the password if you entered one); in the app it goes into the data folder. If anything goes wrong, everything stays as it was.',
  plainHint:
    'Without a password: a readable file. The checksum catches damage and accidental edits, but not deliberate ones.',
  filesNote:
    'Not in the backup: document files (files in Documents). They stay on this device only.',
  noChecksum:
    'This file has no checksum (older version). There is no way to tell whether it was changed.',
  newerApp:
    'This backup comes from a newer app version. Fields this app version does not know are kept; areas it does not know are skipped. To bring in everything, update Nemo first.',
  droppedNewer: 'This app version does not know these areas. Their entries won’t be restored:',
  droppedNewerVersion: (name: string) => `${name} (newer version)`,
  restoring: 'Restoring …',
  autoTitle: 'Automatic backups',
  autoIntro:
    'The app regularly saves an encrypted backup to its data folder and keeps the newest copies. The password is kept in the device’s key store.',
  autoUnsupported: 'Automatic backups are only available in the installed app (Windows, Android).',
  autoEnable: 'Back up automatically',
  autoInterval: 'Frequency',
  autoDaily: 'Daily',
  autoWeekly: 'Weekly',
  autoKeep: 'Number of copies',
  autoPassphrase: 'Password for automatic backups',
  autoPassphraseSet: 'Password saved. Enter a new password to replace it.',
  autoPassphraseHint:
    'At least 8 characters. Write it down: without the password the copies can’t be opened.',
  autoSavePassphrase: 'Save password',
  autoRunNow: 'Back up now',
  autoLast: 'Last backup',
  autoNever: 'none yet',
  autoLastFailed: 'The last backup failed.',
  autoNeedPassphrase: 'Set a password first.',
  autoCreated: 'Backup created.',
  autoFiles: 'Existing copies',
  autoNoFiles: 'No copies yet.',
  autoUse: 'Open',
  autoSaveAs: 'Save as …',
  errors: {
    'not-json': 'The file isn’t a valid JSON file.',
    'wrong-format': 'This isn’t a Nemo backup file.',
    'newer-version': 'The backup comes from a newer app version.',
    invalid: 'The backup file is damaged.',
    'passphrase-required': 'This backup is encrypted. Enter the password.',
    'wrong-passphrase': 'Wrong password – or the file was changed.',
    'checksum-mismatch':
      'The checksum doesn’t match: the file is damaged, incomplete or was changed.',
    'restore-failed': 'The trial restore failed.',
    'storage-full':
      'The device storage is full, so the trial could not run. The file is not at fault. Free up space and check again.',
    'count-mismatch': 'Entries are missing after the trial restore.',
    'safety-failed': 'The safety copy couldn’t be created. Nothing was changed.',
    'safety-cancelled': 'No restore without a safety copy. Nothing was changed.',
    'restore-error': 'The restore failed. Nothing was changed.',
  } as Record<string, string>,
};
