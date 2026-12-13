import { formatNumber } from '@/core/i18n/format';
import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `disk` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.disk` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/disk.ts`.
 */
export const deDisk = {
  title: 'Dieser PC',
  tabsLabel: 'Bereich',
  tabs: {
    drives: 'Laufwerke',
    tidy: 'Aufräumen',
    optimize: 'Optimieren',
    system: 'System',
    history: 'Verlauf',
  } as const,
  loading: 'Laufwerke werden gelesen …',
  empty: 'Es wurden keine Laufwerke gefunden.',
  failedDrives: 'Die Laufwerke konnten nicht gelesen werden.',
  kind: {
    ssd: 'SSD',
    hdd: 'Festplatte (HDD)',
    fixed: 'Festplatte',
    removable: 'Wechseldatenträger / USB',
    network: 'Netzlaufwerk',
    ram: 'RAM-Disk',
    unknown: 'Laufwerk',
  },
  driveName: (root: string, label: string) => (label ? `${root} (${label})` : root),
  open: (name: string) => `${name} scannen`,
  usedOf: (used: string, total: string) => `${used} von ${total} belegt`,
  free: (free: string) => `${free} frei`,
  /** Module head (identity v3.1 G01): figure of the system drive, its state as a word, the drive rings. */
  head: {
    used: 'belegt',
    of: (total: string) => `von ${total}`,
    state: { ok: '', tight: 'wird knapp', full: 'fast voll' } as Record<string, string>,
    lastScan: (when: string) => `zuletzt gescannt: ${when}`,
    neverScanned: 'noch nicht gescannt',
  },
  card: {
    scan: 'Scannen',
    systemDrive: 'Systemlaufwerk',
    type: {
      nvme: 'NVMe-SSD',
      ssd: 'SSD',
      hdd: 'Festplatte (HDD)',
      usb: 'USB-Laufwerk',
      network: 'Netzlaufwerk',
      removable: 'Wechseldatenträger',
      ram: 'RAM-Disk',
      drive: 'Laufwerk',
    } as Record<string, string>,
    advice: {
      ok: 'Genug Platz.',
      tight: 'Wird knapp – bald aufräumen.',
      full: 'Fast voll – Aufräumen empfohlen.',
    } as Record<string, string>,
    healthLabel: 'Zustand',
    toTidy: 'Aufräumen öffnen',
    trimLabel: 'TRIM',
    trim: {
      on: 'In Windows eingeschaltet',
      off: 'In Windows ausgeschaltet. Einschalten geht nur in Windows mit Administratorrechten; Nemo ändert das nicht.',
    } as Record<string, string>,
    helpTrim:
      'Mit TRIM teilt Windows einer SSD mit, welche Bereiche nach dem Löschen frei sind. Ohne TRIM kann eine SSD mit der Zeit langsamer schreiben.',
    health: {
      ok: 'In Ordnung',
      warning: 'Das Laufwerk meldet Probleme – sichere deine Daten.',
      needsAdmin: 'nicht verfügbar – Windows gibt den Wert nur mit Administratorrechten heraus',
      unsupported: 'nicht verfügbar – dieses Laufwerk meldet ihn nicht',
    } as Record<string, string>,
    temperature: (c: number) => `${c} °C`,
    helpSmart:
      'SMART ist der Selbsttest, den moderne Laufwerke von sich aus melden. Nemo liest nur, was Windows ohne Administratorrechte herausgibt – oft ist das nur die Temperatur.',
    lastScan: (when: string) => `Zuletzt gescannt: ${when}`,
    neverScanned: 'Noch nicht gescannt',
    growth: (delta: string) => `Belegt seit letztem Scan: ${delta}`,
    history: 'Belegter Platz seit dem App-Start',
    historyHint: 'Verlauf seit App-Start – er wird nicht gespeichert.',
    io: (read: string, write: string) => `Lesen ${read} · Schreiben ${write}`,
    model: 'Modell',
    details: 'Details',
    temperatureLabel: 'Temperatur',
    ioLabel: 'Aktivität',
  },
  quick: {
    biggest: 'Größte Ordner im letzten Scan',
    biggestHint: 'Aus dem Scan dieser Sitzung.',
  },
  /** D1: the row of state tiles above every tab, each a jump to its tab. */
  glance: {
    label: 'Auf einen Blick',
    storage: 'Speicher',
    storageWord: { ok: 'Genug frei', tight: 'Wird knapp', full: 'Fast voll' } as Record<
      string,
      string
    >,
    storageRing: 'Systemlaufwerk belegt',
    autostart: 'Autostart',
    autostartWord: (n: number) =>
      n === 0 ? 'Nichts startet mit' : n === 1 ? '1 Programm' : `${n} Programme`,
    tidy: 'Aufräumen',
    tidyWord: {
      idle: 'Noch nicht nachgesehen',
      searching: 'Sieht gerade nach',
      none: 'Nichts zu tun',
      failed: 'Nicht gelesen',
    } as Record<string, string>,
    tidyFound: (size: string) => `${size} können weg`,
    battery: 'Akku',
    batteryWord: (charging: boolean, plugged: boolean) =>
      charging ? 'Lädt' : plugged ? 'Am Netz' : 'Im Akkubetrieb',
    batteryRing: 'Ladestand',
  },
  /** D1: quick tiles that open a place of Windows (fixed list, checked natively). */
  places: {
    title: 'In Windows öffnen',
    help: 'Diese Stellen gehören zu Windows. Nemo öffnet sie nur; was du dort tust, macht Windows.',
    recycle: 'Papierkorb',
    startup: 'Autostart',
    storage: 'Speicher',
    taskManager: 'Task-Manager',
    updates: 'Update-Reste',
    openFailed: 'Das ließ sich nicht öffnen.',
  },
  /** D1: explanations on demand (a `HelpHint` beside a tab's first heading) and the one privacy line. */
  help: {
    on: (topic: string) => `Hilfe: ${topic}`,
    drives: 'Scanne ein Laufwerk und sieh, welche Ordner den meisten Platz belegen.',
    privacy:
      'Alles bleibt auf diesem PC: nichts wird hochgeladen. Geändert oder gelöscht wird nur, was du bestätigst.',
  },
  actions: {
    reveal: 'Im Explorer zeigen',
    copyPath: 'Pfad kopieren',
    copied: 'Pfad kopiert.',
    addBasket: 'Zum Korb',
    inBasket: 'Im Korb',
    remove: 'Aus dem Korb nehmen',
    delete: 'Löschen …',
    protectedTitle: 'Geschützt',
    protectedText: (reason: string) => `Dieser Eintrag kann hier nicht gelöscht werden: ${reason}`,
    heading: 'Aktionen',
  },
  deny: {
    missing: 'Er ist nicht mehr da oder nicht mehr lesbar.',
    'drive-root': 'Laufwerkswurzeln werden nie gelöscht.',
    'system-folder': 'Er gehört zu Windows oder zu installierten Programmen.',
    'user-profile': 'Es ist ein Benutzerordner. Öffne ihn und wähle darin einzelne Ordner.',
    'app-data': 'Der Ordner „AppData“ und seine Hauptordner gehören den Programmen.',
    'system-file': 'Es ist eine Systemdatei (Auslagerung, Ruhezustand).',
    'own-app': 'Er gehört zu dieser App (Programm oder Daten) oder enthält sie.',
    'running-program': 'Ein Programm, das gerade läuft, liegt darin.',
    'scan-root': 'Der gescannte Ordner selbst kann nicht gelöscht werden.',
    'not-an-entry': 'Zusammengefasste kleine Dateien sind kein einzelner Eintrag.',
  },
  basket: {
    title: 'Auswahl-Korb',
    empty: 'Noch nichts gesammelt. Lege Einträge mit „Zum Korb“ ab und lösche sie gemeinsam.',
    total: (n: number, size: string) =>
      `${n === 1 ? '1 Eintrag' : `${n} Einträge`}, zusammen ${size}`,
    clear: 'Korb leeren',
    deleteAll: 'Alle löschen …',
    remove: (name: string) => `${name} aus dem Korb nehmen`,
    added: (n: number) => (n === 1 ? '1 Eintrag im Korb' : `${n} Einträge im Korb`),
  },
  del: {
    title: 'Löschen bestätigen',
    titleDone: 'Ergebnis',
    planning: 'Die Auswahl wird geprüft …',
    planFailed: 'Die Auswahl konnte nicht geprüft werden.',
    nothing: 'Nichts davon kann gelöscht werden.',
    items: 'Das wird gelöscht',
    total: (n: number, size: string, files: number) =>
      `${n === 1 ? '1 Eintrag' : `${n} Einträge`} · ${size} · ${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`}`,
    modeLabel: 'Wohin damit?',
    modeTrash: 'In den Papierkorb verschieben (empfohlen)',
    modePermanent: 'Endgültig löschen – ohne Papierkorb',
    trashBtn: 'In den Papierkorb',
    permBtn: 'Endgültig löschen',
    twiceHint: 'Weil das viel ist oder endgültig, fragt Nemo gleich noch einmal nach.',
    againTitle: 'Wirklich löschen?',
    againTrash: (n: number, size: string, files: number) =>
      `${n === 1 ? '1 Eintrag' : `${n} Einträge`} mit ${size} (${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`}) ${n === 1 ? 'kommt' : 'kommen'} in den Papierkorb.`,
    againPermanent: (n: number, size: string, files: number) =>
      `${n === 1 ? '1 Eintrag' : `${n} Einträge`} mit ${size} (${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`}) ${n === 1 ? 'wird' : 'werden'} endgültig gelöscht. Das lässt sich nicht rückgängig machen.`,
    againYesTrash: 'Ja, in den Papierkorb',
    againYesPermanent: 'Ja, endgültig löschen',
    back: 'Zurück',
    warnUser:
      'Das liegt in deinen persönlichen Ordnern (Dokumente, Bilder, Desktop, Videos, Musik). Prüfe genau, ob du es wirklich nicht mehr brauchst.',
    warnProgram:
      'Das sieht nach einem Programm aus (ausführbare Dateien). Danach funktioniert das Programm nicht mehr.',
    warnLarge: (files: string, size: string) => `Sehr große Löschung: ${files} Dateien, ${size}.`,
    warnNoBin:
      'Auf Netzlaufwerken und Wechseldatenträgern gibt es oft keinen Papierkorb. Dann wird nichts gelöscht, und du kannst danach bewusst „endgültig“ wählen.',
    warnPermanent: 'Endgültig heißt: weg, ohne Papierkorb. Das lässt sich nicht rückgängig machen.',
    notDeletable: 'Nicht löschbar (bleibt unberührt)',
    running: 'Löschen läuft …',
    progress: (done: number, total: number, files: number) =>
      `Eintrag ${Math.min(done + 1, total)} von ${total} · ${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`} gelöscht`,
    cancel: 'Abbrechen',
    stop: 'Stoppen',
    close: 'Schließen',
    errors: {
      'confirmation-missing': 'Die zweite Bestätigung fehlt. Bitte noch einmal löschen.',
      'plan-expired': 'Die Prüfung ist abgelaufen. Bitte starte das Löschen noch einmal.',
      'unknown-plan': 'Die Prüfung ist abgelaufen. Bitte starte das Löschen noch einmal.',
      'already-running': 'Es läuft schon ein Löschvorgang.',
      generic: 'Das Löschen konnte nicht gestartet werden.',
    } as Record<string, string>,
    report: {
      freed: (size: string) => `${size} Speicher freigegeben`,
      files: (n: number) => (n === 1 ? '1 Datei entfernt' : `${formatNumber(n)} Dateien entfernt`),
      cancelled: 'Das Löschen wurde abgebrochen. Was noch nicht dran war, bleibt unberührt.',
      toBin: 'Die Einträge liegen jetzt im Papierkorb und können dort wiederhergestellt werden.',
      permanent: 'Die Einträge sind endgültig gelöscht.',
      outcome: {
        deleted: 'Gelöscht',
        partial: 'Teilweise gelöscht',
        failed: 'Nicht gelöscht',
        skipped: 'Übersprungen',
        trashUnavailable: 'Papierkorb nicht möglich – nichts gelöscht',
        cancelled: 'Abgebrochen',
      },
      reason: {
        'in-use': 'Datei in Benutzung',
        denied: 'Zugriff verweigert',
        other: 'Unbekannter Fehler',
        changed: 'Hat sich seit dem Scan verändert',
      } as Record<string, string>,
      moreErrors: (n: number) =>
        n === 1 ? '… und 1 weiterer Fehler' : `… und ${n} weitere Fehler`,
      permanentInstead: 'Diese endgültig löschen …',
      partialHint: 'Die Zahlen dieses Ordners können jetzt abweichen. Scanne ihn bei Bedarf neu.',
    },
  },
  dupes: {
    title: 'Doppelte Dateien',
    search: 'Doppelte Dateien suchen',
    searching: 'Suche läuft …',
    stop: 'Suche abbrechen',
    hint: 'Verglichen werden Dateien ab 1 MB in diesem Ordner: erst die Größe, dann ein Teil, dann der ganze Inhalt. Es wird nie automatisch etwas gelöscht.',
    none: 'Keine doppelten Dateien gefunden.',
    failed: 'Die Suche wurde abgebrochen oder ist fehlgeschlagen.',
    group: (n: number, size: string, wasted: string) =>
      `${n} gleiche Dateien à ${size} – ${wasted} sparbar`,
    keepOne: 'Mindestens eine Datei bleibt.',
    select: (name: string) => `${name} zum Korb legen`,
  },
  map: {
    label: (name: string, n: number) =>
      `Kartenansicht des Ordners ${name || 'Laufwerk'} mit ${n === 1 ? '1 Eintrag' : `${n} Einträgen`}. Pfeiltasten wählen, Eingabe öffnet einen Ordner, Rücktaste geht eine Ebene hoch.`,
    help: 'Jede Fläche ist ein Ordner oder eine Datei, ihre Größe zeigt den belegten Platz. Klick auf einen Ordner öffnet ihn, Umschalt+Klick wählt nur aus. Die Liste enthält dieselben Angaben als Text.',
    empty: 'In diesem Ordner gibt es nichts, was Platz belegt.',
    legend: 'Legende',
    byType: 'Dateityp',
    byDepth: 'Tiefe',
    byAge: 'Alter',
    ageLegendUse:
      'Farbe = letzte Benutzung (geöffnet oder geändert, was jünger ist). Bei Ordnern zählt die zuletzt benutzte Datei darin: Ein roter Ordner wurde seit Jahren nicht mehr geöffnet.',
    depthLegend: 'Je dunkler die Fläche, desto tiefer liegt der Ordner.',
    ageLegend:
      'Farbe = letzte Änderung. Bei Ordnern zählt die neueste Datei darin: Ein roter Ordner wurde seit Jahren nicht mehr angefasst.',
    colorBy: 'Farbe nach',
    kind: {
      video: 'Videos',
      image: 'Bilder',
      audio: 'Musik',
      archive: 'Archive',
      program: 'Programme',
      document: 'Dokumente',
      game: 'Spieldaten',
      other: 'Sonstiges',
    },
  },
  age: {
    buckets: [
      'unter 1 Monat',
      '1–6 Monate',
      '6–12 Monate',
      '1–2 Jahre',
      '2–3 Jahre',
      'über 3 Jahre',
    ] as readonly string[],
    /** "vor 3 Wochen" for an age in days. */
    ago: (days: number) => {
      if (days < 1) return 'heute';
      if (days < 2) return 'gestern';
      if (days < 14) return `vor ${Math.floor(days)} Tagen`;
      if (days < 61) return `vor ${Math.floor(days / 7)} Wochen`;
      if (days < 730) return `vor ${Math.floor(days / 30.44)} Monaten`;
      return `vor ${Math.floor(days / 365.25)} Jahren`;
    },
    /** Compact form for the map tiles. */
    short: (days: number) => {
      if (days < 1) return 'heute';
      if (days < 14) return `${Math.floor(days)} T.`;
      if (days < 61) return `${Math.floor(days / 7)} Wo.`;
      if (days < 730) return `${Math.floor(days / 30.44)} Mon.`;
      return `${Math.floor(days / 365.25)} J.`;
    },
  },
  select: {
    label: 'Ausgewählte Treffer',
    row: (name: string) => `${name} auswählen`,
    all: 'Alle Treffer auswählen',
    summary: (n: number, size: string) =>
      `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} ausgewählt · ${size}`,
    toBasket: 'In den Korb',
    delete: 'Auswahl löschen …',
    clear: 'Auswahl aufheben',
  },
  views: { label: 'Ansicht', map: 'Karte', list: 'Liste' },
  nav: {
    path: 'Pfad',
    up: 'Eine Ebene höher',
    open: 'Öffnen',
    root: (root: string) => root,
  },
  filter: {
    label: 'Schnellfilter',
    none: 'Alle',
    topDirs: 'Größte Ordner',
    topFiles: 'Größte Dateien',
    old: 'Lange nicht geändert',
    unused: 'Lange nicht benutzt',
    oldSince: 'Nicht geändert seit',
    months: (n: number) =>
      n % 12 === 0 ? (n === 12 ? 'einem Jahr' : `${n / 12} Jahren`) : `${n} Monaten`,
    all: 'Alles',
    topmost: 'Alte Ordner nur einmal zeigen (ohne ihren Inhalt)',
    minSize: 'Mindestgröße',
    anySize: 'jede Größe',
    fromSize: (size: string) => `ab ${size}`,
    oldSummary: (n: number, size: string, since: string) =>
      `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} mit zusammen ${size}, seit über ${since} nicht geändert`,
    capped: (n: number) => `Gezeigt werden die ${n} größten.`,
    basis: 'Gemessen an',
    byChange: 'letzter Änderung',
    byOpen: 'letztem Öffnen',
    notOpenedSince: 'Nicht geöffnet seit',
    oldSummaryOpened: (n: number, size: string, since: string) =>
      `${n} ${n === 1 ? 'Eintrag' : 'Einträge'} mit zusammen ${size}, seit über ${since} nicht geöffnet`,
    accessHelp:
      'Windows führt auf diesem Laufwerk mit, wann Dateien zuletzt geöffnet wurden (auf etwa eine Stunde genau). Virenscanner, Vorschaubilder oder Sicherungen können das Datum auch setzen; dann wirkt eine Datei jünger, als sie ist, aber nie älter.',
    oldHelp:
      'Gezählt wird die letzte Änderung, nicht das letzte Öffnen: Windows merkt sich das Öffnen von Dateien meist nicht zuverlässig. Bei Ordnern zählt die neueste Datei darin. Bei Spielen setzt ein Update das Datum neu, reines Spielen nicht.',
    type: 'Dateityp',
    scope: 'Zeige',
    dirs: 'Ordner',
    files: 'Dateien',
    empty: 'Leere Ordner',
    dupes: 'Doppelte Dateien',
    inFolder: (name: string) => `Innerhalb von ${name}`,
    none_found: 'Keine Treffer.',
    results: (n: number) => `${n} Treffer`,
  },
  games: {
    filter: 'Spiele (Steam)',
    label: 'Steam-Spiele',
    lastPlayed: 'Zuletzt gespielt',
    played: (date: string, ago: string) => `Zuletzt gespielt am ${date} · ${ago}`,
    unknown: 'Kein Spieldatum von Steam',
    summary: (n: number, size: string, idle: number) =>
      `${n} ${n === 1 ? 'Spiel' : 'Spiele'} mit zusammen ${size}, davon ${idle} seit über einem Jahr nicht gespielt`,
    help: 'Das Datum stammt aus Steams eigenen Dateien und zählt das letzte Spielen, nicht das letzte Update. Fehlt es, wurde das Spiel nie gestartet oder Steam hat es nicht vermerkt. Am saubersten deinstallierst du ein Spiel in Steam selbst: Wird nur der Ordner gelöscht, zeigt Steam es weiter als installiert.',
  },
  list: {
    name: 'Name',
    size: 'Belegt',
    share: 'Anteil',
    files: 'Dateien',
    modified: 'Geändert',
    accessed: 'Geöffnet',
    sortBy: (col: string) => `Nach ${col} sortieren`,
    in: 'In',
    empty: 'Keine Einträge.',
    label: 'Einträge des Ordners',
  },
  details: {
    title: 'Details',
    folder: 'Ordner',
    file: 'Datei',
    aggregate: 'Kleinere Dateien (zusammengefasst)',
    path: 'Pfad',
    used: 'Belegt (auf Datenträger)',
    fileSize: 'Dateigröße',
    shareOfFolder: (name: string) => `Anteil an ${name || 'Laufwerk'}`,
    files: 'Dateien',
    modified: 'Zuletzt geändert',
    modifiedFolder: 'Zuletzt geändert (neueste Datei darin)',
    accessed: 'Zuletzt geöffnet',
    accessedFolder: 'Zuletzt geöffnet (neueste Datei darin)',
    types: 'Dateitypen',
    ages: 'Alter der Daten',
    ageBar: 'Anteile nach Alter',
    oldShare: (size: string, pct: number) =>
      `${size} (${pct} %) seit über einem Jahr nicht geändert`,
    unusedShare: (size: string, pct: number) =>
      `${size} (${pct} %) seit über einem Jahr nicht benutzt`,
    showOld: 'Alte Einträge hier zeigen',
    biggest: 'Größte Einträge hier',
    open: 'Ordner öffnen',
    percent: (p: number) => `${p} %`,
  },
  scan: {
    back: 'Zurück zu den Laufwerken',
    title: (root: string) => `Scan von ${root}`,
    scanning: 'Scan läuft',
    paused: 'Scan pausiert',
    runningOf: (root: string) => `Scan von ${root} läuft`,
    pausedOf: (root: string) => `Scan von ${root} pausiert`,
    soFar: (files: number, size: string) =>
      `bisher ${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`}, ${size}`,
    toScan: 'Zum Scan',
    liveList: 'Ordner bisher',
    pendingShort: 'zählt noch',
    pendingNote: 'Wird noch gezählt',
    pendingLegend: '… = wird noch gezählt',
    pendingCount: (n: number) =>
      n === 1 ? '1 Eintrag wird noch gezählt.' : `${n} Einträge werden noch gezählt.`,
    endedOf: (root: string) => `Scan von ${root} beendet`,
    cancelledOf: (root: string) => `Scan von ${root} abgebrochen`,
    endedShort: 'Scan beendet',
    cancelledShort: 'Scan abgebrochen',
    liveMapLabel: (n: number) =>
      n === 1
        ? 'Kartenansicht des laufenden Scans mit 1 Eintrag.'
        : `Kartenansicht des laufenden Scans mit ${n} Einträgen.`,
    failedOf: (root: string) => `Scan von ${root} fehlgeschlagen`,
    toResult: 'Zum Ergebnis',
    alreadyRunning: 'Ein Scan läuft schon – beende ihn, um einen anderen zu starten.',
    liveLabel: 'Live-Ansicht des Scans',
    liveHint:
      'Die Übersicht füllt sich, während gezählt wird. Öffnen, Auswählen und Löschen gehen, sobald der Scan fertig ist.',
    liveEmpty: 'Die ersten Ordner werden gezählt …',
    files: 'Dateien',
    folders: 'Ordner',
    cancel: 'Abbrechen',
    pause: 'Pause',
    resume: 'Fortsetzen',
    cancelled: 'Der Scan wurde abgebrochen. Das Ergebnis ist unvollständig.',
    failed: (reason: string) =>
      reason === 'not-found'
        ? 'Das Laufwerk oder der Ordner wurde nicht gefunden.'
        : reason === 'denied'
          ? 'Der Zugriff auf dieses Laufwerk wurde verweigert.'
          : 'Der Scan ist fehlgeschlagen.',
    done: 'Scan fertig',
    totalUsed: 'Belegt (auf Datenträger)',
    sizeHelp:
      'Belegter Platz auf dem Datenträger: Jede Datei zählt in ganzen Zuordnungseinheiten (Clustern), deshalb liegt der Wert leicht über der reinen Dateigröße. Nur online verfügbare Cloud-Dateien zählen nicht mit.',
    fileSize: 'Dateigröße gesamt',
    cloud: (size: string) => `${size} liegen nur online (Cloud) und belegen hier keinen Platz.`,
    links: (n: number) =>
      n === 1
        ? '1 Verknüpfung oder Online-Ordner wurde nicht betreten (keine doppelte Zählung).'
        : `${n} Verknüpfungen oder Online-Ordner wurden nicht betreten (keine doppelte Zählung).`,
    duration: (s: string) => `Dauer: ${s}`,
    notRead: 'Nicht gelesen (Zugriff verweigert)',
    notReadHint:
      'Diese Ordner konnten ohne Administratorrechte nicht gelesen werden. Sie fehlen in der Summe.',
    notReadMore: (n: number) => `… und ${n} weitere`,
    reason: {
      denied: 'Zugriff verweigert',
      vanished: 'inzwischen gelöscht',
      'too-deep': 'zu tief verschachtelt',
      error: 'nicht lesbar',
    },
    smallFiles: (n: number) => (n === 1 ? '1 kleinere Datei' : `${n} kleinere Dateien`),
  },
  /** Tab "Aufräumen": suggestions with preview and size; deleting stays the delete dialog. */
  tidy: {
    lead: 'Nemo sieht an bekannten Orten nach, was meist weg kann. Du siehst vorher, was es ist; gelöscht wird nur, was du bestätigst – voreingestellt in den Papierkorb.',
    search: 'Suchen',
    again: 'Erneut suchen',
    cancel: 'Abbrechen',
    searching: 'Suche läuft …',
    searchingStep: (done: number, total: number, what: string) =>
      `Suche läuft … ${done} von ${total}: ${what}`,
    failed: 'Die Suche hat nicht geklappt. Du kannst es noch einmal versuchen.',
    none: 'Nichts zum Aufräumen gefunden.',
    noneHint:
      'An den bekannten Orten liegt gerade kaum etwas. Doppelte und große, lange nicht genutzte Dateien zeigt der Scan eines Laufwerks.',
    toDrives: 'Zu den Laufwerken',
    cancelledNote: 'Die Suche wurde abgebrochen. Die Liste ist vielleicht unvollständig.',
    summary: (n: number, size: string) =>
      `${n === 1 ? '1 Vorschlag' : `${formatNumber(n)} Vorschläge`} · zusammen ${size}`,
    listLabel: 'Vorschläge',
    category: {
      temp: 'Temporäre Dateien',
      browserCache: 'Browser-Zwischenspeicher',
      crashReports: 'Absturzberichte',
      oldDownloads: 'Alte Downloads',
    } as Record<string, string>,
    source: { chrome: 'Chrome', edge: 'Edge', brave: 'Brave', firefox: 'Firefox' } as Record<
      string,
      string
    >,
    placeName: (category: string, source: string) =>
      source ? `${category} (${source})` : category,
    what: {
      temp: 'Reste von Programmen und Installationen. Dateien der letzten 7 Tage bleiben, weil ein Programm sie noch brauchen kann.',
      browserCache:
        'Kopien von Webseiten, damit sie schneller laden. Der Browser legt sie bei Bedarf neu an; Lesezeichen, Verlauf und Anmeldungen bleiben.',
      crashReports:
        'Berichte und Speicherabbilder abgestürzter Programme. Du brauchst sie nur, wenn jemand einen Absturz untersucht.',
      oldDownloads:
        'Dateien in Downloads, die seit mindestens 90 Tagen unverändert sind. Das sind deine eigenen Dateien: Wähle selbst aus.',
    } as Record<string, string>,
    busy: (program: string) =>
      `${program} läuft gerade. Schließe das Programm vorher, sonst bleiben Dateien liegen.`,
    preview: (n: number) => `Vorschau · ${n === 1 ? '1 Eintrag' : `${formatNumber(n)} Einträge`}`,
    selectItem: (name: string) => `${name} auswählen`,
    rest: (n: number, size: string) =>
      `${n === 1 ? '1 weiterer, kleinerer Eintrag' : `${formatNumber(n)} weitere, kleinere Einträge`} · ${size}`,
    all: 'Alle auswählen',
    noneSelected: 'Auswahl aufheben',
    selected: (size: string) => `Ausgewählt: ${size}`,
    nothingSelected: 'Nichts ausgewählt',
    clean: 'Aufräumen …',
    cleanLabel: (name: string) => `Aufräumen: ${name}`,
    look: 'Im Scan ansehen',
    lookLabel: (name: string) => `Im Scan ansehen: ${name}`,
    changed: (when: string) => `geändert ${when}`,
    windows: {
      title: 'Macht Windows selbst',
      lead: 'Manches räumt Windows am sichersten selbst auf; Nemo öffnet die richtige Stelle. Was Nemo aufräumt, landet im Papierkorb: dort holst du es zurück oder leerst ihn. Alte Update-Dateien entfernt Windows unter Einstellungen → System → Speicher.',
      recycle: 'Papierkorb',
      updates: 'Update-Reste',
      openFailed: 'Das ließ sich nicht öffnen.',
    },
  },
  /** Tab "Verlauf": what the page changed on this PC, with the way back. */
  history: {
    lead: 'Was Nemo auf diesem PC verändert hat, mit dem Weg zurück. Aufgeräumtes steht hier, bis du Nemo schließt; Änderungen am Autostart und an Windows-Einstellungen bleiben hier stehen.',
    loading: 'Verlauf wird gelesen …',
    empty: 'Im Verlauf steht noch nichts.',
    emptyHint: 'Sobald du etwas aufräumst oder umschaltest, steht es hier.',
    reload: 'Erneut laden',
    failed: 'Der Verlauf konnte nicht gelesen werden.',
    recovered: 'Die Verlaufsdatei war beschädigt und wurde neu angelegt. Ältere Einträge fehlen.',
    unreadable:
      'Die Datei mit den gespeicherten Änderungen lässt sich gerade nicht lesen. Bis dahin ändert Nemo nichts; versuch es später noch einmal.',
    listLabel: 'Verlauf',
    fromScan: 'Aus dem Scan',
    trashed: (what: string, size: string, files: number) =>
      `${what}: ${size} in den Papierkorb · ${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`}`,
    deleted: (what: string, size: string, files: number) =>
      `${what}: ${size} endgültig gelöscht · ${files === 1 ? '1 Datei' : `${formatNumber(files)} Dateien`}`,
    restore: 'Papierkorb öffnen',
    restoreHint: 'Solange sie im Papierkorb liegen, holst du die Dateien dort zurück.',
    restoreLabel: (what: string) => `Papierkorb öffnen: ${what}`,
    noWayBack: 'Endgültig gelöscht – das lässt sich nicht zurückholen.',
    switched: (name: string, on: boolean) => `${name}: ${on ? 'eingeschaltet' : 'ausgeschaltet'}`,
    undo: 'Rückgängig',
    undoLabel: (what: string) => `Rückgängig: ${what}`,
    undoDone: 'Zurückgestellt.',
    undoFailed: 'Das ließ sich nicht zurückstellen.',
    changedElsewhere: 'Das wurde inzwischen in Windows geändert. Nemo lässt es, wie es ist.',
    undone: 'Zurückgenommen.',
    canUndo: 'Der Wert von vorher ist gespeichert.',
    undoNewerFirst: 'Nimm zuerst die neuere Änderung daran zurück.',
    stale: 'Inzwischen in Windows geändert.',
    changed: (name: string) => `${name}: geändert`,
    chose: (name: string, choice: string) => `${name}: ${choice}`,
  },
  /** Tab "Windows-Einstellungen": documented, reversible Windows settings (`pc-tune` catalogue ids). */
  tweaks: {
    lead: 'Das sind Einstellungen von Windows. Hier kannst du sie umstellen, ohne sie in Windows zu suchen. Jede Änderung lässt sich zurücknehmen.',
    onlyWindows: 'Diese Einstellungen gibt es nur unter Windows.',
    onlyWindowsHint: 'Auf diesem Gerät ändert Nemo hier nichts.',
    loading: 'Einstellungen werden gelesen …',
    failed: 'Die Einstellungen konnten nicht gelesen werden.',
    again: 'Noch einmal lesen',
    none: 'Auf diesem PC gibt es hier nichts einzustellen.',
    changedCount: (n: number) =>
      n === 1 ? '1 Einstellung von Nemo geändert.' : `${n} Einstellungen von Nemo geändert.`,
    resetAll: 'Alle zurücksetzen',
    resetTitle: 'Alle zurücksetzen?',
    resetText:
      'Diese Einstellungen bekommen wieder den Wert, den sie vor deiner ersten Änderung hier hatten:',
    resetConfirm: 'Zurücksetzen',
    cancel: 'Abbrechen',
    resetDone: (names: string) => `Zurückgesetzt: ${names}.`,
    resetKept: (names: string) => `Unverändert geblieben: ${names}.`,
    resetLeft: (name: string) => `${name} (inzwischen in Windows geändert)`,
    applyLocked: 'Dieser Plan ist schon aktiv.',
    noPlan: 'Kein Plan erkannt',
    resetFailed: (name: string) => `${name} (ließ sich nicht zurücksetzen)`,
    resetNothing: 'Es gab nichts zurückzusetzen.',
    restorePoint: 'Computerschutz öffnen',
    restorePointHint:
      'Wenn du magst, legst du dort vorher einen Wiederherstellungspunkt an. Nötig ist das nicht.',
    group: {
      appearance: 'Darstellung',
      explorer: 'Explorer',
      privacy: 'Privatsphäre',
      power: 'Energie',
    } as Record<string, string>,
    title: {
      animations: 'Animationen in Fenstern',
      dragFullWindows: 'Fensterinhalt beim Ziehen',
      pointerSonar: 'Mauszeiger mit Strg zeigen',
      pointerPrecision: 'Mausbeschleunigung',
      fileExtensions: 'Dateiendungen anzeigen',
      hiddenFiles: 'Versteckte Dateien anzeigen',
      advertisingId: 'Werbe-ID für Apps',
      trackAppLaunches: 'App-Starts für Start und Suche merken',
      powerPlan: 'Energiesparplan',
    } as Record<string, string>,
    what: {
      animations:
        'Bedienelemente in Fenstern blenden weich ein und aus. Ausgeschaltet erscheinen sie sofort.',
      dragFullWindows:
        'Beim Verschieben siehst du das ganze Fenster. Ausgeschaltet zeigt Windows nur einen Rahmen.',
      pointerSonar: 'Ein Druck auf die Strg-Taste zeigt mit Kreisen, wo der Mauszeiger ist.',
      pointerPrecision: 'Je rascher du die Maus bewegst, desto weiter wandert der Zeiger.',
      fileExtensions:
        'Der Explorer zeigt Endungen wie .pdf oder .exe hinter dem Dateinamen. So siehst du, was für eine Datei es ist.',
      hiddenFiles:
        'Der Explorer zeigt auch Dateien und Ordner, die als versteckt markiert sind. Geschützte Systemdateien bleiben ausgeblendet.',
      advertisingId:
        'Apps dürfen deine Werbe-ID nutzen, um Werbung auf dich abzustimmen. Ausgeschaltet siehst du nicht weniger Werbung, sie richtet sich aber nicht mehr nach dieser ID.',
      trackAppLaunches:
        'Windows merkt sich, welche Apps du startest, und sortiert damit Startmenü und Suche.',
      powerPlan:
        'Legt fest, wie Windows zwischen Leistung und Stromverbrauch abwägt. Der Plan gilt für alle Konten dieses PCs. Zur Wahl stehen nur die Pläne, die es hier schon gibt.',
    } as Record<string, string>,
    detail: {
      animations:
        'In Windows gehört es zum Schalter „Animationseffekte“ unter Barrierefreiheit → Visuelle Effekte. Der Schalter dort kann mehr umfassen als diese eine Einstellung.',
      dragFullWindows:
        'In Windows heißt es „Fensterinhalt beim Ziehen anzeigen“ (Leistungsoptionen → Visuelle Effekte). Nemo stellt es auf demselben Weg um wie Windows selbst.',
      pointerSonar:
        'In Windows heißt es „Zeigerposition beim Drücken der STRG-Taste anzeigen“ (Mauseigenschaften → Zeigeroptionen). Nemo stellt es auf demselben Weg um wie Windows selbst.',
      pointerPrecision:
        'In Windows heißt es „Zeigerbeschleunigung verbessern“ (Mauseigenschaften → Zeigeroptionen). Nemo stellt es auf demselben Weg um wie Windows selbst.',
      fileExtensions:
        'Im Explorer heißt es „Dateinamenerweiterungen“ (Anzeigen → Einblenden). Nemo stellt es auf demselben Weg um wie Windows selbst.',
      hiddenFiles:
        'Im Explorer heißt es „Ausgeblendete Elemente“ (Anzeigen → Einblenden). Nemo stellt es auf demselben Weg um wie Windows selbst.',
      advertisingId:
        'In Windows findest du es unter Datenschutz und Sicherheit → Allgemein. Nemo ändert dieselbe Angabe wie der Schalter dort; sie gilt nur für dein Konto.',
      trackAppLaunches:
        'In Windows findest du es unter Datenschutz und Sicherheit → Allgemein. Nemo ändert dieselbe Angabe wie der Schalter dort; sie gilt nur für dein Konto.',
      powerPlan:
        'In Windows findest du die Pläne in der Systemsteuerung unter Energieoptionen. Nemo wechselt nur zwischen ihnen, legt keinen neuen an und blendet keinen versteckten ein.',
    } as Record<string, string>,
    riskLow: 'Risiko: gering.',
    riskNote: {
      hiddenFiles:
        'Versteckte Dateien gehören oft zu Programmen. Sind sie sichtbar, verschiebt oder löscht man sie leichter aus Versehen.',
      trackAppLaunches: 'Ausgeschaltet bleibt die Liste „Meistverwendet“ im Startmenü leer.',
      powerPlan: 'Ein Plan mit mehr Leistung braucht mehr Strom; am Laptop hält der Akku kürzer.',
    } as Record<string, string>,
    refresh: {
      explorer: 'Offene Explorer-Fenster zeigen es nach dem Aktualisieren (F5).',
    },
    more: 'Mehr dazu',
    moreLabel: (title: string) => `Mehr dazu: ${title}`,
    source: 'Quelle: Dokumentation von Microsoft',
    sourceLabel: (title: string) =>
      `Quelle: Dokumentation von Microsoft (${title}, öffnet im Browser)`,
    changedHere: 'von Nemo geändert',
    stateOn: 'Eingeschaltet',
    stateOff: 'Ausgeschaltet',
    stateChoice: (label: string) => (label ? `Aktiv: ${label}` : ''),
    windowsDefault: 'Hier ist nichts festgelegt; es gilt der Standard von Windows.',
    customValue:
      'Hier ist ein anderer Wert gespeichert, den Nemo nicht einordnet. Nach einer Änderung stellt „Rückgängig“ genau ihn wieder her.',
    unreadable:
      'Nemo kann den aktuellen Wert nicht lesen. Ohne ihn gäbe es keinen Weg zurück, deshalb ändert Nemo hier nichts.',
    turnOn: 'Einschalten',
    turnOff: 'Ausschalten',
    turnOnLabel: (title: string) => `Einschalten: ${title}`,
    turnOffLabel: (title: string) => `Ausschalten: ${title}`,
    apply: 'Übernehmen',
    applyLabel: (title: string) => `Übernehmen: ${title}`,
    chooseLabel: (title: string) => `${title} wählen`,
    switched: (title: string, on: boolean) =>
      `${title}: ${on ? 'eingeschaltet' : 'ausgeschaltet'}.`,
    chosen: (title: string, label: string) => `${title}: ${label}.`,
    setFailed: 'Das ließ sich nicht umstellen. Es wurde nichts geändert.',
  },
  /** Tab "Autostart": what starts with Windows for this account, with a switch each. */
  startup: {
    lead: 'Hier steht, was über die Autostart-Liste mit Windows startet. Was du beim Start nicht brauchst, schaltest du aus – das Programm bleibt installiert und lässt sich wieder einschalten.',
    loading: 'Autostart wird gelesen …',
    failed: 'Der Autostart konnte nicht gelesen werden.',
    again: 'Erneut versuchen',
    onlyWindows: 'Den Autostart zeigt Nemo nur unter Windows.',
    empty: 'Nemo findet keine Programme in der Autostart-Liste von Windows.',
    user: 'Für dein Konto',
    machine: 'Für alle Konten',
    count: (on: number, total: number) => `${on} von ${total} eingeschaltet`,
    machineHint:
      'Nur zum Ansehen: Diese Einträge gelten für alle, die diesen PC nutzen. Ändern lassen sie sich in den Windows-Einstellungen mit einem Administratorkonto.',
    machineOpen: 'In den Windows-Einstellungen ändern',
    openFailed: 'Das ließ sich nicht öffnen.',
    switchLabel: (name: string) => `${name} mit Windows starten`,
    notSwitchable: 'Lässt sich hier nicht umschalten',
    on: 'Eingeschaltet',
    off: 'Ausgeschaltet',
    folder: 'Autostart-Ordner',
    nowOff: (name: string) => `${name} startet nicht mehr mit Windows.`,
    nowOn: (name: string) => `${name} startet wieder mit Windows.`,
    undo: 'Rückgängig',
    undoFailed: 'Das ließ sich nicht zurückstellen. Im Verlauf siehst du den Stand.',
    setFailed: 'Das ließ sich nicht umschalten.',
    impact:
      'Wie stark ein Programm den Start von Windows verzögert, schätzt Windows selbst: Der Task-Manager zeigt es unter „Autostart-Apps“ in der Spalte „Startauswirkungen“.',
    historyOff: (name: string) => `${name}: startet nicht mehr mit Windows`,
    historyOn: (name: string) => `${name}: startet wieder mit Windows`,
  },
  /** Above the drives, only when a built-in drive reports problems: one sentence each, no button. */
  advice: {
    title: 'Laufwerkszustand',
    health: (drive: string) =>
      `${drive} meldet Probleme. Am besten sicherst du bald die Daten darauf.`,
  },
  /** Tab "Optimieren" (PC optimieren, COPY.md): Befund, since, all measures. */
  opt: {
    lead: 'Was auf diesem PC etwas bringt – und was es kostet. Was Nemo ändert, kannst du zurücknehmen; anderes öffnet Nemo dir in Windows.',
    onlyWindows: 'Optimieren gibt es nur unter Windows. Auf diesem Gerät ändert Nemo hier nichts.',
    loading: 'Nemo sieht nach …',
    failed: 'Nemo konnte diesen PC gerade nicht lesen.',
    check: 'Nachsehen',
    /** "Nachsehen" of one row or card (several on the page; the Befund's keeps the plain name). */
    checkLabel: (title: string) => `Nachsehen: ${title}`,
    openInWindows: 'In Windows öffnen',
    openInWindowsLabel: (title: string) => `In Windows öffnen: ${title}`,
    openFailed:
      'Das ließ sich nicht öffnen. Die Seite gibt es in dieser Windows-Version vielleicht nicht.',
    resetHint:
      'Setzt die Einstellungen auf den Stand vor deiner ersten Änderung zurück. Autostart-Einträge nimmst du im Verlauf einzeln zurück.',
    befund: {
      eyebrow: 'Befund',
      title: 'Was Nemo auf diesem PC sieht',
      readAt: (time: string) => `gelesen um ${time}`,
      autostart: (n: number) =>
        n === 1
          ? '1 Programm startet mit Windows.'
          : `${formatNumber(n)} Programme starten mit Windows.`,
      autostartSub: 'Weniger Programme beim Start heißt: schneller bereit, mehr Speicher frei.',
      autostartAction: 'Ansehen',
      driveFull: (drive: string, pct: number) =>
        `Laufwerk ${drive} ist zu ${formatNumber(pct)} % voll.`,
      driveSubSsd: 'Ab etwa 85 % kann eine SSD langsamer schreiben.',
      driveSub: 'Mehr freier Platz gibt Windows Luft für Updates.',
      driveAction: 'Aufräumen öffnen',
      refresh: (now: number, max: number) =>
        `Dein Hauptbildschirm läuft mit ${formatNumber(now)} Hz, kann aber ${formatNumber(max)} Hz.`,
      refreshSub: (max: number) =>
        `Mit ${formatNumber(max)} Hz wirken Bewegungen in Spielen und beim Scrollen flüssiger.`,
      refreshAction: 'In Windows öffnen',
      saver: 'Aktiver Energiesparplan: Energiesparmodus.',
      saverSub:
        'Er spart Strom und bremst dafür den Prozessor. An diesem PC ohne Akku bringt das wenig.',
      saverAction: 'Ausbalanciert wählen',
      fine: (list: string) => `Sieht gut aus: ${list}.`,
      fineItem: {
        drives: 'Systemlaufwerk hat genug Platz',
        refresh: 'Bildschirm mit voller Bildrate',
        plan: 'Energiesparplan passt',
      } as Record<string, string>,
      allFine: 'Nemo sieht hier gerade nichts, was sich lohnt.',
      fold: 'Befund einklappen',
      unfold: 'Befund zeigen',
    },
    since: {
      title: 'Seit deiner ersten Änderung',
      note: 'Aus dem Verlauf – Nemo speichert dafür nichts extra.',
      what: 'Wert',
      before: 'Vorher',
      now: 'Jetzt',
      autostart: 'Programme beim Start',
      plan: 'Energiesparplan',
      noBoot:
        'Ob Windows dadurch schneller startet, kann Nemo ohne Administratorrechte nicht messen.',
      fold: 'Vergleich einklappen',
      unfold: 'Vergleich zeigen',
    },
    measures: {
      title: 'Alle Maßnahmen',
    },
    group: {
      start: 'Start',
      energie: 'Energie',
      ruhiger: 'Ruhiger und privater',
      ruhigerNote: 'Macht den PC nicht schneller – nur ruhiger, privater oder übersichtlicher.',
      spielen: 'Spielen',
      windows: 'Macht Windows selbst',
      windowsNote: 'Diese Dinge ändert nur Windows. Nemo öffnet die richtige Stelle.',
      ansehen: 'Nur zum Ansehen',
      fold: (name: string) => `${name} einklappen`,
      unfold: (name: string) => `${name} zeigen`,
    },
    autostartToggle: (n: number) =>
      n === 1 ? '1 Programm ansehen' : `${formatNumber(n)} Programme ansehen`,
    label: {
      gain: 'Bringt:',
      cost: 'Kostet:',
      for: 'Für:',
      forRow: {
        animations: 'wer es ruhiger mag',
        dragFullWindows: 'wer es ruhiger mag',
        pointerSonar: 'wer es ruhiger mag',
        fileExtensions: 'wer oft mit Dateien arbeitet',
        hiddenFiles: 'wer oft mit Dateien arbeitet',
        advertisingId: 'wer weniger teilen will',
        trackAppLaunches: 'wer weniger teilen will',
      } as Record<string, string>,
    },
    row: {
      autostart: {
        title: 'Autostart-Programme',
        gain: 'Schneller bereit nach dem Anmelden, mehr Speicher frei.',
        cost: 'Ausgeschaltete Programme starten erst, wenn du sie öffnest.',
        for: 'alle',
      },
      plan: {
        title: 'Energiesparplan',
        gain: 'Etwas mehr Leistung am Netzteil, auf Desktop-PCs meist wenig; am Laptop mehr Akku mit dem sparsamen Plan.',
        cost: 'Mehr Leistung heißt mehr Strom und Wärme.',
        for: 'alle; am Laptop mit Bedacht',
      },
      refresh: {
        title: 'Bildwiederholrate',
        gain: 'Flüssigere Bewegung.',
        cost: 'Etwas mehr Strom.',
        for: 'wer spielt oder viel scrollt',
      },
      gameMode: {
        title: 'Spielmodus',
        gain: 'Windows bevorzugt das Spiel im Vordergrund.',
        cost: 'Selten langsamer in einzelnen Spielen.',
        for: 'wer spielt',
      },
      capture: {
        title: 'Hintergrundaufnahme',
        gain: 'Etwas mehr Leistung beim Spielen, vor allem mit Grafik im Prozessor.',
        cost: 'Du kannst die letzten Minuten nicht mehr nachträglich speichern.',
        for: 'wer spielt',
      },
      windowed: {
        title: 'Optimierungen für Spiele im Fenster',
        gain: 'Weniger Verzögerung bei älteren Spielen im randlosen Fenster.',
        cost: 'Selten Probleme mit einzelnen Spielen.',
        for: 'ältere Spiele im Fenster',
      },
      dnd: {
        title: 'Nicht stören beim Spielen',
        gain: 'Keine Benachrichtigungen mitten im Spiel.',
        cost: 'Du siehst sie erst danach.',
        for: 'wer spielt',
      },
      pointer: {
        title: 'Mausbeschleunigung',
        gain: 'Ausgeschaltet: gleiche Handbewegung, gleicher Weg des Zeigers.',
        cost: 'Ungewohnt, wenn du sie lange benutzt hast.',
        for: 'Geschmackssache – kein Tempo',
      },
      background: {
        title: 'Hintergrundaktivität von Apps',
        gain: 'Etwas mehr Akku.',
        cost: 'Diese Apps melden sich seltener.',
        for: 'Laptops',
      },
      gpuPerApp: {
        title: 'Spiel auf dem starken Grafikchip',
        gain: 'Mehr Bilder pro Sekunde, wenn ein Spiel auf der schwachen Grafik landet.',
        cost: 'Weniger Akku.',
        for: 'Laptops mit zwei Grafikchips',
      },
      storageSense: {
        title: 'Speicheroptimierung',
        gain: 'Windows hält selbst Platz frei.',
        cost: 'Es löscht nach seinen Regeln.',
        for: 'wer nicht aufräumen mag',
      },
      tips: {
        title: 'Tipps und Vorschläge',
        gain: 'Weniger Ablenkung.',
        for: 'wer Ruhe will',
      },
      diagnostics: {
        title: 'Diagnosedaten',
        gain: 'Weniger Daten an Microsoft.',
        for: 'wer weniger teilen will',
      },
      notifications: {
        title: 'Benachrichtigungen',
        gain: 'Weniger Unterbrechungen.',
        cost: 'Du verpasst vielleicht etwas.',
        for: 'wer Ruhe will',
      },
      apps: {
        title: 'Vorinstallierte Apps',
        gain: 'Platz; und weniger im Autostart, wenn sie dort stehen.',
        cost: 'Neu installieren geht über den Store.',
        for: 'alle',
      },
      updates: {
        title: 'Windows Update',
        gain: 'Neue Treiber und Korrekturen.',
        cost: 'Ein Neustart zur passenden Zeit.',
        for: 'alle',
      },
      vbs: {
        title: 'Speicherintegrität',
        text: (on: boolean) =>
          on
            ? 'An. Schützt Windows vor bösartigen Treibern. Nemo schlägt nicht vor, sie auszuschalten.'
            : 'Aus. In Windows-Sicherheit kannst du sie einschalten.',
      },
      ram: {
        title: 'Arbeitsspeicher',
        equal: (now: number) =>
          `Läuft mit ${formatNumber(now)} MT/s. Ob mehr ginge, kann Nemo nicht erkennen – das zeigt nur das BIOS.`,
        slower: (now: number, rated: number) =>
          `Läuft mit ${formatNumber(now)} von ${formatNumber(rated)} MT/s. Mehr geht nur im BIOS; das macht Nemo nicht.`,
      },
      driver: {
        title: 'Grafiktreiber',
        versionOnly: (version: string) => `Version ${version}.`,
        text: (version: string, date: string) => `Version ${version} vom ${date}.`,
      },
      clock: {
        title: 'Prozessortakt',
        down: 'Der Prozessor läuft gerade unter seinem Grundtakt. Solange der PC wenig zu tun hat, ist das normal und spart Strom.',
        idle: '„Nachsehen“ zeigt, ob der Prozessor gerade unter seinem Grundtakt läuft.',
        normal: 'Der Prozessor läuft mit seinem normalen Takt.',
      },
    },
    power: {
      allAccounts: 'Gilt für alle Konten dieses PCs.',
    },
    viewInWindows: 'In Windows ansehen',
    profile: {
      eyebrow: 'Voreinstellungen',
      title: 'Zum Spielen vorbereiten',
      note: 'Eine Voreinstellung zeigt vorher, was sie ändert. Was Nemo dabei umstellt, nimmst du mit einem Klick zurück. Nichts wechselt von selbst.',
      play: {
        name: 'Spielen',
        /** `steps`: the short names of the Windows steps this build has, in this order. */
        desc: (steps: string) =>
          `Etwas mehr Spielraum für den Prozessor am Netzteil (auf Desktop-PCs meist wenig), dazu Schritte in Windows: ${steps}.`,
        /** Without a plan change (already set, no such plan, or not read): only the steps. */
        descSteps: (steps: string) => `Schritte in Windows: ${steps}.`,
        /** A plan change but no Windows step on this build. */
        descPlan:
          'Etwas mehr Spielraum für den Prozessor am Netzteil (auf Desktop-PCs meist wenig).',
        step: {
          capture: 'Aufnahme aus',
          dnd: 'Nicht stören',
          windowed: 'Spiele im Fenster',
          gameMode: 'Spielmodus prüfen',
        } as Record<string, string>,
      },
      battery: {
        name: 'Akku',
        desc: (steps: string) => `Sparsamer Plan, dazu Schritte in Windows: ${steps}.`,
        descSteps: (steps: string) => `Schritte in Windows: ${steps}.`,
        descPlan: 'Sparsamer Plan.',
        step: {
          background: 'weniger Hintergrund',
          capture: 'Aufnahme aus',
        } as Record<string, string>,
      },
      counts: (changes: number, hints: number) => {
        const c = changes === 1 ? '1 Änderung' : `${formatNumber(changes)} Änderungen`;
        const h = hints === 1 ? '1 Hinweis' : `${formatNumber(hints)} Hinweise`;
        if (changes === 0 && hints === 0) return 'Alles schon so.';
        if (changes === 0) return h;
        if (hints === 0) return c;
        return `${c} · ${h}`;
      },
      allSet: 'Alles schon so.',
      preview: 'Vorschau',
      lastApplied: (time: string) => `Zuletzt übernommen: ${time}`,
      undo: 'Voreinstellung zurücknehmen',
      undoLabel: (entry: string) => `Voreinstellung zurücknehmen: ${entry}`,
      applied: (name: string, n: number) =>
        n === 1
          ? `Voreinstellung „${name}“ übernommen: 1 Änderung.`
          : `Voreinstellung „${name}“ übernommen: ${formatNumber(n)} Änderungen.`,
      undone: 'Voreinstellung zurückgenommen.',
      undoneWindows: 'Was du in Windows umgestellt hast, bleibt so.',
      undoStale: 'Der Energiesparplan wurde inzwischen in Windows geändert. Nemo lässt ihn so.',
      undoNewer:
        'Du hast den Energiesparplan danach noch einmal umgestellt. Nimm zuerst diese Änderung im Verlauf zurück.',
    },
    preview: {
      title: (name: string) => `Voreinstellung „${name}“ – Vorschau`,
      lead: 'Das ändert sich. Du kannst einzelne Punkte abwählen.',
      nemo: 'Nemo stellt um',
      windows: 'Machst du in Windows',
      fine: 'Schon so',
      fromTo: (from: string, to: string) => `${from} → ${to}`,
      open: 'Öffnen',
      openLabel: (step: string) => `Öffnen: ${step}`,
      planUnknown: 'Den Energiesparplan kann Nemo gerade nicht nachsehen.',
      noHighPlan:
        'Dieser PC hat keinen Plan „Höchstleistung“. Stell in Windows den Energiemodus auf „Beste Leistung“.',
      after: 'Danach steht es im Verlauf und lässt sich zurücknehmen.',
      apply: (n: number) =>
        n === 1 ? '1 Änderung übernehmen' : `${formatNumber(n)} Änderungen übernehmen`,
      done: 'Fertig',
      cancel: 'Abbrechen',
      step: {
        capture: 'Hintergrundaufnahme ausschalten',
        windowed: 'Optimierungen für Spiele im Fenster einschalten',
        dnd: 'Nicht stören beim Spielen einschalten',
        background: 'Hintergrundaktivität von Apps begrenzen',
        gameMode: 'Spielmodus prüfen',
      } as Record<string, string>,
      fineItem: {
        gameMode: 'Spielmodus ist an.',
        plan: 'Der Energiesparplan steht schon auf Höchstleistung.',
        planSaver: 'Der Energiesparplan steht schon auf Energiesparmodus.',
      } as Record<string, string>,
    },
    state: {
      on: 'Laut Windows: an',
      off: 'Laut Windows: aus',
      onInline: 'laut Windows an',
      offInline: 'laut Windows aus',
      unknown: 'Unbekannt',
      cannotCheck: 'Nemo kann das nicht nachsehen.',
      /** Said once for a list, when some of its rows cannot be read. */
      cannotCheckGroup: 'Ob das schon so ist, kann Nemo hier nicht nachsehen.',
      managed: 'Von deiner Organisation festgelegt',
      hz: (now: number, max: number) => `${formatNumber(now)} Hz von ${formatNumber(max)} Hz`,
      jumpNow: (state: string) => `jetzt: ${state}`,
    },
    guide: {
      open: 'In Windows öffnen',
      check: 'Nachsehen',
      checking: 'Nemo sieht nach …',
      machine: {
        title: 'Autostart für alle Konten',
        lead: (n: number) =>
          n === 1
            ? 'Dieses Programm startet für jedes Konto. Ändern kann es nur ein Administratorkonto – Windows fragt dann selbst nach.'
            : `Diese ${formatNumber(n)} Programme starten für jedes Konto. Ändern kann sie nur ein Administratorkonto – Windows fragt dann selbst nach.`,
        steps: [
          'Öffne die Autostart-Seite in Windows.',
          'Schalte aus, was du beim Start nicht brauchst.',
          'Komm zurück und wähle „Nachsehen“.',
        ],
        result: (on: number, n: number) => {
          if (n === 1)
            return on === 1
              ? 'Das Programm startet weiter für alle Konten.'
              : 'Das Programm startet nicht mehr für alle Konten.';
          if (on === 0)
            return `Keines der ${formatNumber(n)} Programme startet mehr für alle Konten.`;
          return on === 1
            ? `Jetzt startet 1 von ${formatNumber(n)} Programmen für alle Konten.`
            : `Jetzt starten ${formatNumber(on)} von ${formatNumber(n)} Programmen für alle Konten.`;
        },
      },
      gpuSched: {
        title: 'Hardwarebeschleunigte GPU-Planung',
        lead: 'Bringt in Spielen meist nichts Messbares; Frame Generation braucht sie. Windows fragt nach Administratorrechten und will danach neu starten.',
        steps: [
          'Öffne in Windows die Grafikeinstellungen.',
          'Schalte unter „Standardeinstellungen für Grafiken ändern“ die GPU-Planung ein, wenn du Frame Generation nutzt.',
          'Starte den PC neu, wenn Windows darum bittet.',
        ],
      },
    },
    journal: {
      profile: (name: string) => `Voreinstellung „${name}“ übernommen`,
      pointer: (on: boolean) => `Mausbeschleunigung: ${on ? 'Aus → Ein' : 'Ein → Aus'}`,
    },
  },
} as const;

/** Shape of these texts in every language. */
export type DiskStrings = Shape<typeof deDisk>;

/** `disk` page texts in the current language (catalog part `disk`, then German). */
export const tDisk: typeof deDisk = localizeArea(deDisk, 'disk');
