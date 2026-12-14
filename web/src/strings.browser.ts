import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `browser` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `settings`) stay in `t.browser` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/browser.ts`.
 */
export const deBrowser = {
  unsupported: {
    title: 'Den Browser gibt es nur in der Desktop-App',
    body: 'Hier öffnen Adressen im Browser deines Geräts.',
  },
  hint: 'Kein vollwertiger Browser. Für Online-Banking den Systembrowser nutzen.',
  failed: {
    title: (reason: string) => `Seite konnte nicht geladen werden: ${reason}`,
    timeout: 'Das Seitenfenster hat nicht rechtzeitig geantwortet',
    address: 'Diese Adresse kann der eingebaute Browser nicht öffnen',
    native: 'Das Seitenfenster ließ sich nicht anlegen',
    gone: 'Dieser Tab ist nicht mehr da',
    reopen: 'Tab neu öffnen',
    body: 'Der Rest von Nemo ist davon nicht betroffen.',
    openSystem: 'Im Systembrowser öffnen',
    retry: 'Noch einmal versuchen',
  },
  tabs: {
    title: 'Offene Tabs',
    openAll: 'Alle Tabs anzeigen',
    back: 'Zurück zur Seite',
    none: 'Keine Tabs offen.',
    new: 'Neuer Tab',
    private: 'Privat',
    close: (title: string) => `Tab schließen: ${title}`,
  },
  reader: {
    title: 'Lesemodus',
    loading: 'Seite wird geladen …',
    failed:
      'Diese Seite lässt sich nicht als Text lesen. Bleib auf der Seite oder öffne sie im Systembrowser.',
    note: 'Nemo lädt die Seite noch einmal ohne Anmeldung und ohne Cookies und zeigt nur den Text.',
    unavailable: 'Der Lesemodus gibt es für https-Seiten in normalen Tabs, nicht in privaten.',
    back: 'Zurück zur Seite',
  },
  toolbar: {
    back: 'Zurück',
    forward: 'Vor',
    reload: 'Neu laden',
    address: 'Adresse oder Suchbegriff',
    go: 'Öffnen',
    menu: 'Weitere Aktionen',
    newTab: 'Neuer Tab',
    closeTab: 'Tab schließen',
    privateTab: 'Privat',
    untitled: 'Neuer Tab',
    addBookmark: 'Lesezeichen setzen',
    removeBookmark: 'Lesezeichen entfernen',
    tabs: 'Tabs',
    loading: 'Seite wird geladen',
  },
  start: {
    title: 'Wohin soll es gehen?',
    private: 'Privater Tab: nichts davon landet im Verlauf.',
    showAll: 'Alle Lesezeichen anzeigen',
    newPrivate: 'Privaten Tab öffnen',
    bookmarks: 'Lesezeichen',
    recent: 'Zuletzt besucht',
    reopen: 'Tab neu öffnen',
    reopenHint: (title: string) => `Zuletzt offen: ${title}`,
    none: 'Noch nichts gespeichert.',
  },
  menu: {
    reader: 'Lesemodus',
    saveToList: 'In Merkliste speichern',
    saveAsNote: 'Als Notiz speichern',
    openSystem: 'Im Systembrowser öffnen',
    zoomIn: 'Vergrößern',
    zoomOut: 'Verkleinern',
    zoomReset: 'Zoom zurücksetzen',
    zoom: (percent: number) => `Zoom ${percent} %`,
    bookmarks: 'Lesezeichen',
    history: 'Verlauf',
    blocker: 'Blocker',
    clearData: 'Browserdaten löschen',
    findHint: 'Auf der Seite suchen: Strg+F',
    newPrivate: 'Neuer privater Tab',
    close: 'Menü schließen',
    groupPage: 'Diese Seite',
    groupBrowser: 'Browser',
    backToMenu: 'Zurück zum Menü',
  },
  savedToList: 'In der Merkliste gespeichert',
  listOff: 'Schalte das Modul Merkliste in der Bibliothek ein, um Seiten dorthin zu speichern.',
  http: {
    title: 'Diese Seite ist nicht verschlüsselt',
    body: (host: string) =>
      `${host} wird über HTTP geladen. Andere im Netzwerk können mitlesen. Gib hier keine Passwörter ein.`,
    back: 'Zurück',
    proceed: 'Trotzdem öffnen',
  },
  bookmarks: {
    title: 'Lesezeichen',
    empty: 'Noch keine Lesezeichen. Mit dem Stern in der Leiste speicherst du die aktuelle Seite.',
    added: 'Lesezeichen gesetzt',
    removed: 'Lesezeichen entfernt',
  },
  history: {
    title: 'Verlauf',
    empty: 'Noch kein Verlauf.',
    off: 'Der Verlauf ist ausgeschaltet. Du kannst ihn in den Einstellungen einschalten.',
    clear: 'Verlauf löschen',
    cleared: 'Verlauf gelöscht',
  },
  blocker: {
    title: 'Blocker',
    intro:
      'Der Blocker hält bekannte Werbe- und Tracker-Server fern. Er ist nicht vollständig: Server, die du hier blockst, kommen dazu.',
    off: 'Der Blocker ist ausgeschaltet. Du kannst ihn in den Einstellungen einschalten.',
    blockedCount: (n: number) => (n === 1 ? '1 Anfrage blockiert' : `${n} Anfragen blockiert`),
    thirdParties: 'Fremde Server auf dieser Seite',
    none: 'Diese Seite hat keine fremden Server kontaktiert.',
    block: 'Blocken',
    blockHost: (host: string) => `${host} blockieren`,
    rules: 'Eigene Regeln',
    noRules: 'Noch keine eigenen Regeln.',
    removeRule: 'Regel entfernen',
    ruleAdded: 'Regel gespeichert',
    pauseSite: 'Auf dieser Seite pausieren',
    resumeSite: 'Auf dieser Seite wieder einschalten',
  },
  external: {
    hint: 'Seiten öffnen im Browser deines Geräts (Custom Tab). Tabs, Suche auf der Seite und Zoom sind die des Browsers; Nemo behält deine Lesezeichen und den Verlauf.',
    failed: 'Die Adresse ließ sich nicht öffnen.',
    noBookmarks: 'Noch keine Lesezeichen. Öffne eine Adresse und tippe danach auf den Stern.',
    lastOpened: (address: string) => `Zuletzt geöffnet: ${address}`,
    bookmarkAdd: (site: string) => `${site} zu Lesezeichen hinzufügen`,
    bookmarkRemove: (site: string) => `${site} aus Lesezeichen entfernen`,
    manage: 'Lesezeichen verwalten',
    manageDone: 'Fertig',
  },
  popupBlocked: 'Ein Pop-up wurde blockiert.',
  unfiltered: 'Der Werbeblocker läuft in diesem Tab nicht. Schließ den Tab und öffne ihn neu.',
  download: {
    offer: (name: string, host: string) => `${host} bietet „${name}“ zum Download an.`,
    start: 'Herunterladen',
    started: (name: string) => `„${name}“ kommt in Downloads an.`,
    show: 'Ansehen',
    failed:
      'Der Download ließ sich nicht starten. Unter „Ordner wählen …“ versuchst du es noch einmal und siehst, woran es liegt.',
    toManager: 'Ordner wählen …',
    openSystem: 'Im Systembrowser öffnen',
    dismiss: 'Verwerfen',
    needModule: 'Dafür braucht es das Modul „Downloads“.',
  },
  clear: {
    title: 'Browserdaten löschen?',
    body: 'Löscht Cookies, Cache, Website-Daten und Vorschaubilder des Browsers und schließt alle Tabs. Lesezeichen und Verlauf bleiben.',
    confirm: 'Löschen',
    done: 'Browserdaten gelöscht',
    failed: 'Browserdaten ließen sich nicht ganz löschen. Die Vorschaubilder sind gelöscht.',
  },
} as const;

/** Shape of these texts in every language. */
export type BrowserStrings = Shape<typeof deBrowser>;

/** `browser` page texts in the current language (catalog part `browser`, then German). */
export const tBrowser: typeof deBrowser = localizeArea(deBrowser, 'browser');
