import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

const n1 = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * German source of the `importers` texts that only pages loaded on demand read, so they stay off the start path.
 * English stays in the catalog part `i18n/locales/en/importers.ts`.
 */
export const deImporters = {
  title: 'Umzug von einer anderen App',
  intro:
    'Hol deine Daten aus Google, Todoist, Notion, einer Bank-App und mehr. Nemo erkennt die Dateien und zeigt vor dem Übernehmen eine Vorschau; jeder Umzug lässt sich ganz zurücknehmen. Nichts verlässt dieses Gerät.',
  choose: 'Dateien wählen',
  reading: (done: number, total: number) => `Dateien werden gelesen … ${done} von ${total}`,
  cancel: 'Abbrechen',
  parsing: 'Daten werden gelesen …',
  detected: (apps: string) => `Erkannt: ${apps}`,
  unknown: 'Ich erkenne nicht, aus welcher App diese Dateien stammen. Wähle die Quelle selbst:',
  manual: 'Andere Quelle wählen',
  step: (i: number, n: number) => `Teil ${i} von ${n}`,
  nothing: 'In den Dateien wurde nichts Lesbares gefunden.',
  vaultHint:
    'Passwörter importierst du im Tresor, nach Eingabe des Master-Passworts. Dort öffnet sich der CSV-Import.',
  openVault: 'Zum Tresor',
  paletteCommand: 'Aus anderer App importieren …',
  start: 'Umzug starten',
  back: 'Zurück',
  privacy: 'Die Dateien werden nur auf diesem Gerät gelesen. Nichts wird hochgeladen.',
  whereTitle: 'Woher kommst du?',
  whereLead:
    'Woher kommst du? Wähle die App, aus der deine Daten kommen. Den Rest erkennt Nemo an den Dateien.',
  stepOf: (i: number, n: number) => `Schritt ${i} von ${n}`,
  steps: {
    label: 'Schritte',
    where: 'Woher',
    files: 'Dateien',
    check: 'Prüfen',
  },
  origins: {
    google: {
      title: 'Google',
      how: 'Unter takeout.google.com Kalender, Kontakte, Keep und Tasks auswählen und die ZIP-Datei herunterladen. Du kannst die ZIP direkt wählen.',
    },
    apple: {
      title: 'Apple (iPhone, Mac)',
      how: 'Kalender: in der Kalender-App „Exportieren“ (.ics). Kontakte: in der Kontakte-App als vCard exportieren.',
    },
    microsoft: {
      title: 'Microsoft (Outlook, To Do)',
      how: 'Microsoft To Do hat keinen eigenen Export: in Outlook „Exportieren“ → CSV → Aufgaben. Kalender als .ics, Kontakte als vCard.',
    },
    todoist: {
      title: 'Todoist',
      how: 'In Todoist die Sicherung als ZIP herunterladen (Einstellungen → Sicherungen) oder ein Projekt als CSV-Vorlage exportieren.',
    },
    ticktick: {
      title: 'TickTick',
      how: 'In TickTick unter Einstellungen → Konto „Sicherung erstellen“ und die CSV-Datei speichern.',
    },
    notion: {
      title: 'Notion',
      how: 'In Notion „Exportieren“ → „Markdown & CSV“ wählen und die ZIP-Datei speichern.',
    },
    evernote: { title: 'Evernote', how: 'In Evernote Notizbücher als .enex-Datei exportieren.' },
    obsidian: {
      title: 'Obsidian, Markdown',
      how: 'Wähle die Markdown-Dateien oder deinen Obsidian-Ordner als ZIP.',
    },
    bank: {
      title: 'Bank, Kontoauszug',
      how: 'Im Online-Banking die Umsätze als CSV, CAMT, OFX oder QIF herunterladen.',
    },
    passwords: {
      title: 'Passwort-Manager',
      how: 'Bitwarden, 1Password oder KeePass als CSV exportieren. Der Import läuft danach im Tresor, mit deinem Master-Passwort.',
    },
    browser: {
      title: 'Browser-Lesezeichen',
      how: 'Im Browser die Lesezeichen als HTML-Datei exportieren (Chrome, Firefox, Edge, Safari, Brave).',
    },
    other: {
      title: 'Weiß ich nicht',
      how: 'Wähle einfach die Dateien. Nemo erkennt, woher sie kommen.',
    },
  },
  foundTitle: 'Erkannt',
  nothingTitle: 'Nichts erkannt',
  pickSource: 'Wähle die Quelle selbst:',
  certainty: {
    sure: 'sicher erkannt',
    likely: 'wahrscheinlich',
    maybe: 'vielleicht',
  },
  why: {
    'vault-csv':
      'Die Spalten passen zu einem Passwort-Manager. Gezählt werden nur die Zeilen; der Import läuft im Tresor.',
    ticktick: 'Kopfzeile der TickTick-Sicherung (List Name, Title, Kind).',
    todoist: 'Spalten TYPE und CONTENT wie im Todoist-Export, eine Datei je Projekt.',
    'google-tasks': 'Aufgaben-Datei aus Google Takeout („tasks#…“).',
    'outlook-tasks': 'Spalten wie Betreff und Fälligkeit aus dem Outlook-Aufgabenexport.',
    'google-keep': 'Keep-Notizen aus Google Takeout (JSON).',
    'google-calendar': 'Kalenderdatei im iCalendar-Format.',
    enex: 'Evernote-Export (.enex).',
    notion: 'Dateinamen mit der Notion-Kennung (Titel und 32 Zeichen).',
    opml: 'OPML-Liste mit Feed-Adressen.',
    contacts: 'Kontaktkarten im vCard-Format. Übernommen werden Kontakte mit Geburtstag.',
    bookmarks: 'Lesezeichen-Datei, wie sie jeder Browser exportiert.',
    obsidian: 'Markdown-Dateien; mit dem Ordner .obsidian sicher aus Obsidian.',
    bank: 'Spalten für Datum und Betrag oder ein Bankformat (CAMT, OFX, QIF).',
  },
  units: {
    projects: (n: number) => n1(n, '1 Projekt', `${n} Projekte`),
    lists: (n: number) => n1(n, '1 Liste', `${n} Listen`),
    tasks: (n: number) => n1(n, '1 Aufgabe', `${n} Aufgaben`),
    notes: (n: number) => n1(n, '1 Notiz', `${n} Notizen`),
    events: (n: number) => n1(n, '1 Termin', `${n} Termine`),
    contacts: (n: number) => n1(n, '1 Kontakt', `${n} Kontakte`),
    bookmarks: (n: number) => n1(n, '1 Lesezeichen', `${n} Lesezeichen`),
    transactions: (n: number) => n1(n, '1 Umsatz', `${n} Umsätze`),
    feeds: (n: number) => n1(n, '1 Feed', `${n} Feeds`),
    entries: (n: number) => n1(n, '1 Eintrag', `${n} Einträge`),
  },
  goesTo: (module: string) => `Ziel: ${module}.`,
  openPreview: 'Vorschau öffnen',
  runDone: (n: number) => n1(n, '1 Eintrag wurde übernommen.', `${n} Einträge wurden übernommen.`),
  runParts: 'Übernommen je Bereich',
  runPart: (module: string, n: number) => `${module}: ${n}`,
  runUndoHint:
    '„Ganzen Umzug rückgängig machen“ nimmt alle Teile zurück. Was du seitdem geändert hast, bleibt.',
  undoRun: 'Ganzen Umzug rückgängig machen',
  undoRunShort: 'Rückgängig',
  recentTitle: 'Letzte Umzüge',
  recentRun: (source: string, date: string) => `${source}, ${date}`,
  emptyTitle: 'Noch kein Umzug',
  emptyText: 'Hier erscheint jeder Umzug. Du kannst ihn später ganz zurücknehmen.',
  checklist: 'Checkliste',
  checklistHint: 'Was beim Umzug noch fehlt, Schritt für Schritt.',
  sources: {
    enex: 'Evernote (.enex)',
    notion: 'Notion (Markdown- und CSV-Export)',
    opml: 'OPML (Feed- und Podcast-Apps)',
    obsidian: 'Obsidian oder Markdown-Ordner',
    'outlook-tasks': 'Microsoft To Do (Outlook-CSV)',
    todoist: 'Todoist (CSV)',
    'google-tasks': 'Google Aufgaben',
    'google-keep': 'Google Keep',
    'google-calendar': 'Google Kalender (.ics)',
    bank: 'Kontoumsätze (CSV, OFX, CAMT)',
    'vault-csv': 'Passwort-Manager (Bitwarden, KeePass, 1Password)',
    ticktick: 'TickTick (CSV-Sicherung)',
    contacts: 'Kontakte (vCard: Google, Apple, Outlook)',
    bookmarks: 'Browser-Lesezeichen (HTML)',
    strong: 'Strong (Training, CSV)',
    hevy: 'Hevy (Training, CSV)',
    cronometer: 'Cronometer (Essen, CSV)',
    myfitnesspal: 'MyFitnessPal (Essen und Training, Export)',
  },
  reasons: {
    trashed: (n: number) =>
      n1(
        n,
        '1 Eintrag aus Papierkorb oder Archiv wurde ausgelassen.',
        `${n} Einträge aus Papierkorb oder Archiv wurden ausgelassen.`,
      ),
    empty: (n: number) =>
      n1(n, '1 leerer Eintrag wurde übersprungen.', `${n} leere Einträge wurden übersprungen.`),
    unreadable: (n: number) =>
      n1(
        n,
        '1 Datei ist nicht lesbar oder aus einer anderen App und wurde übersprungen.',
        `${n} Dateien sind nicht lesbar oder aus einer anderen App und wurden übersprungen.`,
      ),
    attachment: (n: number) =>
      n1(
        n,
        '1 Anhang (Bild oder Datei) wurde nicht übernommen: Notizen speichern nur Text.',
        `${n} Anhänge (Bilder oder Dateien) wurden nicht übernommen: Notizen speichern nur Text.`,
      ),
    unsupported: (n: number) =>
      n1(n, '1 Eintrag wird nicht unterstützt.', `${n} Einträge werden nicht unterstützt.`),
    tooMany: (n: number) =>
      `Die Vorschau zeigt höchstens ${n} Einträge; der Rest wurde ausgelassen.`,
    done: (n: number) =>
      n1(
        n,
        '1 erledigter Eintrag wurde ausgelassen.',
        `${n} erledigte Einträge wurden ausgelassen.`,
      ),
  },
  report: {
    title: 'Bericht',
    imported: (n: number) => n1(n, '1 Eintrag übernommen.', `${n} Einträge übernommen.`),
    duplicates: (n: number) => n1(n, '1 war schon vorhanden.', `${n} waren schon vorhanden.`),
    invalid: (n: number) =>
      n1(
        n,
        '1 passte nicht ins Format und wurde nicht gespeichert.',
        `${n} passten nicht ins Format und wurden nicht gespeichert.`,
      ),
    deselected: (n: number) => n1(n, '1 hast du abgewählt.', `${n} hast du abgewählt.`),
  },
  newNotebook: 'Neues Notizbuch',
} as const;

/** Shape of these texts in every language. */
export type ImportersStrings = Shape<typeof deImporters>;

/** `importers` page texts in the current language (catalog part `importers`, then German). */
export const tImporters: typeof deImporters = localizeArea(deImporters, 'importers');
