import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `ai` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`settings`, `providerCustom`, `fieldLabels`, `enumValues`, `yes`, `no`, `collectionLabels`, `palette`) stay in `t.ai` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/ai.ts`.
 */
export const deAi = {
  title: 'KI-Assistent',
  off: {
    title: 'KI abschalten',
    description: 'Entfernt jede KI-Anbindung aus der App, jederzeit umkehrbar',
    switchLabel: 'KI komplett abschalten',
    hint: 'Löscht gespeicherte Schlüssel, Zwischenspeicher und Statistik, sperrt den KI-Zugriff (lokale Schnittstelle) und blendet alle KI-Funktionen aus. Die normale Suche und der Taschenrechner bleiben.',
    scope: 'Gilt für',
    scopeOptions: { device: 'Nur dieses Gerät', all: 'Alle Geräte dieses Kontos' },
    scopeHint:
      'Bei „Alle Geräte“ schalten sich auch die anderen Geräte beim nächsten Abgleich ab und löschen ihre Schlüssel selbst.',
    confirmTitle: 'KI wirklich abschalten?',
    confirmText:
      'Schlüssel, Zwischenspeicher und Statistik werden jetzt gelöscht, der KI-Zugriff wird gesperrt. Wenn du die KI später wieder einschaltest, richtest du sie neu ein.',
    confirm: 'KI abschalten',
    isOff: 'KI ist abgeschaltet',
    isOffDevice:
      'Auf diesem Gerät ist keine KI aktiv: kein Assistent, kein „Mit KI eintragen“, keine Anbieter.',
    isOffAll: 'Auf allen Geräten dieses Kontos ist keine KI aktiv.',
    on: 'KI wieder einschalten',
    onHint: 'Danach ist die KI eingeschaltet, aber noch nichts eingerichtet.',
    toastOff: 'KI ist abgeschaltet.',
    toastOn: 'KI ist wieder eingeschaltet.',
    statusOff: 'Aus',
    setupSkip: 'Ich möchte keine KI nutzen',
    setupSkipHint:
      'Blendet alle KI-Funktionen aus. Du kannst das jederzeit unter Einstellungen → KI umkehren.',
  },
  untitled: '(ohne Titel)',
  countNote: (n: number) => (n === 1 ? '1 Eintrag' : `${n} Einträge`),
  sumNote: (field: string, n: number) => `${field}, ${n === 1 ? '1 Eintrag' : `${n} Einträge`}`,
  searchHeading: (text: string) => `Treffer für „${text}“`,
  computed: {
    openInvoices: 'Offene Rechnungen',
    activeSubs: 'Aktive Abos',
    perMonth: 'Pro Monat',
    perYear: 'Pro Jahr',
    openCount: 'Offene Rechnungen',
    openTotal: 'Summe offen',
    nextDue: 'Nächste Fälligkeit',
  },
  tier: {
    rule: 'Regeln · 0 Token',
    local: 'Lokal · 0 Token',
    cache: 'Aus dem Cache · 0 Token',
    model: (input: number, output: number) => `KI · ${input} + ${output} Token`,
  },
  create: {
    title: (label: string) => `${label} eintragen?`,
    intro:
      'Der Assistent schlägt diesen Eintrag vor. Es wird erst etwas gespeichert, wenn du bestätigst.',
    confirm: 'Eintragen',
    cancel: 'Abbrechen',
    done: (label: string) => `${label} eingetragen.`,
    failed: 'Der Eintrag konnte nicht gespeichert werden.',
  },
  writeSettings: {
    title: 'Eintragen per KI',
    description: 'Sätze wie „Rechnung Stadtwerke 89,90 € fällig 15.10.“ werden zum Eintrag.',
    enabled: 'Einträge per KI vorschlagen',
    enabledHint: 'Aus: Der Assistent kann nur lesen.',
    cloud: 'Cloud-Fallback erlauben',
    cloudHint: 'Letzte Stufe, nur mit Satz, Datum und Feldnamen – nie mit deinen Einträgen.',
    askMissing: 'Bei fehlenden Angaben nachfragen',
    modules: 'Module',
    modulesHint: 'Nur diese Module darf der Assistent ändern.',
    noModules: 'Kein aktives Modul bietet KI-Aktionen an.',
  },
  stats: {
    title: 'KI-Statistik',
    description: 'Woher kamen die Antworten: Regeln und lokales Modell sind kostenlos.',
    stage: { rule: 'Regeln', local: 'Lokales Modell', cloud: 'Cloud', cache: 'Cache' } as Record<
      string,
      string
    >,
    answers: (n: number) => (n === 1 ? '1 Antwort' : `${n} Antworten`),
    share: (pct: number) => `${pct} %`,
    noCloud: (pct: number) => `${pct} % ohne Cloud`,
    tokens: (n: number) => `${n} Token`,
    cost: (usd: string) => `${usd} $`,
    today: 'Heute',
    perDay: 'Pro Tag',
    empty: 'Noch keine Antworten.',
    reset: 'Statistik zurücksetzen',
  },
  local: {
    title: 'Lokales Modell',
    description: 'Stufe 1 beim Eintragen: kostenlos und offline, vor der Cloud.',
    unavailable: {
      browser: 'Im Browser gibt es kein lokales Modell. In der Windows-App schon.',
      android:
        'Auf Android gibt es kein lokales Modell. In der Windows-App schon. Hier antwortet die KI über einen Anbieter unter „KI-Assistent“.',
      testBuild:
        'In der Testversion ist das lokale Modell nicht eingebaut. Die normale Version von Nemo hat es – dort lädst du hier ein Modell herunter.',
      build: 'Diese Version wurde ohne lokales Modell gebaut.',
      cpu: 'Dein Prozessor ist zu alt (er braucht AVX2).',
    } as Record<string, string>,
    getStable: 'Normale Version holen',
    next: {
      title: 'Nächster Schritt',
      pick: 'Lade eines dieser Modelle herunter. Danach arbeitet es offline auf diesem Gerät.',
      downloading: 'Das Modell wird heruntergeladen.',
      ready: 'Das Modell ist da. Stell ihm eine Testfrage.',
      ask: 'Testfrage stellen',
    },
    status: 'Status',
    loaded: (label: string, backend: string, memory: string) =>
      `Geladen: ${label} · ${backend} · ${memory}`,
    notLoaded: 'Nicht geladen',
    loading: 'Wird geladen …',
    load: 'Laden',
    unload: 'Entladen',
    first: 'Als erste Stufe verwenden',
    firstHint: 'Fragt das Modell, bevor die Cloud ins Spiel kommt.',
    autoLoad: 'Beim ersten Bedarf laden',
    autoLoadHint:
      'Laden dauert einige Sekunden und belegt Arbeitsspeicher; deshalb nicht beim Start.',
    gpu: 'Grafikkarte nutzen',
    gpuFound: (name: string) => `Erkannt: ${name}`,
    gpuNone: 'Keine Grafikkarte erkannt – dieser Build rechnet mit dem Prozessor.',
    backendCpu: 'Prozessor',
    backendGpu: 'Grafikkarte',
    models: 'Alle Modelle',
    profile: { standard: 'Standard', light: 'Leicht' } as Record<string, string>,
    recommended: 'Empfohlen für dieses Gerät',
    size: (gb: string) => `${gb} GB`,
    license: (name: string) => `Lizenz: ${name}`,
    source: 'Quelle',
    modelCard: 'Modellkarte',
    downloaded: 'Heruntergeladen',
    inUse: 'Wird verwendet',
    use: 'Verwenden',
    download: 'Herunterladen …',
    remove: 'Löschen',
    noChecksum: 'Die Prüfsumme ist noch nicht eingetragen – der Download ist gesperrt.',
    cancel: 'Abbrechen',
    progress: (done: string, total: string) => `${done} von ${total} GB`,
    consent: {
      title: (label: string) => `${label} herunterladen?`,
      intro:
        'Das Modell läuft danach nur auf diesem Gerät, offline und ohne Telemetrie. Der Download ist die einzige Verbindung.',
      size: 'Größe',
      source: 'Quelle',
      checksum: 'Prüfsumme (SHA-256)',
      license: 'Lizenz',
      verify:
        'Nach dem Download wird die Prüfsumme geprüft; eine abweichende Datei wird gelöscht.',
      confirm: 'Herunterladen',
    },
    folder: 'Speicherort',
    openFolder: 'Ordner öffnen',
    test: 'Testen',
    testHint: 'Schickt einen Beispielsatz durch das Modell (nichts wird gespeichert).',
    testRunning: 'Das Modell liest den Satz …',
    testOk: (summary: string, seconds: string) => `Erkannt: ${summary} (${seconds} s)`,
    testNone: 'Das Modell hat keine gültige Antwort geliefert.',
    testSentence: 'Rechnung Telekom 39,99 € fällig 20.10.',
    errors: {
      checksum: 'Die Prüfsumme stimmt nicht – die Datei wurde gelöscht.',
      size: 'Die Datei hat nicht die erwartete Größe – sie wurde gelöscht.',
      network: 'Der Download ist fehlgeschlagen. Bist du online?',
      cancelled: 'Abgebrochen.',
      busy: 'Es läuft schon ein Download.',
      io: 'Die Datei konnte nicht gespeichert werden (genug Platz?).',
      'not-downloaded': 'Das Modell ist nicht heruntergeladen.',
      'cpu-unsupported': 'Dein Prozessor ist zu alt (er braucht AVX2).',
      fallback: 'Das hat nicht geklappt.',
    } as Record<string, string>,
    licensesTitle: 'Lizenzen der lokalen Modelle',
    licensesIntro:
      'Die Gewichte stammen von den Herstellern und stehen unter freien Lizenzen. Nemo lädt sie nur nach deiner Zustimmung herunter und liefert sie nicht mit.',
  },
  write: {
    heading: (n: number) => (n === 1 ? 'Vorschlag' : `${n} Vorschläge`),
    intro: 'Es wird erst etwas gespeichert oder geändert, wenn du bestätigst.',
    confirmCreate: 'Eintragen',
    confirmChange: 'Übernehmen',
    confirmDelete: 'Löschen',
    edit: 'Bearbeiten',
    editDone: 'Fertig',
    discard: 'Verwerfen',
    include: (label: string) => `${label} übernehmen`,
    missing: 'Noch offen',
    chooseTarget: 'Welchen Eintrag meinst du?',
    noTarget: 'Dazu habe ich keinen passenden Eintrag gefunden.',
    willDelete: 'Wird gelöscht',
    noChange: 'Dabei würde sich nichts ändern.',
    full: (module: string) =>
      `In „${module}“ ist kein Platz mehr. Entferne dort erst einen Eintrag.`,
    question: 'Rückfrage',
    choose: 'Bitte wählen',
    done: (n: number) => (n === 1 ? '1 Änderung gespeichert.' : `${n} Änderungen gespeichert.`),
    undo: 'Rückgängig',
    undone: 'Rückgängig gemacht.',
    undoKept: (n: number) =>
      n === 1
        ? '1 Eintrag blieb, weil er inzwischen geändert wurde.'
        : `${n} Einträge blieben, weil sie inzwischen geändert wurden.`,
    conflicts: (n: number) =>
      n === 1
        ? '1 Eintrag wurde übersprungen, weil er sich geändert hat.'
        : `${n} Einträge wurden übersprungen, weil sie sich geändert haben.`,
    failed: 'Das konnte nicht gespeichert werden.',
    nothingReady: 'Es fehlen noch Angaben.',
    reminder: {
      confirm: 'Speichern',
      edit: 'Ändern',
      notifies: 'Du bekommst dann eine Benachrichtigung.',
      defaultTime: (time: string) =>
        `Keine Uhrzeit genannt – ${time} Uhr vorgeschlagen. Du kannst sie ändern.`,
      rolledDay: 'Diese Uhrzeit ist heute schon vorbei – darum für morgen vorgeschlagen.',
      past: 'Dieser Zeitpunkt liegt schon zurück – es kommt keine Benachrichtigung.',
      askTitle: 'Woran soll ich dich erinnern?',
    },
    recurrence: {
      daily: 'Täglich',
      weekly: 'Wöchentlich',
      monthly: 'Monatlich',
      yearly: 'Jährlich',
    },
  },
  errors: {
    'unknown-action': 'Diese Aktion gibt es in dem Modul nicht.',
    auth: 'Der API-Schlüssel wurde abgelehnt. Bitte prüfe ihn in den Einstellungen.',
    'rate-limit': 'Zu viele Anfragen – bitte in einer Minute noch einmal versuchen.',
    network: 'Keine Verbindung zum KI-Dienst. Bist du online?',
    'bad-request': 'Der KI-Dienst hat die Anfrage abgelehnt.',
    server: 'Der KI-Dienst hat gerade ein Problem. Bitte später noch einmal versuchen.',
    refusal: 'Dazu kann das Modell nichts sagen.',
    aborted: 'Abgebrochen.',
    unavailable:
      'Das lokale Modell ist nicht erreichbar. Läuft Ollama und ist OLLAMA_ORIGINS gesetzt?',
    'not-configured': 'Es ist noch kein KI-Modell eingerichtet (Einstellungen → KI-Assistent).',
    'invalid-response': 'Der KI-Dienst hat in einem unbrauchbaren Format geantwortet.',
    'limit-reached':
      'Die eingestellten Limits aller KI-Anbieter sind erreicht (Einstellungen → KI-Assistent).',
    exhausted:
      'Kein KI-Anbieter konnte antworten (Limit, Fehler oder nicht erreichbar). Details in den Einstellungen → KI-Assistent.',
    'inactive-module': 'Dafür muss das passende Modul eingeschaltet sein.',
    'invalid-entry':
      'Die Angaben reichen für einen Eintrag nicht aus. Nenne z. B. Titel und Datum genauer.',
    'invalid-answer': 'Die Antwort des Modells war nicht brauchbar. Bitte anders formulieren.',
    'no-answer': 'Dazu habe ich keine Antwort.',
    fallback: 'Diese Frage konnte ich nicht sicher zuordnen. Bitte anders formulieren.',
  } as Record<string, string>,
} as const;

/** Shape of these texts in every language. */
export type AiStrings = Shape<typeof deAi>;

/** `ai` page texts in the current language (catalog part `ai`, then German). */
export const tAi: typeof deAi = localizeArea(deAi, 'ai');
