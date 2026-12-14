import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `focus` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`mode`, `resume`, `todayCard`) stay in `t.focus` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/focus.ts`.
 */
export const deFocus = {
  settings: {
    /** Link to Settings → Darstellung → "Bilder" (the off switch for pictures). */
    picturesLink: 'Bilder ein- oder ausschalten',
    title: 'Fokus & Aufmerksamkeit',
    description:
      'Hilfen für Überblick, Anfangen und Dranbleiben. Jede lässt sich einzeln ausschalten.',
    keywords: [
      'Fokus',
      'Aufmerksamkeit',
      'Werte ausblenden',
      'Beträge verstecken',
      'Timer',
      'Ruhe',
      'nächste Aufgabe',
      'Tagesplan',
    ],
    nextOne: 'Nächste eine Sache',
    nextOneHint: 'Zeigt oben auf der Übersicht eine einzige Aufgabe zum Anfangen.',
    dayPlan: 'Tagesplan',
    dayPlanHint: 'Eine kurze Liste für heute und wie viel schon erledigt ist.',
    planLimit: 'Dinge im Tagesplan',
    planLimitHint: 'Wie viele Aufgaben der Tagesplan zeigt.',
    calmAttention: 'Ruhiges „Jetzt wichtig“',
    calmAttentionHint:
      'Fasst Wartendes in einem Hinweis zusammen und lässt Rot nur bei Geldfristen. Ohne Tageszähler.',
    moduleNow: '„Jetzt“ auf Modulseiten',
    moduleNowHint:
      'Zeigt oben im Kalender, bei Geld und im Vorrat in einer schmalen Zeile, was gerade ansteht.',
    timeToNext: 'Zeit bis zum nächsten Termin',
    timeToNextHint: 'Zeigt groß, wie lange es bis zum nächsten Termin ist.',
    focusMinutes: 'Länge des Fokus-Timers',
    focusMinutesHint: 'Gilt für neue Fokus-Runden. Im Fokus lässt sich die Zeit verlängern.',
    focusMinutesOption: (n: number) => `${n} Min`,
    focusSound: 'Sanfter Ton am Ende',
    focusSoundHint: 'Der Hinweis erscheint immer. Der Ton ist zusätzlich und standardmäßig aus.',
    focusIndicator: 'Fokus-Anzeige oben',
    focusIndicatorHint: 'Zeigt oben in der Leiste, dass eine Fokus-Runde läuft.',
    searchHistory: 'Verlauf in der Suche',
    searchHistoryHint:
      'Die Suche zeigt zuerst, was du zuletzt benutzt hast. Der Verlauf bleibt auf diesem Gerät.',
    hideValues: 'Werte ausblenden',
    hideValuesHint:
      'Jeder Betrag auf den Geld-Seiten, in ihren Karten und Diagrammen und im Kalender zeigt ein neutrales Muster. Auf einer Geld-Seite oder -Karte blendet ein Tipp auf das Muster ihre Beträge ein, bis du sie verlässt; im Kalender bleiben sie verdeckt. Eingabefelder beim Bearbeiten bleiben sichtbar. Gilt nur auf diesem Gerät.',
    more: 'Weitere Einstellungen',
    aids: 'Hilfen',
    aidsOn: (n: number, total: number) => `${n} von ${total} an`,
    colors: 'Modulfarben',
    colorsHint:
      'Modulfarben und Muster stellst du unter „Darstellung“ ein – dort auch „Wenig Farbe“ für weniger Reize.',
    colorsLink: 'Zu den Modulfarben',
    planShort: (n: number) => `Tagesplan ${n}`,
    timerShort: (n: number) => `Timer ${n} Min`,
    clearHistory: 'Verlauf löschen',
    clearHistoryHint: 'Leert die zuletzt benutzten Einträge der Suche.',
    historyCleared: 'Verlauf gelöscht.',
    resumeCard: 'Woran war ich?',
    resumeCardHint:
      'Nach einer längeren Pause zeigt die Übersicht, wo du zuletzt warst. Mit einem Tipp geht es dort weiter.',
    streaks: '„n in Folge“ bei Wiederholungen',
    streaksHint:
      'Zeigt bei wiederkehrenden ToDos, wie oft du sie nacheinander erledigt hast. Ein Pausentag bricht nichts ab, und es gibt nie einen Verlust.',
    weekReview: 'Rückblick auf die Woche',
    weekReviewHint: 'Ein freundlicher Blick darauf, was in den letzten sieben Tagen fertig wurde.',
    weekCheck: '„Zeiten dieser Woche“ am Montag',
    weekCheckHint:
      'Montags steht im Planer eine stille Zeile, die zum Wochenzettel führt. Ein × blendet sie für die Woche aus; über ⋯ ist der Zettel immer da.',
    openLine: '„Noch offen“ auf heute',
    openLineHint:
      'Liegt von vergangenen Tagen noch etwas offen, sagt es eine stille Zeile auf dem heutigen Blatt, ohne Zahl. Der Reiter „Noch offen“ bleibt auch ohne die Zeile da.',
    eveningWrapUp: '„Tag abschließen“ am Abend',
    eveningWrapUpHint:
      'Ab dem späten Nachmittag lässt sich Übriges mit einem Tipp auf morgen schieben. Mit dem Planer zeigt erst eine Vorschau, wohin der Rest geht. Mit einem Tagesende sagt der Planer eine halbe Stunde vorher „Bald ist Tagesende.“',
  },
  reminders: {
    title: 'Ruhige Erinnerungen',
    description:
      'Weniger Lärm, mehr Wirkung. Ausdrücklich gesetzte Erinnerungen bleiben immer so, wie du sie gesetzt hast.',
    keywords: [
      'Ruhezeit',
      'Limit',
      'Staffel',
      'Gestaffelte Erinnerung',
      'Ruhig wiederholen',
      'Später',
      'Nachfrage',
      'Morgens',
      'Übersicht',
    ],
    inAppPrompt: 'Erinnerungen in der App automatisch einblenden',
    inAppPromptHint:
      'Aus: Erinnerungen warten in der Glocke oben und du holst sie dir selbst. Ein: Ist die App offen, erscheint die Erinnerung zusätzlich als Karte mit „Erledigt“ und „Später“.',
    inAppPosition: 'Position der Karte',
    inAppPositions: { top: 'Oben rechts', bottom: 'Unten rechts' },
    inAppSeconds: 'Anzeigedauer der Karte',
    inAppSecondsOptions: { '0': 'Bis ich antworte', '10': '10 Sek.', '30': '30 Sek.' },
    quietHours: 'Ruhezeit',
    quietHoursHint:
      'In dieser Zeit kommen keine automatischen Zusätze (Vorab-Hinweise, Nachfrage, Morgen-Übersicht). Sie warten bis zum Ende der Ruhezeit.',
    quietTimes: 'Ruhezeit von … bis …',
    from: 'Von',
    to: 'Bis',
    maxPerHour: 'Höchstens pro Stunde',
    maxPerHourHint: 'Alles darüber wird zu einem einzigen Hinweis zusammengefasst.',
    noLimit: 'Aus',
    staggered: 'Vorab erinnern',
    staggeredHint:
      'Zusätzliche Hinweise vor einem Termin, zum Beispiel einen Tag und eine Stunde vorher.',
    stages: 'Zusätzlich vorher',
    stageLabel: (m: number) =>
      m >= 1440
        ? `${Math.round(m / 1440)} Tag`
        : m >= 60
          ? `${Math.round(m / 60)} Std`
          : `${m} Min`,
    leaveHint: 'Losgehen',
    leaveHintHint:
      'Bei Terminen mit Wegzeit: ein Hinweis „Zeit zum Losgehen“ und bis dahin, was noch reinpasst.',
    leaveBuffer: 'Puffer',
    leaveBufferHint: 'Zeit für Schuhe, Schlüssel und Tür, zusätzlich zur Wegzeit.',
    leaveBufferOption: (m: number) => (m === 0 ? 'Keiner' : `${m} Min`),
    backupHint: 'Backup-Erinnerung im Browser',
    backupHintHint:
      'Ohne Sync und ohne Backup seit zwei Wochen steht unter „Jetzt wichtig“ ruhig „Backup sichern“. Nur in der Browser-App.',
    leadHintTitle: 'Hinweis, wenn Benachrichtigungen aus sind',
    leadHintHint:
      'Zeigt ruhig einen Satz im Terminformular und nach dem Speichern einer Erinnerung, wenn Benachrichtigungen nicht erlaubt sind.',
    followUp: 'Erneut erinnern',
    followUpHint:
      'Eine Erinnerung, die du selbst gesetzt hast, kommt in Abständen wieder, bis du „Erledigt“ oder „Später“ wählst. Nachts bleibt es still. Erinnerungen aus der Schnellerfassung („einmal“) kommen nur einmal.',
    repeatEvery: 'Abstand',
    repeatEveryOption: (m: number) => `${m} min`,
    repeatMax: 'Höchstens',
    repeatMaxHint: 'Danach hört es auf; die Erinnerung bleibt in der Glocke.',
    repeatMaxOption: (n: number) => `${n}×`,
    todoDigest: 'ToDos am Morgen',
    todoDigestHint:
      'Ein Hinweis pro Tag, der die ToDos für heute nennt. Keine Einzelhinweise je Aufgabe.',
    // Planner day room 5 (COPY D11, D11b).
    restReminder: '„Tag abschließen?“ am Abend',
    restReminderHint: 'Eine ruhige Erinnerung am Abend. Abgelegt wird erst nach deinem Tipp.',
    digestTime: 'Uhrzeit der Übersicht',
    inAppGroup: 'Karte in der App',
    on: 'An',
    off: 'Aus',
  },
  next: {
    title: 'Jetzt dran',
    start: 'Anfangen',
    startMin: (n: number) => `Anfangen · ${n} Min`,
    // Planner day room 4 (L7, LOOK §5): today's plan on the card.
    planCount: (n: number) => (n === 1 ? '1 Ding heute' : `${n} Dinge heute`),
    planRoutines: (n: number) => (n === 1 ? 'Routinen · 1 offen' : `Routinen · ${n} offen`),
    // The one action when only routines are open: opens the day in the planner.
    openDay: 'Tag öffnen',
    later: 'Später',
    other: 'Etwas anderes',
    laterDone: 'Auf morgen verschoben.',
    about: (n: number) => `etwa ${n} Min`,
    allDone: 'Alles erledigt. Zeit für etwas Schönes.',
    nothingMore: 'Das war es für heute. Mehr findest du in den ToDos.',
    resetSkipped: 'Vorschläge zurücksetzen',
    empty: 'Noch keine ToDos. Eine Sache reicht.',
    emptyAction: 'Aufgabe eintragen',
    offAction: 'Einstellungen öffnen',
    menu: 'Weitere Optionen',
  },
  waiting: {
    text: (n: number) => (n === 1 ? '1 ToDo wartet noch.' : `${n} ToDos warten noch.`),
    replan: 'Neu planen',
    replanned: 'Auf die nächsten Tage verteilt.',
  },
  today: {
    now: 'Jetzt',
    inMinutes: (n: number) => `in ${n} Min`,
    inHours: (h: number, m: number) => (m === 0 ? `in ${h} Std` : `in ${h} Std ${m} Min`),
    appointments: 'Termine',
    /** „Losgehen“: the next appointment has a travel time; the figure counts down to leaving. */
    leaveAt: (at: string) => `Losgehen ${at}`,
    leaveNow: 'Zeit zum Losgehen',
  },
  plan: {
    planned: 'Für heute eingeplant.',
    title: 'Heute',
    count: (n: number) => (n === 1 ? '1 Ding' : `${n} Dinge`),
    free: (n: number) => (n === 1 ? 'Noch Platz für eine Sache.' : `Noch Platz für ${n}.`),
    full: (n: number) => `${n} Dinge reichen für heute.`,
    choose: 'Aus den offenen wählen',
    chooseTitle: 'Für heute einplanen',
    chooseNone: 'Nichts Offenes. Das ist auch schön.',
    add: 'Einplanen',
    more: (n: number) => `+ ${n} weitere`,
  },
  progress: {
    streak: (n: number) => `${n} in Folge`,
    streakRest: (n: number) => `${n} in Folge (mit Pausentag)`,
    weekTitle: 'Diese Woche',
    weekDone: (n: number) => (n === 1 ? '1 Aufgabe erledigt' : `${n} Aufgaben erledigt`),
    weekMore: (n: number) => `${n} mehr als in der Woche davor.`,
    weekSame: 'So viel wie in der Woche davor.',
    weekLess: 'Eine ruhigere Woche. Das darf sein.',
    weekNone: 'Noch nichts erledigt. Eine kleine Sache reicht zum Anfangen.',
    weekBest: (day: string, n: number) => `Bester Tag: ${day} mit ${n}.`,
    wrapTitle: 'Tag abschließen',
    wrapLeft: (n: number) =>
      n === 1 ? 'Eine Sache ist noch offen.' : `${n} Sachen sind noch offen.`,
    wrapAction: 'Auf morgen schieben',
    /** With the planner on: its preview of „Rest verteilen“ instead of moving everything to tomorrow. */
    // Planner day room 5 (COPY D3, D4b): the card's button opens the sheet „Tag abschließen“.
    wrapRest: 'Tag abschließen',
    /** With the planner on: no count of what is left, one calm line. */
    wrapRestLine: 'Ansehen, was geschafft ist, und das Offene ablegen.',
    wrapDone: 'Auf morgen geschoben. Schönen Abend.',
    wrapClear: 'Alles für heute erledigt. Schönen Abend.',
  },
} as const;

/** Shape of these texts in every language. */
export type FocusStrings = Shape<typeof deFocus>;

/** `focus` page texts in the current language (catalog part `focus`, then German). */
export const tFocus: typeof deFocus = localizeArea(deFocus, 'focus');
