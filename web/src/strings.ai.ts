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
    hint: 'Löscht gespeicherte Schlüssel, Zwischenspeicher und Statistik, sperrt die Lokale Schnittstelle und blendet alle KI-Funktionen aus. Die normale Suche und der Taschenrechner bleiben.',
    scope: 'Gilt für',
    scopeOptions: { device: 'Nur dieses Gerät', all: 'Alle Geräte dieses Kontos' },
    scopeHint:
      'Bei „Alle Geräte“ schalten sich auch die anderen Geräte beim nächsten Abgleich ab und löschen ihre Schlüssel selbst.',
    confirmTitle: 'KI wirklich abschalten?',
    confirmText:
      'Schlüssel, Zwischenspeicher und Statistik werden jetzt gelöscht, die Lokale Schnittstelle wird gesperrt. Wenn du die KI später wieder einschaltest, richtest du sie neu ein.',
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
    /** Parser, local search or the local model answered (`core/ai/assistant.ts` tier `local`): never „Lokal“ alone (QA 8 D4). */
    local: 'Auf diesem Gerät · 0 Token',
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
    phoneDescription:
      'Auf dem Telefon antwortet das eingebaute Modell nur im Chat. Einträge, Planer und Mail nutzen es hier nicht.',
    unavailable: {
      browser: 'Im Browser gibt es kein lokales Modell. In der Windows-App schon.',
      android:
        'Auf diesem Telefon läuft kein lokales Modell: Es braucht ein 64-Bit-Android. Hier antwortet die KI über einen Anbieter unter „KI-Assistent“.',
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
    recommended: 'Empfohlen für dieses Gerät',
    size: (gb: string) => `${gb} GB`,
    license: (name: string) => `Lizenz: ${name}`,
    source: 'Quelle',
    modelCard: 'Modellkarte',
    download: 'Herunterladen …',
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
      verify: 'Nach dem Download wird die Prüfsumme geprüft; eine abweichende Datei wird gelöscht.',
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
  models: {
    title: 'Modelle',
    intro: 'KI-Modelle, die auf diesem Gerät laufen: finden, laden, nutzen.',
    introPhone: 'Leichte KI-Modelle für den Chat auf diesem Telefon: finden, laden, nutzen.',
    open: 'Modelle',
    openAll: 'Alle Modelle …',
    backToChat: 'Zurück zum Chat',
    tabs: { find: 'Finden', installed: (n: number) => `Installiert (${n})` },
    device: {
      title: 'Dieses Gerät',
      ram: (gb: string) => `${gb} GB Arbeitsspeicher`,
      gpu: (name: string, gb: string) => `Grafikkarte ${name} (${gb} GB)`,
      gpuNoMemory: (name: string) => `Grafikkarte ${name}`,
      gpuNone: 'keine eigene Grafikkarte',
      free: (gb: string) => `${gb} GB frei`,
      unknown: 'Die Gerätedaten sind hier nicht lesbar. Die Empfehlung fehlt deshalb.',
    },
    filter: {
      size: 'Größe',
      purpose: 'Zweck',
      german: 'Deutsch',
      all: 'Alle',
      sizeSmall: 'bis 2 GB',
      sizeMedium: '2 bis 4 GB',
      sizeLarge: 'über 4 GB',
      fitsOnly: 'Nur passende',
      none: 'Kein Modell passt zu diesen Filtern.',
      reset: 'Filter zurücksetzen',
      title: 'Filter',
      active: (n: number) => `Filter (${n} aktiv)`,
    },
    purpose: { chat: 'Chat', entry: 'Eintragen', light: 'Schwache Geräte' } as Record<
      string,
      string
    >,
    german: { good: 'gut', ok: 'brauchbar', basic: 'einfach' } as Record<string, string>,
    germanLabel: (level: string) => `Deutsch: ${level}`,
    germanNote: 'Die Deutsch-Angaben sind geschätzt, noch nicht gemessen.',
    more: (n: number) => (n === 1 ? 'Ein weiteres Modell zeigen' : `${n} weitere Modelle zeigen`),
    fit: {
      recommended: 'Empfohlen für dieses Gerät',
      good: 'Passt gut',
      tight: 'Wird knapp',
      tooBig: 'Zu groß für dieses Gerät',
      tightHint: (need: string, have: string) =>
        `Braucht etwa ${need} GB Arbeitsspeicher, das Gerät hat ${have} GB. Andere Programme werden dabei langsamer.`,
      tooBigHint: (need: string, have: string) =>
        `Braucht etwa ${need} GB Arbeitsspeicher, das Gerät hat ${have} GB.`,
    },
    card: {
      size: (gb: string) => `${gb} GB`,
      ram: (gb: string) => `braucht etwa ${gb} GB Arbeitsspeicher`,
      speedLabel: 'Tempo',
      speed: { fast: 'schnell', medium: 'mittel', slow: 'langsam' } as Record<string, string>,
      speedEstimated: (level: string) => `Tempo: ${level} (geschätzt)`,
      speedMeasured: (tps: string) => `Tempo: etwa ${tps} Tokens pro Sekunde (hier gemessen)`,
      details: 'Details',
      active: 'Aktiv',
      installed: 'Installiert',
      paused: (percent: string) => `Pausiert bei ${percent} %`,
      downloading: (done: string, total: string) => `${done} von ${total} GB`,
      notMeasured: 'Im Nemo-Test noch nicht gemessen.',
    },
    strength: {
      'qwen3.5-4b':
        'Erkennt Einträge am genauesten (78 % exakt im Nemo-Test), antwortet ohne Grafikkarte aber langsam.',
      'qwen3-4b': 'Ausgewogen: fast so genau und deutlich schneller.',
      'phi-4-mini': 'Schnell. Bei Einträgen etwas ungenauer.',
      'ministral-3-3b': 'Von Mistral aus Frankreich, auf europäische Sprachen ausgelegt.',
      'smollm3-3b': 'Kompakt. Deutsch gehört zu seinen sechs Sprachen.',
      'gemma-4-e4b': 'Von Google. Braucht viel Arbeitsspeicher.',
      'qwen3-8b':
        'Der große Bruder von Qwen3 4B: gründlicher im Chat, braucht aber eine Grafikkarte oder Geduld.',
      'ministral-3-8b': 'Die größere Ausgabe von Mistral, stark in europäischen Sprachen.',
      'eurollm-9b':
        'Aus einem EU-Forschungsprojekt, für alle 24 EU-Amtssprachen trainiert. Das größte Modell im Katalog.',
      'granite-4.0-micro': 'Von IBM. Klein und sachlich, Deutsch gehört zu seinen zwölf Sprachen.',
      'qwen3.5-2b': 'Leicht. Für kurze Fragen und schwächere Geräte.',
      'qwen3.5-0.8b': 'Sehr klein. Läuft fast überall, macht aber mehr Fehler.',
      'qwen3-1.7b': 'Leicht und flott. Für einfache Fragen.',
    } as Record<string, string>,
    actions: {
      download: 'Herunterladen …',
      pause: 'Pause',
      resume: 'Fortsetzen',
      discard: 'Verwerfen',
      use: 'Nutzen',
      useHere: 'In diesem Chat nutzen',
      remove: 'Löschen',
      retry: 'Erneut prüfen',
    },
    busyOther: (label: string) =>
      `Gerade lädt ${label}. Danach kannst du das nächste Modell laden.`,
    space: {
      line: (free: string, after: string) => `Frei: ${free} GB, danach ${after} GB`,
      short: (need: string, free: string) =>
        `Zu wenig Platz: Das Modell braucht ${need} GB, frei sind ${free} GB. Gib Platz frei oder wähle ein kleineres Modell.`,
    },
    used: (label: string) => `${label} ist jetzt aktiv.`,
    usedInChat: (label: string) => `${label} ist jetzt in diesem Chat aktiv.`,
    removeConfirm: {
      title: (label: string) => `${label} löschen?`,
      body: (gb: string) => `${gb} GB werden frei. Du kannst das Modell später wieder laden.`,
      confirm: 'Löschen',
      keep: 'Behalten',
    },
    discardConfirm: {
      title: 'Angefangenen Download verwerfen?',
      body: 'Der bisher geladene Teil wird gelöscht.',
      confirm: 'Verwerfen',
      keep: 'Behalten',
    },
    installedEmpty: {
      title: 'Noch kein Modell installiert',
      body: 'Unter „Finden“ steht, welches zu diesem Gerät passt.',
      action: 'Modell finden',
    },
    builtIn: 'Eingebaut in Nemo',
    ollama: {
      title: 'Ollama',
      intro: 'Modelle, die du in Ollama installiert hast, erscheinen hier.',
      search: 'Nach Ollama suchen',
      searching: 'Ollama wird gesucht …',
      down: {
        title: 'Ollama ist nicht erreichbar',
        step1: 'Ollama installieren, falls es noch fehlt.',
        step2:
          'Ollama starten, zum Beispiel über das Startmenü. Das Symbol erscheint dann neben der Uhr.',
        step3:
          'Fertig: Nemo prüft alle paar Sekunden von selbst und zeigt die Modelle, sobald Ollama antwortet.',
        get: 'Ollama herunterladen',
      },
      blocked: {
        title: 'Ollama läuft, lässt Nemo aber nicht zu',
        body: (origin: string) =>
          `Ollama hat die Anfrage abgelehnt. Setze die Umgebungsvariable OLLAMA_ORIGINS auf ${origin}, beende Ollama (Symbol neben der Uhr → Quit) und starte es neu.`,
      },
      empty: {
        title: 'Ollama läuft, hat aber noch kein Modell',
        body: (command: string) => `Lade eines im Terminal, zum Beispiel mit: ${command}`,
      },
      address: (url: string) => `Adresse: ${url}`,
    },
    compare: {
      pick: 'Vergleichen',
      chosen: (n: number, max: number) => `${n} von ${max} zum Vergleich gewählt`,
      full: (max: number) =>
        `Höchstens ${max} Modelle. Nimm eines heraus, um ein anderes zu wählen.`,
      needTwo: 'Wähle mindestens zwei Modelle.',
      open: 'Vergleichen',
      clear: 'Auswahl aufheben',
      title: 'Vergleich',
      back: 'Zurück zur Liste',
      rows: {
        size: 'Größe',
        ram: 'Speicherbedarf',
        speed: 'Tempo auf diesem Gerät',
        german: 'Deutsch',
        fit: 'Passt zum Gerät',
        strength: 'Stärken',
      },
      unknown: 'nicht bekannt',
      about: (gb: string) => `etwa ${gb} GB`,
      speedEstimated: (level: string) => `${level} (geschätzt)`,
      speedMeasured: (tps: string) => `etwa ${tps} Tokens pro Sekunde (gemessen)`,
      ollama: 'Über Ollama',
      ollamaStrength: 'Läuft in Ollama. Größe und Stärken stehen dort.',
      notEstimated: 'nicht geschätzt',
      ownStrength: 'Eigene Datei. Nemo kennt ihre Stärken nicht.',
      trial: {
        title: 'Probe-Frage',
        intro:
          'Die installierten Modelle bekommen dieselbe Frage, eines nach dem anderen. Die Frage geht nur an Nemo und an dein Ollama.',
        label: 'Frage',
        question: 'Was sollte ich bei einem Umzug nicht vergessen? Nenne fünf Punkte.',
        ask: 'Allen stellen',
        stop: 'Abbrechen',
        none: 'Keines der gewählten Modelle ist installiert. Lade erst eines herunter.',
        waiting: 'Wartet …',
        running: 'Antwortet …',
        notInstalled: 'Nicht installiert. Bekommt keine Frage.',
        failed: 'Keine Antwort bekommen.',
        cancelled: 'Abgebrochen.',
        took: (seconds: string) => `${seconds} s`,
        speed: (tps: string) => `etwa ${tps} Tokens pro Sekunde`,
        system: 'Antworte kurz, klar und auf Deutsch.',
      },
    },
    own: {
      title: 'Eigene Dateien',
      intro:
        'Ein GGUF-Modell, das du schon auf dem Rechner hast. Nur für den Chat. Nemo prüft das Dateiformat, nicht die Qualität.',
      add: 'Eigene GGUF-Datei hinzufügen …',
      copying: (done: string, total: string) => `Wird kopiert: ${done} von ${total} GB`,
      cancel: 'Abbrechen',
      added: (label: string) => `${label} ist hinzugefügt. Prüfe die Vorlage.`,
      badge: 'Eigene Datei',
      chatOnly: 'Nur für den Chat, nicht zum Eintragen.',
      german: 'Deutsch: nicht geschätzt',
      template: 'Vorlage',
      templateNone: 'Bitte wählen',
      templateNeeded: 'Wähle die Vorlage, die zum Modell passt. Vorher antwortet es nicht.',
      templateHint:
        'Die Vorlage steht meist auf der Seite des Modells, oft im Namen (zum Beispiel Llama 3 oder ChatML).',
      templates: {
        'chatml-nothink': 'ChatML ohne Nachdenken (Qwen3, SmolLM3)',
        chatml: 'ChatML (EuroLLM, Qwen2.5 und viele andere)',
        llama3: 'Llama 3',
        mistral: 'Mistral (ab 2025)',
        gemma: 'Gemma',
        phi: 'Phi',
        granite: 'Granite',
      } as Record<string, string>,
      file: (file: string) => `Datei im Modellordner: ${file}`,
      removeBody: (gb: string) =>
        `Die Kopie im Modellordner wird gelöscht, ${gb} GB werden frei. Deine Originaldatei bleibt, wo sie ist.`,
      checksum: (sha: string) => `Prüfsumme (SHA-256): ${sha}`,
      errors: {
        'not-gguf': 'Das ist keine GGUF-Datei. Nemo kann nur Modelle im GGUF-Format laden.',
        'bad-size': 'Die Datei ist zu klein für ein Modell oder größer als 20 GB.',
        size: 'Die Datei hat sich beim Kopieren verändert. Versuche es noch einmal.',
        io: 'Die Datei konnte nicht kopiert werden. Ist genug Platz frei?',
        'no-space': 'Der Speicherplatz reicht nicht für eine Kopie der Datei.',
        busy: 'Gerade läuft ein Download. Versuche es danach noch einmal.',
      } as Record<string, string>,
    },
    chatSwitch: {
      label: 'Modell für diesen Chat',
      missing: (label: string) =>
        `${label} ist auf diesem Gerät nicht installiert. Es antwortet das Standardmodell.`,
    },
    errors: {
      'no-space': 'Der Speicherplatz reicht nicht. Der bisher geladene Teil bleibt erhalten.',
      network:
        'Die Verbindung ist abgebrochen. Der bisher geladene Teil bleibt erhalten, du kannst fortsetzen.',
    } as Record<string, string>,
  },
  training: {
    title: 'Trainingsplatz',
    open: 'Trainingsplatz',
    openHint:
      'Bring der KI bei, wie deine Sätze gemeint sind: was eingetragen, geändert oder verschoben wird.',
    back: 'Zurück zu den Modellen',
    intro:
      'Schreib einen Satz, wie du ihn der KI sagen würdest, und leg fest, was daraus werden soll. Ähnliche Sätze versteht das eingebaute Modell danach so, wie du es gezeigt hast.',
    privacy:
      'Deine Beispiele werden zwischen deinen Geräten abgeglichen und gehen nur an das eingebaute Modell, nie an eine Cloud-KI.',
    noModel:
      'Für „Vorschlag holen“ mit dem Modell und für den Testlauf braucht es ein geladenes eingebautes Modell (PC-App). Beispiele anlegen kannst du trotzdem.',
    noModules: 'Gerade ist kein Modul eingeschaltet, in das die KI eintragen darf.',
    newExample: 'Neues Beispiel',
    editExample: 'Beispiel bearbeiten',
    sentence: 'Satz',
    sentencePlaceholder: 'z. B. Schieb den Zahnarzt auf Freitag',
    day: 'Gemeint am',
    dayHint: '„morgen“ im Satz ist der Tag danach.',
    suggest: 'Vorschlag holen',
    suggesting: 'Liest den Satz …',
    suggestNone: 'Dazu gibt es keinen Vorschlag. Leg die Einträge selbst fest.',
    suggestFrom: { rule: 'Vorschlag aus den Regeln', local: 'Vorschlag des Modells' } as Record<
      string,
      string
    >,
    ops: 'Was daraus werden soll',
    noOps: 'Kein Eintrag: Der Satz ist eine Frage oder Suche, die KI soll nichts ändern.',
    addOp: 'Eintrag hinzufügen',
    removeOp: 'Eintrag entfernen',
    module: 'Modul',
    action: 'Aktion',
    target: 'Welcher Eintrag (deine Worte)',
    moneyHint: 'in Euro',
    tagsHint: 'mit Komma getrennt',
    recurrenceKept: 'Wiederholung aus dem Vorschlag bleibt',
    save: 'Speichern',
    cancel: 'Abbrechen',
    saved: 'Beispiel gespeichert.',
    invalid: 'Bitte einen Satz eingeben und bei jedem Eintrag Modul und Aktion wählen.',
    list: (n: number) => (n === 1 ? '1 Beispiel' : `${n} Beispiele`),
    empty: 'Noch keine Beispiele. Fang mit einem Satz an, den die KI bisher falsch versteht.',
    active: 'Aktiv',
    edit: 'Bearbeiten',
    remove: 'Löschen',
    removed: 'Beispiel gelöscht.',
    undo: 'Rückgängig',
    summaryNone: 'kein Eintrag',
    run: 'Testlauf starten',
    runStop: 'Testlauf anhalten',
    runHint:
      'Fragt jedes aktive Beispiel beim eingebauten Modell ab, mit den anderen Beispielen, ohne seine eigene Antwort. Es wird nichts eingetragen.',
    running: (done: number, total: number) => `Testlauf: ${done} von ${total}`,
    runResult: (ok: number, total: number) => `${ok} von ${total} richtig verstanden`,
    outcome: {
      exact: 'richtig',
      partial: 'fast: ein Wert weicht ab',
      wrong: 'anders verstanden',
      none: 'kein Vorschlag',
      'negative-ok': 'richtig: nichts geändert',
      'false-positive': 'wollte etwas ändern',
    } as Record<string, string>,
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
  /**
   * What went wrong with a provider call and where to fix it: title + body per error code. Shared by
   * the chat's error card and the connection test in the settings (`core/ai/failureText.ts`).
   */
  failure: {
    someModel: 'dieses Modell',
    auth: {
      title: 'Der Schlüssel wurde abgelehnt.',
      body: 'Der Anbieter kennt diesen API-Schlüssel nicht – vielleicht ist er falsch kopiert, gelöscht oder abgelaufen. Trage unter Einstellungen → KI einen gültigen Schlüssel ein.',
    },
    permission: {
      title: 'Dieser Schlüssel darf das Modell nicht nutzen.',
      body: (model: string) =>
        `Der Schlüssel ist gültig, aber für ${model} nicht freigeschaltet. Wähle ein anderes Modell oder schalte es in der Konsole des Anbieters frei.`,
    },
    billing: {
      title: 'Beim Anbieter fehlt Guthaben.',
      body: 'Lade in der Konsole des Anbieters Guthaben auf oder prüfe die Zahlungsart. Danach geht es hier ohne weitere Einrichtung weiter.',
    },
    modelNotFound: {
      title: (model?: string) =>
        model
          ? `Das Modell „${model}“ gibt es bei diesem Anbieter nicht.`
          : 'Dieses Modell gibt es bei diesem Anbieter nicht.',
      body: 'Prüfe die Schreibweise oder wähle ein Modell aus der Liste: in den Einstellungen dieses Chats oder beim Anbieter unter Einstellungen → KI.',
      bodyFor: (provider: string) =>
        `Wähle in den Chat-Einstellungen ein Modell von ${provider} – oder lass das Feld leer, dann antwortet das Standardmodell von ${provider}.`,
    },
    ollamaDown: {
      title: (host: string) => `Ollama ist auf ${host} nicht erreichbar.`,
      body: 'Starte Ollama (Ollama-App öffnen oder „ollama serve“ ausführen) und versuche es dann erneut. Oder wähle für diesen Chat einen anderen Anbieter.',
    },
    rateLimit: {
      title: 'Der Anbieter bremst gerade.',
      body: (seconds?: number) =>
        `Zu viele Anfragen in kurzer Zeit, oder dein Monatslimit beim Anbieter ist erreicht. ${seconds ? (seconds === 1 ? 'Versuche es in 1 Sekunde noch einmal.' : `Versuche es in ${seconds} Sekunden noch einmal.`) : 'Versuche es gleich noch einmal.'}`,
    },
    overloaded: {
      title: 'Der Anbieter ist gerade überlastet.',
      body: 'Das liegt nicht an deiner Einrichtung. Versuche es in ein paar Minuten noch einmal.',
    },
    server: {
      title: 'Beim Anbieter ist ein Fehler aufgetreten.',
      body: 'Das liegt nicht an deiner Einrichtung. Versuche es gleich noch einmal.',
    },
    network: {
      title: 'Keine Verbindung zum Anbieter.',
      body: 'Prüfe deine Internetverbindung. Ist unter Einstellungen → Verbindungen „Netzwerk sperren“ eingeschaltet, geht keine Anfrage hinaus.',
    },
    blocked: {
      title: 'Nemo darf diese Adresse nicht erreichen.',
      body: 'Du hast die Frage, ob Nemo diese Adresse in deinem lokalen Netzwerk oder auf diesem Gerät erreichen darf, abgelehnt. Beim nächsten Start fragt Nemo noch einmal. Oder wähle für diesen Chat einen anderen Anbieter.',
    },
    timeout: {
      title: 'Der Anbieter hat zu lange nicht geantwortet.',
      body: 'Versuche es noch einmal. Bei hohem Aufwand kann eine Antwort lange dauern.',
    },
    badRequest: {
      title: 'Der Anbieter hat die Anfrage abgelehnt.',
      body: 'Meist passt eine Option nicht zum Modell: Aufwand, Nachdenken oder Länge. Die Meldung des Anbieters steht unter „Technische Details“.',
    },
    tooLarge: {
      title: 'Die Unterhaltung ist zu lang für dieses Modell.',
      body: 'Starte einen neuen Chat oder hänge weniger Daten an.',
    },
    truncated: {
      title: 'Die Antwort passte nicht in die Längengrenze.',
      body: 'Das Modell hat den Platz mit Nachdenken aufgebraucht. Erhöhe die Antwortlänge in den Chat-Einstellungen oder senke den Aufwand.',
    },
    refusal: {
      title: 'Das Modell hat diese Anfrage abgelehnt.',
      body: 'Formuliere die Frage anders oder wähle ein anderes Modell.',
    },
    invalidResponse: {
      title: 'Die Antwort war leer oder unlesbar.',
      body: 'Versuche es noch einmal. Bleibt es dabei, teste die Verbindung.',
    },
    notConfigured: {
      title: 'Es ist noch kein KI-Anbieter eingerichtet.',
      body: 'Trage unter Einstellungen → KI einen Anbieter und einen Schlüssel ein.',
    },
    fallback: {
      title: 'Das hat nicht geklappt.',
      body: 'Teste die Verbindung, um die Ursache zu finden.',
    },
  },
  errors: {
    'unknown-action': 'Diese Aktion gibt es in dem Modul nicht.',
    auth: 'Der API-Schlüssel wurde abgelehnt. Bitte prüfe ihn in den Einstellungen.',
    'rate-limit': 'Zu viele Anfragen – bitte in einer Minute noch einmal versuchen.',
    network: 'Keine Verbindung zum KI-Dienst. Bist du online?',
    'bad-request': 'Der KI-Dienst hat die Anfrage abgelehnt.',
    permission: 'Dieser API-Schlüssel darf das Modell nicht nutzen (Einstellungen → KI-Assistent).',
    billing: 'Beim KI-Anbieter fehlt Guthaben. Lade es in der Konsole des Anbieters auf.',
    'model-not-found':
      'Dieses Modell gibt es beim KI-Anbieter nicht. Prüfe den Namen unter Einstellungen → KI-Assistent.',
    overloaded:
      'Der KI-Dienst ist gerade überlastet. Bitte in ein paar Minuten noch einmal versuchen.',
    timeout: 'Der KI-Dienst hat zu lange nicht geantwortet. Bitte noch einmal versuchen.',
    'too-large': 'Die Anfrage ist zu groß für dieses Modell.',
    truncated: 'Die Antwort passte nicht in die Längengrenze.',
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
