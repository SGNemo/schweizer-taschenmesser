import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `connectors` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`google`, `desktopOnly`, `ics`, `icsName`, `icsDescription`, `errors`) stay in `t.connectors` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/connectors.ts`.
 */
export const deConnectors = {
  title: 'Verbindungen',
  intro:
    'Hole Termine und Vorschläge aus Diensten ein, die du schon nutzt. Alles wird nur gelesen.',
  statusLabel: 'Status',
  status: {
    disconnected: 'Nicht verbunden',
    connected: 'Verbunden',
    expired: 'Abgelaufen',
    'rate-limited': 'Pausiert',
    error: 'Fehler',
  } as Record<string, string>,
  lastSync: (when: string) => `Zuletzt abgeglichen: ${when}`,
  events: (n: number) => (n === 1 ? '1 Termin übernommen' : `${n} Termine übernommen`),
  connect: 'Verbinden',
  reconnect: 'Neu anmelden',
  cancelLogin: 'Anmeldung abbrechen',
  connecting: 'Warte auf die Anmeldung im Browser …',
  disconnect: 'Trennen',
  syncNow: 'Jetzt abgleichen',
  syncing: 'Wird abgeglichen …',
  syncDone: (added: number, updated: number, removed: number) =>
    `Fertig: ${added} neu, ${updated} geändert, ${removed} entfernt.`,
  features: 'Was soll gelesen werden?',
  calendars: 'Kalender',
  calendarsHint: 'Nur die angehakten Kalender werden übernommen.',
  disconnectTitle: (name: string) => `${name} trennen?`,
  disconnectBody:
    'Der Zugriff wird beim Dienst widerrufen und die gespeicherten Anmeldedaten werden von diesem Gerät gelöscht.',
  disconnectBodyNoRevoke:
    'Die gespeicherten Anmeldedaten werden von diesem Gerät gelöscht. Der Dienst kennt keinen Widerruf durch die App: Den Zugriff entziehst du in deinem Konto beim Dienst (bei Spotify unter „Apps verwalten“).',
  keepData: 'Übernommene Termine behalten',
  deleteData: 'Übernommene Termine löschen',
  accounts: 'Konten',
  accountsHint:
    'Mehrere Google-Konten sind möglich. Jedes Konto wird einzeln angemeldet und lässt sich einzeln entfernen.',
  addAccount: 'Weiteres Konto hinzufügen',
  accountUnnamed: (n: number) => `Konto ${n}`,
  removeAccount: 'Konto entfernen',
  removeAccountTitle: (name: string) => `${name} entfernen?`,
  removeAccountBody:
    'Der Zugriff dieses Kontos wird beim Dienst widerrufen und seine Anmeldedaten werden von diesem Gerät gelöscht. Die anderen Konten bleiben.',
  client: {
    title: 'Eigene Google-Anwendung',
    intro:
      'Für die Anmeldung brauchst du eine eigene „OAuth-Client-ID“ (Typ Desktop-App) aus der Google Cloud Console. So geht es: in der Console ein Projekt anlegen, Google Calendar API und Gmail API aktivieren, dann unter „Anmeldedaten“ eine OAuth-Client-ID erstellen und Client-ID und Client-Secret hier eintragen.',
    id: 'Client-ID',
    secret: 'Client-Secret',
    secretHint: 'Google verlangt es auch bei Desktop-Apps; es gilt dort nicht als vertraulich.',
    save: 'Speichern',
    saved: 'Zugangsdaten gespeichert.',
    missing: 'Trage zuerst die Client-ID ein.',
  },
  scan: {
    title: 'E-Mails durchsuchen',
    intro:
      'Die App liest von den letzten Mails nur Absender, Betreff, Datum und die Vorschauzeile und sucht darin lokal nach Rechnungen, Abos, Terminen und Verträgen. Gespeichert wird erst, was du in der Vorschau bestätigst; der Mailtext selbst wird nie gespeichert und nie an eine KI geschickt.',
    period: 'Zeitraum',
    months: (n: number) => (n === 1 ? 'Letzter Monat' : `Letzte ${n} Monate`),
    start: 'Mails lesen',
    reading: (done: number, total: number) => `Es werden Mails gelesen … ${done} von ${total}`,
    summary: (n: number, months: number) =>
      `${n} Mails aus den letzten ${months === 1 ? 'Monat' : `${months} Monaten`} gelesen (Absender, Betreff, Datum, Vorschauzeile).`,
    notConnected:
      'Verbinde zuerst Google unter Einstellungen → Verbindungen und schalte „E-Mails“ ein.',
    none: 'In diesen Mails wurde nichts Passendes erkannt.',
  },
} as const;

/** Shape of these texts in every language. */
export type ConnectorsStrings = Shape<typeof deConnectors>;

/** `connectors` page texts in the current language (catalog part `connectors`, then German). */
export const tConnectors: typeof deConnectors = localizeArea(deConnectors, 'connectors');
