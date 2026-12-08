import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `todos` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `estimateAbout`) stay in `t.todos` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/todos.ts`.
 */
export const deTodos = {
  /** The lake on the ToDos page (pictures round 2, COPY §2): the link at the end of the caption, to the tab „Erledigt“. */
  picture: { link: 'Erledigt ansehen' },
  /** Bald view while the planner is on: the planner put the thing on this day. */
  inPlan: (day: string) => `im Plan: ${day}`,
  /** Where a task stands in the plan (todos-plan-state): marks, filter, „In den Plan …“ – the planner's words. */
  plan: {
    today: 'heute',
    locked: (label: string) => `${label} · fest`,
    passed: (day: string) => `im Plan: war ${day}`,
    unplanned: 'noch nicht im Plan',
    excluded: 'nicht im Plan',
    showIn: 'Im Planer zeigen',
    filter: 'Stand im Plan',
    filters: { all: 'Alle', unplanned: 'Noch nicht im Plan', planned: 'Im Plan' },
    filterEmpty: 'Hier ist gerade nichts.',
    action: 'In den Plan …',
    title: (title: string) => `In den Plan: ${title}`,
    titleMany: (n: number) => (n === 1 ? 'In den Plan: 1 Aufgabe' : `In den Plan: ${n} Aufgaben`),
    hint: 'Es liegt dann an diesem Tag. Sonst bewegt sich nichts.',
    days: 'Tag',
    tomorrow: 'Morgen',
    date: 'Datum',
    onDate: 'Auf diesen Tag',
    noDay: 'Noch ohne Tag',
    noDayHint: 'Ohne Tag liegt es im Planer unter „Noch ohne Tag“.',
    select: 'Auswählen',
    selectAll: 'Alle auswählen',
  },
  title: 'ToDos',
  /** The head's action on the desktop. */
  newTask: 'Aufgabe eintragen',
  /** The noun on the phone's plus ("Aufgabe eintragen"). */
  addShort: 'Aufgabe',
  addPlaceholder: 'Neue Aufgabe …',
  addHint: 'Datum und Dauer kannst du mitschreiben, zum Beispiel „morgen 15 min“.',
  markedDone: 'Als erledigt markiert.',
  markedOpen: 'Wieder geöffnet.',
  taskDeleted: 'ToDo gelöscht.',
  changed: 'ToDo geändert.',
  noDue: 'Ohne Datum',
  empty: 'Nichts zu tun – gut so.',
  emptyAction: 'Aufgabe eintragen',
  someday: 'Irgendwann',
  views: {
    label: 'Ansicht',
    all: 'Alle',
    today: 'Heute',
    soon: 'Demnächst',
    someday: 'Irgendwann',
    done: 'Erledigt',
    board: 'Board',
  },
  board: {
    empty: 'Hier ist nichts.',
    wasDue: (date: string) => `war am ${date} fällig`,
    moveTo: (view: string) => `Verschieben nach ${view}`,
    hint: 'Karte ziehen oder „⋯“ nutzen.',
    /** The board's sideways scroll area (a keyboard stop, so the arrows scroll it). */
    label: 'Board-Spalten',
  },
  tags: {
    label: 'Tags',
    hint: 'Mit Komma trennen, z. B. haus, garten',
    filter: 'Nach Tag filtern',
    all: 'Alle Tags',
  },
  checklist: {
    title: 'Checkliste',
    add: 'Punkt hinzufügen',
    remove: (text: string) => `${text} entfernen`,
    progress: (done: number, total: number) => `${done} von ${total}`,
    ticked: (text: string) => `„${text}“ abgehakt.`,
    reopened: (text: string) => `„${text}“ wieder offen.`,
  },
  links: {
    title: 'Verknüpft',
    kinds: { note: 'Notiz', mail: 'Mail', invoice: 'Rechnung', event: 'Termin' },
    open: (label: string) => `${label} öffnen`,
    remove: (label: string) => `${label} entfernen`,
    gone: 'Gibt es nicht mehr.',
    removeGone: 'Entfernen',
    removed: 'Verknüpfung entfernt.',
    elsewhere: 'Nicht auf diesem Gerät.',
    inBrowser: 'Im Browser öffnen',
  },
  startDate: 'Beginnt am',
  startHint: 'Bis dahin steht die Aufgabe unter „Demnächst“.',
  startsOn: (date: string) => `ab ${date}`,
  moveTomorrow: 'Auf morgen',
  /** T7: the rows' swipes, said once on a touch screen. */
  swipeHint: {
    text: 'Tipp: Nach rechts wischen hakt ab, nach links legt auf morgen.',
    ok: 'Verstanden',
  },
  allToday: 'Alle auf heute',
  allTodayDone: (n: number) =>
    n === 1 ? '1 ToDo auf heute gelegt.' : `${n} ToDos auf heute gelegt.`,
  project: 'Projekt',
  projectHint: 'Zeigt den Fortschritt aus den erledigten Aufgaben.',
  projectProgress: (done: number, total: number) => `${done} von ${total} erledigt`,
  todayCard: {
    label: 'Heute',
    /** T6: the row's ⋯ – tick the suggested task. */
    markDone: 'Erledigt',
    /** T6: the name of its ⋯ – its own words, never mistaken for a row's „Weitere Aktionen“. */
    menu: (title: string) => `Mehr zu „${title}“`,
    /** The context line under the head's number names it: "heute" or "heute · etwa 45 Min". */
    detail: (minutes: number) => (minutes > 0 ? `heute · etwa ${minutes} Min` : 'heute'),
    count: (n: number) => (n === 0 ? 'Nichts offen' : n === 1 ? '1 Aufgabe' : `${n} Aufgaben`),
    minutes: (m: number) => `etwa ${m} Min`,
    next: (title: string) => `Als Nächstes: ${title}`,
    done: 'Alles für heute erledigt.',
    nothing: 'Für heute ist nichts eingetragen.',
    /** C22: the accessible name of the head's buttons says which task they act on ("Anfangen: Steuer"). */
    named: (action: string, title: string) => `${action}: ${title}`,
    /** T1: today's ring on the stage: what is ticked off of what lay on the day (a count, never a goal missed). */
    ring: (done: number, total: number) => `${done} von ${total} heute erledigt`,
  },
  somedayLabel: 'Irgendwann (nicht in den offenen Listen zeigen)',
  allOpen: 'Alle offenen',
  newList: 'Neue Liste',
  listName: 'Listenname',
  renameList: 'Liste umbenennen',
  moreOptions: 'Weitere Optionen',
  added: 'ToDo hinzugefügt.',
  listGroup: 'Liste',
  moveToday: 'Auf heute',
  /** T1: the row's „Auf heute“ / „Auf morgen“ names the task it acts on (the button shows on hover and selection only). */
  moveTodayNamed: (title: string) => `Auf heute: ${title}`,
  moveTomorrowNamed: (title: string) => `Auf morgen: ${title}`,
  /** T1: a list as a hue dot (rows of „Alle“, board cards); the name is its text for a screen reader and under „Aufgeräumt“. */
  listDot: (name: string) => `Liste: ${name}`,
  /** T1: the priority mark at the tick, said in words. */
  priorityMark: (word: string) => `Priorität: ${word}`,
  showingList: (name: string) => `Liste: ${name}`,
  deleteList: 'Liste löschen',
  deleteListHint: 'Die Liste und alle ihre Aufgaben werden gelöscht.',
  inbox: 'Eingang',
  list: 'Liste',
  priority: 'Priorität',
  prio: ['Keine', 'Niedrig', 'Mittel', 'Hoch'],
  due: 'Fällig am',
  sort: {
    title: 'Eingang sortieren',
    open: (n: number) =>
      n === 1 ? 'Eingang sortieren · 1 Ding' : `Eingang sortieren · ${n} Dinge`,
    hint: (n: number) =>
      n === 1
        ? '1 Aufgabe liegt im Eingang, noch in keiner Liste.'
        : `${n} Aufgaben liegen im Eingang, noch in keiner Liste.`,
    progress: (n: number, total: number) => `${n} von ${total}`,
    today: 'Für heute',
    skip: 'Überspringen',
    toList: 'In eine Liste',
    pickList: 'Liste wählen …',
    done: 'Schon erledigt',
    remove: 'Löschen',
    empty: 'Der Eingang ist leer. Gut gemacht.',
    skippedLeft: (n: number) =>
      n === 1 ? '1 Ding hast du übersprungen.' : `${n} Dinge hast du übersprungen.`,
    again: 'Nochmal ansehen',
    close: 'Fertig',
  },
  digestTitle: (n: number) => (n === 1 ? 'Heute: 1 ToDo' : `Heute: ${n} ToDos`),
  dueTime: 'Uhrzeit der Frist (optional)',
  dueAt: (day: string, time: string) => `${day}, ${time}`,
  dueRemind: 'Erinnern: 1 Std vorher',
  dueRemindHint: 'Eine Benachrichtigung je Frist.',
  dueRemindPermissionMissing:
    'Benachrichtigungen sind noch nicht erlaubt, die Erinnerung bliebe deshalb aus.',
  dueRemindPermissionDenied:
    'Benachrichtigungen sind blockiert. Erlaube sie in den System- oder Browser-Einstellungen, sonst bleibt die Erinnerung aus.',
  dueRemindAllow: 'Erlauben',
  dueRemindTitle: (time: string, title: string) => `Bis ${time}: ${title}`,
  dueRemindBody: (time: string) => `Die Frist ist um ${time}.`,
  estimate: 'Dauer',
  estimateNone: 'Offen',
  estimateMin: (n: number) => `${n} Min`,
  planned: 'Geplant für',
  planToday: 'Für heute einplanen',
  planClear: 'Nicht einplanen',
  /** The detail panel of the wide page (master–detail). */
  detail: { label: 'Aufgabe im Detail', starts: 'Beginnt am', streak: 'Wiederholung' },
  subtasks: 'Unteraufgaben',
  addSubtask: 'Unteraufgabe hinzufügen',
  editTask: 'Aufgabe bearbeiten',
  showDone: 'Erledigte anzeigen',
  overdue: 'Überfällig',
  openCount: (n: number) => (n === 1 ? '1 offene Aufgabe' : `${n} offene Aufgaben`),
  progress: (done: number, total: number) => `${done}/${total}`,
} as const;

/** Shape of these texts in every language. */
export type TodosStrings = Shape<typeof deTodos>;

/** `todos` page texts in the current language (catalog part `todos`, then German). */
export const tTodos: typeof deTodos = localizeArea(deTodos, 'todos');
