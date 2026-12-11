import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `pantry` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.pantry` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/pantry.ts`.
 */
export const dePantry = {
  title: 'Vorräte',
  add: 'Vorrat eintragen',
  edit: 'Vorrat bearbeiten',
  empty: 'Noch keine Vorräte. Lege an, was im Kühlschrank oder Vorratsschrank steht.',
  addFirst: 'Ersten Vorrat eintragen',
  name: 'Name',
  place: 'Ort',
  places: {
    fridge: 'Kühlschrank',
    freezer: 'Tiefkühler',
    pantry: 'Vorratsschrank',
    other: 'Sonstiges',
  },
  count: 'Vorrat (Anzahl)',
  minCount: 'Nachkaufen ab (Anzahl, optional)',
  minCountHint: 'Bei dieser Anzahl oder weniger wird „Auf die Einkaufsliste“ angeboten.',
  expires: 'Haltbar bis (optional)',
  ean: 'Barcode (optional)',
  scan: {
    open: 'Scannen',
    title: 'Barcode scannen',
    start: 'Kamera starten',
    stop: 'Kamera stoppen',
    scanning: 'Halte den Barcode vor die Kamera.',
    unsupported: 'Dein Browser kann Barcodes nicht selbst lesen. Gib die Nummer ein.',
    denied: 'Die Kamera ist nicht erlaubt. Du kannst die Nummer eingeben.',
    badCode: 'Das ist keine gültige Barcode-Nummer (8, 12 oder 13 Ziffern).',
    typed: 'Oder Nummer eingeben',
    use: 'Übernehmen',
    added: (name: string) => `„${name}“: einer mehr.`,
  },
  unit: 'Einheit (optional)',
  unitHint: 'z. B. kg, l, Pckg.',
  autoRestocked: (n: string) => `„${n}“ wird knapp und steht jetzt auf der Einkaufsliste.`,
  badCount: 'Bitte eine ganze Zahl von 0 bis 9999 eingeben.',
  filter: 'Filter',
  filters: { all: 'Alle', expiring: 'Läuft bald ab', restock: 'Nachkaufen' },
  noMatch: 'Nichts in dieser Ansicht.',
  plus: (n: string) => `${n}: einer mehr`,
  minus: (n: string) => `${n}: einer weniger`,
  amount: 'Anzahl',
  countOf: (n: number) => `${n} Stück`,
  today: 'Läuft heute ab',
  inDays: (d: number) => (d === 1 ? 'Läuft morgen ab' : `Noch ${d} Tage`),
  until: (date: string) => `Haltbar bis ${date}`,
  restock: 'Auf die Einkaufsliste',
  restocked: (n: string) => `„${n}“ an die Einkaufsliste gesendet.`,
  restockAll: (n: number) => `Alle ${n} nachkaufen`,
  restockedMany: (n: number) => `${n} Dinge an die Einkaufsliste gesendet.`,
  shoppingOff: 'Dafür braucht es das Modul „Listen“, das gerade ausgeschaltet ist.',
  lowStock: 'Wird knapp',
  /** Widget row of an expired item (N08): the best-before day, never "seit n Tagen". */
  expiredOn: (day: string) => `MHD war ${day}`,
  expiresNotice: (n: string) => `Läuft bald ab: ${n}`,
  /** Calendar entry of a best-before day: no tense, the badge says "Ablauf" or "Abgelaufen". */
  calendarTitle: (n: string) => `MHD: ${n}`,
  expiresBody: (date: string) => `Haltbar bis ${date}`,
  widgetEmpty: 'Nichts läuft bald ab.',
  restockOne: (n: string) => `Auf die Einkaufsliste: ${n}`,
  onList: 'Auf der Einkaufsliste',
  toList: (n: string) => `Zur Einkaufsliste: ${n}`,
  shelf: {
    jump: (place: string, n: number) => `${place}: ${n}, zum Abschnitt springen`,
    expired: (n: number) => `${n} abgelaufen`,
    soon: (n: number) => `${n} bald`,
    low: (n: number) => `${n} knapp`,
    fine: 'Alles im Plan',
    figureLabel: 'Im Haus',
    figureUnit: 'Vorräte',
    summaryFine: 'Nichts läuft ab, nichts wird knapp.',
    summary: (expired: number, soon: number, low: number) =>
      [
        expired > 0 ? `${expired} abgelaufen` : '',
        soon > 0 ? `${soon} laufen bald ab` : '',
        low > 0 ? `${low} werden knapp` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    /** The phone's head line has about 185 px: the same three counts in one word each. */
    summaryShort: (expired: number, soon: number, low: number) =>
      [
        expired > 0 ? `${expired} abgelaufen` : '',
        soon > 0 ? `${soon} bald` : '',
        low > 0 ? `${low} knapp` : '',
      ]
        .filter(Boolean)
        .join(' · '),
  },
} as const;

/** Shape of these texts in every language. */
export type PantryStrings = Shape<typeof dePantry>;

/** `pantry` page texts in the current language (catalog part `pantry`, then German). */
export const tPantry: typeof dePantry = localizeArea(dePantry, 'pantry');
