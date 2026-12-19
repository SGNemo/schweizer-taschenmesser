import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';
import { plural } from '@/core/i18n/format';

/**
 * German source of the `calendar` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `year`, `holidayRegions`, `allDay`, `agenda`) stay in `t.calendar` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/calendar.ts`.
 */
export const deCalendar = {
  dayLabel: (day: string, n: number) =>
    n === 0 ? day : n === 1 ? `${day}, 1 Eintrag` : `${day}, ${n} Einträge`,
  title: 'Kalender',
  today: 'Heute',
  month: 'Monat',
  week: 'Woche',
  day: 'Tag',
  overlaps: 'Überschneidet sich mit einem anderen Termin',
  asTodo: 'Als ToDo merken',
  asTodoDone: 'Als ToDo gemerkt.',
  /** The ToDos that link to an event, in its editor (planner hub S5, P52). */
  preparation: {
    label: 'Vorbereitung',
    open: (title: string) => `Vorbereitung öffnen: ${title}`,
    done: 'erledigt',
    /** A5 (planner hub 2, package 9): the panel's second head. */
    after: 'Danach',
    /** A tick line's name in the planner's panel. */
    tick: (title: string) => `„${title}“ abhaken`,
  },
  skipOccurrence: (date: string) => `Nur den Termin am ${date} entfernen`,
  /** Saving or deleting a series opened from a later day: which days the change is for. */
  seriesScope: {
    saveQuestion: (date: string) =>
      `Der Termin am ${date} gehört zu einer Serie. Was soll sich ändern?`,
    deleteQuestion: (date: string) =>
      `Der Termin am ${date} gehört zu einer Serie. Was soll gelöscht werden?`,
    only: 'Nur diesen',
    following: 'Diesen und folgende',
    all: 'Alle',
  },
  movedToast: 'Termin verschoben.',
  dragRecurring: 'Wiederkehrende Termine änderst du im Editor.',
  calendars: {
    group: 'Kalender',
    manage: 'Kalender verwalten',
    add: 'Kalender hinzufügen',
    edit: 'Kalender bearbeiten',
    name: 'Name',
    colour: 'Farbe',
    colourN: (n: number) => `Farbe ${n}`,
    field: 'Kalender',
    none: 'Kein Kalender',
    empty:
      'Noch kein eigener Kalender. Lege zum Beispiel „Arbeit“ und „Familie“ an, dann kannst du sie einzeln ein- und ausblenden.',
    deleteHint: 'Beim Löschen bleiben die Termine erhalten; sie gehören dann zu keinem Kalender.',
    shown: 'sichtbar',
    hidden: 'ausgeblendet',
    /** The dialog's switch per calendar (its name is beside it). */
    show: (name: string) => `${name} zeigen`,
    /** QA 8 K1: the quiet line under grid or list while calendars are hidden. */
    hiddenCount: (n: number) =>
      plural(n, { one: '# Kalender ausgeblendet', other: '# Kalender ausgeblendet' }),
    showAll: 'Zeigen',
    /** The page menu's entry on the phone; opens the calendars' dialog. */
    menu: 'Kalender …',
  },
  weekNoShort: 'KW',
  agendaEmpty: 'In diesem Zeitraum ist nichts geplant – mit „Termin eintragen“ legst du einen an.',
  /** A month line names its calendar in words (tooltip, screen reader). */
  inCalendar: (name: string) => `Kalender ${name}`,
  /** The one verb of an empty day or an empty agenda. */
  emptyAction: 'Termin eintragen',
  holidayLabel: 'Feiertag',
  holidays: {
    newYear: 'Neujahr',
    epiphany: 'Heilige Drei Könige',
    womensDay: 'Internationaler Frauentag',
    goodFriday: 'Karfreitag',
    easterSunday: 'Ostersonntag',
    easterMonday: 'Ostermontag',
    labourDay: 'Tag der Arbeit',
    ascension: 'Christi Himmelfahrt',
    whitSunday: 'Pfingstsonntag',
    whitMonday: 'Pfingstmontag',
    corpusChristi: 'Fronleichnam',
    swissNationalDay: 'Bundesfeier',
    assumption: 'Mariä Himmelfahrt',
    childrensDay: 'Weltkindertag',
    unityDay: 'Tag der Deutschen Einheit',
    austriaNationalDay: 'Nationalfeiertag (Österreich)',
    reformationDay: 'Reformationstag',
    allSaints: 'Allerheiligen',
    repentance: 'Buß- und Bettag',
    immaculate: 'Mariä Empfängnis',
    christmas: '1. Weihnachtstag',
    boxingDay: '2. Weihnachtstag',
  },
  view: 'Ansicht',
  prev: 'Zurück',
  next: 'Weiter',
  newEvent: 'Termin eintragen',
  /** Head without an appointment left today (Sven's shot: the head looked empty): what is next, or one step. */
  /** QA 7 K3: the unit beside „0“ when no appointment is left today; the context says what comes next. */
  headFree: {
    today: 'Termine heute',
    rest: 'weitere heute',
    next: (when: string, title: string) => `Als Nächstes: ${when} · ${title}`,
    nextDay: (when: string) => `Als Nächstes: ${when}`,
    none: 'Zwei Wochen frei.',
  },
  endsAt: (time: string) => `bis ${time}`,
  recent: 'Wie zuletzt',
  editEvent: 'Termin bearbeiten',
  start: 'Beginn',
  end: 'Ende',
  location: 'Ort',
  showOnMap: 'Auf der Karte zeigen',
  saveAsPlace: 'Als Ort merken',
  nothing: 'Noch nichts geplant.',
  endBeforeStart: 'Das Ende darf nicht vor dem Beginn liegen.',
  /** Beside the end time of an appointment over midnight (QA 8 F4). */
  endsNextDay: 'Endet am nächsten Tag',
  more: (n: number) => `+${n} weitere`,
  allDayRow: 'Ganztägig und ohne Uhrzeit',
  timeGrid: 'Zeitraster',
  hoursRegion: 'Stunden des Tages',
  widgetEmpty: 'Nichts geplant.',
  stageBody: (minutes: number, time: string) =>
    (minutes >= 1440
      ? minutes === 1440
        ? 'Morgen'
        : `In ${Math.round(minutes / 1440)} Tagen`
      : minutes >= 60
        ? `In ${Math.round(minutes / 60)} Std`
        : `In ${minutes} Min`) + ` · ${time}`,
  followUpTitle: (title: string) => `Noch offen: ${title}`,
  followUpLast: 'Das war die letzte Erinnerung. Sie bleibt in der Glocke.',
  untilNext: {
    empty: 'Heute ist nichts mehr geplant.',
    off: 'Die Zeit bis zum nächsten Termin ist ausgeschaltet.',
  },
  /** „Losgehen“: travel time at an appointment, the notice to leave and the waiting line until then. */
  leave: {
    travel: 'Wegzeit',
    travelNone: 'Keine',
    travelOption: (m: number) =>
      m < 60 ? `${m} Min` : m % 60 ? `${Math.floor(m / 60)} Std ${m % 60}` : `${m / 60} Std`,
    /** Under the field: when the app will say „Zeit zum Losgehen“. */
    editorHint: (at: string, buffer: number) =>
      buffer > 0 ? `Losgehen um ${at}, mit ${buffer} Min Puffer.` : `Losgehen um ${at}.`,
    editorHintOff: 'Der Hinweis zum Losgehen ist in den Einstellungen ausgeschaltet.',
    summary: (travel: string) => `Weg ${travel}`,
    /** Notification at the leave time. */
    title: (title: string) => `Zeit zum Losgehen: ${title}`,
    body: (time: string, travel: number) => `Termin um ${time}, ${travel} Min Weg.`,
    /** Widget and head: context of the next appointment. */
    at: (at: string) => `Losgehen ${at}`,
    now: 'Zeit zum Losgehen',
    /** The waiting line until it is time to go. */
    fitsTask: 'Passt noch rein:',
    fitsStep: (m: number) => `Passt noch rein: etwas für ${m} Min.`,
    fitsNothing: 'Zeit zum Fertigmachen.',
    goLine: (travel: number) => `Jetzt losgehen, der Weg dauert ${travel} Min.`,
  },
  reminders: {
    title: 'Erinnerungen',
    add: 'Erinnerung eintragen',
    /** The noun on the phone's plus ("Erinnerung eintragen"). */
    short: 'Erinnerung',
    edit: 'Erinnerung bearbeiten',
    empty: 'Noch keine Erinnerungen.',
    emptyAction: 'Erinnerung eintragen',
    next: 'Nächste',
    /** A reminder that notifies exactly once at its time (from the quick capture), shown on its row. */
    once: 'einmal',
    ended: 'Beendet',
    paused: 'Pausiert',
    active: 'Aktiv',
    markDone: 'Erledigt',
    intake: 'Einnahme (Antwort „Genommen“)',
    markedDone: 'Erinnerung erledigt.',
    pause: 'Pausieren',
    resume: 'Wieder einschalten',
    pausedToast: 'Pausiert.',
    resumedToast: 'Wieder eingeschaltet.',
    widgetEmpty: 'Keine anstehenden Erinnerungen.',
    ringNone: 'Nichts in den nächsten 24 Stunden.',
    ringIn: (minutes: number) =>
      minutes < 1
        ? 'jetzt'
        : minutes < 60
          ? `in ${minutes} Min`
          : `in ${Math.floor(minutes / 60)} Std${minutes % 60 ? ` ${minutes % 60} Min` : ''}`,
    ringLabel: (when: string) => `Nächste Erinnerung ${when}`,
    clearDone: 'Erledigte entfernen',
    clearedToast: (n: number) =>
      n === 1 ? '1 Erinnerung entfernt.' : `${n} Erinnerungen entfernt.`,
  },
  notify: {
    label: 'Erinnern',
    rowLabel: 'Erinnern',
    extra: 'Zusätzlich erinnern',
    noneShort: 'Keine',
    hourShort: '1 h',
    dayShort: '1 Tag',
    other: 'Andere Zeit',
    remember: 'Als Vorgabe merken',
    permissionMissing:
      'Benachrichtigungen sind noch nicht erlaubt, die Erinnerung bliebe deshalb aus.',
    permissionDenied:
      'Benachrichtigungen sind blockiert. Erlaube sie in den System- oder Browser-Einstellungen, sonst bleibt die Erinnerung aus.',
    allow: 'Erlauben',
    hintOff: 'Nicht mehr zeigen',
    none: 'Nicht erinnern',
    atStart: 'Zum Beginn',
    minutes: (n: number) => `${n} Minuten vorher`,
    hour: '1 Stunde vorher',
    day: '1 Tag vorher',
  },
  /** Beside "Mehr Felder" in the dialog of a new appointment: what the folded fields will save. */
  moreSummary: {
    once: 'Einmalig',
    noReminder: 'Ohne Erinnerung',
    reminder: (lead: string) => `Erinnerung: ${lead}`,
  },
  tabsLabel: 'Bereich',
  /** Not "Kalender": h1 and the active module pill already say that (M8, UI audit 2026-11). */
  tabCalendar: 'Termine',
  tabReminders: 'Erinnerungen',
  kinds: {
    event: 'Termin',
    task: 'ToDo',
    reminder: 'Erinnerung',
    invoice: 'Rechnung',
    subscription: 'Abo',
    cancel: 'Kündigung',
    birthday: 'Geburtstag',
    end: 'Vertragsende',
    expiry: 'Ablauf',
    external: 'Extern',
    plan: 'Plan',
    training: 'Training',
    gift: 'Geschenk',
    trial: 'Probezeit',
  } as Record<string, string>,
  /** Badge of a deadline whose day passed, one word per kind (not "Ablauf · Überfällig"). */
  overdueKinds: {
    invoice: 'Rechnung überfällig',
    expiry: 'Abgelaufen',
  } as Record<string, string>,
  planLink: 'Plan',
  /** QA 8 K1, phone: „Plan“ is an entry of the page menu, not a view. */
  planMenu: 'Im Planer ansehen',
  /** The page menu's export of the own events as one `.ics` file (ROADMAP M2). */
  exportIcs: {
    menu: 'Termine exportieren (.ics)',
    fileTitle: 'Nemo Kalender',
    saved: (n: number) =>
      plural(n, { one: '# Termin gespeichert.', other: '# Termine gespeichert.' }),
    empty: 'Noch keine eigenen Termine zum Exportieren.',
    fileName: (day: string) => `nemo-kalender-${day}.ics`,
    failed: 'Die Datei konnte nicht gespeichert werden. Bitte noch einmal versuchen.',
  },
  /** QA 8 K2, phone: the title opens this sheet; it replaces the year view there. */
  monthPicker: {
    open: 'Monat wählen',
    title: 'Monat wählen',
    months: 'Monate',
    prevYear: 'Voriges Jahr',
    nextYear: 'Nächstes Jahr',
  },
  /** A day's name ends with „heute“ when it is today. */
  todayMark: 'heute',
  stripLabel: 'Tage der Woche',
  /** The chosen day's heading under the week strip. */
  dayCount: (n: number) => plural(n, { one: '# Eintrag', other: '# Einträge' }),
  external: {
    title: 'Externer Termin',
    readOnly:
      'Dieser Termin kommt aus einem externen Kalender. Ändere ihn dort; hier ist er nur lesbar.',
    open: 'Im Kalender-Dienst öffnen',
    from: (source: string) => `Quelle: ${source}`,
    sources: { google: 'Google Kalender', ics: 'Kalender-Abo (ICS)' } as Record<string, string>,
    note: 'Notiz',
  },
} as const;

/** Shape of these texts in every language. */
export type CalendarStrings = Shape<typeof deCalendar>;

/** `calendar` page texts in the current language (catalog part `calendar`, then German). */
export const tCalendar: typeof deCalendar = localizeArea(deCalendar, 'calendar');
