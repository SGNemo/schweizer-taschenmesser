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
  /** The stage of "Heute" (Z1): the day as one bar over the working hours, a block per entry. */
  stage: {
    label: 'Der Tag',
    /** The bar's sentence: what a screen reader hears and the text line of "Bilder: Aufgeräumt". */
    day: (total: string, parts: string) => `Heute ${total}: ${parts}.`,
    part: (name: string, from: string, to: string) => `${name} ${from} bis ${to}`,
    partRunning: (name: string, from: string) => `${name} seit ${from}`,
  },
  /** The running timer as the stage's hero: icon controls, one labelled main action (Stopp). */
  hero: {
    switch: 'Projekt wechseln',
    switchTo: (name: string) => `Zu ${name} wechseln`,
    switchList: 'Anderes Projekt',
  },
  /** Project tiles (P3): one tap starts the project. */
  tiles: {
    today: (duration: string) => `heute ${duration}`,
    week: (duration: string) => `Woche ${duration}`,
  },
  /** Week bars (P6): Mo–So, stacked by project. */
  week: {
    title: 'Diese Woche',
    none: 'nichts erfasst',
    day: (weekday: string, duration: string) => `${weekday}: ${duration}`,
  },
  head: {
    running: 'Läuft',
    idle: 'Bereit',
    /** The context line under today's total while a timer runs (the time itself is the stage's hero). */
    todayRunning: (name: string) => `heute · läuft: ${name}`,
    todayPaused: (name: string) => `heute · pausiert: ${name}`,
  },
} as const;

/** Shape of these texts in every language. */
export type TimetrackStrings = Shape<typeof deTimetrack>;

/** `timetrack` page texts in the current language (catalog part `timetrack`, then German). */
export const tTimetrack: typeof deTimetrack = localizeArea(deTimetrack, 'timetrack');
