import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `device` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.device` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/device.ts`.
 */
export const deDevice = {
  summary: {
    ok: 'Nichts Dringendes',
    /** Nothing needs a look, but this device has no backup yet: said calmly, never as a point (FOCUS-GUIDELINES). */
    noBackup: 'Noch kein Backup',
    look: (n: number) => `${n} Punkte brauchen einen Blick`,
    settingsContext: 'Sync, Backup, Updates, Speicher',
  },
  page: {
    figureUnit: (n: number) => (n === 1 ? 'braucht einen Blick' : 'brauchen einen Blick'),
    note: 'Jede Zeile führt zur passenden Einstellung.',
    pc: 'Aufräumen und große Ordner finden kannst du in „Dieser PC“.',
    pcOpen: '„Dieser PC“ öffnen',
    pcLibrary: '„Dieser PC“ in der Bibliothek einschalten',
    /** The state scene's dial: one segment per line of the page. */
    dial: (ok: number, total: number) => `${ok} von ${total} Zeilen in Ordnung`,
  },
  /** Names of the thin bars under a line (the words of the line say the value). */
  meters: {
    drive: 'Belegter Platz auf dem Systemlaufwerk',
    nextBackup: 'Weg zum nächsten Backup',
    storage: 'Anteil am Platz, den Nemo nutzen darf',
  },
  groups: { backup: 'Backup', sync: 'Sync', storage: 'Speicher', app: 'App' },
  nextBackup: {
    title: 'Nächstes Backup',
    plannedContext: 'Automatisch, solange Nemo läuft',
    due: 'Steht an',
    dueContext: 'Läuft, sobald Nemo das nächste Mal prüft',
    off: 'Nicht geplant',
    offContext: 'Automatische Backups sind aus',
    noPassphrase: 'Passwort fehlt',
    noPassphraseContext: 'Ohne Passwort läuft kein automatisches Backup',
    manual: 'Von Hand',
    manualContext: 'Im Browser sicherst du als Datei, wann du willst',
  },
  hub: {
    title: 'Heimnetz',
    state: { listening: 'Aktiv', off: 'Aus', failed: 'Nicht erreichbar' },
    devices: (n: number) => (n === 1 ? '1 Gerät gekoppelt' : `${n} Geräte gekoppelt`),
    offContext: 'Dieser PC gleicht nicht im Heimnetz ab',
    failedContext: 'Eingeschaltet, aber gerade nicht erreichbar',
  },
  drive: {
    title: 'Laufwerk',
    free: (size: string) => `${size} frei`,
    context: (size: string) => `von ${size} auf dem Systemlaufwerk`,
  },
  autostart: {
    title: 'Autostart',
    on: 'An',
    off: 'Aus',
    onContext: 'Nemo startet mit dem PC',
    offContext: 'Nemo startet, wenn du es öffnest',
  },
  network: {
    title: 'Netzwerk',
    open: 'Erlaubt',
    blocked: 'Gesperrt',
    openContext: 'Was wohin ging, steht in den Einstellungen',
    blockedContext: 'Nemo sendet nichts, bis du es wieder erlaubst',
  },
  live: {
    title: 'Gerade jetzt',
    cpu: 'Prozessor',
    memory: 'Arbeitsspeicher',
    network: 'Netzwerk',
    battery: 'Akku',
    cores: (cores: number | null, threads: number) =>
      cores ? `${cores} Kerne, ${threads} Threads` : `${threads} Threads`,
    memoryContext: (used: string, total: string) => `${used} von ${total} belegt`,
    down: (rate: string) => `↓ ${rate}`,
    up: (rate: string) => `↑ ${rate} hoch`,
    noTraffic: 'Kein Verkehr gemeldet',
    charging: 'Lädt',
    pluggedIn: 'Am Netz',
    onBattery: 'Im Akkubetrieb',
    spark: {
      cpu: 'Prozessorlast der letzten zwei Minuten',
      memory: 'Belegter Arbeitsspeicher der letzten zwei Minuten',
      network: 'Empfangene Daten der letzten zwei Minuten',
    },
    pause: 'Anhalten',
    resume: 'Weiter',
    paused: 'Angehalten. Die Werte bleiben stehen, bis du „Weiter“ wählst.',
    note: 'Liest alle drei Sekunden, nur solange die Seite offen ist. Nichts wird gespeichert oder gesendet.',
    loading: 'Liest die Werte …',
    failed: 'Die Werte lassen sich gerade nicht lesen.',
    connection: 'Verbindung',
    cable: 'Kabel',
    wifi: 'WLAN',
    offline: 'Nicht verbunden',
    offlineContext: 'Kein Netzwerkadapter ist verbunden',
    signal: { strong: 'Starkes Signal', ok: 'Mittleres Signal', weak: 'Schwaches Signal' },
    noSignal: 'Signalstärke nicht gemeldet',
    cableContext: 'Über Netzwerkkabel',
    uptime: 'Läuft seit',
    uptimeValue: (days: number, hours: number, minutes: number) =>
      days > 0
        ? `${days} ${days === 1 ? 'Tag' : 'Tagen'}, ${hours} Std.`
        : hours > 0
          ? `${hours} Std., ${minutes} Min.`
          : `${minutes} Min.`,
    uptimeContext: 'Seit dem letzten Neustart',
  },
  programs: {
    title: 'Was gerade arbeitet',
    byCpu: 'Nach Prozessor',
    byMemory: 'Nach Arbeitsspeicher',
    program: 'Programm',
    share: 'Anteil',
    instances: (n: number) => (n === 1 ? '' : `${n}×`),
    empty: 'Gerade arbeitet kein Programm spürbar.',
    hint: 'Beenden kannst du ein Programm im Task-Manager. Nemo beendet nichts.',
    taskManager: 'Task-Manager öffnen',
  },
  drives: {
    title: 'Laufwerke',
    system: 'Systemlaufwerk',
    other: (n: number) => `Laufwerk ${n}`,
    media: { ssd: 'SSD', hdd: 'Festplatte', unknown: '' },
    free: (free: string, total: string) => `${free} frei von ${total}`,
    health: { ok: 'Gesund', warning: 'Meldet ein Problem', unknown: 'Zustand unbekannt' },
    needsAdmin: 'Den Zustand gibt Windows nur mit Administratorrechten heraus',
    unsupported: 'Das Laufwerk meldet keinen Zustand',
    temperature: (c: number) => `${c} °C`,
    warningContext: 'Sichere deine Daten bald. Einzelheiten zeigt „Dieser PC“.',
  },
  passport: {
    title: 'Steckbrief',
    textTitle: 'Nemo – Steckbrief dieses Geräts',
    hint: 'Für eine Frage an den Support. Ohne Adressen, Namen oder Pfade.',
    copy: 'Als Text kopieren',
    copied: 'Steckbrief kopiert',
    os: 'System',
    build: 'Windows-Version',
    cpu: 'Prozessor',
    gpu: 'Grafik',
    gpuMemory: (size: string) => `${size} eigener Speicher`,
    ram: 'Arbeitsspeicher',
    board: 'Mainboard',
    bios: 'BIOS',
    display: 'Bildschirm',
    displayValue: (w: number, h: number, hz: number) => `${w} × ${h} · ${hz} Hz`,
    app: 'Nemo-Version',
    android: 'Android',
  },
  /** The compact block on top of the page: what this device is (processor, graphics, memory, mainboard, system). */
  specs: {
    title: 'Ausstattung',
    threads: (n: number) => (n === 1 ? '1 Kern' : `${n} Kerne`),
    memoryAbout: (gb: string) => `etwa ${gb}`,
  },
  health: {
    title: 'Zustand',
    battery: 'Akku-Zustand',
    capacity: (pct: number) => `${pct} % der ursprünglichen Kapazität`,
    cycles: (n: number) => (n === 1 ? '1 Ladezyklus' : `${n} Ladezyklen`),
    state: { good: 'Gut', worn: 'Etwas abgenutzt', weak: 'Deutlich abgenutzt' },
    weakContext: 'Hält spürbar kürzer als neu. Ein Tausch lohnt sich, wenn dich das stört.',
    crashes: 'Unerwartete Neustarts',
    crashesWindow: 'In den letzten 30 Tagen',
    crashesNone: 'Keine',
    bluescreen: (code: string) => `Bluescreen · Stoppcode ${code}`,
    bluescreenNoCode: 'Bluescreen',
    unexpected: 'Ohne Herunterfahren beendet',
    unexpectedContext: 'Stromausfall, Einfrieren oder die Ein-/Aus-Taste',
    codeHint: 'Den Stoppcode kannst du bei einer Suche oder beim Support angeben.',
    unreadable: 'Das Ereignisprotokoll lässt sich gerade nicht lesen.',
  },
  widget: {
    memory: (pct: number) => `Arbeitsspeicher ${pct} %`,
    uptime: (value: string) => `läuft seit ${value}`,
    battery: (pct: number) => `Akku ${pct} %`,
    charging: 'lädt',
  },
} as const;

/** Shape of these texts in every language. */
export type DeviceStrings = Shape<typeof deDevice>;

/** `device` page texts in the current language (catalog part `device`, then German). */
export const tDevice: typeof deDevice = localizeArea(deDevice, 'device');
