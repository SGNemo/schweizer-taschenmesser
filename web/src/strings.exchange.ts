import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `exchange` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.exchange` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/exchange.ts`.
 */
export const deExchange = {
  peer: {
    pc: 'Dein PC',
    phone: 'Dein Handy',
  },
  from: {
    phone: 'vom Handy',
    pc: 'vom PC',
    you: 'von dir',
  },
  kind: {
    text: 'Notiz',
    link: 'Link',
    clip: 'Zwischenablage',
  },
  state: {
    waitingPc: 'Kommt an, sobald Nemo auf deinem Handy offen ist.',
    waitingPhone: 'Geht raus, sobald du im Heimnetz bist und Nemo auf deinem PC läuft.',
    sent: 'Wird übergeben',
    delivered: 'Angekommen',
    fullPc: 'Auf dem PC ist gerade zu wenig Platz.',
    fullPhone: 'Auf dem Handy ist gerade zu wenig Platz.',
    rejected: 'Kam nicht an.',
  },
  reach: {
    connected: 'erreichbar',
    away: 'gerade nicht verbunden',
  },
  compose: {
    label: 'Nachricht oder Link',
    placeholder: 'Nachricht oder Link …',
    send: 'Senden',
    failed: 'Konnte nicht gespeichert werden. Bitte nochmal senden.',
    tooLong: 'Das ist zu lang für eine Karte. Kürze den Text oder teile ihn auf.',
  },
  /** Package 4: „Zwischenablage senden“ on the phone (read only on the tap). */
  clip: {
    send: 'Zwischenablage senden',
    empty: 'In der Zwischenablage ist gerade kein Text.',
    own: 'Das könnte ein Passwort sein, das Nemo selbst kopiert hat. Das schickt der Knopf nicht weiter. Ist es kein Passwort, füg den Text ins Feld ein.',
    sensitive: 'Die App hat das als vertraulich markiert. Senden?',
    confirm: 'Senden',
    cancel: 'Nicht senden',
    cancelled: 'Nichts gesendet.',
    unreadable: 'Die Zwischenablage ließ sich gerade nicht lesen.',
    tooLong: 'Das ist zu lang für eine Karte. Füg den Text ins Feld ein und kürze ihn.',
  },
  actions: {
    copy: 'Kopieren',
    open: 'Öffnen',
    remove: 'Karte entfernen',
    copied: 'Kopiert',
    /** A clipboard card from the phone is copied as a secret (package 4): it leaves the clipboard after a minute. */
    copiedMinute: 'Kopiert – für 1 Minute',
    copyFailed: 'Kopieren ging nicht',
  },
  empty: 'Noch nichts hier. Schick dir eine Notiz, einen Link oder eine Datei.',
  /** X1: the first run as three pictured steps; a step is done only by what the shell reports. */
  firstRun: {
    stepOf: (n: number) => `Schritt ${n} von 3`,
    state: { done: 'Erledigt', now: 'Jetzt', next: 'Danach' },
    pair: {
      title: 'Handy koppeln',
      pc: 'Im Abgleich den QR-Code mit dem Handy scannen.',
      phone: 'Im Abgleich den QR-Code am PC scannen.',
      hubOff: 'Zuerst den Abgleich im Heimnetz einschalten.',
    },
    allow: {
      title: 'Am PC erlauben',
      pc: 'Wähle, welches Gerät dir etwas schicken darf. Windows fragt einmal nach.',
      phone: 'Das geht nur am PC: Austausch → Einschalten.',
    },
    share: {
      title: 'Teilen',
      line: 'Notizen, Links, Dateien und Fotos gehen in beide Richtungen.',
    },
  },
  /** X1: the four tiles of what can travel. */
  kinds: {
    title: 'Was mitkommt',
    text: { name: 'Notiz', line: 'Ein Gedanke, eine Adresse, ein Code.' },
    link: { name: 'Link', line: 'Öffnet sich mit einem Klick.' },
    file: { name: 'Datei', line: 'Bis 4 GB. Über 100 MB nimmst du sie erst an.' },
    photo: { name: 'Foto', line: 'Kommt mit Vorschau an.' },
  },
  /** X1: the device stage. */
  stage: {
    devices: 'Gekoppelte Geräte',
    thisPc: 'Dieser PC',
    thisPhone: 'Dieses Handy',
    word: {
      connected: 'erreichbar',
      away: 'nicht verbunden',
      paused: 'pausiert',
      off: 'aus',
    },
    choose: (name: string) => `Unterhaltung mit ${name}`,
    drop: {
      title: 'Datei hierher ziehen',
      line: 'oder klicken zum Auswählen',
      release: 'Loslassen zum Senden',
    },
  },
  /** X1: the kind filter over the cards. */
  filter: {
    label: 'Zeigen',
    all: 'Alle',
    links: 'Links',
    files: 'Dateien',
    notes: 'Notizen',
    none: 'Davon ist gerade nichts hier.',
  },
  footer: 'Karten bleiben 30 Tage, je Gerät die neuesten 1000.',
  unsupported: 'Austausch geht in der Desktop-App und auf dem Handy.',
  pc: {
    notPaired:
      'Noch kein Gerät gekoppelt. Kopple dein Handy, dann kannst du ihm Notizen und Links schicken.',
    pair: 'Gerät koppeln',
    hubOff:
      'Der Abgleich im Heimnetz ist aus. Schalte ihn ein, damit dein Handy diesen PC erreicht.',
    hubOn: 'Abgleich öffnen',
    setupTitle: 'Austausch einschalten',
    setupLead:
      'Wähle, welche Geräte dir Notizen und Links schicken dürfen. Windows fragt einmal nach.',
    setupHint: 'Was du an dein Handy schickst, kommt an, sobald Nemo dort offen ist.',
    setupButton: 'Austausch einschalten',
    deviceOff: 'Austausch ist für dieses Gerät noch aus.',
    enable: 'Einschalten',
    paused: 'Für dieses Gerät pausiert. Was noch wartete, kam nicht an.',
    resume: 'Fortsetzen',
    pause: 'Pausieren',
    lastSeen: (when: string) => `zuletzt gesehen: ${when}`,
    device: 'Gerät',
    cancelled: 'Nichts geändert.',
    busyControlled: 'Gerade steuert ein Handy diesen PC. Danach geht das wieder.',
    failed: 'Das hat nicht geklappt. Bitte nochmal versuchen.',
  },
  phone: {
    notPaired:
      'Noch nicht mit deinem PC gekoppelt. Kopple ihn, dann kannst du ihm Notizen und Links schicken.',
    pair: 'Mit PC koppeln',
    exchangeOff:
      'Austausch ist am PC noch nicht eingeschaltet. Am PC: Mehr → Modul-Bibliothek → Austausch, dann „Austausch einschalten“.',
    notGranted: 'Austausch ist für dieses Handy am PC noch aus. Am PC: Austausch → Einschalten.',
    paused: 'Austausch ist am PC pausiert. Am PC: Austausch → Fortsetzen.',
    limit: (minutes: number) =>
      `Gerade zu viel auf einmal. Der Rest geht in ${minutes} Minuten weiter.`,
  },
  files: {
    kind: { image: 'Bild', file: 'Datei' },
    pick: 'Datei',
    pickName: 'Datei senden',
    pickFailed: 'Die Dateiauswahl ging gerade nicht auf. Bitte nochmal versuchen.',
    tooLarge: (n: number) =>
      n === 1
        ? 'Eine Datei ist zu groß zum Senden (höchstens 4 GB).'
        : `${n} Dateien sind zu groß zum Senden (höchstens 4 GB).`,
    unreadable: (n: number) =>
      n === 1
        ? 'Eine Datei ließ sich nicht lesen. Ordner gehen nicht – nur einzelne Dateien.'
        : `${n} Dateien ließen sich nicht lesen. Ordner gehen nicht – nur einzelne Dateien.`,
    paused: 'Austausch ist für dieses Gerät gerade aus. Dateien gehen, sobald es wieder an ist.',
    busyControlled: 'Gerade steuert ein Handy diesen PC. Dateien wählst du danach.',
    dropHere: 'Loslassen zum Senden',
    gone: 'Die Datei ist nicht mehr da – wähle sie nochmal aus.',
    /** `other`: the device on the other end. */
    pausedIn: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Pausiert – geht weiter, sobald dein PC wieder da ist.'
        : 'Pausiert – geht weiter, sobald dein Handy wieder da ist.',
    queued: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Geht raus, sobald du im Heimnetz bist und Nemo auf deinem PC läuft.'
        : 'Geht raus, sobald Nemo auf deinem Handy offen ist.',
    waiting: (other: 'pc' | 'phone') =>
      other === 'pc' ? 'Wartet auf deinen PC.' : 'Wartet auf dein Handy.',
    receiving: (percent: number) => `Kommt an … ${percent} %`,
    sending: (percent: number) => `Wird gesendet … ${percent} %`,
    startsNext: 'Startet, sobald die laufende Datei da ist.',
    accepted: 'Angenommen.',
    askLarge: 'Größer als 100 MB. Annehmen?',
    askDaily: 'Heute kam von diesem Gerät schon mehr als 1 GB. Annehmen?',
    askOther: 'Annehmen?',
    delivered: 'Angekommen',
    full: (where: 'pc' | 'phone') =>
      where === 'pc' ? 'Kein Platz auf deinem PC.' : 'Kein Platz auf deinem Handy.',
    declined: 'Nicht angenommen.',
    tooLargeFor: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Für deinen PC ist diese Datei zu groß.'
        : 'Für dein Handy ist diese Datei zu groß.',
    rejected: 'Das andere Gerät konnte mit dieser Datei nichts anfangen.',
    notGranted: 'Dein PC nimmt noch nichts an. Am PC: Austausch → Einschalten.',
    cancelled: 'Abgebrochen.',
    changed:
      'Die Datei hat sich beim Senden geändert. Sende sie nochmal, dann geht die neue Fassung.',
    expired:
      'Der angefangene Teil war zu alt und ist weg. Kommt die Datei nochmal, startet sie neu.',
    failed: 'Das hat nicht geklappt.',
    mismatchIn: 'Kam nicht vollständig an und wurde nicht gespeichert.',
    mismatchOut: 'Kam nicht vollständig an. Sende sie nochmal.',
    other: 'Diese Datei öffnet Nemo nicht. Öffne sie nur, wenn du sie selbst geschickt hast.',
    underscore:
      'Nemo hat ein „_“ an den Namen gehängt, damit sie sich nicht von allein öffnet oder ausführt.',
    preview: (name: string) => `Vorschau von ${name}`,
    progress: (name: string) => `Fortschritt: ${name}`,
    actions: {
      open: 'Öffnen',
      reveal: 'Im Ordner zeigen',
      share: 'Teilen',
      save: 'Speichern unter …',
      accept: 'Annehmen',
      decline: 'Ablehnen',
      acceptAll: (n: number) => `Alle ${n} annehmen`,
      withdraw: 'Zurückziehen',
      resend: 'Nochmal senden',
      remove: 'Entfernen',
      /** Phone: a received card takes its file along (it lies in Nemo's own storage). */
      removeWithFile: 'Karte und Datei entfernen',
    },
    asking: (n: number) => `${n} Dateien warten auf deine Antwort.`,
    folder: {
      lead: (name: string) => `Empfangene Dateien landen im Ordner „${name}“.`,
      none: 'Kein Ordner für empfangene Dateien. Wähle einen, dann kann dein Handy Dateien schicken.',
      show: 'Ordner öffnen',
      change: 'Ordner ändern …',
      choose: 'Anderen Ordner wählen',
      reset: 'Zurück zu Downloads/Nemo',
      refused:
        'Diesen Ordner nimmt Nemo nicht – zum Beispiel Autostart- oder Systemordner. Wähle einen anderen.',
      set: 'Neue Dateien landen jetzt dort.',
      busy: 'Der Ordner lässt sich ändern, sobald keine Datei mehr ankommt oder wartet.',
      resetNone: 'Downloads/Nemo lässt sich gerade nicht nutzen. Der bisherige Ordner bleibt.',
    },
    saveDone: 'Gespeichert.',
    openFailed: 'Ließ sich nicht öffnen. Im Ordner zeigen geht.',
    /** Package 4: one line for a whole pick, drop or share, never one per file. */
    group: {
      going: (n: number, to: 'pc' | 'phone') =>
        n === 1
          ? to === 'pc'
            ? 'Die Datei geht an deinen PC.'
            : 'Die Datei geht an dein Handy.'
          : to === 'pc'
            ? `${n} Dateien gehen an deinen PC.`
            : `${n} Dateien gehen an dein Handy.`,
      /** `to`: where the files go (towards the PC „zu groß“ also means the phone's 2 GB are full). */
      notAll: (n: number, tooLarge: number, unreadable: number, to: 'pc' | 'phone') =>
        `${n} Dateien gehen nicht mit: ${tooLarge} ${to === 'pc' ? (tooLarge === 1 ? 'passt gerade nicht hinein' : 'passen gerade nicht hinein') : 'zu groß'}, ${unreadable} nicht lesbar.`,
      folder: (n: number) =>
        n === 1
          ? 'Ordner gehen noch nicht. Pack ihn als ZIP und schick die Datei.'
          : 'Ordner gehen noch nicht. Pack sie als ZIP und schick die Dateien.',
    },
    /** Package 4: the phone's room for received files (2 GB) gets tight. */
    spaceTight: (used: string, cap: string) =>
      `Auf dem Handy liegen ${used} empfangene Dateien, Platz ist für ${cap}. Was du behalten willst: „Speichern unter …“, dann „Karte und Datei entfernen“ – das macht Platz.`,
  },
  widget: {
    nothing: 'Nichts Neues',
    fresh: (n: number) => (n === 1 ? '1 Neues' : `${n} Neue`),
    /** Files that wait for _Annehmen_ (calm: no colour, no counter in red). */
    asking: (n: number) =>
      n === 1 ? '1 Datei wartet aufs Annehmen' : `${n} Dateien warten aufs Annehmen`,
    open: 'Austausch öffnen',
  },
  /** Package 4: the PC's notification, one per burst; counts only, never contents or names. */
  notice: {
    title: 'Neu vom Handy',
    items: (n: number) => (n === 1 ? '1 Nachricht' : `${n} Nachrichten`),
    files: (n: number) => (n === 1 ? '1 Datei' : `${n} Dateien`),
  },
  /** Package 3: sending from other modules and from the share target. */
  send: {
    toPhone: 'An dein Handy senden',
    toPc: 'An deinen PC senden',
    /** A name the user gave, used whole, never declined. */
    toNamed: (name: string) => `An ${name} senden`,
    group: 'An Gerät senden …',
    queued: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Liegt für deinen PC bereit. Geht raus, sobald du im Heimnetz bist und Nemo auf deinem PC läuft.'
        : 'Liegt für dein Handy bereit. Kommt an, sobald Nemo auf deinem Handy offen ist.',
    tooLong: 'Das ist zu lang zum Senden. Kürze den Text oder teile ihn auf.',
    failed: 'Das hat nicht geklappt. Bitte nochmal versuchen.',
    ready: 'Liegt für deinen PC bereit.',
    notPaired:
      'Noch nicht mit deinem PC gekoppelt. Kopple ihn, dann gehen Bilder und Dateien an ihn.',
    files: (n: number) => (n === 1 ? '1 Datei' : `${n} Dateien`),
    filesTitle: 'Geteilte Dateien',
    left: (n: number) =>
      n === 1
        ? 'Eine Datei konnte Nemo nicht übernehmen. Höchstens 20 gehen auf einmal.'
        : `${n} Dateien konnte Nemo nicht übernehmen. Höchstens 20 gehen auf einmal.`,
    tooLarge: (n: number) =>
      n === 1
        ? 'Eine Datei passt gerade nicht mehr hinein – auf dem Handy warten höchstens 2 GB auf einmal.'
        : `${n} Dateien passen gerade nicht mehr hinein – auf dem Handy warten höchstens 2 GB auf einmal.`,
    unreadable: (n: number) =>
      n === 1 ? 'Eine Datei ließ sich nicht lesen.' : `${n} Dateien ließen sich nicht lesen.`,
    preparing: 'Wird vorbereitet …',
    nothingHeld: 'Die geteilten Dateien sind nicht mehr da. Teile sie bitte nochmal.',
    filesNeedExchange:
      'Bilder und Dateien schickt Nemo an deinen PC. Dafür Austausch einschalten und das Handy mit dem PC koppeln.',
    openExchange: 'Austausch öffnen',
    done: 'Fertig',
    asTodo: 'Als ToDo',
    asNote: 'Als Notiz',
    toBookmarks: 'In die Merkliste',
    saveFailed: 'Ließ sich gerade nicht speichern.',
  },
} as const;

/** Shape of these texts in every language. */
export type ExchangeStrings = Shape<typeof deExchange>;

/** `exchange` page texts in the current language (catalog part `exchange`, then German). */
export const tExchange: typeof deExchange = localizeArea(deExchange, 'exchange');
