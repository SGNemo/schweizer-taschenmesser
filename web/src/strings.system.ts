import { formatNumber } from '@/core/i18n/format';
import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `system` texts that only pages loaded on demand read, so they stay off the start path.
 * English stays in the catalog part `i18n/locales/en/system.ts`.
 */
export const deSystem = {
  title: 'Systeminfo',
  lead: 'Was steckt in diesem Computer und wie ausgelastet ist er? Die Werte kommen alle 3 Sekunden neu; die Linien zeigen die letzten 5 Minuten. Die Temperatur des Prozessors gibt Windows nur mit Administratorrechten oder Zusatztreibern heraus.',
  loading: 'Werte werden gelesen …',
  failed: 'Die Werte konnten nicht gelesen werden.',
  /** D1: the heading over the live tiles. */
  now: 'Auslastung',
  refreshNow: 'Jetzt aktualisieren',
  system: 'System',
  os: 'Betriebssystem',
  uptime: 'Läuft seit',
  uptimeValue: (d: number, h: number, m: number) =>
    d > 0
      ? `${d} ${d === 1 ? 'Tag' : 'Tage'}, ${h} Std.`
      : h > 0
        ? `${h} Std., ${m} Min.`
        : `${m} Min.`,
  cpu: 'Prozessor',
  cores: (physical: number | null, threads: number) =>
    physical ? `${physical} Kerne, ${threads} Threads` : `${threads} Threads`,
  load: (p: number) => `Auslastung ${p} %`,
  memory: 'Arbeitsspeicher',
  memoryUsed: (used: string, total: string, p: number) => `${used} von ${total} belegt (${p} %)`,
  battery: 'Akku',
  batteryValue: (p: number | null, charging: boolean, plugged: boolean) =>
    `${p === null ? 'Ladestand unbekannt' : `${p} %`}${charging ? ', wird geladen' : plugged ? ', am Netz' : ', im Akkubetrieb'}`,
  gpu: 'Grafik',
  noGpu: 'Keine Grafikkarte gefunden.',
  network: 'Netzwerk (lokale Adressen)',
  noNetwork: 'Keine Netzwerkverbindung gefunden.',
  processes: 'Programme mit dem größten Speicherverbrauch',
  processesHint: 'Nur zur Ansicht. Beenden kannst du Programme im Task-Manager von Windows.',
  program: 'Programm',
  instances: (n: number) => (n === 1 ? '1 Prozess' : `${n} Prozesse`),
  live: 'Live',
  clock: (mhz: number) =>
    `${formatNumber(mhz / 1000, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} GHz`,
  download: 'Empfangen',
  upload: 'Senden',
  tileNetwork: 'Netzwerk',
  gpuOwn: (size: string) => `${size} Grafikspeicher`,
  gpuShared: (size: string) => `bis zu ${size} geteilter Speicher`,
  gpuActive: 'aktiv',
  gpuDriver: (v: string) => `Treiber ${v}`,
  gpuNote:
    'Auslastung und Temperatur der Grafikkarte zeigt Windows ohne Zusatzprogramm nicht zuverlässig an.',
  thisPc: 'Dieser Computer',
  board: 'Mainboard',
  bios: 'BIOS',
  ram: 'Arbeitsspeicher-Riegel',
  windowsBuild: 'Windows-Version',
  lastBoot: 'Letzter Neustart',
  displays: 'Bildschirme',
  display: (w: number, h: number, hz: number, primary: boolean) =>
    `${w} × ${h}, ${hz} Hz${primary ? ' (Hauptbildschirm)' : ''}`,
  audio: 'Audio',
  audioOut: (n: string) => `Ausgabe: ${n}`,
  audioIn: (n: string) => `Eingabe: ${n}`,
  adapters: 'Netzwerk',
  adapterKind: {
    ethernet: 'Kabel',
    wifi: 'WLAN',
    virtual: 'virtuell',
    other: 'Sonstiges',
  } as Record<string, string>,
  connected: 'verbunden',
  disconnected: 'nicht verbunden',
  ipv4: 'IPv4',
  ipv6: 'IPv6',
  showAll: 'Alle Adressen anzeigen',
  hideAll: 'Weniger anzeigen',
  ssid: 'Netz',
  signal: (word: string, p: number) => `Signal ${word} (${p} %)`,
  signalWords: { strong: 'stark', ok: 'mittel', weak: 'schwach' } as Record<string, string>,
  virtualNote: 'Virtuelle Adapter (z. B. für WSL, Hyper-V oder VPN) sind gedämpft dargestellt.',
  publicIp: 'Öffentliche IP-Adresse',
  publicIpButton: 'Öffentliche IP abfragen',
  publicIpNote:
    'Fragt den Dienst api.ipify.org. Nur auf Knopfdruck; das Ergebnis wird nur angezeigt, nicht gespeichert.',
  publicIpFailed: 'Die Abfrage hat nicht geklappt.',
  cpuColumn: 'CPU',
  openTaskManager: 'Im Task-Manager öffnen',
  sparkCpu: 'Prozessorauslastung der letzten 5 Minuten',
  sparkRam: 'Speicherbelegung der letzten 5 Minuten',
  sparkNet: 'Empfangsrate der letzten 5 Minuten',
  batteryTile: 'Akku',
  /** D1: the hardware as icon tiles, copied as text in one go. */
  copyAll: 'Alles kopieren',
  copied: 'Kopiert.',
  copyFailed: 'Das ließ sich nicht kopieren.',
  osTile: 'System',
  displayTile: 'Bildschirm',
  boardValue: (board: string | null, bios: string | null) =>
    [board, bios && !/bios/i.test(bios) ? `BIOS ${bios}` : bios].filter(Boolean).join(' · '),
  uptimeLine: (up: string, boot: string) => `${up} · seit ${boot}`,
} as const;

/** Shape of these texts in every language. */
export type SystemStrings = Shape<typeof deSystem>;

/** `system` page texts in the current language (catalog part `system`, then German). */
export const tSystem: typeof deSystem = localizeArea(deSystem, 'system');
