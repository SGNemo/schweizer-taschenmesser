import type { Strings } from '@/strings';
import type { ConnectorsStrings } from '@/strings.connectors';

export const connectors: Strings['connectors'] & ConnectorsStrings = {
  title: 'Connections',
  errors: {
    expired: 'The connection has expired. Please sign in again.',
    'rate-limited': 'The service reported too many requests. It will try again later.',
    'not-configured': 'Credentials are still missing.',
    'no-proxy': 'In the browser, this fetch needs the sync server (Settings → Sync & backup).',
    network: 'The service can’t be reached right now.',
    denied: 'Sign-in was cancelled or denied.',
    'bad-response': 'The service sent an unexpected response.',
    unsupported: 'That isn’t possible on this device.',
    'port-busy': 'Port in use. Close the other program and try connecting again.',
    'premium-required': 'Controlling needs a Premium account.',
    'no-callback':
      'The browser did not report a sign-in. Check the redirect URI entered at the service and whether your account is allowed, then try again.',
    'bad-client': 'The service does not know this client ID. Check the ID you entered.',
    'no-browser': 'The browser for the sign-in could not be opened.',
  } as Record<string, string>,
  icsName: 'Calendar subscription (ICS)',
  icsDescription:
    'Bring in events from a calendar address (read-only). Works with Google Calendar, Outlook, Nextcloud and many others.',
  intro: 'Bring in events and suggestions from services you already use. Everything is read-only.',
  statusLabel: 'Status',
  status: {
    disconnected: 'Not connected',
    connected: 'Connected',
    expired: 'Expired',
    'rate-limited': 'Paused',
    error: 'Error',
  } as Record<string, string>,
  lastSync: (when: string) => `Last synced: ${when}`,
  events: (n: number) => (n === 1 ? '1 event imported' : `${n} events imported`),
  connect: 'Connect',
  reconnect: 'Sign in again',
  cancelLogin: 'Cancel sign-in',
  connecting: 'Waiting for sign-in in the browser …',
  disconnect: 'Disconnect',
  syncNow: 'Sync now',
  syncing: 'Syncing …',
  syncDone: (added: number, updated: number, removed: number) =>
    `Done: ${added} new, ${updated} changed, ${removed} removed.`,
  desktopOnly:
    'Sign-in only works in the Windows app. On your phone and in the browser, events arrive via sync or a calendar subscription (ICS).',
  features: 'What should be read?',
  calendars: 'Calendars',
  calendarsHint: 'Only the ticked calendars are imported.',
  disconnectTitle: (name: string) => `Disconnect ${name}?`,
  disconnectBody:
    'Access is revoked at the service and the stored sign-in data is deleted from this device.',
  disconnectBodyNoRevoke:
    'The stored sign-in data is deleted from this device. The service offers no revoke for the app: remove its access in your account there (on Spotify under “Manage apps”).',
  keepData: 'Keep imported events',
  deleteData: 'Delete imported events',
  accounts: 'Accounts',
  accountsHint:
    'You can use several Google accounts. Each one signs in on its own and can be removed on its own.',
  addAccount: 'Add another account',
  accountUnnamed: (n: number) => `Account ${n}`,
  removeAccount: 'Remove account',
  removeAccountTitle: (name: string) => `Remove ${name}?`,
  removeAccountBody:
    'This account’s access is revoked at the service and its sign-in data is deleted from this device. Your other accounts stay.',
  client: {
    title: 'Your own Google app',
    intro:
      'To sign in, you need your own “OAuth client ID” (type Desktop app) from the Google Cloud Console. How: create a project in the console, enable the Google Calendar API and the Gmail API, then create an OAuth client ID under “Credentials” and enter the client ID and client secret here.',
    id: 'Client ID',
    secret: 'Client secret',
    secretHint: 'Google requires it for desktop apps too; there it isn’t considered confidential.',
    save: 'Save',
    saved: 'Credentials saved.',
    missing: 'Enter the client ID first.',
  },
  scan: {
    title: 'Search emails',
    intro:
      'From your recent emails, the app only reads sender, subject, date and the preview line, and looks locally for invoices, subscriptions, events and contracts. Only what you confirm in the preview is saved; the email text itself is never saved and never sent to an AI.',
    period: 'Period',
    months: (n: number) => (n === 1 ? 'Last month' : `Last ${n} months`),
    start: 'Read emails',
    reading: (done: number, total: number) => `Reading emails … ${done} of ${total}`,
    summary: (n: number, months: number) =>
      `Read ${n} ${n === 1 ? 'email' : 'emails'} from the last ${months === 1 ? 'month' : `${months} months`} (sender, subject, date, preview line).`,
    notConnected: 'First connect Google under Settings → Connections and turn on “Emails”.',
    none: 'Nothing relevant was found in these emails.',
  },
  ics: {
    listLabel: 'Calendar subscriptions',
    name: 'Name (optional)',
    defaultName: (n: number) => `Calendar ${n}`,
    url: 'Calendar address',
    urlHint:
      'e.g. in Google Calendar: Settings → Calendar → Integrate → “Secret address in iCal format”. Don’t share it.',
    add: 'Add calendar',
    checking: 'Checking …',
    remove: (name: string) => `Remove calendar “${name}”`,
    badUrl:
      'That isn’t a valid public address (https://… or webcal://…). Addresses on your own network or with credentials are not allowed.',
    notACalendar: 'There is no calendar at this address.',
    unreachable: 'The address can’t be reached.',
    noProxy:
      'In the browser, this needs the sync server (Settings → Sync & backup), because calendar services block fetching from the browser.',
  },
  google: {
    name: 'Google',
    description:
      'Read calendars and mail. Managing and sending mail are separate permissions that you switch on only when you need them.',
    calendarFeature: 'Calendar',
    calendarFeatureHint: 'Show events from your Google calendars.',
    mailFeature: 'Emails',
    mailFeatureHint:
      'Read mail in the “Mail” module and search on demand for invoices, subscriptions, appointments and contracts. Read-only.',
    modifyFeature: 'Manage mail',
    modifyFeatureHint:
      'Lets Nemo mark mail as read, archive it, label it, move it to the trash and save drafts – each time only after you confirm, nothing is deleted for good. Note: with this permission Google technically also allows sending; Nemo still only sends with “Send mail” switched on and after you confirm.',
    sendFeature: 'Send mail',
    sendFeatureHint:
      'Lets Nemo send mail in your name (new mail, reply, forward) – only when you confirm “Send”, with a short time to take it back. Without this option Nemo sends nothing.',
  },
};
