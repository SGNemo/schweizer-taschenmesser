import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `chat` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `engineLocal`, `engineRouter`, `agent`, `keys`, `settings`) stay in `t.chat` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/chat.ts`.
 */
export const deChat = {
  title: 'KI-Chat',
  newChat: 'Neuer Chat',
  chats: 'Chats',
  search: 'Chats durchsuchen',
  empty: 'Noch kein Chat. Stell eine Frage – nichts wird gespeichert, bevor du sendest.',
  back: 'Zur Chat-Liste',
  placeholder: 'Nachricht schreiben …',
  send: 'Senden',
  stop: 'Stoppen',
  waiting: 'Antwort wird geschrieben …',
  more: 'Weitere Aktionen',
  you: 'Du',
  assistant: 'Assistent',
  stageLocal: 'Lokales Modell · 0 €',
  stageCloud: 'Cloud',
  stageCloudBy: (provider: string) => `Cloud · ${provider}`,
  provider: {
    paused: (name?: string) =>
      `${name ?? 'Der Anbieter dieses Chats'} ist gerade nicht erreichbar. Der Chat wechselt nicht von selbst zu einem anderen.`,
    limit: (name?: string) =>
      `Dein Limit für ${name ?? 'den Anbieter dieses Chats'} ist erreicht. Der Chat wechselt nicht von selbst zu einem anderen.`,
    missing: (name?: string) =>
      name
        ? `${name} ist auf diesem Gerät nicht oder anders eingerichtet. Wähle selbst, an welchen Anbieter dieser Chat gehen soll.`
        : 'Bei diesem älteren Chat ist nicht gespeichert, welcher Anbieter ihn hat. Wähle einmal, wohin er gehen soll.',
    pick: 'Anbieter wählen',
    pickTitle: 'Anbieter für diesen Chat wählen',
    pickConfirm: 'Wählen und senden',
    pickNone: 'Es ist noch kein Anbieter eingerichtet.',
    openSettings: 'KI-Anbieter einrichten',
    choose: 'Anderen Anbieter wählen',
    chooseTitle: 'Anbieter für diesen Chat wechseln',
    chooseBody:
      'Der ganze Verlauf dieses Chats geht dann an den gewählten Anbieter, auch Daten, die du angehängt hast. Danach bleibt der Chat dort.',
    chooseField: 'Anbieter',
    mayTrain: (name: string) => `${name} (kann Eingaben zum Training nutzen)`,
    chooseNone: 'Es ist kein anderer Anbieter eingerichtet.',
    chooseConfirm: 'Wechseln und senden',
  },
  profile: {
    option: (name: string) => `Rolle: ${name}`,
    badge: (name: string, model: string) => `Rolle ${name} · ${model}`,
    locked:
      'Ein Chat mit Rolle läuft nur auf dem eingebauten Modell. Für ein anderes Modell beginnst du einen neuen Chat ohne Rolle.',
    newWithout: 'Neuer Chat ohne Rolle',
    instructionsFromProfile: 'Die Anweisung kommt aus der Rolle.',
    noRuntime:
      'Rollen laufen in der PC-App. Hier kannst du den Chat lesen oder einen neuen ohne Rolle beginnen.',
    missing:
      'Die Rolle dieses Chats ist nicht auf diesem Gerät. Du kannst den Chat lesen oder einen neuen ohne Rolle beginnen.',
    modelMissing: (model: string) =>
      `Das Basismodell der Rolle (${model}) ist auf diesem PC nicht heruntergeladen.`,
    openModels: 'Modelle öffnen',
    modelsLocked: 'Dieser Chat nutzt eine Rolle. Für ein anderes Modell beginne einen neuen Chat.',
  },
  playground: {
    title: 'Playground',
    /** The two visible buttons above the chat list (no longer hidden in „⋯“). */
    headerModels: 'Modelle',
    headerPlayground: 'Playground',
    newTitle: 'Neue Rolle',
    lead: 'Hier legst du Rollen für das eingebaute Modell an und probierst sie aus. Eine Rolle ändert Ton und Form der Antworten, nicht das Wissen des Modells.',
    back: 'Zum Chat',
    backToList: 'Alle Rollen',
    newProfile: 'Neue Rolle',
    list: 'Rollen auf diesem PC',
    empty: 'Noch keine Rolle. Mit einer Rolle antwortet das eingebaute Modell in deinem Ton.',
    rowMeta: (model: string, examples: number, preset: string) =>
      `${model} · ${examples === 1 ? '1 Beispiel' : `${examples} Beispiele`} · ${preset}`,
    noRuntime:
      'Der Playground läuft mit dem eingebauten Modell der PC-App. Dort legst du Rollen an und probierst sie aus.',
    notFound: 'Diese Rolle gibt es auf diesem PC nicht.',
    tabs: 'Ansicht',
    tabSetup: 'Einstellen',
    tabTry: 'Ausprobieren',
    name: 'Name',
    nameHint: 'Zum Beispiel „Kurz und knapp“.',
    nameMissing: 'Gib der Rolle einen Namen.',
    baseModel: 'Basismodell',
    notDownloaded: (label: string) => `${label} (nicht heruntergeladen)`,
    instructions: 'Anweisung',
    instructionsHint: 'Zum Beispiel: „Antworte kurz, duze mich, nenne zuerst das Ergebnis.“',
    examples: 'Beispiele',
    examplesHint:
      'So soll eine Antwort aussehen: eine Frage und die Antwort, wie du sie dir wünschst.',
    example: (n: number) => `Beispiel ${n}`,
    question: 'Frage',
    answer: 'Antwort',
    removeExample: (n: number) => `Beispiel ${n} entfernen`,
    exampleIncomplete: 'Fülle Frage und Antwort aus oder entferne das Beispiel.',
    remove: 'Entfernen',
    addExample: 'Beispiel hinzufügen',
    examplesFull: 'Mehr als 50 Beispiele gehen nicht.',
    notSent: 'Wird nicht mitgeschickt: Das Budget ist voll.',
    budget: 'Budget',
    budgetUsed: (used: string, max: string) => `${used} von ${max} Zeichen genutzt`,
    budgetOver: (n: number) =>
      `${n === 1 ? '1 Beispiel wird' : `${n} Beispiele werden`} nicht mitgeschickt. Kürze die Anweisung oder ein früheres Beispiel.`,
    style: 'Antwortstil',
    presets: {
      exact: 'Genau',
      balanced: 'Ausgewogen',
      free: 'Frei',
    } as Record<string, string>,
    presetHints: {
      exact: 'Gleiche Frage, gleiche Antwort. Gut für feste Formate.',
      balanced: 'Etwas Abwechslung, bleibt nah an deiner Frage.',
      free: 'Mehr Abwechslung und Ideen, weicht öfter ab.',
    } as Record<string, string>,
    params: {
      temperature: 'Temperatur',
      topP: 'Top-p',
      repeatPenalty: 'Wiederholungsstrafe',
      seed: 'Startwert (Seed)',
    } as Record<string, string>,
    paramRanges: {
      temperature: 'Erlaubt: 0 oder 0,01 bis 2.',
      topP: 'Erlaubt: über 0 bis 1.',
      repeatPenalty: 'Erlaubt: 1 bis 2.',
      seed: 'Erlaubt: eine ganze Zahl ab 0.',
    } as Record<string, string>,
    paramEmpty: 'Leer = Wert des Antwortstils.',
    paramsIgnored: 'Bei „Genau“ gelten diese Zahlen nicht.',
    paramsSummary: 'Eigene Zahlen und Daten für neue Chats',
    data: 'Daten für neue Chats',
    dataHint: 'Nur vorgewählt. Vor dem Senden siehst du, was mitgeht.',
    save: 'Speichern',
    saved: 'Rolle gespeichert',
    unsaved: 'Änderungen noch nicht gespeichert',
    useInChat: 'Im Chat verwenden',
    more: 'Weitere Aktionen',
    delete: 'Rolle löschen',
    deleted: 'Rolle gelöscht',
    undo: 'Rückgängig',
    tryQuestion: 'Frage',
    tryHint: 'Nutzt den aktuellen Stand, auch ohne Speichern.',
    compare: 'Mit Basismodell vergleichen',
    try: 'Ausprobieren',
    cancel: 'Abbrechen',
    sideProfile: 'Rolle',
    sideBase: 'Basismodell',
    waiting: 'Wartet …',
    writing: 'Antwort wird geschrieben …',
    figures: (seconds: string, tokens: number) => `${seconds} s · ${tokens} Tokens`,
    noModel: 'Noch kein Modell auf diesem PC.',
    loadModel: 'Modell laden',
    loading: 'Modell wird geladen …',
    paramError: (field: string) => `${field} liegt außerhalb des erlaubten Bereichs.`,
    manage: 'Rollen verwalten',
    open: 'Rolle öffnen',
  },
  takeExample: {
    action: 'Als Beispiel übernehmen',
    title: 'Als Beispiel übernehmen',
    profile: 'Rolle',
    into: (name: string) => `In die Rolle „${name}“`,
    withData: 'Die Antwort nutzte angehängte Daten. Das Beispiel behält diesen Text.',
    confirm: 'Übernehmen',
    done: (name: string) => `Beispiel in „${name}“ übernommen`,
    full: 'Diese Rolle hat 50 Beispiele, mehr gehen nicht. Entferne eines in der Rolle.',
    missing: 'Diese Rolle gibt es nicht mehr.',
    tooLong: 'Frage und Antwort haben je höchstens 4.000 Zeichen. Kürze den Text.',
  },
  engine: 'Antwortet mit',
  engineHintLocal: 'Läuft nur auf diesem Gerät, offline, ohne Kosten.',
  engineHintRouter:
    'Der Text dieses Chats geht an deinen eingestellten Anbieter. Ein Chat bleibt bei dem Anbieter, der ihn zuerst bekommen hat.',
  systemPrompt: 'Eigene Anweisung für diesen Chat',
  systemPromptHint: 'Zum Beispiel: „Antworte kurz und in einfachen Sätzen.“',
  rename: 'Umbenennen',
  pin: 'Anheften',
  unpin: 'Lösen',
  archive: 'Archivieren',
  unarchive: 'Wiederherstellen',
  showArchived: 'Archivierte anzeigen',
  delete: 'Chat löschen',
  deleteTitle: 'Chat endgültig löschen?',
  deleteBody: 'Alle Nachrichten dieses Chats werden gelöscht.',
  deleteConfirm: 'Löschen',
  cancel: 'Abbrechen',
  export: 'Als Markdown exportieren',
  copy: 'Kopieren',
  copied: 'Kopiert.',
  saveAsNote: 'Als Notiz speichern',
  noteOff: 'Das Notizen-Modul ist aus. Schalte es in der Bibliothek ein.',
  noteFailed: 'Das ließ sich nicht als Notiz speichern.',
  regenerate: 'Neu erzeugen',
  regenerateWith: 'Mit anderem Modell neu erzeugen',
  regenerateTitle: 'Mit anderem Modell neu erzeugen',
  regenerateBody: (provider: string) =>
    `Die letzte Antwort wird ersetzt. Gefragt wird wieder ${provider}, nur mit einem anderen Modell; der Chat bleibt beim Anbieter.`,
  regenerateModel: 'Modell',
  regenerateConfirm: 'Neu erzeugen',
  thinkingShown: 'Nachdenken',
  exportThinking: {
    title: 'Nachdenken mitexportieren?',
    body: 'Einige Antworten enthalten eine Zusammenfassung des Nachdenkens. Sie ist im Export nur, wenn du das willst.',
    without: 'Ohne Nachdenken',
    with: 'Mit Nachdenken',
  },
  edit: 'Bearbeiten',
  editSave: 'Speichern und neu fragen',
  retry: 'Erneut versuchen',
  pinned: 'Angeheftet',
  listUsage: (tokens: string, usd?: string) => `${tokens} Token${usd ? ` · ca. ${usd} $` : ''}`,
  usageMonths: {
    title: 'Cloud-Nutzung pro Monat',
    hint: 'Antworten deiner KI-Anbieter aus Chat und Assistent, geschätzt nach Listenpreis. Den genauen Betrag zeigt die Konsole deines Anbieters.',
    none: 'Noch keine Cloud-Antworten.',
    month: 'Monat',
    answers: 'Antworten',
    tokens: 'Token (gesendet → empfangen)',
    cost: 'Kosten',
    inOut: (sent: string, received: string) => `${sent} → ${received}`,
    usd: (amount: string) => `ca. ${amount} $`,
  },
  context: {
    title: 'Daten aus Modulen',
    hint: 'Standardmäßig sieht die KI keine Daten aus der App. Hake Module an, in denen sie nachschlagen darf.',
    attached: 'Mit Daten aus der App',
    /** On a question whose attached data did not go to the chat's engine (it was previewed for another one). */
    notSent: 'Daten nicht mitgeschickt',
    /** Under the question editor when the question has attached data: an edit sends without it. */
    editNoData: 'Die angehängten Daten gehen nicht mit. Für neue Daten frag unten neu.',
    /** Chat settings: the engine is the cloud and earlier questions of this chat carried data. */
    earlierData:
      'Frühere Antworten können Daten aus der App zitieren; diese Antworten gehen mit an deinen Anbieter.',
    /** Chat settings, cloud engine: what a ticked module means. */
    cloudModules: 'Nachgeschlagenes siehst du jedes Mal, bevor es an deinen Anbieter geht.',
    proposalTitle: (name: string) => `Vorschlag für: ${name}`,
    proposalBody: 'Noch nichts geändert. Die Vorschau zeigt, was wohin kommt.',
    proposalOpen: 'Vorschau ansehen',
    proposalDone: (name: string) => `Übernommen: ${name}`,
    proposalGo: (name: string) => `${name} öffnen`,
    writeOff: 'Schreiben durch die KI ist in den Einstellungen ausgeschaltet.',
    /** Prefilled (never sent by itself) when a module opens a chat with its data attached. */
    attachPrefill: 'Hilf mir, meine nächsten Tage einzuteilen.',
  },
  /** App access in the chat: the modules button, lookup cards, the preview before sending, action cards. */
  access: {
    /** The modules button's visible label and accessible name („KI sieht: …“) and the state inside it. */
    noData: 'keine Daten',
    count: (n: number) => (n === 1 ? '1 Modul' : `${n} Module`),
    buttonLabel: (state: string) => `KI sieht: ${state}`,
    title: 'Was die KI in diesem Chat sieht',
    local: 'Alles bleibt auf diesem Gerät.',
    router: (provider: string) =>
      `Die KI schlägt nur in angehakten Modulen nach. Du siehst jedes Ergebnis, bevor es an ${provider} geht.`,
    /** Stands for the provider's name when it is not known yet. */
    providerFallback: 'deinen Anbieter',
    all: 'Alle',
    none: 'Keine',
    leftOut: 'Nicht in „Alle“ enthalten. Einzeln anhaken, wenn die KI es sehen soll.',
    empty: 'Kein aktives Modul bietet Daten für den Chat an.',
    done: 'Fertig',
    visible: (names: string) => `Sichtbar: ${names}`,
    visibleNone: 'Sichtbar: keine Daten',
    /** The lookup card's summary (module names, at most three, then „+ 2“). */
    lookedUp: (names: string) => `Nachgeschlagen: ${names}`,
    moreNames: (n: number) => `+ ${n}`,
    help: 'Hilfe zur App',
    /** Heading of a failed lookup that read no module. */
    notLookedUp: 'Nicht nachgeschlagen',
    link: 'Link',
    moreRows: (n: number) => `+ ${n} weitere. Grenze die Frage ein, um sie zu sehen.`,
    /** A lookup that failed, by the code of its model-facing line (never that line itself). */
    lookupFailed: (code: string) =>
      code === 'not-visible'
        ? 'Dieses Modul ist in diesem Chat nicht sichtbar.'
        : code === 'budget'
          ? 'Die Grenze für diese Frage war erreicht.'
          : 'Das Nachschlagen hat gerade nicht geklappt.',
    open: (path: string) => `Öffnen: ${path}`,
    declined: 'Nicht gesendet. Die Antwort kam ohne diese Daten zustande.',
    sentTo: (provider: string) => `An ${provider} gesendet.`,
    stayed: 'Auf diesem Gerät geblieben.',
    capped: 'Mehr nachzuschlagen war bei dieser Frage nicht möglich. Grenze die Frage ein.',
    hidden: 'Modul ist jetzt ausgeblendet. Wird nicht mehr gesendet.',
    /** The preview before a round goes to the provider (an inline card under the question). */
    previewTitle: 'Nachgeschlagen, noch nicht gesendet',
    /** The preview's scrolling list of results (its own name, not the card's title). */
    previewRegion: 'Gefundene Daten',
    previewBody: (provider: string) =>
      `Das hat Nemo auf diesem Gerät gefunden. Erst mit „Senden“ geht es an ${provider}.`,
    previewLast: 'Letzte Nachfrage zu dieser Frage.',
    previewAnnounce: 'Nemo hat nachgeschlagen. Noch nichts gesendet.',
    send: 'Senden',
    dontSend: 'Nicht senden',
    withoutData: 'Ohne die Daten antwortet die KI nur allgemein.',
    newDiscards: 'Eine neue Nachricht verwirft diese Nachfrage.',
    engineChanged: 'Der Chat läuft jetzt über eine andere KI. Frag bitte noch einmal.',
    /** The action card under an answer with a proposal. */
    actionTitle: (n: number) => (n === 1 ? 'Vorschlag: 1 Änderung' : `Vorschlag: ${n} Änderungen`),
    actionNothing: 'Noch nichts geändert.',
    apply: 'Übernehmen',
    applyDelete: 'Übernehmen und löschen',
    discard: 'Verwerfen',
    appliedToast: (n: number) => (n === 1 ? '1 Änderung übernommen' : `${n} Änderungen übernommen`),
    undo: 'Rückgängig',
    applied: (n: number) => (n === 1 ? 'Übernommen: 1 Änderung' : `Übernommen: ${n} Änderungen`),
    discarded: 'Verworfen. Nichts geändert.',
    stale: 'Der Vorschlag passt nicht mehr zu deinen Daten. Bitte die KI noch einmal darum.',
    /** Right before writing the data had changed: the card shows the fresh preview, a second confirm writes. */
    proposalChanged: 'Deine Daten haben sich geändert. Prüfe den Vorschlag noch einmal.',
    invalid: 'Der Vorschlag der KI war nicht lesbar. Formuliere die Bitte noch einmal.',
  },
  setup: {
    /** The page without an AI (QA 8 D3 §4): the empty state's one sentence and its one button. */
    sentence: 'Der Chat braucht eine KI. Du richtest sie einmal ein.',
    action: 'KI einrichten',
    /** Setup badges in the chat's head: model (cost tier) and effort. */
    tier: {
      low: 'günstig',
      medium: 'mittel',
      high: 'teuer',
      top: 'sehr teuer',
      unknown: 'Preis unbekannt',
    },
    model: (model: string, tier: string) => `${model} · ${tier}`,
    modelChange: (model: string, tier: string) => `Modell ${model}, ${tier}. Ändern`,
    effort: (level: string) => `Aufwand: ${level}`,
    effortDefault: (level: string) => `Aufwand: Standard (${level})`,
    effortChange: (text: string) => `${text}. Ändern`,
    modelTitle: 'Modell für diesen Chat',
    modelHint: 'Gilt ab der nächsten Antwort. Der Chat bleibt bei seinem Anbieter.',
    price: (inUsd: string, outUsd: string) =>
      `ca. ${inUsd} $ Eingabe · ${outUsd} $ Ausgabe pro Mio. Token`,
    otherModel: 'Anderes Modell eingeben …',
    effortTitle: 'Aufwand für diesen Chat',
    effortHint: 'Mehr Aufwand heißt gründlichere, aber langsamere und teurere Antworten.',
    effortStandard: (level: string) => `Standard (${level})`,
  },
  /** Token figures of one answer (provider's real sums; the split of the input is an estimate). */
  figures: {
    label: 'Token und Kosten',
    summary: (inT: string, outT: string) => `${inT} → ${outT} Token`,
    cost: (usd: string) => `ca. ${usd} $`,
    input: 'Eingabe',
    cacheRead: 'davon aus dem Cache gelesen',
    cacheWrite: 'davon in den Cache geschrieben',
    output: 'Ausgabe',
    costLabel: 'Kosten',
    costUnknown: 'unbekannt (kein Preis hinterlegt)',
    fromProvider: 'Zahlen vom Anbieter.',
    splitTitle: 'Woraus die Eingabe besteht (geschätzt)',
    history: 'Verlauf',
    attachments: 'Angehängte Daten',
    system: 'Anweisung',
    question: 'Deine Frage',
    /** One row of the estimated split: rounded tokens and their share of the input. */
    splitValue: (tokens: string, percent: string) => `ca. ${tokens} · ${percent}`,
    splitNote: 'Aufteilung nach Zeichenanteil geschätzt; die Summe stammt vom Anbieter.',
    missing: 'Der Anbieter hat für diese Antwort keine Token-Zahlen geliefert.',
  },
  /** The chat's accumulated figures in the composer footer. */
  balance: {
    title: 'Bilanz dieses Chats',
    none: 'Noch keine Zahlen vom Anbieter.',
    unmetered: (n: number) =>
      n === 1 ? '1 Antwort ohne Zahlen des Anbieters' : `${n} Antworten ohne Zahlen des Anbieters`,
    note: 'Enthält auch neu erzeugte Antworten. Kosten nach Listenpreis geschätzt; den genauen Betrag zeigt die Konsole deines Anbieters.',
  },
  /** Saving tips (module setting `savingTips`): calm, optional, one at a time. */
  tips: {
    hide: 'Ausblenden',
    off: 'Spartipps abschalten',
    offToast:
      'Spartipps sind aus. In den Einstellungen des Chat-Moduls schaltest du sie wieder ein.',
    longTitle: 'Dieser Chat ist lang geworden.',
    longBody: (percent: string) =>
      `Rund ${percent} der Eingabe sind inzwischen Verlauf (geschätzt), und er wird mit jeder Frage neu mitgeschickt. Ein neuer Chat mit Zusammenfassung spart das.`,
    longAction: 'Neuer Chat mit Zusammenfassung',
    summaryTitle: 'Neuen Chat mit Zusammenfassung starten?',
    summaryBody:
      'Dein Anbieter fasst diese Unterhaltung einmal zusammen; das kostet eine Anfrage mit dem ganzen Verlauf. Der neue Chat beginnt mit der Zusammenfassung, dieser hier bleibt erhalten.',
    summaryBodyLocal:
      'Das lokale Modell fasst diese Unterhaltung einmal zusammen. Der neue Chat beginnt mit der Zusammenfassung, dieser hier bleibt erhalten.',
    summaryConfirm: 'Zusammenfassen und wechseln',
    summaryWorking: 'Zusammenfassung wird geschrieben …',
    summaryPrefix: 'Zusammenfassung des bisherigen Chats:',
    summaryThreadTitle: (title: string) => `${title} (Fortsetzung)`,
    priceyBody: (setup: string) =>
      `Kurze Frage, großes Setup: ${setup} ist für einfache Fragen meist mehr als nötig.`,
    priceySetup: (model: string, level?: string) =>
      level ? `${model} mit Aufwand ${level}` : model,
    priceyAction: 'Günstiger antworten',
    bigBody: (tokens: string) =>
      `Das sind ca. ${tokens} Token. Angehängte Daten bleiben im Verlauf; mitgeschickt werden sie nur mit der Frage, zu der du sie angehängt hast, nicht mit späteren.`,
  },
  aiOff: 'KI ist abgeschaltet. Unter Einstellungen → KI kannst du sie wieder einschalten.',
  /** The error card under a failed answer (title + body come from `failureText`, core). */
  errorCard: {
    openAiSettings: 'KI-Einstellungen öffnen',
    openChatSettings: 'Chat-Einstellungen öffnen',
    console: 'Konsole des Anbieters öffnen',
    test: 'Verbindung testen',
    testing: 'Verbindung wird getestet …',
    testOk: (ms: number, model: string) => `Verbindung steht (${ms} ms, Modell ${model})`,
    details: 'Technische Details',
    provider: 'Anbieter',
    model: 'Modell',
    status: 'HTTP-Status',
    requestId: 'Anfrage-ID',
    message: 'Meldung des Anbieters',
  },
  truncatedHint: 'Antwort an der Längengrenze abgeschnitten.',
  increaseLength: 'Länge erhöhen',
  errors: {
    'ai-off': 'KI ist abgeschaltet. Unter Einstellungen → KI kannst du sie wieder einschalten.',
    'no-engine':
      'Es ist kein Anbieter eingerichtet. Richte einen unter Einstellungen → KI ein oder wähle das lokale Modell.',
    'local-unavailable':
      'Das lokale Modell ist nicht bereit. Lade es unter Einstellungen → KI → Lokales Modell.',
    'profile-no-runtime': 'Rollen laufen in der PC-App.',
    'profile-missing': 'Die Rolle dieses Chats ist nicht auf diesem Gerät.',
    'profile-model-missing': 'Das Basismodell der Rolle ist auf diesem PC nicht heruntergeladen.',
    'profile-params': 'Ein Wert der Rolle liegt außerhalb des erlaubten Bereichs.',
    auth: 'Der Anbieter hat den Schlüssel abgelehnt.',
    'rate-limit': 'Der Anbieter bremst gerade. Versuche es gleich noch einmal.',
    network: 'Keine Verbindung zum Anbieter.',
    'limit-reached': 'Deine Limits für heute oder diesen Monat sind erreicht.',
    aborted: 'Abgebrochen.',
    fallback: 'Das hat nicht geklappt.',
  } as Record<string, string>,
  widget: {
    empty: 'Noch kein Chat.',
    link: 'Chat öffnen',
    line: (n: number) => (n === 1 ? '1 Chat' : `${n} Chats`),
    context: (n: number, when: string) => `${n === 1 ? '1 Chat' : `${n} Chats`} · zuletzt ${when}`,
  },
  seed: {
    title: 'Beispiel: Tipps für den Wochenplan',
    question: 'Wie plane ich eine Woche mit drei Terminen und einem Einkauf?',
    answer:
      'Ein einfacher Ablauf:\n\n1. Trage zuerst die festen **Termine** ein.\n2. Lege den **Einkauf** auf einen Tag ohne Termine.\n3. Plane einen freien Abend ein.\n\nSo bleibt Platz für Unvorhergesehenes.',
  },
} as const;

/** Shape of these texts in every language. */
export type ChatStrings = Shape<typeof deChat>;

/** `chat` page texts in the current language (catalog part `chat`, then German). */
export const tChat: typeof deChat = localizeArea(deChat, 'chat');
