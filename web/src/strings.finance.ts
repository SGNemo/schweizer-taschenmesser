import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `finance` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`ext`, `meta`, `free`, `card`, `settings`, `check`) stay in `t.finance` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/finance.ts`.
 */
export const deFinance = {
  chartLegend: 'Legende',
  emptyAction: 'Erste Buchung eintragen',
  /** Account, nothing booked yet: the one sentence of the empty page says what the first booking gives (QA 7 E4). */
  emptyFirst: 'Mit der ersten Buchung siehst du, wie viel dir noch frei bleibt.',
  title: 'Finanzen',
  balance: 'Kontostand',
  headline: {
    accounts: (n: number) => (n === 1 ? '1 Konto' : `${n} Konten`),
    /** The head draws no label: the context line names the figure first. */
    named: (available: boolean, n: number) =>
      `${available ? 'Verfügbar' : 'Kontostand'} · ${n === 1 ? '1 Konto' : `${n} Konten`}`,
  },
  tabs: {
    /** The month view ("Übersicht" is the home in the bottom bar; "Verlauf" holds several months). */
    overview: 'Monat',
    /** The same tab while it shows a whole year (Monat/Jahr switch): the tab names what it shows. */
    overviewYear: 'Jahr',
    transactions: 'Buchungen',
    trend: 'Verlauf',
    accounts: 'Konten',
    categories: 'Kategorien',
  },
  tabsLabel: 'Bereich',
  /** A named way from the money page to the subscriptions (QA 8 G5): the area menu's small chevron was the only one. */
  toSubscriptions: 'Abos ansehen',
  toSubscriptionsHint: 'Wiederkehrende Zahlungen im Überblick',
  month: 'Monat',
  currentMonth: 'Aktueller Monat',
  prevMonth: 'Vorheriger Monat',
  nextMonth: 'Nächster Monat',
  income: 'Einnahmen',
  expense: 'Ausgaben',
  net: 'Ergebnis',
  incomeOne: 'Einnahme',
  expenseOne: 'Ausgabe',
  kind: 'Art',
  trend: 'Einnahmen und Ausgaben der letzten 6 Monate',
  balanceCurve: 'Verlauf im Monat',
  netWorthTitle: 'Vermögen am Monatsende',
  netWorthChange: (amount: string, since: string) => `${amount} seit ${since}`,
  netWorthUnchanged: (since: string) => `unverändert seit ${since}`,
  netWorthEmpty: 'Noch zu wenig Verlauf',
  netWorthEmptyHint:
    'Ab dem zweiten Monat mit Buchungen zeigt sich hier, wie sich dein Vermögen entwickelt.',
  /** Net worth: what all accounts hold together (tab "Verlauf", context line of the widget). */
  netWorth: {
    /** The head draws no label: the context line names the figure first. */
    named: (n: number) => `Vermögen · ${n === 1 ? '1 Konto' : `${n} Konten`}`,
    /**
     * Context line: counts only, the invoices first (all open ones, whatever their due date). Never an amount. It
     * says that the figure above does not deduct them.
     */
    open: (invoices: number, subs: number) =>
      `Noch nicht abgezogen: ${[
        invoices > 0 && (invoices === 1 ? '1 offene Rechnung' : `${invoices} offene Rechnungen`),
        subs > 0 && `${subs === 1 ? '1 Abo' : `${subs} Abos`} bis Monatsende`,
      ]
        .filter(Boolean)
        .join(' · ')}`,
    /** Names only what was counted: a part that is switched off is not claimed to be empty. */
    nothingOpen: (invoices: boolean, subs: boolean) =>
      invoices && subs
        ? 'Keine Rechnung offen, kein Abo mehr bis Monatsende.'
        : invoices
          ? 'Keine Rechnung offen.'
          : 'Kein Abo mehr bis Monatsende.',
    byKind: 'Vermögen nach Art des Kontos',
    otherCurrency: (code: string) => `Konten in ${code}`,
    notConverted: 'nicht umgerechnet',
    /** First words of the widget's context line: they name its figure. */
    widget: 'Vermögen',
    /** The amount is a part of the figure, not the figure. */
  },
  ringTitle: 'Wohin das Geld ging',
  showTable: 'Als Tabelle anzeigen',
  showChart: 'Als Diagramm anzeigen',
  tableShort: 'Tabelle',
  chartShort: 'Diagramm',
  addTransactionShort: 'Buchung',
  noExpenses: 'Keine Ausgaben in diesem Monat.',
  category: 'Kategorie',
  amount: 'Betrag',
  month_: 'Monat',
  addTransaction: 'Buchung eintragen',
  editTransaction: 'Buchung bearbeiten',
  noTransactions: 'Keine Buchungen in diesem Monat.',
  searchBookings: 'Buchungen durchsuchen',
  filterKind: 'Art',
  filterAll: 'Alle',
  searchAllMonths: (n: number) =>
    n === 1 ? '1 Treffer in allen Monaten' : `${n} Treffer in allen Monaten`,
  noMatches: 'Keine passenden Buchungen.',
  payee: 'Empfänger / Titel',
  account: 'Konto',
  noCategory: 'Ohne Kategorie',
  changeCategory: 'Kategorie ändern',
  /** The text field of the payee edited in the booking row (F2 / double click). */
  renamePayee: 'Empfänger bearbeiten',
  fromInvoice: 'Automatisch aus einer bezahlten Rechnung gebucht.',
  repeat: 'Wiederholen',
  repeatHint: 'Die nächste Buchung entsteht automatisch, sobald ihr Datum erreicht ist.',
  repeatMeta: (every: string) => `↻ ${every}`,
  repeatOptions: {
    none: 'Nie',
    weekly: 'Wöchentlich',
    monthly: 'Monatlich',
    quarterly: 'Vierteljährlich',
    yearly: 'Jährlich',
  },
  repeatBooked: (n: number) =>
    n === 1 ? '1 wiederkehrende Buchung angelegt.' : `${n} wiederkehrende Buchungen angelegt.`,
  addAccount: 'Konto eintragen',
  editAccount: 'Konto bearbeiten',
  accountName: 'Kontoname',
  openingBalance: 'Anfangssaldo',
  balanceToday: 'Kontostand heute laut Bank (optional)',
  openingFromToday: 'Wird aus „Kontostand heute laut Bank“ berechnet.',
  balanceTodayHint:
    'Steht in deinem Online-Banking. Nemo setzt den Anfangssaldo so, dass der Kontostand heute stimmt.',
  deleteAccountHint: 'Löscht auch alle Buchungen dieses Kontos.',
  noAccounts: 'Noch keine Konten.',
  fromSubscription: 'Durch eine Regel dem Abo zugeordnet.',
  rules: {
    title: 'Regeln vorschlagen',
    hint: 'Nichts ist angehakt. Eine Regel entsteht nur, wenn du sie ankreuzt und den Import bestätigst. Du kannst sie unter Kategorien wieder entfernen.',
    proposalBoth: (payee: string, sub: string, category: string) =>
      `„${payee}“ immer als Abo „${sub}“ und Kategorie „${category}“ buchen?`,
    proposalSubscription: (payee: string, sub: string) =>
      `„${payee}“ immer dem Abo „${sub}“ zuordnen?`,
    proposalCategory: (payee: string, category: string) =>
      `„${payee}“ immer in der Kategorie „${category}“ buchen?`,
    applied: (name: string) => `Regel: ${name}`,
    manageTitle: 'Regeln für den Import',
    manageHint:
      'Diese Regeln wendet der Kontoauszug-Import an. Entfernen ändert keine vorhandene Buchung.',
    manageEmpty: 'Noch keine Regeln. Vorschläge erscheinen nach einem Import.',
    remove: (match: string) => `Regel für „${match}“ entfernen`,
  },
  bankMap: {
    title: 'Welche Spalte ist was?',
    hint: 'Wähle für jede Angabe die passende Spalte. Die ersten Zeilen siehst du unten; die App merkt sich die Zuordnung für den nächsten Import dieser Dateiart.',
    date: 'Datum',
    amount: 'Betrag',
    payee: 'Empfänger (optional)',
    purpose: 'Verwendungszweck (optional)',
    none: '– keine –',
    choose: '– wählen –',
    sample: 'Erste Zeilen der Datei',
    apply: 'Spalten übernehmen',
  },
  addCategory: 'Kategorie eintragen',
  editCategory: 'Kategorie bearbeiten',
  categoryName: 'Name',
  expenseCategories: 'Ausgabenkategorien',
  incomeCategories: 'Einnahmenkategorien',
  deleteCategoryHint: 'Buchungen bleiben erhalten und zeigen „Ohne Kategorie“.',
  /* Finance & saving package 4a: the file import line (docs/design/finance-saving/COPY.md §7). */
  import: {
    button: 'Datei einlesen',
    drop: 'Zum Einlesen loslassen',
    recognised: (bank: string) => `${bank}-Export erkannt`,
    generic: 'Bank-Export gelesen',
    new: (n: number) => (n === 1 ? '1 neue Buchung' : `${n} neue Buchungen`),
    known: (n: number) => `${n} kannte ich schon`,
    deleted: (n: number) => `${n} hattest du gelöscht`,
    deletedMark: 'hattest du gelöscht',
    joined: (n: number) => `${n} mit eigenen Einträgen zusammengeführt`,
    foreign: (n: number) => `${n} in anderer Währung übersprungen`,
    nothingNew: 'Nichts Neues darin.',
    close: 'Schließen',
    columns: 'Spalten noch nicht zugeordnet',
    whichAccount: 'Auf welches Konto?',
    next: 'Weiter',
    take: 'Übernehmen',
    view: 'Ansehen',
    dismiss: 'Nicht übernehmen',
    unknown: 'Diese Datei kenne ich nicht als Bank-Export. Es gehen CSV, CAMT-XML, OFX und QIF.',
    tooBig: 'Die Datei ist größer als 5 MB. Ein kürzerer Zeitraum geht.',
    tooManyRows: 'Die Datei hat mehr als 2.000 Zeilen. Ein kürzerer Zeitraum geht.',
    twice: 'Diese Datei ist schon eingelesen.',
    dropped: 'Noch nicht übernommen.',
    done: (n: number) => (n === 1 ? '1 Buchung übernommen.' : `${n} Buchungen übernommen.`),
    undo: 'Rückgängig',
    undone: 'Import zurückgenommen.',
    waiting: 'Bank-Export wartet',
    failed: 'Das hat nicht geklappt. Probier es noch einmal.',
    attention: (n: number) =>
      `Bank-Export wartet · ${n === 1 ? '1 neue Buchung' : `${n} neue Buchungen`}`,
    joinedMark: (date: string) => `mit Eintrag vom ${date} zusammengeführt`,
    /** A giro row that pays PayPal (or a payout from PayPal): a transfer with the PayPal account, not spending. */
    paypalTransferOut: (account: string) => `Umbuchung auf ${account}`,
    paypalTransferIn: (account: string) => `Umbuchung von ${account}`,
    isSalary: (income: string, date: string) => `Ist das „${income}“ vom ${date}?`,
    isSalaryYes: 'Ja',
    isSalaryNo: 'Nein, eigene Buchung',
    amountDiffers: (name: string, date: string, amount: string) =>
      `Ist das ${name} vom ${date}? Der Betrag ist anders: ${amount}.`,
    amountDiffersYes: 'Ja, zusammenführen',
    amountDiffersNo: 'Nein, eigene Buchung',
    markPaid: 'Als bezahlt markieren',
    fieldAmount: 'Betrag',
    fieldDate: 'Datum',
    fieldPayee: 'Empfänger',
    /** Screen readers: the line's region names the file it stands for. */
    lineLabel: (file: string) => `Import: ${file}`,
    /* Package 4b: the ways in (COPY §7). */
    shared: 'geteilt',
    folder: 'Ordner für Bank-Exporte',
    folderHint:
      'Neue Dateien darin erscheinen als Import-Zeile. Nemo liest nur und nur, solange die App läuft.',
    folderChoose: 'Ordner wählen',
    folderExisting: 'Dateien, die schon im Ordner liegen, liest Nemo nicht von selbst ein.',
    folderRefused: 'Bitte einen eigenen Ordner nur für Bank-Exporte wählen.',
    folderOff: 'Ordner nicht mehr beobachten',
    /** (4b build) State beside "Ordner wählen" while no folder is chosen (mockup p3-import-states §9). */
    folderNone: 'Aus',
    /** (4b build) The chosen folder is gone (deleted, drive unplugged): the watch stopped. */
    folderGone: 'Den Ordner gibt es nicht mehr.',
    shareAndroid: 'Auch aus der Banking-App: Teilen → Nemo.',
    sharePwa: 'In der installierten App: Datei teilen → Nemo.',
  },
  /* Finance & saving package 5: payment notifications as suggestions (docs/design/finance-saving/COPY.md §8). */
  notes: {
    setting: 'Zahlungen aus Benachrichtigungen',
    settingHint:
      'Macht aus Zahlungs-Benachrichtigungen gewählter Apps Vorschläge. Gebucht wird nur, was du annimmst.',
    sheetTitle: 'Zahlungen aus Benachrichtigungen',
    step1a:
      'Android gibt Nemo dafür Zugriff auf alle Benachrichtigungen aller Apps – auch darauf, sie wegzuwischen oder darauf zu antworten. Nemo tut das nie.',
    step1b:
      'Nemo behält nur Betrag, Händler und Tag – und nur von den Apps, die du unten wählst; solange ein Vorschlag wartet, auch, von welcher App er kam. Nichts davon verlässt das Gerät.',
    next: 'Weiter',
    step2: 'Von welchen Apps?',
    bankMissing: 'Deine Bank-App fehlt? Sie kommt dazu, sobald ihre Texte bekannt sind.',
    noApps: 'Keine passende App auf diesem Gerät gefunden.',
    allow: 'Zugriff erlauben',
    /** (5 build) A11Y §8: "Zugriff erlauben" says it leaves the app. */
    allowHint: 'Öffnet die Android-Einstellungen',
    later: 'Nicht jetzt',
    restricted:
      'Android blockiert das zuerst bei Apps, die nicht aus dem Play Store kommen. So geht es:',
    restrictedSteps: [
      'Einstellungen → Apps → Nemo öffnen.',
      'Oben rechts das Menü (drei Punkte) → „Eingeschränkte Einstellungen zulassen“.',
      'Zurück zu Nemo, noch einmal „Zugriff erlauben“.',
    ],
    on: 'Eingeschaltet. Vorschläge erscheinen bei den Buchungen.',
    done: 'Fertig',
    group: 'Vorschläge',
    row: (merchant: string, amount: string, day: string) => `${merchant} · ${amount} · ${day}`,
    today: 'heute',
    yesterday: 'gestern',
    book: 'Buchen',
    dismiss: 'Verwerfen',
    /** (5 build) A11Y open finding 8: the buttons carry the merchant. */
    bookLabel: (merchant: string) => `${merchant} buchen`,
    dismissLabel: (merchant: string) => `${merchant} verwerfen`,
    from: (apps: string) => `Aus Benachrichtigungen von ${apps}. Nichts wird von selbst gebucht.`,
    /** (5 build) Joins the app names: „Google Wallet und PayPal“. */
    and: 'und',
    maybeSame: 'vielleicht dieselbe Zahlung',
    booked: (amount: string, category: string) => `${amount} gebucht · ${category}`,
    /** (5 build) The toast without a guessed category. */
    bookedPlain: (amount: string) => `${amount} gebucht`,
    dismissed: 'Verworfen.',
    cardLine: (n: number) =>
      n === 1 ? '1 Vorschlag aus Zahlungen' : `${n} Vorschläge aus Zahlungen`,
    off: 'Ausgeschaltet. Wartende Vorschläge sind gelöscht. Nemo liest keine Benachrichtigungen mehr.',
    offGrant: 'Den Zugriff selbst nimmst du in den Android-Einstellungen zurück.',
    openAndroid: 'Android-Einstellungen öffnen',
    stateOff: 'Aus',
    stateOn: (apps: string) => apps,
    appOff: (app: string) => `${app} abgewählt. Seine wartenden Vorschläge sind gelöscht.`,
  },
  /* Finance & saving package 1 (docs/design/finance-saving/COPY.md §1–§3, §9, §10). `income` is the main income's
     name from `incomeName.ts` (only article-free sentences carry it). */
  sr: {
    hiddenAmount: 'Betrag ausgeblendet',
  },
  sheet: {
    title: 'So entsteht die Zahl',
    toSpend: 'Zum Ausgeben',
    notCounted: (account: string) => `${account} zählt nicht mit`,
    chooseAccounts: 'Konten wählen',
    goingOut: (date: string) => `Geht sicher noch ab bis ${date}`,
    subscriptions: (list: string) => `Abos: ${list}`,
    invoices: (list: string) => `Rechnungen: ${list}`,
    repeating: (list: string) => `Wiederkehrend: ${list}`,
    scheduled: (list: string) => `Geplant: ${list}`,
    deadlinePassed: (date: string) => `Frist war am ${date}`,
    setAside: 'Zurückgelegt',
    goalOn: (goal: string, account: string) => `${goal} (liegt auf: ${account})`,
    total: (date: string) => `Noch frei bis ${date}`,
    /** QA 8 G1: the sentence names what is divided and by how many days; today's spending comes off after. */
    perDay: (amount: string, n: number, spent?: string) =>
      `${amount} geteilt durch ${n === 1 ? '1 Tag' : `${n} Tage`}${spent ? `, minus ${spent} schon ausgegeben` : ''} → heute`,
    perWeek: (weekEnd: string, n: number) =>
      `bis ${weekEnd} (${n === 1 ? '1 Tag' : `${n} Tage`}) → diese Woche`,
    waitingTotal: 'Noch da',
    footIncome: (income: string, date: string) =>
      `${income} am ${date} zählt erst, wenn es da ist.`,
    footNoIncome: 'Kein regelmäßiger Geldeingang eingetragen: gerechnet wird bis Monatsende.',
    adjustBalance: 'Kontostand anpassen',
    srOpen: 'aufgeklappt',
    srClosed: 'zugeklappt',
    srMinus: 'abzüglich',
    srArrowToday: 'heute',
    srArrowWeek: 'diese Woche',
  },
  capture: {
    placeholder: 'Betrag',
    /** QA 7 G5: the phone's number keypad takes no word, so its example is the amount alone. */
    placeholderPhone: 'z. B. 62,40',
    placeholderText: 'z. B. Tanken 62,40',
    submit: 'Erfassen',
    unreadable: 'Das habe ich nicht als Betrag gelesen. Ein Betrag wie 12,90 reicht.',
    done: (amount: string, category: string) => `${amount} erfasst · ${category}`,
    doneBare: (amount: string) => `${amount} erfasst`,
    doneHidden: (category?: string) => (category ? `Erfasst · ${category}` : 'Erfasst'),
    chips: 'Kategorie wählen',
    change: 'Ändern',
    /** `free` is left out while no balance is entered (QA 8 G1): there is no figure to say. */
    srDone: (amount: string, category: string, free?: string) =>
      `${amount} erfasst als ${category}.${free ? ` Noch frei heute: ${free}` : ''}`,
    srDoneBare: (amount: string, free?: string) =>
      `${amount} erfasst.${free ? ` Noch frei heute: ${free}` : ''}`,
    srCategory: (category: string) => `Kategorie ${category}`,
    srUndone: (free?: string) => `Rückgängig gemacht.${free ? ` Noch frei heute: ${free}` : ''}`,
  },
  page: {
    counts: 'Zählt zum Ausgeben',
    countsHint: 'Der Stand dieses Kontos fließt in „Noch frei“ ein. Sparkonten sind anfangs aus.',
    /* Package 6: the finance page (COPY §9). */
    freeBlock: 'Noch frei',
    /** QA 8 G2: the month's sums on top of "Monat", above "Noch frei". */
    monthSums: (month: string, spent: string, earned: string) =>
      `Ausgegeben im ${month} ${spent} · Eingenommen ${earned}`,
    howBlock: 'So entsteht die Zahl',
    comingEmpty: (date: string) => `Bis zum ${date} ist nichts Geplantes eingetragen.`,
    comingSum: (amount: string) => `Zusammen ${amount}`,
    comingAll: (n: number) => `Alle ${n} anzeigen`,
    notCounted: 'zählt nicht mit',
    /** A row of "Was noch kommt" for screen readers: name, long date, amount (A11Y §9). */
    srComing: (name: string, date: string, amount: string) => `${name}, ${date}, ${amount}`,
  },
} as const;

/** Shape of these texts in every language. */
export type FinanceStrings = Shape<typeof deFinance>;

/** `finance` page texts in the current language (catalog part `finance`, then German). */
export const tFinance: typeof deFinance = localizeArea(deFinance, 'finance');
