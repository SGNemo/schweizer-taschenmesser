import { formatBytes } from '@/core/i18n/format';
import { defineBundle } from '@/core/i18n/bundle';
import type { NetWhen } from '@/core/net/catalogue';

/** Texts of the connection log and "Netzwerk sperren" (Einstellungen → Verbindungen). */
export const tNet = defineBundle(
  {
    title: 'Was ging wohin?',
    description:
      'Was die App selbst seit dem Start ins Netz geschickt hat, nie Inhalte. Die Liste bleibt auf diesem Gerät.',
    descriptionMore:
      'Du siehst Zeit, Ziel, Anlass und Größe. Nicht darin: was die Windows- oder Android-App direkt lädt (Seiten im Browser-Modul, Downloads und Torrents, Abgleich im Heimnetz, Push-Anmeldung des Browsers) und in der Web-Version das Nachladen der App und ihrer Updates von ihrer eigenen Adresse.',
    keywords: [
      'Netzwerk',
      'Verbindungsprotokoll',
      'Sperren',
      'Offline',
      'Datenschutz',
      'Protokoll',
      'Adressen',
    ],
    summary: (n: number, hosts: number) =>
      n === 0
        ? 'Seit dem Start: keine Verbindung.'
        : `Seit dem Start: ${n} ${n === 1 ? 'Verbindung' : 'Verbindungen'} zu ${hosts} ${hosts === 1 ? 'Ziel' : 'Zielen'}.`,
    empty: 'Bisher keine Verbindung.',
    listLabel: 'Verbindungen seit dem Start',
    reasons: {
      update: 'Update-Prüfung',
      sync: 'Synchronisierung',
      push: 'Erinnerungen (Push)',
      calendar: 'Kalender-Abo',
      connector: 'Verbindung (Google, Spotify)',
      ai: 'KI',
      weather: 'Wetter',
      clock: 'Uhr: Wetter bei Orten',
      maps: 'Karte und Ortssuche',
      currency: 'Währungsrechner',
      ip: 'Öffentliche IP anzeigen',
      breach: 'Tresor: Abgleich mit Datenlecks',
      download: 'Modell-Download',
      other: 'Sonstiges',
    } as Record<string, string>,
    status: {
      blocked: 'gesperrt',
      error: 'keine Antwort',
      native: 'von der App selbst, Größe unbekannt',
    } as Record<string, string>,
    statusCode: (code: number) => `Antwort ${code}`,
    size: (out: number, inn: number | undefined) =>
      inn === undefined
        ? `gesendet ${formatBytes(out)}`
        : `gesendet ${formatBytes(out)}, empfangen ${formatBytes(inn)}`,
    block: 'Netzwerk sperren',
    blockHint:
      'Die App selbst sendet nichts mehr. Browser-Modul, Downloads und Heimnetz laufen weiter.',
    blockMore:
      'Die Sperre gilt, bis du sie ausschaltest. Nicht erfasst: Seiten im Browser-Modul, Downloads und Torrents, der Abgleich im Heimnetz, die Push-Anmeldung des Browsers und in der Web-Version das Nachladen der App von ihrer eigenen Adresse; sie starten nur, wenn du sie öffnest oder einrichtest, und laufen dann auch bei gesperrtem Netz.',
    blockedNote:
      'Das Netzwerk ist für die App gesperrt. Synchronisierung, Update-Prüfung, Wetter und KI melden „gesperrt“; deine Daten und diese Liste funktionieren weiter. Ausnahmen stehen unter „Netzwerk sperren“.',
    keep: 'Liste auf diesem Gerät behalten',
    keepHint: 'Sonst nur bis zum Schließen der App. Sie wird nie synchronisiert oder gesichert.',
    clear: 'Liste leeren',
    cleared: 'Liste geleert.',
    catalogue: {
      title: 'Was überhaupt ins Netz gehen kann',
      intro:
        'Die festen Adressen aus dem Code der App (dazu die Download-Server, auf die sie weiterleiten), bei jedem Testlauf gegen den Code geprüft. Dazu kommt, was du selbst einträgst oder öffnest, und wenn du Push nutzt, der Push-Dienst deines Browsers.',
      when: {
        auto: 'Automatisch, höchstens einmal am Tag; abschaltbar unter Updates',
        setup: 'Nur wenn du es eingerichtet hast',
        click: 'Nur nach deinem Klick',
      } satisfies Record<NetWhen, string>,
      own: 'eine Adresse, die du selbst einträgst',
      other:
        'Was du selbst einträgst oder öffnest: Feeds, E-Mail-Konto und Bilder in Mails (nur wenn du sie erlaubst), Link-Vorschauen, Seiten im Browser-Modul, Downloads und Torrents, Abgleich im Heimnetz',
    },
  },
  {
    en: {
      title: 'What went where?',
      description:
        'What the app itself has sent to the network since it started, never content. The list stays on this device.',
      descriptionMore:
        'You see time, destination, reason and size. Not in it: what the Windows or Android app loads directly (pages in the browser module, downloads and torrents, home-network sync, the browser’s push sign-up) and, in the web version, loading the app and its updates from its own address.',
      keywords: ['network', 'connection log', 'block', 'offline', 'privacy', 'log', 'destinations'],
      summary: (n: number, hosts: number) =>
        n === 0
          ? 'Since start: no connection.'
          : `Since start: ${n} ${n === 1 ? 'connection' : 'connections'} to ${hosts} ${hosts === 1 ? 'destination' : 'destinations'}.`,
      empty: 'No connection so far.',
      listLabel: 'Connections since start',
      reasons: {
        update: 'Update check',
        sync: 'Sync',
        push: 'Reminders (push)',
        calendar: 'Calendar subscription',
        connector: 'Connection (Google, Spotify)',
        ai: 'AI',
        weather: 'Weather',
        clock: 'Clock: weather at places',
        maps: 'Map and place search',
        currency: 'Currency converter',
        ip: 'Show public IP',
        breach: 'Password vault: known-leak check',
        download: 'Model download',
        other: 'Other',
      } as Record<string, string>,
      status: {
        blocked: 'blocked',
        error: 'no answer',
        native: 'made by the app itself, size unknown',
      } as Record<string, string>,
      statusCode: (code: number) => `Answer ${code}`,
      size: (out: number, inn: number | undefined) =>
        inn === undefined
          ? `sent ${formatBytes(out)}`
          : `sent ${formatBytes(out)}, received ${formatBytes(inn)}`,
      block: 'Block network',
      blockHint:
        'The app itself sends nothing. The browser module, downloads and the home network keep working.',
      blockMore:
        'The block stays until you switch it off. Not covered: pages in the browser module, downloads and torrents, home-network sync, the browser’s push sign-up and, in the web version, loading the app from its own address; they only start when you open or set them up, and then keep running while the network is blocked.',
      blockedNote:
        'The network is blocked for the app. Sync, update check, weather and AI report “blocked”; your data and this list keep working. Exceptions are listed under “Block network”.',
      keep: 'Keep the list on this device',
      keepHint:
        'Otherwise it only lasts until the app closes. The list is never synced, backed up or added to diagnostics.',
      clear: 'Clear list',
      cleared: 'List cleared.',
      catalogue: {
        title: 'What can go to the network at all',
        intro:
          "The fixed addresses in the app's code (plus the download servers they redirect to), checked against the code on every test run. Beyond these, what you enter or open yourself, and if you use push, your browser's push service.",
        when: {
          auto: 'Automatic, at most once a day; can be switched off under Updates',
          setup: 'Only when you set it up',
          click: 'Only after your click',
        } satisfies Record<NetWhen, string>,
        own: 'an address you enter yourself',
        other:
          'What you enter or open yourself: feeds, your mail account and images in mails (only when you allow them), link previews, pages in the browser module, downloads and torrents, home-network sync',
      },
    },
  },
);
