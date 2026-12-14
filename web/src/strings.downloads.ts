import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `downloads` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `settings`, `torrent`) stay in `t.downloads` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/downloads.ts`.
 */
export const deDownloads = {
  unsupported: {
    title: 'Den Download-Manager gibt es nur in der Desktop-App',
    body: 'Auf diesem Gerät lädt der Browser deines Geräts Dateien herunter.',
  },
  watchFailed:
    'Die Liste der Downloads ließ sich gerade nicht lesen. Laufende Downloads gehen weiter.',
  hint: 'Dateien landen nur im gewählten Ordner. Nemo öffnet oder startet sie nie von selbst.',
  /** L1 „Eingang“: where a file came from, as the tile's top line and the filter. */
  source: {
    label: 'Quelle',
    all: 'Alle',
    web: 'Aus dem Netz',
    exchange: 'Vom Handy',
  },
  sections: {
    coming: 'Kommt an',
    missed: 'Nicht angekommen',
    arrived: 'Angekommen',
  },
  band: {
    unit: (n: number) => (n === 1 ? 'läuft' : 'laufen'),
    context: (speed: string) => `mit ${speed}/s`,
  },
  folder: {
    show: 'Zielordner zeigen',
  },
  add: {
    title: 'Download eintragen',
    url: 'Adresse (http:// oder https://)',
    folder: 'Ordner',
    pick: 'Ordner wählen',
    hash: 'Prüfsumme (optional, SHA-256 oder SHA-512)',
    hashHelp: 'Nach dem Download wird die Datei damit verglichen.',
    folderHelp: 'Ändern mit „Ordner wählen“.',
    submit: 'Herunterladen',
    cancel: 'Abbrechen',
    http: 'Diese Adresse ist nicht verschlüsselt (HTTP).',
  },
  errors: {
    scheme: 'Nur Adressen mit http:// oder https:// gehen.',
    url: 'Das ist keine gültige Adresse.',
    dir: 'Nemo speichert nur in Ordnern, die du mit „Ordner wählen“ ausgesucht hast. Wähle den Ordner dort aus.',
    blocked: 'Von Adressen im Heimnetz oder auf diesem PC lädt Nemo nichts herunter.',
    hash: 'Die Prüfsumme muss 64 (SHA-256) oder 128 (SHA-512) Zeichen aus 0–9 und a–f haben.',
    other: 'Das hat nicht geklappt.',
  },
  state: {
    queued: 'Wartet',
    running: 'Lädt',
    paused: 'Pausiert',
    done: 'Angekommen',
    failed: 'Fehlgeschlagen',
  },
  failed: {
    http: 'Der Server hat die Datei nicht geliefert.',
    io: 'Die Datei konnte nicht geschrieben werden.',
    checksum: 'Die Prüfsumme stimmt nicht. Die Datei wurde gelöscht.',
    size: 'Die Datei ist unvollständig angekommen.',
    space:
      'Auf dem Laufwerk ist nicht genug Platz. Mach Platz frei und setze den Download dann fort.',
    blocked:
      'Die Adresse führt ins Heimnetz oder auf diesen PC. Von dort lädt Nemo nichts. Prüfe die Adresse.',
    redirect:
      'Die Adresse leitet zu oft weiter oder auf eine unverschlüsselte Adresse. Prüfe die Adresse oder hole die Datei direkt von der Seite des Anbieters.',
    url: 'Die gespeicherte Adresse ist ungültig.',
    scheme: 'Nur Adressen mit http:// oder https:// gehen.',
  },
  row: {
    eta: (d: string) => `noch ${d}`,
    progress: (done: string, total: string) => `${done} von ${total}`,
    unknownTotal: (done: string) => `${done} geladen`,
    speed: (perSecond: string) => `${perSecond}/s`,
  },
  actions: {
    pause: 'Pausieren',
    resume: 'Fortsetzen',
    retry: 'Erneut versuchen',
    reveal: 'Im Ordner zeigen',
    remove: 'Aus der Liste entfernen',
    removeData: 'Mit Datei löschen',
    more: 'Mehr',
    paste: 'Adresse einfügen …',
    open: 'Öffnen',
    linkToPhone: (device: string) => `Adresse an ${device} senden`,
  },
  /** A file received through the exchange (L1): its words here; accepting stays on the exchange page. */
  arrival: {
    state: {
      run: 'Kommt an',
      wait: 'Wartet',
      asks: 'Wartet aufs Annehmen',
      done: 'Angekommen',
      problem: 'Nicht angekommen',
    },
    someDevice: 'Anderes Gerät',
    from: 'Von',
    at: 'Empfangen',
    inExchange: 'Im Austausch ansehen',
    accept: 'Annehmen …',
    failed: 'Das ging nicht. Im Austausch siehst du, ob die Datei noch da ist.',
    eyebrow: (kind: string) => `Austausch · ${kind}`,
  },
  /** „Zu Unterlagen …“ (L1b): a copy of a file that arrived goes into the documents, after their own „Speichern“. */
  toVault: {
    action: 'Zu Unterlagen …',
    needModule: 'Dafür braucht es das Modul „Unterlagen“.',
    /** Why the detail offers no „Zu Unterlagen …“. */
    why: 'Zu Unterlagen',
    notPlain:
      'Diese Dateiart kommt nicht in die Unterlagen. Bilder, PDFs, Texte, Office-Dateien, Audio und Video gehen.',
    tooLarge: (max: string) => `Zu groß für die Unterlagen (höchstens ${max}).`,
    failed: {
      tooLarge: (max: string) => `Die Datei ist zu groß für die Unterlagen (höchstens ${max}).`,
      gone: 'Die Datei ist nicht mehr im Ordner – verschoben oder gelöscht.',
      notReadable: 'Diese Datei lässt sich nicht in die Unterlagen kopieren.',
      busy: 'Gerade steuert ein Handy diesen PC. Danach geht das wieder.',
      noAnswer: 'Die Unterlagen haben nicht geantwortet. Versuch es gleich noch einmal.',
    },
  },
  checksum: {
    label: 'SHA-256',
    verify: 'Prüfsumme vergleichen',
    verifyTitle: 'Prüfsumme vergleichen',
    field: 'Prüfsumme (SHA-256 oder SHA-512)',
    match: 'Stimmt überein',
    mismatch: 'Stimmt nicht überein',
    submit: 'Vergleichen',
  },
  deleteData: {
    title: 'Datei löschen?',
    body: (name: string) => `„${name}“ wird vom Datenträger gelöscht, auch eine unfertige Datei.`,
    confirm: 'Löschen',
  },
  /** What a file is, by its extension (the tile's plate draws it; the detail names it). */
  kinds: {
    disc: 'Abbild',
    archive: 'Archiv',
    document: 'Dokument',
    sheet: 'Tabelle',
    image: 'Bild',
    audio: 'Audio',
    video: 'Video',
    app: 'Programm',
    folder: 'Ordner',
    file: 'Datei',
  },
  tile: {
    share: (state: string, pct: string) => `${state} · ${pct}`,
    hashMatch: 'Prüfsumme stimmt',
    hashMismatch: 'Prüfsumme stimmt nicht',
  },
  detail: {
    label: 'Details',
    eyebrow: (kind: string, ext: string) => `${kind} · ${ext.toUpperCase()}`,
    state: 'Zustand',
    size: 'Größe',
    speed: 'Tempo',
    path: 'Speicherort',
    address: 'Adresse',
    check: 'Prüfung',
    error: 'Fehler',
  },
  /** The BitTorrent part as one state tile with its switch (P8). */
  torrentTile: {
    switch: 'BitTorrent auf diesem PC',
    off: 'Aus',
    starting: 'Startet …',
    ready: 'Bereit',
    stopped: 'Angehalten',
    failed: 'Startet nicht',
    offLine: 'Für Magnet-Links und .torrent-Dateien, die du selbst hast.',
    down: 'Laden',
    up: 'Teilen',
    count: (n: number) => (n === 1 ? 'Torrent' : 'Torrents'),
    peers: 'Verbindungen',
    ratio: 'Verhältnis',
    infoHash: 'Info-Hash',
    more: 'Netz und Windows',
    help: (topic: string) => `Hilfe: ${topic}`,
    eyebrow: (kind: string) => `BitTorrent · ${kind}`,
  },
  /** The empty Eingang: the three ways a file arrives, each with its help on demand (P8). */
  empty: {
    title: 'Hier kommt an, was du lädst',
    browser: {
      title: 'Aus dem Browser',
      help: 'Bietet eine Seite in Nemos Browser eine Datei an, lädt „Herunterladen“ sie hierher.',
      action: 'Browser öffnen',
    },
    phone: {
      title: 'Vom Handy',
      help: 'Was du mit „Austausch“ vom Handy schickst, liegt im Empfangsordner und erscheint hier.',
      action: 'Austausch öffnen',
    },
    torrent: {
      title: 'BitTorrent',
      help: 'Magnet-Links und .torrent-Dateien, die du selbst hast. Eingeschaltet wird unten in der BitTorrent-Kachel.',
      action: 'Zum Schalter',
    },
    help: (topic: string) => `Hilfe: ${topic}`,
  },
} as const;

/** Shape of these texts in every language. */
export type DownloadsStrings = Shape<typeof deDownloads>;

/** `downloads` page texts in the current language (catalog part `downloads`, then German). */
export const tDownloads: typeof deDownloads = localizeArea(deDownloads, 'downloads');
