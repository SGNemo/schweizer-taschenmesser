import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `invoices` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`) stay in `t.invoices` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/invoices.ts`.
 */
export const deInvoices = {
  ext: {
    views: { all: 'Alle' },
    state: {
      partial: 'Teilweise bezahlt',
      overdue: 'Überfällig',
      rest: (amount: string) => `Noch ${amount} offen`,
    },
    payment: {
      title: 'Teilzahlungen',
      none: 'Noch keine Teilzahlung.',
      add: 'Teilzahlung erfassen',
      amount: 'Gezahlte Summe',
      date: 'Gezahlt am',
      remove: 'Teilzahlung entfernen',
      row: (amount: string, date: string) => `${amount} am ${date}`,
      tooMuch: (amount: string) => `Höchstens ${amount}, so viel ist noch offen.`,
      added: 'Teilzahlung erfasst.',
      coversRest: 'Damit ist die Rechnung bezahlt.',
      removed: 'Teilzahlung entfernt.',
    },
    dunning: {
      label: 'Mahnstufe',
      none: 'Keine Mahnung',
      level: (n: number) => `${n}. Mahnung`,
      date: 'Mahnung vom',
    },
    pay: {
      title: 'Zahlungsdaten',
      iban: 'IBAN des Empfängers',
      bic: 'BIC',
      copyAll: 'Zahlungsdaten kopieren',
      copied: 'Zahlungsdaten kopiert.',
      copyIban: 'IBAN kopieren',
      ibanCopied: 'IBAN kopiert.',
      ibanCheck: 'Die IBAN sieht nicht vollständig aus. Bitte noch einmal prüfen.',
      recipient: 'Empfänger',
      reference: 'Verwendungszweck',
      amount: 'Betrag',
    },
    attachment: {
      label: 'Beleg',
      add: 'PDF oder Foto anhängen',
      replace: 'Anderen Beleg wählen',
      remove: 'Beleg entfernen',
      localOnly: 'Der Beleg bleibt auf diesem Gerät.',
      otherDevice: 'Der Beleg wurde auf einem anderen Gerät angehängt und liegt hier nicht.',
      open: 'Beleg öffnen',
      save: 'Beleg herunterladen',
      previewOf: (name: string) => `Vorschau: ${name}`,
      tooBig: (max: string) => `Die Datei ist größer als ${max}.`,
      wrongType: 'Bitte ein PDF oder ein Foto wählen.',
    },
    openBooking: 'Buchung ansehen',
    head: {
      nothing: 'Nichts offen',
      open: 'offen',
      /** The important part first: a line cut short on the phone still says the right thing. */
      context: (n: number, overdue: number) => {
        const count = n === 1 ? '1 Rechnung' : `${n} Rechnungen`;
        return overdue > 0 ? `Frist vorbei: ${overdue} · ${count}` : count;
      },
      /** The phone's head line has about 130 px: the same facts in under 20 characters. */
      contextShort: (n: number, overdue: number) => {
        if (overdue === 0) return n === 1 ? '1 Rechnung' : `${n} Rechnungen`;
        return overdue === n ? `Frist vorbei: ${overdue}` : `Frist vorbei: ${overdue} von ${n}`;
      },
    },
    batch: {
      select: 'Auswählen',
      selectAll: 'Alle auswählen',
      paid: (n: number) =>
        n === 1 ? '1 Rechnung als bezahlt markiert.' : `${n} Rechnungen als bezahlt markiert.`,
    },
    search: {
      label: 'Rechnungen durchsuchen',
      placeholder: 'Rechnungen suchen',
      /** On the phone the field is about 110 px wide; the hidden label still says what is searched. */
      placeholderShort: 'Suchen',
      none: (q: string) => `Keine Rechnung passt zu „${q}“.`,
      clear: 'Suche leeren',
    },
    overview: {
      tab: 'Überblick',
      figures: 'Rechnungen in Zahlen',
      late: 'Frist vorbei',
      lateNone: 'Alle Fristen laufen noch.',
      lateShow: (n: number) =>
        n === 1
          ? 'Frist vorbei: 1 Rechnung, in der Liste zeigen'
          : `Frist vorbei: ${n} Rechnungen, in der Liste zeigen`,
      paidMonth: (month: string) => `Bezahlt im ${month}`,
      count: (n: number) => (n === 1 ? '1 Rechnung' : `${n} Rechnungen`),
      byPayee: 'Nach Empfänger',
      byPayeeOpen: 'Offen nach Empfänger',
      byPayeePaid: 'Bezahlt nach Empfänger, letzte 12 Monate',
      show: 'Zeigen',
      showOpen: 'Offen',
      showPaid: 'Bezahlt, 12 Monate',
      centreOpen: 'offen',
      centrePaid: 'bezahlt',
      emptyOpen: 'Gerade ist nichts offen.',
      emptyPaid: 'In den letzten 12 Monaten noch nichts bezahlt.',
      months: 'Bezahlt pro Monat',
      skipped: (n: number, currency: string) =>
        n === 1
          ? `1 Rechnung in anderer Währung ist hier nicht dabei; alles in ${currency}.`
          : `${n} Rechnungen in anderer Währung sind hier nicht dabei; alles in ${currency}.`,
    },
    detail: {
      label: 'Rechnung im Detail',
      eyebrow: 'Rechnung',
      rest: (rest: string, total: string) => `${rest} offen von ${total}`,
    },
  },
  importDetail: (amount: string, due: string) => `${amount} · fällig ${due}`,
  dueTitle: (payee: string) => `Rechnung fällig: ${payee}`,
  dueBody: (amount: string, date: string) => `${amount} · fällig am ${date}`,
  title: 'Rechnungen',
  add: 'Rechnung eintragen',
  edit: 'Rechnung bearbeiten',
  planTitle: (payee: string) => `${payee} bezahlen`,
  planDunned: (detail?: string) => (detail ? `Mahnung · ${detail}` : 'Mahnung'),
  planDunnedUntil: (amount: string, until: string) => `${amount} bis ${until}`,
  planDunnedBy: (until: string) => `bis ${until}`,
  /** The plan row's main action: opens this module's pay step, never pays by itself. */
  planAction: 'Bezahlt …',
  /** A tick in the plan (planner day room 3, COPY P18c / P18b): what happened to the money. */
  planDoneNote: 'als heute bezahlt',
  planDoneNoteMany: 'Rechnungen als heute bezahlt',
  links: {
    origin: 'Aus Mail',
    dunning: (day?: string) => (day ? `Mahnung aus Mail vom ${day}` : 'Mahnung aus Mail'),
    about: 'Verknüpft',
    plan: 'Im Plan',
    planDay: (day: string) => `Im Plan · ${day}`,
    openMail: (subject: string) => `Mail „${subject}“ öffnen`,
    gone: 'Gibt es nicht mehr.',
    elsewhere: 'Nicht auf diesem Gerät.',
    inBrowser: 'Im Browser öffnen',
    remove: 'Entfernen',
    removeFor: (subject: string) => `Verknüpfung zu „${subject}“ entfernen`,
    removed: 'Verknüpfung entfernt.',
  },
  payStep: {
    title: (payee: string) => `${payee} bezahlt?`,
    open: (amount: string) => `Offen: ${amount}`,
    amountHint: 'Weniger als der offene Betrag wird als Teilzahlung erfasst.',
    confirm: 'Bezahlt',
    /** The invoice was paid elsewhere while the step was open: nothing was written. */
    alreadyPaid: 'Schon bezahlt.',
    failed: 'Das hat nicht geklappt. Probier es noch einmal.',
  },
  payee: 'Empfänger',
  reference: 'Verwendungszweck / Rechnungsnummer',
  dueDate: 'Fällig am',
  issueDate: 'Rechnungsdatum',
  issueDateHint: 'Damit eine schon vorher bezahlte Rechnung ihre Buchung findet.',
  paidAt: 'Bezahlt am',
  open: 'Offen',
  paid: 'Bezahlt',
  markPaid: 'Als bezahlt markieren',
  markedPaid: 'Als bezahlt markiert.',
  reopen: 'Wieder öffnen',
  repeat: 'Wiederholen',
  repeatHint: 'Wird die Rechnung bezahlt, entsteht die nächste automatisch.',
  repeatMeta: (every: string) => `↻ ${every}`,
  repeatOptions: {
    none: 'Nie',
    monthly: 'Monatlich',
    quarterly: 'Vierteljährlich',
    yearly: 'Jährlich',
  },
  undo: 'Rückgängig',
  empty: 'Keine offenen Rechnungen. Trag eine mit Frist ein – du wirst rechtzeitig erinnert.',
  emptyPaid: 'Noch keine bezahlten Rechnungen.',
  openTotal: 'Offen gesamt',
  overdue: 'Überfällig',
  widgetEmpty: 'Keine offenen Rechnungen.',
  openCount: (n: number) => (n === 1 ? '1 offene Rechnung' : `${n} offene Rechnungen`),
  view: 'Status',
} as const;

/** Shape of these texts in every language. */
export type InvoicesStrings = Shape<typeof deInvoices>;

/** `invoices` page texts in the current language (catalog part `invoices`, then German). */
export const tInvoices: typeof deInvoices = localizeArea(deInvoices, 'invoices');
