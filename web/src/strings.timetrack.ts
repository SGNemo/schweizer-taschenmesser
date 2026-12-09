import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `timetrack` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.timetrack` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/timetrack.ts`.
 */
export const deTimetrack = {
  /** The noun on the phone's plus ("Zeit eintragen") and the detail panel of the wide page. */
  entryShort: 'Zeit',
  detail: {
    label: 'Zeiteintrag im Detail',
    time: 'Von – bis',
    breakTime: 'Pause',
    jobToday: 'Projekt heute',
  },
  title: 'Zeiterfassung',
  tabs: { label: 'Ansicht', today: 'Heute', report: 'Auswertung', jobs: 'Projekte' },
  add: 'Zeit eintragen',
  edit: 'Eintrag bearbeiten',
  start: 'Start',
  stop: 'Stopp',
  pause: 'Pause',
  resume: 'Weiter',
  paused: 'Pausiert',
  running: 'Läuft',
  idleNow: 'Nichts läuft.',
  startFor: (name: string) => `${name} starten`,
  startedToast: (name: string) => `Läuft: ${name}`,
  stoppedToast: (minutes: number) => `Gestoppt: ${minutes} Min`,
  noJob: 'Ohne Projekt',
  noClient: 'Ohne Kunde',
  today: 'Heute',
  todayTotal: (duration: string) => `Heute: ${duration}`,
  since: (time: string) => `seit ${time}`,
  noSessions: 'Heute noch keine Zeit erfasst.',
  emptyJobs: 'Noch keine Projekte. Lege eins an, dann startest du die Zeit mit einem Klick.',
  form: {
    job: 'Projekt',
    date: 'Datum',
    start: 'Beginn',
    end: 'Ende',
    endDate: 'Enddatum (wenn es über Mitternacht ging)',
    breakMin: 'Pause (Minuten)',
    note: 'Notiz',
    /** QA 8 F4: the end is not after the start on the same day. */
    endBeforeStart:
      'Das Ende muss nach dem Beginn liegen. Ging es über Mitternacht, trag unten das Enddatum ein.',
    /** The end day lies before the start day. */
    endDayBeforeStart: 'Das Enddatum liegt vor dem Datum des Beginns.',
  },
  job: {
    add: 'Projekt eintragen',
    /** The noun on the phone's plus while "Projekte" is shown. */
    short: 'Projekt',
    edit: 'Projekt bearbeiten',
    name: 'Name',
    client: 'Kunde',
    newClient: 'Neuer Kunde (Name)',
    rate: 'Stundensatz (€)',
    billable: 'Abrechenbar',
    colour: 'Farbe',
    colourN: (n: number) => `Farbe ${n}`,
    archive: 'Archivieren',
    archived: 'Archiviert.',
    restore: 'Wiederherstellen',
    rateLine: (rate: string) => `${rate} pro Stunde`,
    notBillable: 'nicht abrechenbar',
  },
  report: {
    week: 'Woche',
    month: 'Monat',
    period: 'Zeitraum',
    prev: 'Zurück',
    next: 'Weiter',
    total: 'Gesamt',
    billable: 'abrechenbar',
    amount: 'Betrag',
    byJob: 'Nach Projekt',
    byClient: 'Nach Kunde',
    none: 'In diesem Zeitraum ist nichts erfasst.',
    csv: 'Als CSV speichern',
    csvDone: 'Datei gespeichert.',
    roundNote: 'Beträge werden je Eintrag auf ganze Cent gerundet.',
  },
  idle: {
    title: 'Warst du die ganze Zeit dabei?',
    body: (minutes: number) => `Seit ${minutes} Min kam keine Eingabe.`,
    keep: 'Zeit behalten',
    deduct: 'Als Pause abziehen',
    stopAt: 'Dort stoppen, wo ich weg war',
    toast: (minutes: number) => `Du warst ${minutes} Min weg – Zeit prüfen?`,
    open: 'Ansehen',
  },
  fromEvent: {
    action: 'Zeit erfassen',
    started: (title: string) => `Zeit läuft für „${title}“.`,
  },
  /** What a session was started for (TT1): „Für: Zahnarzt“, the title opens the thing. */
  source: {
    label: 'Für',
    open: (title: string) => `${title} öffnen`,
  },
  widgetText: {
    start: 'Starten',
    none: 'Noch keine Projekte.',
    addJob: 'Projekt eintragen',
    running: (name: string, since: string) => `${name} · seit ${since}`,
    /** The idle widget's one context line under today's figure (U30). */
    idle: 'heute · nichts läuft',
  },
  head: { running: 'Läuft', idle: 'Bereit' },
  /** The day bar on "Heute" (Z1): its name is the day as a sentence; a click in a gap adds time there. */
  day: {
    label: 'Dein Tag',
    none: 'Heute noch nichts erfasst.',
    sentence: (parts: readonly string[]) => `Heute: ${parts.join(', ')}`,
    part: (from: string, to: string, name: string) => `${from}–${to} ${name}`,
    now: 'jetzt',
    addHere: 'Hier Zeit eintragen',
    added: (from: string, to: string) => `Eingetragen: ${from}–${to}`,
  },
  /** The running stage: "Wechseln" picks another project (stops this one, starts that one). */
  hero: { switch: 'Projekt wechseln', switchTitle: 'Wechseln zu' },
  /** Project tiles on "Heute": one tap starts; today's and this week's time as chips. */
  tiles: {
    label: 'Projekte',
    today: (time: string) => `Heute ${time}`,
    week: (time: string) => `Woche ${time}`,
  },
  /** Week bars on "Heute". */
  week: {
    title: 'Diese Woche',
    dayLabel: (day: string, time: string) => `${day}: ${time}`,
    nothing: 'nichts erfasst',
  },
} as const;

/** Shape of these texts in every language. */
export type TimetrackStrings = Shape<typeof deTimetrack>;

/** `timetrack` page texts in the current language (catalog part `timetrack`, then German). */
export const tTimetrack: typeof deTimetrack = localizeArea(deTimetrack, 'timetrack');
