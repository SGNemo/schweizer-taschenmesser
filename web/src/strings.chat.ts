import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `chat` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `engineLocal`, `engineRouter`, `agent`, `keys`, `settings`) stay in `t.chat` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/chat.ts`.
 */
export const deChat = {
  title: 'Chat',
  newChat: 'Neuer Chat',
  chats: 'Chats',
  search: 'Chats durchsuchen',
  empty: 'Noch kein Chat. Stell eine Frage – nichts wird gespeichert, bevor du sendest.',
  noThread: 'Wähle links einen Chat oder starte einen neuen.',
  back: 'Zur Chat-Liste',
  placeholder: 'Nachricht schreiben …',
  send: 'Senden',
  stop: 'Stoppen',
  waiting: 'Antwort wird geschrieben …',
  more: 'Weitere Aktionen',
  you: 'Du',
  assistant: 'Assistent',
  stageLocal: 'Lokal · 0 €',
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
    option: (name: string) => `Profil: ${name}`,
    badge: (name: string, model: string) => `Profil ${name} · ${model}`,
    locked:
      'Ein Chat mit Profil läuft nur auf dem eingebauten Modell. Für ein anderes Modell beginnst du einen neuen Chat ohne Profil.',
    newWithout: 'Neuer Chat ohne Profil',
    instructionsFromProfile: 'Die Anweisung kommt aus dem Profil.',
    noRuntime:
      'Profile laufen in der PC-App. Hier kannst du den Chat lesen oder einen neuen ohne Profil beginnen.',
    missing:
      'Das Profil dieses Chats ist nicht auf diesem Gerät. Du kannst den Chat lesen oder einen neuen ohne Profil beginnen.',
    modelMissing: (model: string) =>
      `Das Basismodell des Profils (${model}) ist auf diesem PC nicht heruntergeladen.`,
    openModels: 'Modelle öffnen',
    modelsLocked: 'Dieser Chat nutzt ein Profil. Für ein anderes Modell beginne einen neuen Chat.',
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
    hint: 'Standardmäßig sieht der Chat keine Daten aus der App. Wähle Module, aus denen er Fragen beantworten darf; du siehst vorher genau, was mitgeschickt wird.',
    none: 'Keine',
    attach: 'Daten anhängen',
    attachHint: 'Schickt nach deiner Bestätigung Daten der gewählten Module mit.',
    previewTitle: 'Das wird mitgeschickt',
    previewIntro: (cloud: boolean) =>
      cloud
        ? 'Dieser Text geht zusammen mit deiner Frage an deinen Anbieter.'
        : 'Dieser Text bleibt auf diesem Gerät.',
    previewSend: 'Mit Daten senden',
    previewWithout: 'Ohne Daten senden',
    nothing: 'Zu dieser Frage wurden in den gewählten Modulen keine Daten gefunden.',
    attached: 'Mit Daten aus der App',
    /** On a question whose attached data did not go to the chat's engine (it was previewed for another one). */
    notSent: 'Daten nicht mitgeschickt',
    /** Under the question editor when the question has attached data: an edit sends without it. */
    editNoData: 'Die angehängten Daten gehen nicht mit. Für neue Daten frag unten neu.',
    /** Before sending: the estimate of this message (`n` and `cost` already formatted). */
    estimateCloud: (n: string, cost: string) =>
      `Etwa ${n} Token · ${cost} fürs Senden (ohne Antwort)`,
    estimate: (n: string) => `Etwa ${n} Token`,
    estimateLocal: (n: string) => `Etwa ${n} Token · bleibt auf diesem Gerät, kostet nichts`,
    dropped: (what: string) => `Weggelassen, damit es passt: ${what}`,
    /** Preview: a module whose data could not be built (not the same as „nothing found“). */
    failed: (name: string) => `${name} konnte gerade nicht gelesen werden.`,
    /** Chat settings: the engine is the cloud and earlier questions of this chat carried data. */
    earlierData:
      'Frühere Antworten können Daten aus der App zitieren; diese Antworten gehen mit an deinen Anbieter.',
    /** Chat settings, cloud engine: what a ticked module means. */
    cloudModules:
      'Was du hier anhakst, geht nur nach deiner Bestätigung mit deiner Frage an deinen Anbieter.',
    proposalTitle: (name: string) => `Vorschlag für: ${name}`,
    proposalBody: 'Noch nichts geändert. Die Vorschau zeigt, was wohin kommt.',
    proposalOpen: 'Vorschau ansehen',
    proposalDone: (name: string) => `Übernommen: ${name}`,
    proposalGo: (name: string) => `${name} öffnen`,
    writeOff: 'Schreiben durch die KI ist in den Einstellungen ausgeschaltet.',
    /** Prefilled (never sent by itself) when a module opens a chat with its data attached. */
    attachPrefill: 'Hilf mir, meine nächsten Tage einzuteilen.',
  },
  setup: {
    title: 'Noch keine KI eingerichtet',
    bodyLocal:
      'Das lokale Modell läuft nur auf diesem Gerät, offline und kostenlos; du lädst es einmal herunter.',
    bodyProviders: 'Richte einen KI-Anbieter unter Einstellungen → KI-Assistent ein.',
    openLocal: 'Lokales Modell herunterladen',
    openProviders: 'KI-Anbieter einrichten',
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
    'profile-no-runtime': 'Profile laufen in der PC-App.',
    'profile-missing': 'Das Profil dieses Chats ist nicht auf diesem Gerät.',
    'profile-model-missing': 'Das Basismodell des Profils ist auf diesem PC nicht heruntergeladen.',
    'profile-params': 'Ein Wert des Profils liegt außerhalb des erlaubten Bereichs.',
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
