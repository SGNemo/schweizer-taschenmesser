import { defineBundle } from '@/core/i18n/bundle';

/**
 * Texts of settings v2 package 3b: notifications per module and channel, storage, the accessibility
 * overview and the shortcut additions, in every UI language. Next to the feature, not in `strings.ts`.
 */
export const tSettings4 = defineBundle(
  {
    notifySources: {
      title: 'Erinnerungen pro Modul',
      description:
        'Lege fest, wo sich ein Modul melden darf: in der Glocke der App und als Hinweis zur Zeit (System oder Karte). Standard: überall.',
      colModule: 'Modul',
      colCenter: 'Glocke',
      colAlert: 'Hinweis zur Zeit',
      switchLabel: (module: string, channel: string) => `${module}: ${channel}`,
      bothOff: 'Meldet sich nirgends mehr. Die Einträge bleiben im Modul sichtbar.',
      note: 'Erinnerungen, die du selbst setzt, bleiben im Modul sichtbar. Hier schaltest du nur ab, wo sie dich erreichen.',
      empty: 'Kein eingeschaltetes Modul hat Meldungen.',
      keywords: [
        'Glocke',
        'Meldungen pro Modul',
        'Benachrichtigung pro Modul',
        'stumm schalten',
        'Stumm',
        'Kanal',
        'Hinweis',
      ],
    },
    storage: {
      title: 'Speicher',
      description:
        'Was die App auf diesem Gerät belegt: Daten je Modul, Anhänge und der Zwischenspeicher.',
      used: (size: string) => `${size} belegt`,
      usedOf: (size: string, quota: string) => `${size} von ${quota} belegt`,
      unknown: 'Die Größe ist auf diesem Gerät nicht abrufbar.',
      persisted: 'Dauerhaft gespeichert: Das System löscht die Daten nicht von selbst.',
      notPersisted:
        'Nicht gesichert: Bei Platzmangel darf das System Daten löschen. Ein Backup hilft.',
      modulesTitle: 'Einträge je Modul',
      entries: (n: number) => (n === 1 ? '1 Eintrag' : `${n} Einträge`),
      noData: 'Noch keine Einträge.',
      attachmentsTitle: 'Anhänge',
      attachments: (files: number, size: string) =>
        files === 1 ? `1 Datei, ${size}` : `${files} Dateien, ${size}`,
      attachmentsNone: 'Keine Anhänge.',
      cacheTitle: 'Zwischenspeicher',
      cacheDescription:
        'Werkzeuge, Chat und Wörterbücher, die die App für den Offline-Betrieb gemerkt hat. Deine Daten bleiben unberührt.',
      cacheEntries: (n: number) => (n === 1 ? '1 gemerkte Datei' : `${n} gemerkte Dateien`),
      cacheNone: 'Nichts zwischengespeichert.',
      cacheClear: 'Zwischenspeicher leeren',
      cacheConfirm:
        'Die Dateien werden beim nächsten Öffnen mit Internet neu geladen. Die App selbst bleibt offline nutzbar.',
      cacheConfirmYes: 'Leeren',
      cacheCancel: 'Abbrechen',
      cacheCleared: (n: number) => (n === 1 ? '1 Datei entfernt' : `${n} Dateien entfernt`),
      keywords: ['Platz', 'Speicherplatz', 'Cache', 'Größe', 'Anhänge', 'Datenbank'],
    },
    accessibility: {
      title: 'Barrierefreiheit',
      description:
        'Schrift, Farben, Bewegung, Lesehilfe und Fokus an einem Ort: dieselben Einstellungen wie in Darstellung, nur gebündelt.',
      textSize: 'Textgröße',
      motion: 'Bewegung',
      motionOptions: { system: 'Wie das System', reduce: 'Weniger' },
      readAid: 'Lesehilfe',
      toastStay: 'Hinweise bleiben stehen',
      toastStayHint:
        'An: Kurze Hinweise am unteren Rand (zum Beispiel „ToDo geändert.“ mit „Rückgängig“) bleiben stehen, bis du „Schließen“ oder die Aktion tippst oder ein neuer Hinweis sie ersetzt. Aus: Sie verschwinden nach 6 Sekunden; solange du sie berührst, mit der Maus darauf zeigst oder mit der Tastatur darin bist, warten sie.',
      on: 'An',
      off: 'Aus',
      more: 'Weitere Einstellungen',
      change: 'Ändern',
      colors: 'Farben und Kontrast',
      colorsHint: 'Farbschema und Farbmodus: „Wenig Farbe“ nimmt alle Farbbedeutung heraus.',
      spacing: 'Zeilenabstand und Abstände',
      spacingHint: 'Mehr Luft zwischen Zeilen und Elementen.',
      keywords: [
        'Zugänglichkeit',
        'Sehhilfe',
        'Kontrast',
        'große Schrift',
        'weniger Bewegung',
        'Lesen',
        'Fokus',
      ],
      cat: {
        title: 'Barrierefreiheit',
        description: 'Schrift, Farben, Bewegung, Lesehilfe, Fokus',
        keywords: ['Zugänglichkeit', 'Sehen', 'Lesen', 'Kontrast', 'Bewegung'],
      },
    },
    shortcuts: {
      fixedTitle: 'Feste Kürzel',
      fixedHint: 'Diese Kürzel sind fest und nicht änderbar; sie gehören der App.',
      fixed: {
        palette: 'Suche und Befehle öffnen',
        tools: 'Werkzeugkasten öffnen',
        readAid: 'Lesehilfe an oder aus',
        home: 'Zur Übersicht',
        undo: 'Letzte Aktion rückgängig',
      },
      resetAll: 'Alle Kürzel auf Standard',
      resetAllDone: 'Alle Kürzel stehen wieder auf Standard',
      conflictFixed: (label: string) =>
        `Dieses Kürzel nutzt die App schon: ${label}. Wähle ein anderes.`,
    },
  },
  {
    en: {
      notifySources: {
        title: 'Reminders per module',
        description:
          'Decide where a module may alert you: in the bell of the app and as a notice at the due time (system or card). Default: everywhere.',
        colModule: 'Module',
        colCenter: 'Bell',
        colAlert: 'Notice at the time',
        switchLabel: (module: string, channel: string) => `${module}: ${channel}`,
        bothOff: 'Does not alert anywhere any more. The entries stay visible in the module.',
        note: 'Reminders you set yourself stay visible in the module. Here you only switch off where they reach you.',
        empty: 'No module that is on has alerts.',
        keywords: [
          'bell',
          'alerts per module',
          'notification per module',
          'mute',
          'channel',
          'notice',
        ],
      },
      storage: {
        title: 'Storage',
        description:
          'What the app holds on this device: data per module, attachments and the cache.',
        used: (size: string) => `${size} used`,
        usedOf: (size: string, quota: string) => `${size} of ${quota} used`,
        unknown: 'The size is not available on this device.',
        persisted: 'Stored for good: the system does not delete the data by itself.',
        notPersisted:
          'Not protected: if space runs short the system may delete data. A backup helps.',
        modulesTitle: 'Entries per module',
        entries: (n: number) => (n === 1 ? '1 entry' : `${n} entries`),
        noData: 'No entries yet.',
        attachmentsTitle: 'Attachments',
        attachments: (files: number, size: string) =>
          files === 1 ? `1 file, ${size}` : `${files} files, ${size}`,
        attachmentsNone: 'No attachments.',
        cacheTitle: 'Cache',
        cacheDescription:
          'Tools, chat and dictionaries the app kept for offline use. Your data stays untouched.',
        cacheEntries: (n: number) => (n === 1 ? '1 stored file' : `${n} stored files`),
        cacheNone: 'Nothing cached.',
        cacheClear: 'Clear the cache',
        cacheConfirm:
          'The files load again the next time you open them with internet. The app itself stays usable offline.',
        cacheConfirmYes: 'Clear',
        cacheCancel: 'Cancel',
        cacheCleared: (n: number) => (n === 1 ? '1 file removed' : `${n} files removed`),
        keywords: ['space', 'disk space', 'cache', 'size', 'attachments', 'database'],
      },
      accessibility: {
        title: 'Accessibility',
        description:
          'Text, colours, motion, reading aid and focus in one place: the same settings as in Appearance, just bundled.',
        textSize: 'Text size',
        motion: 'Motion',
        motionOptions: { system: 'Like the system', reduce: 'Less' },
        readAid: 'Reading aid',
        toastStay: 'Notices stay',
        toastStayHint:
          'On: short notices at the bottom (for example “Task changed.” with “Undo”) stay until you tap “Close” or the action, or a new notice replaces them. Off: they disappear after 6 seconds; while you touch them, point at them with the mouse or are inside with the keyboard, they wait.',
        on: 'On',
        off: 'Off',
        more: 'More settings',
        change: 'Change',
        colors: 'Colours and contrast',
        colorsHint: 'Colour scheme and colour mode: “Less colour” removes all colour meaning.',
        spacing: 'Line and element spacing',
        spacingHint: 'More air between lines and elements.',
        keywords: [
          'accessibility',
          'low vision',
          'contrast',
          'large text',
          'less motion',
          'reading',
          'focus',
        ],
        cat: {
          title: 'Accessibility',
          description: 'Text, colours, motion, reading aid, focus',
          keywords: ['accessibility', 'seeing', 'reading', 'contrast', 'motion'],
        },
      },
      shortcuts: {
        fixedTitle: 'Fixed shortcuts',
        fixedHint: 'These shortcuts are fixed and cannot be changed; they belong to the app.',
        fixed: {
          palette: 'Open search and commands',
          tools: 'Open the toolbox',
          readAid: 'Reading aid on or off',
          home: 'Go to the overview',
          undo: 'Undo the last action',
        },
        resetAll: 'Reset all shortcuts',
        resetAllDone: 'All shortcuts are back to the default',
        conflictFixed: (label: string) =>
          `The app already uses this shortcut: ${label}. Choose another one.`,
      },
    },
  },
);
