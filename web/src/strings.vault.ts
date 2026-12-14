import { localizeArea } from '@/core/i18n/area';
import { plural } from '@/core/i18n/format';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `vault` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.vault` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/vault.ts`.
 */
export const deVault = {
  /** Plan row titles: the category's wording only, never the document's name (it reaches calendar and widget). */
  planCancel: (category: string) =>
    category === 'insurance' ? 'Versicherung kündigen' : 'Vertrag kündigen',
  planRenew: (category: string) =>
    category === 'identity'
      ? 'Ausweis verlängern'
      : category === 'warranty'
        ? 'Garantie prüfen'
        : category === 'contract' || category === 'insurance'
          ? 'Vertragsende prüfen'
          : 'Unterlage verlängern',
  planAction: 'Zum Dokument',
  title: 'Unterlagen',
  add: 'Unterlage eintragen',
  edit: 'Unterlage bearbeiten',
  category: 'Kategorie',
  allCategories: 'Alle Kategorien',
  categories: {
    identity: 'Ausweise',
    insurance: 'Versicherung',
    contract: 'Verträge',
    warranty: 'Garantien',
    tax: 'Steuer',
    health: 'Gesundheit',
    other: 'Ohne Kategorie',
  } as Record<string, string>,
  provider: 'Anbieter',
  startDate: 'Beginn',
  endDate: 'Ende / Ablauf',
  noticeDays: 'Kündigungsfrist (Tage vor Ende)',
  noticeHint: 'Leer lassen, wenn es keine Frist gibt (z. B. bei Ausweisen oder Garantien).',
  invalid: 'Bitte die Angaben prüfen (das Ende darf nicht vor dem Beginn liegen).',
  endLabel: 'Ende',
  deadlineLabel: 'Kündigen bis',
  endsOn: (title: string, category: string) =>
    category === 'warranty'
      ? `Garantie endet: ${title}`
      : category === 'contract' || category === 'insurance'
        ? `Vertragsende: ${title}`
        : `Läuft ab: ${title}`,
  cancelBy: (title: string) => `Kündigungsfrist: ${title}`,
  remindBody: (date: string) => `Am ${date.split('-').reverse().join('.')}`,
  file: 'Datei',
  localOnly:
    'Dateien bleiben nur auf diesem Gerät: Sie werden weder synchronisiert noch ins Backup geschrieben. Titel, Ablaufdatum und Notizen werden wie üblich synchronisiert.',
  fileElsewhere: 'Datei nur auf einem anderen Gerät',
  removeFile: 'Datei entfernen',
  tooLarge: (max: string) => `Die Datei ist zu groß (höchstens ${max}).`,
  renew: 'Verlängert',
  renewAria: (title: string) => `Verlängert: ${title}`,
  renewDialog: {
    title: 'Verlängert',
    until: (date: string) => `Bisher bis ${date}.`,
    newEnd: 'Neues Ende',
    proposed: 'Vorschlag: noch einmal dieselbe Laufzeit. Das Datum lässt sich ändern.',
    noStart: 'Ohne Beginn gibt es keinen Vorschlag: bitte das neue Ende eintragen.',
    newPaper: 'Vor dem Ablauf verlängert: das neue Ende steht auf dem neuen Dokument.',
    startMoves: (from: string) => `Der Beginn wird auf den ${from} gesetzt.`,
    stillPast: 'Dieses Datum liegt in der Vergangenheit.',
    gone: 'Die Unterlage gibt es nicht mehr.',
    notLater: 'Das neue Ende muss nach dem bisherigen liegen.',
    save: 'Verlängerung speichern',
  },
  views: { label: 'Ansichten', documents: 'Ablage', deadlines: 'Fristen' },
  timeline: {
    label: 'Fristen und Ablauf',
    today: 'Heute',
    empty: 'Keine Unterlage hat ein Datum.',
    emptyHint: 'Ein Ende oder Ablaufdatum in einer Unterlage legt sie hierher.',
    noneAhead: 'Gerade steht keine Frist an.',
    older: (n: number) =>
      n === 1
        ? '1 Unterlage ist seit mehr als 90 Tagen abgelaufen und steht nicht auf der Zeitleiste. Sie steht weiter in der Ablage.'
        : `${n} Unterlagen sind seit mehr als 90 Tagen abgelaufen und stehen nicht auf der Zeitleiste. Sie stehen weiter in der Ablage.`,
    kinds: {
      cancel: 'Kündigungsfrist endet',
      cancelIn: (days: number) =>
        days <= 0
          ? 'Kündigungsfrist endet heute'
          : days === 1
            ? 'Kündigungsfrist endet morgen'
            : `Kündigungsfrist endet in ${days} Tagen`,
      cancelSoon: 'Kündigungsfrist endet bald',
      end: 'Läuft ab',
      endSoon: 'Läuft bald ab',
      expired: 'Abgelaufen',
      missed: 'Laufzeitende · Kündigungsfrist vorbei',
    },
  },
  preview: {
    show: 'Vorschau zeigen',
    hide: 'Vorschau ausblenden',
    alt: (name: string) => `Vorschau: ${name}`,
    loading: 'Vorschau wird geladen …',
    missing: 'Die Datei liegt nicht auf diesem Gerät.',
    noPicture: 'Für diese Datei gibt es keine Vorschau.',
  },
  renewed: (title: string, date: string) => `„${title}“ läuft jetzt bis ${date}.`,
  download: 'Herunterladen',
  search: 'Unterlagen durchsuchen',
  empty: 'Noch keine Unterlagen.',
  emptyFiltered: 'Nichts gefunden.',
  widgetEmpty: 'Keine Fristen in Sicht.',
  figureLabel: 'Ablage',
  labelCount: (label: string, n: number) => `${label} ${n}`,
  addFirst: 'Erste Unterlage eintragen',
  detail: {
    label: 'Unterlage',
    bare: 'Noch ohne Anbieter, Datum und Datei.',
  },
  stateGroups: {
    expired: 'Abgelaufen',
    due: 'Frist in Sicht',
    ok: 'In Ordnung',
  },
  privacyLine:
    'Dateien bleiben auf diesem Gerät, nicht im Backup · Titel, Fristen und Notizen werden abgeglichen',
  docCount: (n: number) => (n === 1 ? '1 Unterlage' : `${n} Unterlagen`),
  widgetRest: (due: number, total: number) =>
    [
      due > 0 ? `${due} mit Frist in Sicht` : '',
      total === 1 ? '1 Unterlage insgesamt' : `${total} Unterlagen insgesamt`,
    ]
      .filter(Boolean)
      .join(' · '),
  /** The head figure's unit follows its number: „1 Unterlage“, „2 Unterlagen“ (QA 8 X2). */
  figureUnit: (n: number) => plural(n, { one: 'Unterlage', other: 'Unterlagen' }, 'de'),
  figureDetail: (expired: number, due: number) =>
    [expired > 0 ? `${expired} abgelaufen` : '', due > 0 ? `${due} mit Frist in Sicht` : '']
      .filter(Boolean)
      .join(' · '),
  categoryAdmin: {
    manage: 'Kategorien bearbeiten',
    title: 'Kategorien',
    add: 'Neue Kategorie',
    editTitle: 'Kategorie bearbeiten',
    name: 'Name',
    colour: 'Farbe',
    colourN: (n: number) => `Farbe ${n}`,
    icon: 'Symbol',
    iconNames: {
      files: 'Ordner',
      file: 'Blatt',
      lock: 'Schloss',
      receipt: 'Beleg',
      wallet: 'Geldbörse',
      home: 'Haus',
      car: 'Auto',
      heart: 'Herz',
      calculator: 'Rechner',
      package: 'Paket',
      luggage: 'Koffer',
      users: 'Personen',
      umbrella: 'Schirm',
    } as Record<string, string>,
    up: (name: string) => `${name} nach oben`,
    down: (name: string) => `${name} nach unten`,
    edit: (name: string) => `${name} bearbeiten`,
    remove: (name: string) => `${name} löschen`,
    fixedHint:
      '„Ohne Kategorie“ bleibt immer. Hierher kommen Unterlagen, deren Kategorie gelöscht wird.',
    duplicate: 'Eine Kategorie mit diesem Namen gibt es schon.',
    removeTitle: (name: string) => `„${name}“ löschen`,
    inUse: (n: number) =>
      n === 1
        ? '1 Unterlage ist in dieser Kategorie.'
        : `${n} Unterlagen sind in dieser Kategorie.`,
    keepsDocs: (n: number) =>
      n === 1
        ? 'Sie bleibt erhalten und kommt in die Kategorie, die du hier wählst.'
        : 'Sie bleiben erhalten und kommen in die Kategorie, die du hier wählst.',
    place: (name: string, at: number, of: number) => `${name}: Platz ${at} von ${of}`,
    failed: 'Das hat nicht geklappt. Probier es noch einmal.',
    moveTo: 'Verschieben nach',
    removeAndMove: 'Löschen und verschieben',
    removed: (name: string) => `„${name}“ gelöscht`,
    removedMoved: (name: string, n: number, target: string) =>
      n === 1
        ? `„${name}“ gelöscht · 1 Unterlage nach „${target}“ verschoben`
        : `„${name}“ gelöscht · ${n} Unterlagen nach „${target}“ verschoben`,
    created: (name: string) => `„${name}“ angelegt`,
    emptyFolder: (name: string) => `Noch keine Unterlagen in „${name}“.`,
    done: 'Fertig',
  },
  widgetSummary: (n: number) =>
    n === 1 ? '1 Unterlage braucht einen Blick' : `${n} Unterlagen brauchen einen Blick`,
} as const;

/** Shape of these texts in every language. */
export type VaultStrings = Shape<typeof deVault>;

/** `vault` page texts in the current language (catalog part `vault`, then German). */
export const tVault: typeof deVault = localizeArea(deVault, 'vault');
