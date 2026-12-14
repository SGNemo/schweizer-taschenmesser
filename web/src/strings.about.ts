import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `about` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`changes`) stay in `t.about` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/about.ts`.
 */
export const deAbout = {
  title: 'Über Nemo',
  tagline: 'Modulare, lokale Alltags-App',
  version: 'Version',
  build: 'Build',
  commit: 'Commit',
  channel: 'Kanal',
  channelStable: 'Stable',
  channelDev: 'Dev-Preview',
  platform: 'Plattform',
  platforms: { web: 'Browser', desktop: 'Windows-App', android: 'Android-App' },
  install: 'Installationsart',
  installKinds: {
    portable: 'Portable (Ordner mit Daten)',
    installed: 'Installiert',
    apk: 'Android-App (APK)',
    pwa: 'Installierte Web-App (PWA)',
    browser: 'Browser-Tab',
  },
  dataDir: 'Datenordner',
  openDataDir: 'Ordner öffnen',
  openDataDirFailed: 'Der Ordner konnte nicht geöffnet werden.',
  license: 'Lizenz',
  licenseValue: 'MIT-Lizenz',
  updates: {
    title: 'Updates und Änderungen',
    lastCheck: 'Letzte Prüfung',
    never: 'Noch nie',
    browser: 'Im Browser aktualisiert sich die App selbst.',
    current: 'Änderungen dieser Version',
    available: (version: string) => `Änderungen in Version ${version}`,
    none: 'Zu dieser Version gibt es keine Angaben.',
  },
  packages: 'Verwendete Bibliotheken',
  links: {
    title: 'Links',
    open: 'Öffnen',
    repo: 'Quellcode auf GitHub',
    releases: 'Versionen und Downloads',
    changelog: 'Alle Änderungen (Changelog)',
    docs: 'Dokumentation',
    bugs: 'Fehler melden',
  },
  reset: {
    title: 'Gerät zurücksetzen',
    label: 'Alle Daten auf diesem Gerät löschen',
    description:
      'Löscht Einträge, Einstellungen und Schlüssel auf diesem Gerät. Daten auf dem Sync-Server und Backup-Dateien bleiben bestehen.',
    dialogTitle: 'Alle Daten auf diesem Gerät löschen?',
    warning:
      'Das lässt sich nicht rückgängig machen. Lege vorher ein Backup an (Sync & Backup), wenn du die Daten noch brauchst.',
    alsoAll:
      'Ebenfalls weg: Codes für „Mit Partner teilen“ und, falls eingerichtet, Push-Erinnerungen beim Sync-Server.',
    alsoDesktop: 'Auf diesem PC außerdem:',
    alsoDesktopItems: [
      'Heimnetz-Sync, gekoppelte Geräte und ihre Freigaben',
      'Liste der Downloads und Torrents (die Dateien bleiben)',
      'Daten des eingebauten Browsers',
      'Fehlerprotokoll',
      'Anmeldung der Browser-Erweiterung',
      'Welcher Ordner für Bank-Exporte beobachtet wird (der Ordner und seine Dateien bleiben)',
    ],
    pcCare:
      'Was „Dieser PC“ noch rückgängig machen kann, bleibt gespeichert. Willst du etwas zurücknehmen, tu es vorher unter Dieser PC → Verlauf.',
    alsoAndroid:
      'Auf diesem Handy außerdem: die Kopplung mit dem PC und die vom PC empfangenen Nachrichten und Links.',
    models: 'Auch heruntergeladene KI-Modelle löschen',
    modelsHint: 'Die Dateien sind groß. Ohne Haken bleiben sie erhalten.',
    busy: 'Wird gelöscht …',
    confirm: 'Endgültig löschen',
  },
  licenses: 'Lizenzhinweise',
  licenseList: [
    'Schrift „Inter“ – SIL Open Font License 1.1, © The Inter Project Authors.',
    'Icons „Lucide“ – ISC-Lizenz, © Lucide Contributors.',
    'Das Nemo-Logo (Clownfisch) ist eine eigene Zeichnung dieses Projekts.',
  ],
} as const;

/** Shape of these texts in every language. */
export type AboutStrings = Shape<typeof deAbout>;

/** `about` page texts in the current language (catalog part `about`, then German). */
export const tAbout: typeof deAbout = localizeArea(deAbout, 'about');
