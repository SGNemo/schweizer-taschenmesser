import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `onboarding` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`found`, `previewCounts`, `selectNone`, `selectAll`, `previewTitle`, `change`, `unchanged`, `duplicate`, `invalid`, `bookmarks`, `reminders`, `calendar`, `mail`, `feeds`, `finance`, `fitness`, `invoices`, `lists`, `notes`, `birthdays`, `routines`, `subscriptions`, `todos`, `papers`) stay in `t.onboarding` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/onboarding.ts`.
 */
export const deOnboarding = {
  button: 'Importieren',
  pageMenu: 'Weitere Aktionen',
  title: (module: string) => `Importieren: ${module}`,
  rowLabel: 'Einträge übernehmen',
  rowHint:
    'Aus einer Datei, einem Text oder Vorschlägen. Nichts wird gespeichert, bevor du die Vorschau bestätigt hast.',
  chooseIntro:
    'Woher sollen die ersten Einträge kommen? Nichts wird gespeichert, bevor du die Vorschau bestätigt hast.',
  advanced: 'Erweitert',
  skip: 'Überspringen',
  skipHint: 'Später erreichst du den Assistenten wieder über die Einstellungen des Moduls.',
  back: 'Zurück',
  preview: 'Vorschau anzeigen',
  parsing: 'Wird gelesen …',
  chooseFile: 'Datei wählen …',
  fileChosen: (name: string) => `Datei: ${name}`,
  filesChosen: (n: number) => `${n} Dateien`,
  textLabel: 'Eine Zeile = ein Eintrag',
  pickTemplates: 'Vorschläge auswählen',
  noInput: 'Bitte gib etwas ein.',
  nothingFound: 'Es wurden keine Einträge erkannt.',
  fileTooLarge: 'Die Datei ist zu groß (höchstens 10 MB).',
  readError: 'Die Datei konnte nicht gelesen werden.',
  previewIntro:
    'Hier siehst du, was gespeichert würde. Entferne das Häkchen bei Einträgen, die du nicht willst.',
  importN: (n: number) => (n === 1 ? '1 Eintrag importieren' : `${n} Einträge importieren`),
  importing: 'Wird gespeichert …',
  imported: (n: number) =>
    n === 1 ? '1 Eintrag wurde importiert.' : `${n} Einträge wurden importiert.`,
  undo: 'Import rückgängig machen',
  undone: (removed: number, kept: number) =>
    kept > 0
      ? `${removed} Einträge entfernt. ${kept} wurden inzwischen bearbeitet und bleiben erhalten.`
      : `${removed} Einträge entfernt.`,
  close: 'Schließen',
  recent: 'Zuletzt importiert',
  recentEntry: (source: string, n: number, date: string) => `${source} · ${n} Einträge · ${date}`,
  recentUndone: 'rückgängig gemacht',
  errors: {
    'unknown-collection': 'Der Import passt nicht zu diesem Modul.',
    'nothing-selected': 'Nichts ausgewählt.',
    fallback: 'Das hat nicht geklappt.',
  } as Record<string, string>,
  required: 'Bitte ausfüllen.',
  ics: {
    exdate: (n: number) =>
      `Bei ${n} wiederkehrenden Terminen ließ sich ein Ausnahmetag nicht lesen; diese Tage erscheinen weiter.`,
    rruleUnsupported: (n: number) =>
      `${n} Termine haben eine Wiederholung, die diese App nicht kennt; sie werden als einzelner Termin importiert.`,
    override: (n: number) =>
      `${n} geänderte Einzeltermine einer Serie werden als eigene Termine übernommen.`,
    tzid: (n: number) =>
      `${n} Serien stammen aus einer Zeitzone mit anderer Zeitumstellung; in den Wochen dazwischen kann ihre Uhrzeit um eine Stunde abweichen.`,
    cancelled: (n: number) => `${n} abgesagte Termine wurden übersprungen.`,
    invalid: (n: number) => `${n} Termine ohne gültiges Datum wurden übersprungen.`,
  },
  lines: (skipped: number) =>
    skipped === 1 ? '1 Zeile wurde nicht erkannt.' : `${skipped} Zeilen wurden nicht erkannt.`,
} as const;

/** Shape of these texts in every language. */
export type OnboardingStrings = Shape<typeof deOnboarding>;

/** `onboarding` page texts in the current language (catalog part `onboarding`, then German). */
export const tOnboarding: typeof deOnboarding = localizeArea(deOnboarding, 'onboarding');
