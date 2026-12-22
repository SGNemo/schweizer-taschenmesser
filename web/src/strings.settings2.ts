import { defineBundle } from '@/core/i18n/bundle';

/**
 * Texts of the settings overhaul (overview cards, sub-groups, breadcrumb, module pages) in every UI
 * language. Kept next to the feature instead of in `strings.ts` (a hotspot).
 */
export const tSettings2 = defineBundle(
  {
    overview: {
      title: 'Überblick',
      open: 'Öffnen',
      look: {
        theme: { system: 'Wie das Gerät', light: 'Hell', dark: 'Dunkel' },
        density: { normal: 'Normal', compact: 'Kompakt' },
        context: 'Farbschema und Abstände, nur auf diesem Gerät',
      },
      security: {
        locked: 'Tresor gesperrt',
        unlocked: 'Tresor offen',
        noVault: 'Tresor nicht eingeschaltet',
        autoLock: (min: string) => `Sperrt nach ${min} Min.`,
        backupAt: (when: string) => `Letztes Backup: ${when}`,
        noBackup: 'Noch kein automatisches Backup',
      },
      sync: {
        off: 'Aus',
        on: 'Verbunden',
        syncing: 'Gleicht ab …',
        error: 'Fehler beim Abgleich',
        lastAt: (when: string) => `Letzter Abgleich: ${when}`,
        never: 'Noch nicht abgeglichen',
        devices: (n: number) => (n === 1 ? '1 Gerät' : `${n} Geräte`),
        offContext: 'Deine Daten bleiben auf diesem Gerät',
      },
      ai: {
        off: 'Aus',
        none: 'Nicht eingerichtet',
        providers: (n: number) => (n === 1 ? '1 Anbieter' : `${n} Anbieter`),
        tokensToday: (n: string) => `Heute ${n} Tokens`,
        noTokens: 'Heute noch nichts verbraucht',
      },
      notifications: {
        notAllowed: 'Nicht erlaubt',
        allowed: 'Erlaubt',
        quiet: (from: string, to: string) => `Ruhezeit ${from}–${to}`,
        quietOff: 'Keine Ruhezeit',
        muted: (until: string) => `Pause bis ${until}`,
      },
      updates: {
        version: (v: string) => `Version ${v}`,
        available: 'Update verfügbar',
        current: 'Aktuell',
      },
      storage: {
        title: 'Speicher',
        used: (size: string) => `${size} belegt`,
        unknown: 'Größe nicht verfügbar',
        context: 'Gelöschtes endgültig entfernen schafft Platz',
      },
      modules: {
        active: (n: number, total: number) => `${n} von ${total} aktiv`,
        context: 'Module ein- und ausschalten, jedes mit eigenen Einstellungen',
      },
    },
    groups: {
      profile: 'Name und Region',
      input: 'Eingabe',
      look: 'Aussehen',
      reading: 'Lesen und Aufmerksamkeit',
      more: 'Weitere',
      switch: 'Abschalten',
      providers: 'Anbieter und Schreiben',
      usage: 'Nutzung',
      services: 'Dienste',
      network: 'Netzwerk und Zugriff',
      app: 'Die App',
      legal: 'Rechtliches',
      manage: 'Verwalten',
      support: 'Hilfe und Zurücksetzen',
    },
    nav: {
      breadcrumb: 'Pfad',
      root: 'Einstellungen',
      toc: 'Auf dieser Seite',
      sections: 'Abschnitte',
    },
    advanced: {
      title: 'Erweitert',
      hint: (n: number) =>
        n === 1 ? '1 weiterer Bereich, selten nötig' : `${n} weitere Bereiche, selten nötig`,
    },
    scope: {
      local: 'Nur auf diesem Gerät',
      synced: 'Wird zwischen deinen Geräten abgeglichen',
      mixed: 'Teils nur auf diesem Gerät, teils abgeglichen',
    },
    changed: {
      badge: 'Vom Standard abweichend',
      field: 'Geändert',
      resetField: 'Auf Standard',
      resetFieldNamed: (label: string) => `${label}: auf Standard zurücksetzen`,
      resetFieldDone: (label: string) => `„${label}“ auf Standard gesetzt`,
      resetModule: 'Alle Einstellungen des Moduls auf Standard',
    },
    preview: {
      title: 'Vorschau',
      look: {
        heading: 'So sieht es aus',
        body: 'Text, Link und Schaltfläche in deiner Auswahl',
        link: 'Ein Link',
        button: 'Schaltfläche',
      },
      reminder: {
        title: 'Beispiel-Erinnerung',
        body: 'Wasser trinken',
        when: 'jetzt',
        hint: 'So zeigt sich eine Erinnerung. Es wird nichts gesendet.',
      },
    },
    notes: {
      autoLockLong: 'Der Tresor bleibt bis zu 30 Minuten ohne Eingabe offen. Kürzer ist sicherer.',
      backgroundDelay:
        'Wechselst du zu einer anderen App, bleibt der Tresor noch 30 Sekunden offen.',
    },
    modulePage: {
      all: 'Alle Module',
      library: 'In der Bibliothek ansehen',
      changed: (n: number) => (n === 1 ? '1 geändert' : `${n} geändert`),
      // The list in Einstellungen → Module (same row as Werkzeugkasten): state words "an"/"aus" only.
      groupCount: (on: number, total: number) => `${on} von ${total} an`,
      settings: 'Einstellungen',
      settingsOf: (name: string) => `Einstellungen von ${name}`,
      allModules: 'Alle Module ansehen',
      allTools: 'Alle Werkzeuge ansehen',
      noSettings: 'Dieses Modul hat keine eigenen Einstellungen.',
      fieldsFailed: 'Die Einstellungen dieses Moduls ließen sich gerade nicht laden.',
      notFound: 'Dieses Modul gibt es nicht oder es ist ausgeschaltet.',
      blocks: {
        general: 'Allgemein',
        display: 'Anzeige',
        notifications: 'Benachrichtigungen',
        data: 'Daten',
        advanced: 'Erweitert',
      },
    },
  },
  {
    en: {
      overview: {
        title: 'Overview',
        open: 'Open',
        look: {
          theme: { system: 'Like the device', light: 'Light', dark: 'Dark' },
          density: { normal: 'Normal', compact: 'Compact' },
          context: 'Colour scheme and spacing, on this device only',
        },
        security: {
          locked: 'Password vault locked',
          unlocked: 'Password vault open',
          noVault: 'Password vault not switched on',
          autoLock: (min: string) => `Locks after ${min} min`,
          backupAt: (when: string) => `Last backup: ${when}`,
          noBackup: 'No automatic backup yet',
        },
        sync: {
          off: 'Off',
          on: 'Connected',
          syncing: 'Syncing …',
          error: 'Sync error',
          lastAt: (when: string) => `Last sync: ${when}`,
          never: 'Not synced yet',
          devices: (n: number) => (n === 1 ? '1 device' : `${n} devices`),
          offContext: 'Your data stays on this device',
        },
        ai: {
          off: 'Off',
          none: 'Not set up',
          providers: (n: number) => (n === 1 ? '1 provider' : `${n} providers`),
          tokensToday: (n: string) => `${n} tokens today`,
          noTokens: 'Nothing used today',
        },
        notifications: {
          notAllowed: 'Not allowed',
          allowed: 'Allowed',
          quiet: (from: string, to: string) => `Quiet hours ${from}–${to}`,
          quietOff: 'No quiet hours',
          muted: (until: string) => `Paused until ${until}`,
        },
        updates: {
          version: (v: string) => `Version ${v}`,
          available: 'Update available',
          current: 'Up to date',
        },
        storage: {
          title: 'Storage',
          used: (size: string) => `${size} used`,
          unknown: 'Size not available',
          context: 'Removing deleted items for good frees space',
        },
        modules: {
          active: (n: number, total: number) => `${n} of ${total} on`,
          context: 'Switch modules on and off, each with its own settings',
        },
      },
      groups: {
        profile: 'Name and region',
        input: 'Input',
        look: 'Look',
        reading: 'Reading and attention',
        more: 'More',
        switch: 'Turn off',
        providers: 'Providers and writing',
        usage: 'Usage',
        services: 'Services',
        network: 'Network and access',
        app: 'The app',
        legal: 'Legal',
        manage: 'Manage',
        support: 'Help and reset',
      },
      nav: {
        breadcrumb: 'Path',
        root: 'Settings',
        toc: 'On this page',
        sections: 'Sections',
      },
      advanced: {
        title: 'Advanced',
        hint: (n: number) =>
          n === 1 ? '1 more area, rarely needed' : `${n} more areas, rarely needed`,
      },
      scope: {
        local: 'On this device only',
        synced: 'Kept in step between your devices',
        mixed: 'Partly on this device only, partly kept in step',
      },
      changed: {
        badge: 'Differs from the default',
        field: 'Changed',
        resetField: 'Use default',
        resetFieldNamed: (label: string) => `${label}: reset to default`,
        resetFieldDone: (label: string) => `“${label}” set to the default`,
        resetModule: 'Reset all settings of this module',
      },
      preview: {
        title: 'Preview',
        look: {
          heading: 'This is how it looks',
          body: 'Text, link and button in your choice',
          link: 'A link',
          button: 'Button',
        },
        reminder: {
          title: 'Sample reminder',
          body: 'Drink some water',
          when: 'now',
          hint: 'This is how a reminder appears. Nothing is sent.',
        },
      },
      notes: {
        autoLockLong:
          'The password vault stays open for up to 30 minutes without input. Shorter is safer.',
        backgroundDelay:
          'If you switch to another app, the password vault stays open for another 30 seconds.',
      },
      modulePage: {
        all: 'All modules',
        library: 'View in the library',
        changed: (n: number) => (n === 1 ? '1 changed' : `${n} changed`),
        groupCount: (on: number, total: number) => `${on} of ${total} on`,
        settings: 'Settings',
        settingsOf: (name: string) => `Settings of ${name}`,
        allModules: 'See all modules',
        allTools: 'See all tools',
        noSettings: 'This module has no settings of its own.',
        fieldsFailed: 'This module’s settings couldn’t be loaded just now.',
        notFound: 'This module does not exist or is switched off.',
        blocks: {
          general: 'General',
          display: 'Display',
          notifications: 'Notifications',
          data: 'Data',
          advanced: 'Advanced',
        },
      },
    },
  },
);
