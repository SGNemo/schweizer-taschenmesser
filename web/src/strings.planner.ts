import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `planner` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `pile`, `row`, `reasons`, `keys`, `wait`, `mark`) stay in `t.planner` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/planner.ts`.
 */
export const dePlanner = {
  title: 'Planer',
  /** The expanded row (planner hub 2, package 4a; COPY X1–X5, X7, X14, X19). */
  panel: {
    // X1 „{Titel}. Aufklappen“: the button's name is its visible text, this follows for the screen reader only.
    expandHint: '. Aufklappen',
    collapseHint: '. Zuklappen',
    open: 'Ganz öffnen',
    gone: 'Gibt es nicht mehr.',
    takeOut: 'Aus dem Plan nehmen',
    unavailable: 'Auf diesem Gerät nicht verfügbar.',
    // X6 (mail on the phone, package 4c)
    mailOnComputer: 'Mails beantwortest du am PC.',
    failed: 'Das hat nicht geklappt. Es ist nichts verändert.',
    tick: (step: string) => `„${step}“ abhaken`,
    more: (n: number) => `${n} weitere`,
  },
  /** Topic as a bracket (package 11, COPY T1–T4, T6, T8–T12, K8, K9). */
  topic: {
    /** T1 */
    menu: 'Thema …',
    /** T12: the last used topic, directly. */
    last: (title: string) => `Thema: ${title}`,
    /** T2 */
    chooserTitle: 'Thema wählen oder neu eintippen',
    field: 'Thema',
    none: 'Kein Thema',
    hint: 'Ein Thema hält Dinge aus mehreren Modulen zusammen.',
    /** A typed name that is no topic yet: Enter creates it. */
    create: (title: string) => `Neu: „${title}“`,
    /** T3 */
    filterMenu: 'Nur ein Thema zeigen …',
    /** T4 */
    headTitle: (title: string) => `Thema: ${title}`,
    headCount: (n: number) => (n === 1 ? '1 Ding' : `${n} Dinge`),
    showAll: 'Alles zeigen',
    /** T6 */
    empty: 'In diesem Thema liegt gerade nichts im Plan.',
    /** T8 */
    given: (n: number, title: string) =>
      n === 1 ? `1 Ding gehört jetzt zu „${title}“.` : `${n} Dinge gehören jetzt zu „${title}“.`,
    removed: 'Ohne Thema.',
    give: 'Thema geben',
    /** T9 */
    delete: 'Thema löschen …',
    deleteSentence: 'Die Dinge bleiben, nur die Klammer geht.',
    deleteConfirm: 'Löschen',
    deleteTitle: (title: string) => `„${title}“ löschen?`,
    deleted: (title: string) => `Thema „${title}“ gelöscht.`,
    /** The chooser's mark on the topic the things have now (for screen readers). */
    chosen: 'aktuelles Thema',
    rename: 'Umbenennen',
    renamed: (title: string) => `Heißt jetzt „${title}“.`,
    renameLabel: (title: string) => `Neuer Name für „${title}“`,
    /** T10 */
    manage: 'Themen verwalten …',
    section: 'Themen',
    noTopics: 'Noch kein Thema.',
    /** The filter chooser: a typed name no topic has. */
    noMatch: 'Kein Thema heißt so.',
    /** Said once when the filter ends (screen readers). */
    allShown: 'Alles sichtbar.',
    /** „Thema …“ / T12 on a topic deleted meanwhile (another device). */
    gone: 'Dieses Thema gibt es nicht mehr.',
    /** T11: the lead chip while filtered. */
    chip: (title: string) => `Thema: ${title}`,
    /** K8: the field's toast for a ToDo with only T11. */
    laidIn: (day: string, title: string) => `Liegt auf ${day}, in „${title}“.`,
    /** K9: the end of a toast for a thing that does not take T11. */
    notIn: (title: string) => `Nicht im Thema „${title}“`,
  },
  /** Before and after an appointment (package 9, COPY A1–A4, A6, A7, K7, K7b). */
  appointment: {
    /** QA 7 P28: the appointment on another day (the calendar moves it). */
    moved: (title: string, day: string) => `${title} liegt auf ${day}`,
    /** A1 */
    prepare: 'Vorbereiten …',
    afterwards: 'Danach …',
    /** A2: the lead chip in the field. */
    chipBefore: (title: string, day: string) => `vor ${title}, ${day}`,
    chipAfter: (title: string, day: string) => `nach ${title}, ${day}`,
    /** A3: the chip's second choice. */
    dayBefore: 'am Tag davor',
    dayAfter: 'am Tag danach',
    /** A4: the row's chip. */
    rowBefore: (title: string) => `vor ${title}`,
    rowAfter: (title: string) => `nach ${title}`,
    /** A6: the chip's menu button and its ✕. */
    change: (chip: string) => `${chip}. Ändern`,
    remove: 'Entfernen',
    /** A7: a struck chip's description. */
    notFor: (chip: string, kind: string) => `${chip} – gilt nicht für ${kind}`,
    /** K7 / K7b: the field's toast. */
    laidBefore: (day: string, title: string) => `Liegt auf ${day}, vor ${title}.`,
    laidAfter: (day: string, title: string) => `Liegt auf ${day}, nach ${title}.`,
  },
  /** Kinds in the field (package 3, COPY K1–K4, K6). */
  kinds: {
    /** K1: the line's lead word. */
    becomes: 'Wird:',
    /** K2 */
    name: {
      invoice: 'Rechnung',
      list: 'Einkaufsliste',
      listRow: 'Liste im Plan',
      event: 'Termin',
      note: 'Notiz',
      bookmark: 'Merkliste',
      steps: 'Aufgabe mit Schritten',
    },
    /** K1: an invoice's deadline. */
    deadline: (day: string) => `Frist ${day}`,
    /** K1: an Aufgabe mit Schritten's count. */
    stepCount: (n: number) => (n === 1 ? '1 Schritt' : `${n} Schritte`),
    /** K6: more names after three. */
    more: (n: number) => `+ ${n}`,
    /** K3 */
    asTask: 'Als Aufgabe eintragen',
    /** K4 */
    toast: {
      invoice: 'Rechnung angelegt, liegt unter „Noch ohne Tag“.',
      list: 'Steht auf der Einkaufsliste.',
      event: 'Termin eingetragen.',
      note: 'Notiz angelegt.',
      bookmark: 'Auf der Merkliste.',
      steps: (n: number, day: string) => `Aufgabe mit ${n} Schritten angelegt, liegt auf ${day}.`,
    },
    /** QA 7 P30: an appointment says where it landed, and offers to show that day. */
    eventOn: (when: string) => `Termin eingetragen: ${when}.`,
    show: 'Anzeigen',
    /** K4: the note's offer. */
    toPlan: 'In den Plan',
  },
  /** Shared into the planner (package 1, COPY S2, S5, S7–S9, S14, S16, S19). */
  share: {
    /** S2: under the share page's form while its kind is `plan`. */
    lands: 'Landet im Planer unter „Noch ohne Tag“.',
    /** S16: a shared http/https address that is stored with the thing. */
    linkSaved: (host: string) => `Der Link wird mit abgelegt: ${host}`,
    /** S19: an address that is not stored (no http/https, or too long). */
    linkNotSaved: 'Dieser Link wird nicht mit abgelegt.',
    /** S5: the note's rest was cut. */
    cut: 'Gekürzt auf 4 000 Zeichen.',
    /** S7: the row's chip. */
    chip: (host: string) => `Im Browser öffnen · ${host}`,
    /** S8: the page after „Speichern“. */
    saved: 'Abgelegt.',
    view: 'Ansehen',
    /** S9. */
    done: 'Fertig',
    /** S14: the saved thing is gone again. */
    undone: 'Zurückgenommen.',
  },
  /** Measured duration (package 8, COPY Z1–Z3). */
  measure: {
    /** Z1: after the minutes in the row („20 Min · wie zuletzt“). */
    asLast: 'wie zuletzt',
    asLastFull: (min: string) => `${min} · wie zuletzt`,
    /** Z2: above the choices of „Dauer …“, newest first. */
    last: (minutes: number[]) => `zuletzt ${minutes.join(', ')} Min`,
    /** Z3: the quiet button beside the switch. */
    deleteAll: 'Gemessene Zeiten löschen',
    deleted: 'Gemessene Zeiten gelöscht.',
    /** Z3's confirm: what goes, what stays. */
    deleteHint: 'Minuten, die schon im Plan stehen, bleiben. „Rückgängig“ holt die Zeiten zurück.',
    /** Z3 with nothing measured yet. */
    none: 'Noch nichts gemessen.',
  },
  // A thing with steps and „Los“ (planner hub 2, package 5a; COPY B1, B3–B7, B10, B16, B19, B23–B26).
  steps: {
    count: (n: number) => (n === 1 ? '1 Schritt' : `${n} Schritte`),
    progress: (k: number, n: number) => `${k} von ${n}`,
    go: 'Los',
    eyebrow: (title: string, k: number, n: number) => `${title} · Schritt ${k} von ${n}`,
    next: 'Fertig · weiter',
    skip: 'Überspringen',
    pause: 'Pause',
    paused: 'Pausiert.',
    failed: 'Das hat nicht geklappt. Probier es noch einmal.',
    resumed: 'Weiter geht’s.',
    finish: 'Fertig',
    skipped: (n: number) => `${n} übersprungen. Jetzt oder später?`,
    now: 'Jetzt',
    later: 'Später',
    keys: 'Enter: fertig · S: überspringen · P: Pause · Esc: zum Plan',
    announce: (k: number, n: number, step: string) => `Schritt ${k} von ${n}: ${step}`,
    stepDone: 'Schritt erledigt.',
    asRoutine: 'Als Routine speichern',
    routineMade: (name: string) => `Routine „${name}“ angelegt.`,
    routineExists: (name: string) => `Die Routine „${name}“ gibt es schon.`,
    /** QA 7 W4 (P7): one more step in the open row – only where the source takes it (`onStepAdd`). */
    field: 'Schritt dazu',
    fieldHint: 'Mit Enter oder „Fertig“ auf der Tastatur anlegen.',
    added: (step: string) => `Schritt dazu: ${step}`,
    refused: 'Der Schritt kam nicht dazu.',
    view: 'Ansehen',
  },
  head: {
    free: (min: string) => `${min} frei`,
    /** QA 7 K3: the state beside the count of today's things, in the context line („heute · genug geplant“). */
    full: 'genug geplant',
    over: (min: string) => `${min} mehr als planbar`,
    /** QA 7 P3: more planned than fits is said calmly in the head, never as a growing number. */
    busy: 'ziemlich voll',
    thingsUnit: (n: number) => (n === 1 ? 'Ding' : 'Dinge'),
    ctxState: (state: string, appointments = 0) =>
      [
        'heute',
        state,
        ...(appointments > 0 ? [appointments === 1 ? '1 Termin' : `${appointments} Termine`] : []),
      ].join(' · '),
    first: (title: string) => `Heute: ${title}. Das reicht für heute.`,
    menu: 'Weitere Optionen',
    // Package 6 (CONCEPT-COPY): the proposal for the things without a day – „Neu verteilen“ sounded like moving.
    replan: 'Woche vorschlagen',
    ctxToday: (n: number, appointments = 0) =>
      [
        'heute',
        ...(n > 0 ? [n === 1 ? '1 Ding' : `${n} Dinge`] : []),
        ...(appointments > 0 ? [appointments === 1 ? '1 Termin' : `${appointments} Termine`] : []),
      ].join(' · '),
    ctxNext: (day: string, tomorrow: boolean) =>
      tomorrow ? `als Nächstes: morgen, ${day}` : `als Nächstes: ${day}`,
    ctxNextShort: (day: string, tomorrow: boolean) => (tomorrow ? `morgen, ${day}` : day),
    /** QA 7 P4, K3: today holds no things – „0 ToDos“, never „frei“, appointments may fill it. */
    noTodos: 'ToDos',
    ctxLate: (count: string) => `Frist vorbei: ${count}`,
  },
  // Planner view switch row (level bar) above day room and week overview.
  level: { label: 'Zeitraum', day: 'Tag', today: 'Heute' },
  board: {
    label: 'Woche',
    prev: 'Woche davor',
    next: 'Woche danach',
    today: 'Heute',
    gridView: '4 Wochen',
    weekView: 'Woche',
    weekNo: (n: number) => `KW ${n}`,
    gridLabel: 'Vier Wochen',
    gridPrev: 'Vier Wochen davor',
    gridNext: 'Vier Wochen danach',
    range: (from: string, to: string) => `${from} – ${to}`,
    open: 'offen',
    cellName: (day: string, rest: string) => (rest ? `${day}: ${rest}` : day),
    freeOf: (free: string, usable: string) => `${free} frei von ${usable}`,
    off: 'frei',
    full: 'voll',
    noTime: 'keine freie Zeit',
    noTimeShort: 'belegt',
    load: (planned: string, usable: string) => `${planned} von ${usable} geplant`,
    todayIs: (day: string) => `Heute · ${day}`,
    things: (n: number) => (n === 1 ? '1 Ding' : `${n} Dinge`),
    tomorrowIs: (day: string) => `Morgen · ${day}`,
    freeShort: (min: string) => `${min} frei`,
    overShort: (min: string) => `+ ${min} mehr`,
    tileToday: (day: string) => `Heute, ${day}`,
    tileTomorrow: (day: string) => `Morgen, ${day}`,
    tileName: (day: string, capacity: string, things: string) =>
      things ? `${day}: ${capacity} · ${things}` : `${day}: ${capacity}`,
    editDay: (day: string) => `Zeit für ${day} ändern`,
    /** The capacity as the one control that opens „Warum?“: „37 Min frei von 3 h 12 – warum?“. */
    whyName: (capacity: string) => `${capacity} – warum?`,
    /** Inside the open „Warum?“: the day's settings. */
    editTime: 'Zeit ändern',
    whyTime: (min: string) => `${min} für den Tag.`,
    whyOff: (list: string) => `Abgezogen: ${list}.`,
    whyBuffer: (min: string) => `Puffer ${min}`,
    whyWindow: (window: string) => `Zeitfenster ${window}.`,
    whyEnd: (time: string) => `Tagesende ${time}.`,
  },
  sheet: {
    first: 'Zuerst',
    then: (n: number, min: string) => `Danach · ${n} · ${min}`,
    thenFold: (n: number) => `Danach · ${n === 1 ? '1 Ding' : `${n} Dinge`}`,
    more: (n: number) => `${n} weitere`,
    dayOffNext: (day: string) => `Heute sind keine ToDos geplant. Die nächsten liegen auf ${day}.`,
    emptyDay: 'Für diesen Tag sind keine ToDos geplant.',
    onlyLate: 'Die Woche ist leer. Offen sind nur die Rechnungen unter „Frist vorbei“.',
    onlyLateThings: 'Die Woche ist leer. Offen ist nur, was unter „Frist vorbei“ steht.',
    onlyOpen: 'Diese Woche ist leer. Was von früher offen ist, steht unter „Noch offen“.',
    noDayNext: 'Unter „Noch ohne Tag“ legst du ein Ding mit „Verschieben …“ auf einen Tag.',
  },
  // Planner day room, package 1a (COPY R1–R13).
  room: {
    week: 'Woche',
    openDay: 'Tag öffnen',
    prevDay: 'Voriger Tag',
    nextDay: 'Nächster Tag',
    next: 'Als Nächstes',
    laterToday: 'Heute noch',
    /** Today's plan rest behind one line while the day holds nothing of its own (QA 8 H3). */
    restFold: (n: number) => `${n} offen von früher`,
    // planner-day-look COPY: R10 final, L1, L6 and the room's own words.
    empty: 'Noch nichts geplant. Eine Sache reicht.',
    today: 'Heute',
    fixedTimes: 'Feste Zeiten',
    overload: 'Heute ist mehr geplant, als Zeit ist.',
    dayOff: 'Heute ist frei.',
    setWindow: 'Zeitfenster setzen',
    // Package 1b (planner-day-look COPY L4; A11Y „Anfangen · 5 Min“).
    running: (title: string, time: string) => `Läuft: ${title} · ${time}`,
    toRound: 'Zur Runde',
    startName: (title: string) => `Anfangen · 5 Min: ${title}`,
    emptyFixed: 'Heute stehen nur Termine und Routinen.',
    emptyLater: 'Noch nichts auf diesem Tag.',
    // R13: the row's accessible name is what it shows and then this (the row's title leads it).
    rowHint: '. Öffnet den Tag.',
    saidDay: (day: string) => `Tag: ${day}`,
    saidWeek: (day: string) => `Woche vom ${day}`,
  },
  // Planner day room 2a: the routines group (COPY G1–G12).
  /** Wochenziele (package C): the line under the week band. */
  weekGoals: {
    title: 'Diese Woche',
    count: (done: number, of: number) => `${done} von ${of}`,
    reached: 'geschafft',
    due: 'heute dran',
    left: (n: number) => (n === 1 ? 'noch 1 Tag' : `noch ${n} Tage`),
  },
  routines: {
    title: 'Routinen',
    state: (open: number, done: number) => `${open} offen · ${done} erledigt`,
    stateName: (open: number, done: number) => `Routinen, ${open} offen, ${done} erledigt`,
    stateNameAllDone: 'Routinen, alle erledigt',
    // Planner day room 2b (COPY G4, G5): weekly habits under their own subheader.
    thisWeek: 'Diese Woche',
    weekOf: (done: number, of: number) => `${done} von ${of}`,
    allDone: 'Alle erledigt',
    nextPlace: (open: number) => `Routinen · ${open} offen`,
    count: (n: number) => (n === 1 ? '1 Routine' : `${n} Routinen`),
    asNext: 'Als Nächstes',
    asNextDone: (title: string, day?: string) =>
      day ? `„${title}“ steht am ${day} als Nächstes.` : `„${title}“ steht heute als Nächstes.`,
    hide: 'Nicht im Plan zeigen',
    hidden: (name: string) => `„${name}“ steht nicht mehr im Plan.`,
    choose: 'Im Plan zeigen …',
    chooser: 'Im Plan zeigen',
    shown: (name: string) => `„${name}“ steht im Plan.`,
    offer: (n: number) =>
      n === 1
        ? '1 tägliche Routine steht nicht im Plan'
        : `${n} tägliche Routinen stehen nicht im Plan`,
    offerShow: 'Zeigen',
    offerShown: (n: number) =>
      n === 1 ? '1 Routine steht im Plan.' : `${n} Routinen stehen im Plan.`,
    offerClose: 'Hinweis schließen',
    menu: (title: string) => `Aktionen für ${title}`,
  },
  // Planner day room 5: „Geschafft“ and „Tag abschließen“ (COPY D1–D8). Never a count over days.
  done: {
    title: 'Geschafft',
    state: (n: number) => (n === 1 ? '1 Ding' : `${n} Dinge`),
    stateName: (n: number) => (n === 1 ? 'Geschafft, 1 Ding' : `Geschafft, ${n} Dinge`),
    reopen: 'Wieder öffnen',
    reopenName: (title: string) => `${title} wieder öffnen`,
    reopened: (title: string) => `${title} ist wieder offen.`,
  },
  close: {
    title: 'Tag abschließen',
    offer: 'Tag abschließen?',
    offerClose: 'Hinweis schließen',
    doneHead: 'Das ist heute geschafft.',
    ask: 'Und das Offene?',
    spread: 'Auf die nächsten Tage verteilen',
    noDay: 'Ohne Tag',
    leave: 'Liegen lassen',
    leaveNote: 'Es bleibt morgen unter „Noch offen“.',
    stays: 'Bleibt auf heute:',
    closed: 'Tag abgeschlossen.',
    reopenDay: 'Wieder aufmachen',
    menu: 'Tag abschließen',
  },
  src: {
    task: 'ToDo',
    invoice: 'Rechnung',
    cancel: 'Abo',
    routine: 'Routine',
    training: 'Training',
    appointment: 'Termin',
    habit: 'Gewohnheit',
  },
  ctx: {
    label: 'Rund um die Woche',
    appointments: 'Termine',
    deadlines: 'Nächste Fristen',
    /** QA 7 P10: the room's one line for the nearest deadline. */
    nextOne: (title: string, date: string) => `Nächste Frist: ${title} · ${date}`,
    open: 'Ansehen',
  },
  late: {
    title: 'Frist vorbei',
    invoices: (n: number) => (n === 1 ? '1 Rechnung' : `${n} Rechnungen`),
    line: 'Liegt auf keinem Tag. Bezahlt ist bezahlt – wann, entscheidest du.',
    row: (count: string) => `Frist vorbei · ${count}`,
  },
  passed: {
    label: 'Training der letzten Tage',
    ask: (day: string) => `Training vom ${day} – eintragen?`,
    log: 'Eintragen',
    logFor: (day: string) => `Training vom ${day} eintragen`,
    skip: 'Weglassen',
    skipFor: (day: string) => `Training vom ${day} weglassen`,
    skipped: 'Weggelassen.',
  },
  day: {
    available: 'Verfügbar',
    less: 'Weniger Zeit',
    more: 'Mehr Zeit',
    lessOn: (day: string) => `Weniger Zeit am ${day}`,
    moreOn: (day: string) => `Mehr Zeit am ${day}`,
    blockers: 'Blocker',
    addBlocker: 'Blocker hinzufügen',
    blockerLabel: 'Was blockt die Zeit?',
    blockerPlaceholder: 'Werkstatt',
    blockerMinutes: 'Dauer',
    removeBlocker: (label: string) => `${label} entfernen`,
    quickLabel: 'Verfügbare Zeit schnell wählen',
    wholeDay: 'ganzer Tag',
    dayOff: 'Tag frei',
    dayOn: 'Zeit wieder einplanen',
    calendar: 'Aus dem Kalender',
    window: 'Zeitfenster',
    windowFrom: 'Zeitfenster von',
    windowTo: 'Zeitfenster bis',
    windowSet: 'Fenster setzen',
    windowDefault: 'Wie üblich',
    windowLine: (window: string, own: boolean) =>
      own
        ? `Zeitfenster ${window} – nur an diesem Tag.`
        : `Zeitfenster ${window} – wie in den Einstellungen.`,
    noWindow: 'Ohne Zeitfenster: die Dinge des Tages haben keine Uhrzeit.',
    blockerFrom: 'Blocker von',
    blockerTo: 'Blocker bis',
  },
  // Package 5: the label under the pointer while a row is dragged (decoration; the drop's toast says the rest).
  drag: {
    pick: 'Auf einen Tag ziehen',
    drop: 'Hier ablegen',
  },
  tabs: {
    label: 'Ansicht',
    plan: 'Plan',
    open: 'Noch offen',
    openFrom: (days: string) => `Noch offen: Dinge von ${days}`,
    openSince: (day: string) => `Noch offen: Dinge seit ${day}`,
  },
  copy: {
    menu: 'Plan als Text kopieren',
    done: (until: string, what: string) => `Plan bis ${until} kopiert – ${what}.`,
    whatTitles: 'Titel',
    whatDays: 'Tage',
    whatMinutes: 'Minuten',
    whatFixed: 'feste Zeiten',
    whatGoal: 'Ziel',
    list: (items: readonly string[]) =>
      items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} und ${items.at(-1)}`,
    failed: 'Kopieren hat gerade nicht geklappt. Versuch es gleich noch einmal.',
    empty: 'Im Plan steht noch nichts zum Kopieren.',
    fixed: (title: string, from: string, to: string) => `(${from}–${to} ${title})`,
    week: 'Diese Woche, ohne Tag',
    later: 'Nächste Wochen',
    minutes: (min: number) => `${min} Min`,
  },
  goal: {
    title: 'Ziel',
    line: (goal: string) => `Ziel: ${goal}`,
    field: 'Ziel für diesen Tag',
    fieldHint: 'Ein ruhiger Satz über dem Tag.',
    save: 'Ziel setzen',
    remove: 'Ziel entfernen',
    removeName: (goal: string) => `Ziel entfernen: ${goal}`,
    set: (goal: string) => `Ziel: ${goal}`,
    removed: 'Ziel entfernt',
    paste: (goal: string, days: string) => `Ziel: ${goal} · für ${days}`,
  },
  smaller: {
    menu: 'Aufteilen …',
    title: (title: string) => `Aufteilen: ${title}`,
    field: 'Heute nur',
    hint: 'Der erste Schritt bleibt hier. Der Rest wird ein eigenes Ding; eine Frist geht mit dem Rest.',
    same: 'Das ist schon der ganze Schritt.',
    /** QA 7 W4 (P7): how long the first step takes; the rest keeps what is left of the estimate. */
    length: 'Dauert etwa',
    rest: 'Der Rest',
    week: 'Diese Woche, ohne Tag',
    later: 'Nächste Wochen',
    apply: 'Aufteilen',
    done: (title: string, where: string) => `Heute nur: ${title} · Rest: ${where}`,
    doneWeek: 'diese Woche',
    doneLater: 'nächste Wochen',
  },
  keep: {
    menu: 'Nur das hier …',
    hint: 'Tipp an, was heute bleibt.',
    all: 'Alles bleibt heute.',
    fromSentence: 'Angehakt, was bleibt. Mit „Nur das hier“ wählst du, wohin der Rest geht.',
    apply: 'Nur das hier',
    title: (n: number) => (n === 1 ? 'Der Rest: 1 Ding' : `Der Rest: ${n} Dinge`),
    line: 'Nichts davon ist weg. Du entscheidest, wohin.',
    next: (day: string) => `Morgen · ${day}`,
    nextDay: (day: string) => `Am Tag danach · ${day}`,
    week: 'Diese Woche, ohne Tag',
    later: 'Nächste Wochen',
    toNext: (day: string) => `Der Rest liegt auf ${day}.`,
    toWeek: 'Der Rest liegt unter „Noch ohne Tag“.',
    toLater: 'Der Rest ist für die nächsten Wochen.',
    start: 'Anfangen mit',
    startFocus: 'Fokus starten',
    startHide: 'Startpunkt ausblenden',
    laterGroup: 'Nächste Wochen',
    laterHint: 'Nicht gestrichen. Kommt nur zurück, wenn du es holst.',
    back: 'Diese Woche',
    backName: (title: string) => `Diese Woche: ${title}`,
    backDone: (title: string) => `${title} liegt wieder unter „Noch ohne Tag“.`,
  },
  paste: {
    menu: 'Plan einfügen …',
    title: 'Plan einfügen',
    label: 'Plan aus einem Chat oder als JSON',
    hint: 'Überschriften wie „Samstag“, „So 29.11.“ oder „Nächste Wochen“, darunter die Dinge. „McFit 3× pro Woche“ wird ein Wochenziel. Was angehakt ist, wird übernommen. Gelesen wird nur auf diesem Gerät.',
    reading: 'Wird gelesen …',
    empty: 'Darin stehen noch keine Dinge.',
    skipped: 'Sätze aus dem Chat bleiben weg.',
    /** QA 7 P8: ticked lines („- [x] …“) are counted and named, never dropped without a word. */
    ticked: (n: number) =>
      n === 1
        ? '1 Zeile ist abgehakt: schon erledigt, bleibt weg.'
        : `${n} Zeilen sind abgehakt: schon erledigt, bleiben weg.`,
    past: 'Tage, die schon vorbei sind',
    pastToday: 'Auf heute',
    pastNone: 'Ohne Tag',
    today: (day: string) => `Heute · ${day}`,
    tomorrow: (day: string) => `Morgen · ${day}`,
    week: 'Diese Woche, ohne Tag',
    later: 'Nächste Wochen',
    /** Wochenziele (package C): „McFit 3× pro Woche“ pasted. */
    weeklyGroup: 'Wochenziele',
    weekly: (n: number) => `${n}× pro Woche`,
    weeklyInPlan: 'als Wochenziel im Plan',
    weeklyOff: 'Wochenziele gibt es mit dem Modul „Gewohnheiten“',
    isNew: 'neu',
    stays: 'bleibt',
    from: (where: string) => `war ${where}`,
    fromWeek: 'war ohne Tag',
    fromLater: 'war für später',
    fixed: 'fest',
    fixedMove: 'fest – angehakt wird es verschoben',
    fixedResize: 'fest – angehakt wird die Länge geändert',
    /** A known thing's length the paste changes: „von 45 Min auf 20 Min“ (words, so a screen reader says it too). */
    resized: (from: string, to: string) => `von ${from} auf ${to}`,
    /** Pasted minutes a thing cannot take (a routine's turn, a source without an estimate). */
    lengthStays: 'Länge bleibt',
    lengthStaysParts: 'Länge bleibt – in Teilen geplant',
    fixedTime: 'feste Zeit',
    nothingTicked: 'Nichts angehakt.',
    minutes: (min: string) => `etwa ${min}`,
    /** W5: the count of a target's folding row. */
    things: (n: number) => (n === 1 ? '1 Ding' : `${n} Dinge`),
    missing: (n: number) =>
      n === 1
        ? 'Steht nicht im Text · 1 Ding · bleibt, wie es ist'
        : `Steht nicht im Text · ${n} Dinge · bleiben, wie sie sind`,
    laterHint: 'Nicht gestrichen – nur für später.',
    missingLater: 'Was nicht im Text steht, auf später legen',
    missingLaterHint: (n: number) =>
      n === 1
        ? '1 Ding wandert zu „Nächste Wochen“. Was am Tag bleibt, bleibt.'
        : `${n} Dinge wandern zu „Nächste Wochen“. Was am Tag bleibt, bleibt.`,
    noWrites: 'Noch nichts zu legen.',
    apply: 'Übernehmen',
    nothing: 'Es ist schon alles so.',
    done: 'Plan übernommen.',
    doneLater: 'Plan übernommen – was für später ist, steht unter „Nächste Wochen“.',
    readFailed: 'Der Plan konnte gerade nicht gelesen werden. Es wurde nichts übernommen.',
    failed: 'Das hat gerade nicht geklappt. Schau im Plan nach, was schon da ist.',
  },
  /** The plan as chat context (opt-in per chat) and the chat's proposal dialog. */
  chatAi: {
    menu: 'Mit KI planen …',
    apply: 'In den Planer übernehmen',
    proposalTitle: 'Vorschlag für deinen Planer',
    proposalDone: 'In den Planer übernommen',
    lockedStay: 'Was fest ist, bleibt an seinem Tag – außer du hakst es an.',
    /** The paste preview's title when the chat opens it. */
    reviewTitle: 'Vorschlag ansehen',
    blockers: 'Blocker-Texte mitschicken',
    blockersHint: 'Aus: Nur die belegte Zeit geht mit, ohne Text.',
    notes: 'Tagesziele mitschicken',
    notesHint: 'Aus: Ziele bleiben auf diesem Gerät.',
    droppedLater: (n: number) =>
      n === 1 ? '1 Ding aus „Nächste Wochen“' : `${n} Dinge aus „Nächste Wochen“`,
    droppedOpen: (n: number) =>
      n === 1 ? '1 Ding aus „Noch offen“' : `${n} Dinge aus „Noch offen“`,
    droppedDays: (day: string) => `die Tage ab ${day}`,
  },
  /**
   * The words of the plan as chat context (`chatContext.ts`): the „Plan einfügen“ reader's words, so an answer in the
   * same shape reads back. Every meta line ends in a stop (the reader skips it); „Noch offen“ is a heading the reader
   * does not place, so it comes before the first day.
   */
  chatText: {
    today: (weekday: string, iso: string) => `Heute: ${weekday} ${iso}.`,
    free: (min: number) => `frei: ${min} Min.`,
    freeOff: 'frei: 0 Min (freier Tag).',
    over: (min: number) => `zu viel: ${min} Min.`,
    emptyDay: (head: string, free: string) => `${head}: nichts geplant, ${free}`,
    taken: (when: string, label?: string) => `belegt: ${when}${label ? ` ${label}` : ''}.`,
    goal: (goal: string) => `Tagesziel – ${goal}.`,
    minutes: (min: number) => `${min} Min`,
    guess: (min: number) => `ca. ${min} Min`,
    locked: 'fest',
    due: (day: string) => `fällig ${day}`,
    week: 'Diese Woche, ohne Tag',
    open: 'Noch offen',
    later: 'Nächste Wochen',
    instructions:
      'Wenn du einen Plan vorschlägst: erst ein kurzer Satz, dann der Plan. Pro Tag eine Überschrift wie „Montag 8.12.:“, darunter Zeilen „- <exakter Titel> (<N> Min)“. Was auf später geschoben wird, kommt unter „Nächste Wochen:“. Übernimm Titel genau so, wie sie in den Daten stehen (mit den „…“, wenn sie welche haben), ohne „· fest“ oder „· fällig …“. Dinge mit „fest“ bleiben an ihrem Tag. Plane an keinem Tag mehr Minuten als dort „frei“ steht. Zum Verkleinern gib einfach weniger Minuten an. Nenne nur Dinge, die sich ändern oder einen Platz bekommen sollen. Erfinde keine Dinge, außer die Person bittet um neue.',
  },
  open: {
    empty: 'Nichts offen von früher.',
    was: (day: string) => `war ${day}`,
    fixedGroup: 'Fest – braucht einen neuen Tag',
    line: (days: string) => `Von ${days} ist noch etwas offen.`,
    lineSince: (day: string) => `Seit ${day} ist noch etwas offen.`,
    show: 'Ansehen',
    allToday: 'Alle auf heute',
    spread: 'Verteilen …',
    select: 'Auswählen',
    selectGroup: (day: string) => `Alle von ${day} auswählen`,
    selectGroupShort: 'Alle',
    moveSelected: 'Auf einen Tag …',
    moveManyTitle: (n: number) => (n === 1 ? 'Verschieben: 1 Ding' : `Verschieben: ${n} Dinge`),
    takeOff: 'Vom Tag nehmen',
    takeOffName: (title: string) => `Vom Tag nehmen: ${title}`,
    spreadLine: 'Was offen ist, geht auf heute oder die nächsten Tage.',
    allTodayDone: 'Alles liegt auf heute.',
    movedMany: (n: number, day: string) =>
      n === 1 ? `Liegt auf ${day}` : `${n} Dinge liegen auf ${day}`,
    takenOff: (title: string) => `${title} ist jetzt ohne Tag`,
  },
  // Planner day room 3: the pass „Einmal durchgehen“ (COPY P1–P22).
  pass: {
    title: 'Durchgehen',
    offer: 'Einiges wartet.',
    step: (n: number) => `Schritt ${n} von 3`,
    askDone: 'Was davon ist schon erledigt?',
    fresh: 'Neu dazugekommen',
    left: 'Von vorher',
    showAll: 'Alle offenen zeigen',
    onDay: 'Auf einem Tag',
    noDay: 'Noch ohne Tag',
    tick: (n: number) => `${n} abhaken`,
    skip: 'Überspringen',
    back: 'Zurück',
    askToday: 'Was ist heute dran?',
    layToday: 'Auf heute legen',
    tooMuch: 'Das ist mehr, als heute Zeit ist. Der Rest kann auf morgen.',
    askRest: 'Wohin mit dem Rest?',
    spread: 'Auf die nächsten Tage verteilen',
    leaveNoDay: 'Ohne Tag lassen',
    apply: 'Übernehmen',
    noFit: (n: number) =>
      n === 1
        ? '1 passt nicht in die nächsten Tage und bleibt, wo es ist.'
        : `${n} passen nicht in die nächsten Tage und bleiben, wo sie sind.`,
    fixed: (n: number) =>
      n === 1
        ? '1 ist fest und bleibt auf seinem Tag.'
        : `${n} sind fest und bleiben auf ihrem Tag.`,
    late: (n: number) =>
      n === 1 ? '1 steht unter „Frist vorbei“.' : `${n} stehen unter „Frist vorbei“.`,
    /** QA 7 P20: late things step 1 cannot tick (a cancellation) – named, so „Von vorher“ and „Frist vorbei“ agree. */
    lateElse: (n: number) =>
      n === 1
        ? '1 weiteres steht unter „Frist vorbei“ – erledigt wird es dort.'
        : `${n} weitere stehen unter „Frist vorbei“ – erledigt werden sie dort.`,
    onToday: 'Schon auf heute',
    doneSelected: (n: number) => `${n} erledigt`,
    pickFirst: 'Erst etwas auswählen.',
    failed: 'Das hat nicht geklappt. Nichts wurde geändert.',
    spreadDown: 'Verteilen geht gerade nicht.',
    laidToday: (n: number) => (n === 1 ? '1 Ding liegt auf heute' : `${n} Dinge liegen auf heute`),
    free: (time: string) => `${time} frei`,
    /** QA 7 P12: a day card in step 3 names the room the spread leaves, not the room before it. */
    freeAfter: (time: string) => `danach ${time} frei`,
    overAfter: (time: string) => `danach ${time} mehr als planbar`,
    tookOff: (n: number) =>
      n === 1 ? '1 Ding ist jetzt ohne Tag' : `${n} Dinge sind jetzt ohne Tag`,
    close: 'Durchgang schließen',
    newMark: 'neu',
  },
  toast: {
    planned: (days: string) => `Eingeplant: ${days}`,
    moved: (title: string, day: string) => `${title} jetzt ${day}`,
    waits: (title: string) => `${title} wartet`,
    more: (n: number) => `${n} mehr`,
    done: 'Erledigt',
    // Planner day room 3 (COPY P18, P18b, P18c): what happened, and what happened to money.
    doneNote: (note: string) => `Erledigt, ${note}.`,
    doneMany: (n: number) => `${n} erledigt.`,
    doneManyNotes: (n: number, notes: string) => `${n} erledigt, ${notes}.`,
    doneManyFailed: 'Das hat nicht geklappt. Nichts wurde abgehakt.',
    later: 'Später',
    pinned: (day: string) => `Fest am ${day}`,
    unpinned: 'Nicht mehr fest',
    laid: (day: string) => `Liegt auf ${day}`,
    /** „In den Plan …“ from ToDos without a day (todos-plan-state). */
    noDayMany: (n: number) =>
      n === 1 ? 'Liegt unter „Noch ohne Tag“' : `${n} Dinge liegen unter „Noch ohne Tag“`,
    laidLocked: (title: string, day: string) => `${title} liegt auf ${day} · fest`,
    laidOver: (day: string) => `Liegt auf ${day}. Jetzt ist mehr geplant als planbar.`,
    /** QA 7 P2: the shown day had no room, the new thing lies on the next day that has. */
    laidFull: (day: string, full: string) => `Liegt auf ${day} – ${full} ist voll`,
    dayFull: (full: string) => `${full} ist voll.`,
    overNow: 'Jetzt ist mehr geplant als planbar.',
    keptFree: (day: string) => `${day} ist frei gehalten. Liegt trotzdem dort.`,
    heldBack: (n: number) =>
      n === 1 ? '1 bleibt, wo es liegt: kein Platz' : `${n} bleiben, wo sie liegen: kein Platz`,
    excluded: 'Nicht im Plan',
    included: 'Wieder im Plan',
    markedDue: (day: string) => `Frist: ${day}`,
    unmarkedDue: 'Frist aufgehoben',
    added: 'Eingetragen',
    addedWithDue: (day: string) => `Eingetragen · Frist ${day}`,
    dayOff: (day: string) => `${day} ist frei.`,
    dayOn: (day: string) => `${day} wieder eingeplant.`,
    available: (day: string, min: string) => `${day}: ${min} verfügbar`,
    blockerAdded: 'Blocker eingetragen',
    blockerRemoved: 'Blocker entfernt',
    requested: (title: string, day: string) => `Im Plan: ${title} · ${day}`,
    requestedWaits: (title: string) => `Im Plan: ${title} · wartet`,
    weekChecked: 'Woche bestätigt.',
    window: (day: string, window: string) => `${day}: Zeitfenster ${window}`,
    windowCleared: (day: string) => `${day}: Zeitfenster wie üblich`,
    asBreak: (title: string, day: string, length: string) => `Pause ${day}: ${title} · ${length}`,
    estimate: (title: string, length: string) => `${title} dauert ${length}`,
    part: (title: string, part: string) => `${title}: ${part}`,
    partCleared: (title: string) => `${title}: ohne Tagesabschnitt`,
    off: 'Der Planer ist aus.',
  },
  add: {
    label: 'Was steht an?',
    placeholder: 'z. B. Steuer 2 Std bis Do',
    submit: 'Eintragen',
    /** The phone's capture sheet: it stays open, „Fertig“ closes it. */
    done: 'Fertig',
    logLabel: 'Eingetragen',
    undoOf: (text: string) => `Rückgängig: ${text}`,
    short: 'Ding',
    /** QA 7 P33: the desktop's filled action in the head; it brings the field into focus. */
    headAction: 'Einplanen',
    examplesLead: 'Zum Beispiel',
    examples: {
      entry: 'Steuer 2 Std bis Do',
      dayOff: 'Donnerstag frei',
      move: 'schieb Saugen auf Mi',
    },
    error: 'Das habe ich nicht gespeichert. Dein Text steht noch im Feld.',
  },
  say: {
    explain: 'Ich kann: Tag frei, Zeit je Tag, verschieben, festnageln, nicht planen.',
    missing: (query: string) => `„${query}“ finde ich nicht im Plan.`,
    fixed: (title: string) => `${title} hat eine feste Zeit und bleibt, wo es ist.`,
    ask: (a: string, b: string) => `Meinst du ${a} oder ${b}?`,
    askLabel: 'Welches ist gemeint?',
    reading: 'Einen Moment – das lokale Modell liest den Satz. Esc bricht ab.',
    localRead: 'Vom lokalen Modell gelesen – bitte prüfen.',
    discardedLocal: 'Verworfen. Noch einmal „Eintragen“ legt ein ToDo an.',
    stoppedLocal: 'Abgebrochen. Noch einmal „Eintragen“ legt ein ToDo an.',
  },
  preview: {
    label: 'Vorschau',
    moved: 'Verschoben',
    added: 'Neu im Plan',
    waits: 'Wartet',
    move: (from: string, to: string) => `${from} → ${to}`,
    from: (day: string) => `war ${day}`,
    pastDue: (day: string) => `nach der Frist ${day}`,
    /** QA 8 H2: a ToDo's own date – the ToDos' word, never „Frist“. */
    pastDueSoft: (day: string) => `nach dem Fälligkeitstag ${day}`,
    earlier: 'früher, weil Platz frei wurde',
    later: 'später, weil der Tag voll ist',
    nothing: 'Am Plan ändert sich nichts.',
    apply: 'Übernehmen',
    discard: 'Verwerfen',
    // Package 6: what a proposal finds no day for, and the offer for a thing too long for any day.
    head: 'Vorschlag – noch ist nichts verschoben.',
    noDay: 'Bleibt ohne Tag',
    tooLong: 'passt an keinen Tag am Stück',
    split: 'In Teile aufteilen …',
    splitName: (title: string) => `In Teile aufteilen: ${title}`,
    /** QA 7 P11: a proposal that changes nothing says so, and points at the weeks after the plan's days. */
    full: 'In den nächsten Wochen ist kein Platz mehr – der Vorschlag ändert nichts.',
    laterWeeks: 'Spätere Wochen ansehen',
    close: 'Schließen',
  },
  ops: {
    block: (day: string, label: string, from: string, to: string) =>
      `${day}: ${label} ${from}–${to}`,
    pin: (title: string, day: string) => `${title} festgenagelt auf ${day}`,
    earliest: (title: string, day: string) => `${title} nicht vor ${day}`,
    earliestMany: (n: number, day: string) => `${n} Dinge nicht vor ${day}`,
    priority: (title: string) => `${title} ist wichtig`,
    exclude: (title: string) => `${title} nicht planen`,
    duration: (title: string, min: string) => `${title} dauert ${min}`,
    buffer: (pct: number) => `Puffer ${pct} %`,
    replan: 'Vorschlag übernommen',
    reshuffle: 'Alles neu gemischt',
    split: (title: string) => `${title} in Teilen`,
  },
  weekLink: {
    label: 'Zeiten dieser Woche · 2 Schritte',
    dismiss: 'Für diese Woche ausblenden',
  },
  /** The daily check-in (gap review package 4, `checkIn.ts`): calm, one tip, nothing counted. */
  checkIn: {
    offer: 'Kurz einchecken? Zwei Fragen, dann passt der Tag zu dir.',
    offerNoMeds: 'Kurz einchecken? Eine Frage, dann passt der Tag zu dir.',
    open: 'Einchecken',
    notToday: 'Heute nicht',
    title: 'Wie geht es dir heute?',
    meds: 'Medikament genommen?',
    medsOptions: { taken: 'Ja', later: 'Noch nicht', none: 'Heute keins' },
    energy: 'Energie heute',
    energyOptions: { low: 'Wenig', mid: 'Mittel', high: 'Viel' },
    save: 'Fertig',
    close: 'Alles klar',
    private: 'Bleibt auf diesem Gerät. Die KI sieht es nicht.',
    tipTitle: 'Tipp für heute',
    tip: {
      low: 'Heute reicht weniger. Der Planer rechnet mit weniger Zeit – fang mit dem Kleinsten an.',
      mid: 'Ein Ding nach dem anderen. Das Nächste steht oben.',
      high: 'Guter Tag für das, was du schon länger schiebst – eins reicht.',
      medsLater: 'Leg dein Medikament dahin, wo du gleich vorbeikommst.',
    },
    lowLine: (pct: number) => `Wenig Energie: Der Planer rechnet heute mit ${pct} % deiner Zeit.`,
    change: 'Ändern',
    medsOpen: 'Medikament noch offen?',
    medsTaken: 'Genommen',
  },
  focus: {
    back: 'Zum Planer',
  },
  empty: 'Noch nichts geplant. Eine Sache reicht.',
  emptyNext: 'Schreib oben, was ansteht – oder tippe ein Beispiel an.',
  emptyNextPhone: 'Tippe auf das Plus.',
  rest: {
    link: 'Rest verteilen',
    line: 'Was heute offen ist, geht auf die nächsten Tage.',
    done: 'Auf die nächsten Tage verteilt.',
    // Planner day room 5 (COPY D3b, D4b): the evening notification opens „Tag abschließen“.
    notifyTitle: 'Tag abschließen?',
    notifyBody: 'Ansehen, was geschafft ist, und das Offene ablegen.',
    nothing: 'Für heute bleibt nur, was fest auf heute liegt.',
  },
  /** „Erinnern um“ (planner reminders): a time on a row of a day, a notification at that minute. */
  remind: {
    menu: 'Erinnern um …',
    title: (title: string) => `Erinnern an „${title}“`,
    hint: 'Um diese Uhrzeit kommt eine Erinnerung. Verpasst? Sie meldet sich alle 15 Minuten nach, höchstens 4-mal.',
    field: 'Uhrzeit',
    set: 'Erinnern',
    none: 'Keine Erinnerung',
    inMin: (min: number) => `In ${min} Min`,
    toastSet: (time: string) => `Erinnerung um ${time}.`,
    toastOff: 'Erinnerung entfernt.',
    loud: 'Deutlicher erinnern',
    loudHint: 'Auf dem Handy vibriert die Erinnerung zusätzlich.',
    /** The row's chip: „16:30“, read as „Erinnerung um 16:30“. */
    chip: (time: string) => time,
    chipLabel: (time: string) => `Erinnerung um ${time}`,
    notifyBody: (time: string) => `${time} · Planer`,
    notifyBodyMany: (time: string, n: number) => `${time} · ${n} Dinge im Planer`,
    repeatTitle: (title: string) => `Noch offen: ${title}`,
    repeatLast: 'Das war die letzte Erinnerung. Es bleibt im Planer offen.',
    moved: (time: string) => `Erinnerung jetzt um ${time}.`,
  },
  // QA 7 P15: the one word for every proposal, only where something can be distributed.
  suggest: {
    look: 'Vorschlag ansehen',
    leave: 'Lassen',
  },
  daySetup: {
    open: 'Tage einteilen',
    title: 'Tage einteilen',
    stepOf: (n: number) => `Schritt ${n} von 3`,
    thingsTitle: 'Was steht an?',
    thingsLabel: 'Eine Zeile je Ding',
    thingsHint:
      'Zum Beispiel „Bude aufräumen“, „Bericht bis So“ oder „Pause 2 Std“. Leer lassen geht auch.',
    things: (n: number) => (n === 1 ? '1 Ding kommt dazu' : `${n} Dinge kommen dazu`),
    timeTitle: 'Wie viel Zeit hast du?',
    timeIntro: 'Gilt nur für diese drei Tage.',
    timeOn: (day: string) => `Zeit am ${day}`,
    noTime: 'keine Zeit',
    current: (value: string) => `Bisher ${value}`,
    previewTitle: 'So sieht dein Plan aus',
    next: 'Weiter',
    back: 'Zurück',
    dayEndLink: 'Tagesende festlegen',
    dayEndLabel: 'Tagesende',
    dayEndNone: 'keins',
    dayEndHint: 'Gilt für jeden Tag. Eine halbe Stunde vorher sagt es der Planer.',
    dayEndSet: (time: string) => `Tagesende ${time}, für jeden Tag`,
    dayEndCleared: 'Kein Tagesende mehr',
    eventsFill: 'Termine an diesem Tag füllen diese Zeit schon.',
  },
  chips: {
    proposal: (day: string) => `Vorschlag: ${day}`,
    proposalDue: (day: string, due: string) => `Vorschlag: ${day} · Frist ${due}`,
    take: 'Übernehmen',
    takeName: (title: string, day: string) => `Übernehmen: ${title} auf ${day}`,
    inTodos: (day: string) => `In ToDos: ${day}`,
    place: 'Hierher legen',
    todoList: 'In ToDos',
    placeName: (title: string, day: string) => `Hierher legen: ${title} auf ${day}`,
  },
  spread: {
    line: 'Was nicht fest ist, geht auf diesen oder spätere Tage.',
    done: 'Verteilt.',
    /** QA 7 P27: what stays, and where; without one day (the tab „Noch offen“) on its own day. */
    fixed: (n: number, day?: string) =>
      day
        ? n === 1
          ? `1 bleibt am ${day}`
          : `${n} bleiben am ${day}`
        : n === 1
          ? '1 bleibt an seinem Tag'
          : `${n} bleiben an ihrem Tag`,
  },
  chip: {
    title: (planned: string, n: number) =>
      `Plan · ${planned} · ${n === 1 ? '1 Ding' : `${n} Dinge`}`,
    untitled: 'Im Plan',
  },
  widget: {
    today: (free: string) => `Heute · ${free} frei`,
    todayFull: 'Heute · voll',
    todayOff: 'Heute · Ruhetag',
    todayNoTime: 'Heute · keine freie Zeit',
    day: (day: string, free: string) => `${day} · ${free} frei`,
    dayFull: (day: string) => `${day} · voll`,
    dayOff: (day: string) => `${day} · Ruhetag`,
    dayNoTime: (day: string) => `${day} · keine freie Zeit`,
    planned: (min: string) => `${min} geplant`,
    nothing: 'nichts geplant',
    over: (min: string) => `${min} mehr als planbar`,
    until: (day: string, planned: string, free: string) =>
      `Bis ${day}: ${planned} geplant · ${free} frei`,
  },
  check: {
    title: 'Zeiten dieser Woche',
    intro: 'Stimmt die Zeit je Tag? Bestätigen reicht – ändern geht je Tag.',
    confirm: 'Passt so',
    biggest: 'Die drei größten Dinge',
    template: 'Vorlage für die Woche',
    templates: { work: 'Arbeitswoche', vacation: 'Urlaub', sick: 'Krank' },
    done: {
      work: 'Arbeitswoche eingetragen – die übliche Zeit je Tag.',
      vacation: 'Urlaub eingetragen – alles wartet ruhig.',
      sick: 'Ruh dich aus – der Plan bleibt, wie er liegt.',
    },
  },
  /** A row's links and its main action (planner hub K1b, CONCEPT-COPY „Chips“, „Lead actions“). */
  links: {
    fromMail: 'Aus Mail',
    dunning: 'Zur Mahnung',
    invoice: 'Zur Rechnung',
    event: 'Zum Termin',
    todo: 'Zum ToDo',
    other: 'Verknüpft',
    gone: 'Gibt es nicht mehr.',
    elsewhere: 'Nicht auf diesem Gerät.',
    browser: 'Im Browser öffnen',
    name: (word: string, label: string) => `${word}: ${label}`,
    stateName: (word: string, label: string, state: string) => `${word}: ${label} · ${state}`,
    group: 'Verknüpft',
    groupCount: (n: number) => `Verknüpft · ${n}`,
    actionName: (action: string, title: string) => `${action}: ${title}`,
  },
} as const;

/** Shape of these texts in every language. */
export type PlannerStrings = Shape<typeof dePlanner>;

/** `planner` page texts in the current language (catalog part `planner`, then German). */
export const tPlanner: typeof dePlanner = localizeArea(dePlanner, 'planner');
