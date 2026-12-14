import { defineBundle } from '@/core/i18n/bundle';

/**
 * Texts of the settings look in identity v3 (status head, grouped category list, heads, "differs from
 * default" dot) in every UI language. Next to the feature instead of in `strings.ts` (a hotspot).
 */
export const tSettingsV3 = defineBundle(
  {
    eyebrow: 'Einstellungen',
    modulesEyebrow: 'Einstellungen · Module',
    /** Name of the phone's back button beside a tab's title (it shows a chevron only). */
    backTo: (target: string) => `Zurück: ${target}`,
    statusEyebrow: 'Status',
    statusLabel: 'Wichtigste Zustände',
    tiles: {
      security: 'Sicherheit',
      sync: 'Sync',
      backup: 'Backup',
      updates: 'Updates',
      ai: 'KI',
      storage: 'Speicher',
    },
    backup: {
      done: 'Gesichert',
      none: 'Kein Backup',
      failed: 'Letztes Backup fehlgeschlagen',
      at: (when: string) => `Letztes Backup: ${when}`,
      tried: (when: string) => `Zuletzt versucht: ${when}`,
      fileAt: (when: string) => `Als Datei: ${when}`,
      noneContext: 'Noch kein Backup auf diesem Gerät',
    },
    navGroups: {
      you: 'Persönlich',
      work: 'Arbeiten',
      data: 'Daten und Schutz',
      connect: 'Verbinden',
      app: 'App',
    },
    differs: 'Weicht vom Standard ab',
    /** The visible word beside a changed category (QA round 7, E2: a dot alone said nothing). */
    differsShort: 'geändert',
  },
  {
    en: {
      eyebrow: 'Settings',
      modulesEyebrow: 'Settings · Modules',
      backTo: (target: string) => `Back: ${target}`,
      statusEyebrow: 'Status',
      statusLabel: 'Most important states',
      tiles: {
        security: 'Security',
        sync: 'Sync',
        backup: 'Backup',
        updates: 'Updates',
        ai: 'AI',
        storage: 'Storage',
      },
      backup: {
        done: 'Backed up',
        none: 'No backup',
        failed: 'Last backup failed',
        at: (when: string) => `Last backup: ${when}`,
        tried: (when: string) => `Last tried: ${when}`,
        fileAt: (when: string) => `As a file: ${when}`,
        noneContext: 'No backup on this device yet',
      },
      navGroups: {
        you: 'Personal',
        work: 'Work',
        data: 'Data and protection',
        connect: 'Connect',
        app: 'App',
      },
      differs: 'Differs from the default',
      differsShort: 'changed',
    },
  },
);
