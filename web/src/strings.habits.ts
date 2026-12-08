import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `habits` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.habits` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/habits.ts`.
 */
export const deHabits = {
  title: 'Gewohnheiten',
  /** The detail panel of the wide page. */
  detail: { label: 'Gewohnheit im Detail' },
  tabs: { label: 'Ansicht', today: 'Heute', history: 'Verlauf', archive: 'Archiv' },
  empty: 'Noch keine Gewohnheiten.',
  add: 'Gewohnheit eintragen',
  addFirst: 'Erste Gewohnheit eintragen',
  edit: 'Gewohnheit bearbeiten',
  form: {
    name: 'Name',
    kind: 'Art',
    yesno: 'Ja/Nein',
    count: 'Zahl',
    target: 'Ziel pro Tag',
    unit: 'Einheit (z. B. Gläser)',
    period: 'Rhythmus',
    day: 'Täglich',
    week: 'Mehrmals pro Woche',
    weeklyTimes: 'Mal pro Woche',
    weekdays: 'Wochentage',
    weekdaysHint: 'Keine Auswahl = jeden Tag.',
    reminder: 'Erinnerung',
    reminderOff: 'Aus',
    reminderTime: 'Zu einer Uhrzeit',
    reminderWindow: 'Im Zeitfenster',
    at: 'Uhrzeit',
    from: 'Von',
    to: 'Bis',
    every: 'Alle (Minuten)',
    reminderHint:
      'Im Zeitfenster erinnert die App, bis das Tagesziel erreicht ist – danach nicht mehr.',
    templates: 'Vorlagen',
    keepFree: 'Zeit im Plan freihalten',
    keepFreeNone: 'keine',
    keepFreeOther: 'Andere Dauer …',
    // Planner day room 2b (COPY G8): the goal's turns stand in the plan's routines group.
    inPlan: 'Im Plan zeigen',
    inPlanHint: 'Steht bei den Routinen des Tages und lässt sich dort am jeweiligen Tag abhaken.',
    keepFreeMinutes: 'Minuten (5–240)',
    keepFreeRange: 'Bitte eine Dauer von 5 bis 240 Minuten eintragen.',
    keepFreeHint: 'Der Planer hält diese Zeit an den geplanten Tagen frei.',
  },
  templates: {
    water: { name: 'Wasser trinken', unit: 'Gläser' },
    walk: { name: 'Spazieren gehen', unit: '' },
    stretch: { name: 'Dehnen', unit: '' },
    pill: { name: 'Medikament nehmen', unit: '' },
  },
  today: {
    progress: (n: number, target: number, unit?: string) =>
      `${n} von ${target}${unit ? ` ${unit}` : ''}`,
    done: 'Geschafft',
    minus: '−1',
    markDone: 'Erledigt',
    rest: 'Pausentag',
    restOn: 'Pausentag: heute zählt nicht.',
    restOff: 'Pausentag aufheben',
    /** The toasts of a tap on the ring (G1: the ring is the button, "Rückgängig" in the toast). */
    counted: (name: string, n: number, target: number, unit?: string) =>
      `${name}: ${n} von ${target}${unit ? ` ${unit}` : ''}`,
    doneFor: (name: string) => `${name}: geschafft`,
    openAgain: (name: string) => `${name}: wieder offen`,
    /** The rhythm chip of a tile. */
    daily: 'Täglich',
    perWeek: (n: number) => `${n} × pro Woche`,
    plusFor: (name: string) => `+1 ${name}`,
    /** The ring's name on a counted habit: it holds the count the ring shows (axe: label in name). */
    plusNow: (name: string, n: number, target: number, unit?: string) =>
      `+1 ${name}, jetzt ${n} von ${target}${unit ? ` ${unit}` : ''}`,
    minusFor: (name: string) => `−1 ${name}`,
    nothing: 'Heute ist nichts geplant.',
  },
  history: {
    /** G1: the week of all habits (rows = habits, columns = days) above the single habit's year. */
    week: 'Die Woche',
    thisWeek: 'Diese Woche',
    range: (from: string, to: string) => `${from} – ${to}`,
    prevWeek: 'Woche davor',
    nextWeek: 'Woche danach',
    single: 'Eine Gewohnheit',
    pick: 'Gewohnheit',
    last30: 'Letzte 30 Tage',
    ofDays: (done: number, of: number) => `${done} von ${of} geplanten Tagen`,
    ofWeeks: (done: number, of: number) => `${done} von ${of} Wochen geschafft`,
    perWeekday: 'Pro Wochentag',
    best: (n: number) => `Längste Serie: ${n}`,
    grid: 'Das letzte Jahr, eine Spalte pro Woche',
    legend: {
      done: 'Geschafft',
      partial: 'Teilweise',
      open: 'Offen',
      rest: 'Pausentag',
      off: 'Nicht geplant',
    },
    noData: 'In diesem Zeitraum zählt noch nichts.',
    afterWeek:
      'Nach der ersten Woche zeigt sich hier, wie es läuft. Bis dahin zählt jeder Tag für sich.',
    cell: (date: string, state: string, count: number) =>
      `${date}: ${state}${count > 0 ? `, ${count}` : ''}`,
  },
  archive: {
    empty: 'Nichts archiviert.',
    archived: 'Archiviert.',
    restored: 'Wieder aktiv.',
    archiveAction: 'Archivieren',
    restoreAction: 'Wiederherstellen',
  },
  notify: {
    body: (n: number, target: number, unit?: string) =>
      `${n} von ${target}${unit ? ` ${unit}` : ''}`,
  },
  widget: {
    summary: (done: number, of: number) => `${done} von ${of} geschafft`,
    detail: (n: number, target: number, unit?: string) =>
      `${n} von ${target}${unit ? ` ${unit}` : ''}`,
    plusFor: (name: string) => `+1 ${name}`,
    empty: 'Noch keine Gewohnheiten.',
    addAction: 'Gewohnheit eintragen',
  },
  head: {
    label: 'Heute',
    value: (done: number, of: number) => `${done}/${of}`,
    none: 'Nichts geplant',
  },
} as const;

/** Shape of these texts in every language. */
export type HabitsStrings = Shape<typeof deHabits>;

/** `habits` page texts in the current language (catalog part `habits`, then German). */
export const tHabits: typeof deHabits = localizeArea(deHabits, 'habits');
