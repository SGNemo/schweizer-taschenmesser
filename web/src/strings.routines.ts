import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `routines` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.routines` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/routines.ts`.
 */
export const deRoutines = {
  add: 'Routine eintragen',
  addFirst: 'Erste Routine eintragen',
  edit: 'Routine bearbeiten',
  empty:
    'Eine Routine ist ein Ablauf, der sich wiederholt – leg die erste an und wähle, wann sie dran ist.',
  widgetEmpty: 'Noch keine Routinen.',
  nothingDue: 'Heute ist nichts dran.',
  due: 'dran',
  dueGroup: 'Heute dran',
  done: 'Erledigt',
  doneFor: (name: string) => `Erledigt: ${name}`,
  doneToast: (name: string, next?: string) =>
    next ? `${name} erledigt. Als Nächstes: ${next}.` : `${name} erledigt.`,
  turnOf: (name: string) => `an der Reihe: ${name}`,
  noRoom: 'Ohne Raum',
  figureDetail: (n: number) => (n === 1 ? 'von 1 Routine' : `von ${n} Routinen`),
  widgetSummary: (due: number, total: number) =>
    `${due} dran · ${total === 1 ? '1 Routine' : `${total} Routinen`}`,
  planTitle: (name: string, who?: string) => (who ? `${name} (${who})` : name),
  views: { label: 'Ansichten', due: 'Dran', all: 'Alle nach Raum' },
  stepCount: (n: number) => (n === 1 ? '1 Schritt' : `${n} Schritte`),
  dayparts: { morning: 'morgens', midday: 'mittags', evening: 'abends' },
  /** The groups of „Dran“ by time of day (R1). */
  slots: { morning: 'Morgens', midday: 'Mittags', evening: 'Abends', any: 'Jederzeit' },
  /** „Alle nach Raum“ as tiles (R1). */
  rooms: {
    label: 'Räume',
    count: (n: number) => (n === 1 ? '1 Routine' : `${n} Routinen`),
    next: (name: string, when: string) => `Als Nächstes: ${name}, ${when}`,
    dueNow: (name: string) => `Jetzt dran: ${name}`,
  },
  starts: {
    label: 'Womit anfangen?',
    blank: 'Leer',
    morning: {
      label: 'Morgen',
      name: 'Morgenroutine',
      steps: [
        'Ein Glas Wasser trinken',
        'Medikamente nehmen',
        'Zähne putzen',
        'Anziehen',
        'Frühstücken',
        'Schlüssel, Handy und Tasche einpacken',
      ],
    },
    evening: {
      label: 'Abend',
      name: 'Abendroutine',
      steps: [
        'Küche kurz aufräumen',
        'Tasche für morgen packen',
        'Kleidung für morgen rauslegen',
        'Handy ans Ladegerät',
        'Zähne putzen',
      ],
    },
    weekClean: {
      label: 'Wochenputz',
      name: 'Wochenputz',
      steps: [
        'Aufräumen',
        'Staubsaugen',
        'Bad putzen',
        'Küche wischen',
        'Böden wischen',
        'Müll rausbringen',
      ],
    },
    weekShop: {
      label: 'Wocheneinkauf',
      name: 'Wocheneinkauf',
      steps: [
        'Kühlschrank und Vorräte ansehen',
        'Einkaufsliste schreiben',
        'Taschen und Pfand mitnehmen',
        'Einkaufen',
        'Einräumen',
      ],
    },
  },
  run: {
    start: 'Los',
    resume: 'Weiter',
    startFor: (name: string) => `Los: ${name}`,
    progress: (done: number, total: number) => `${done} von ${total} Schritten`,
    // A step ticked in the planner's panel (planner hub 2, package 5a).
    stepTicked: (step: string) => `„${step}“ abgehakt.`,
    stepReopened: (step: string) => `„${step}“ wieder offen.`,
    later: 'Später',
    allDone: 'Erledigt',
    edit: 'Bearbeiten',
    steps: 'Schritte',
  },
  fields: {
    name: 'Name',
    namePlaceholder: 'z. B. Morgenroutine oder Bad putzen',
    rhythm: 'Wie oft',
    rhythms: {
      daily: 'Jeden Tag',
      weekdays: 'An bestimmten Tagen',
      weekly: 'Einmal pro Woche',
      biweekly: 'Alle zwei Wochen',
      monthly: 'Einmal im Monat',
      custom: 'Anders',
    },
    days: 'An welchen Tagen',
    lastDay: 'Ein Tag bleibt immer gewählt.',
    daypart: 'Tageszeit',
    daypartAny: 'Egal',
    dayparts: { morning: 'Morgens', midday: 'Mittags', evening: 'Abends' },
    steps: 'Schritte (optional)',
    stepsHint: 'Ein Schritt pro Zeile. Dann lässt sich die Routine Schritt für Schritt abhaken.',
    remindAt: 'Erinnerung (optional)',
    remindAtHint: 'Uhrzeit an den Tagen, an denen die Routine dran ist. Leer lassen für keine.',
    remindPermissionMissing:
      'Benachrichtigungen sind noch nicht erlaubt, die Erinnerung bliebe deshalb aus.',
    remindPermissionDenied:
      'Benachrichtigungen sind blockiert. Erlaube sie in den System- oder Browser-Einstellungen, sonst bleibt die Erinnerung aus.',
    remindAllow: 'Erlauben',
    planner: 'Im Planer zeigen',
    plannerHint: 'Der Planer findet Zeit dafür an den Tagen, an denen sie dran ist.',
    room: 'Raum',
    people: 'Wer wechselt sich ab',
    peopleHint:
      'Namen mit Komma trennen, in der Reihenfolge der Runde. Leer lassen, wenn niemand genannt wird.',
    dueDate: 'Nächstes Mal',
    dueDatePast: 'Ein Tag in der Vergangenheit heißt: jetzt dran.',
    minutes: 'Dauer in Minuten',
    moreSummary: 'Raum, wer wechselt sich ab, nächstes Mal, Dauer, Notiz',
  },
} as const;

/** Shape of these texts in every language. */
export type RoutinesStrings = Shape<typeof deRoutines>;

/** `routines` page texts in the current language (catalog part `routines`, then German). */
export const tRoutines: typeof deRoutines = localizeArea(deRoutines, 'routines');
