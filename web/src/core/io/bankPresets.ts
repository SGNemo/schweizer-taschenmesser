/**
 * Known bank CSV layouts as plain data: delimiter, encoding, column names. Taken from the banks'
 * publicly described export formats; names are normalized (`normalizeHeader`: lower case, no umlaut
 * dots, punctuation = one space). A preset is recognised from the header row alone; the file's own
 * order of rows and the lines above the header do not matter.
 */
import { hasAmount, locateHeader, type BankCsvLayout } from './bank';
import type { Delimiter } from './csv';

export interface BankPreset {
  id: string;
  /** Bank name as the banks print it (not translated). */
  name: string;
  /** Usual encoding of the export. The app reads UTF-8 first and falls back to Windows-1252. */
  encoding: 'utf-8' | 'windows-1252';
  layout: BankCsvLayout & { delimiter: Delimiter };
  /** Normalized header names that must all be present for the preset to be recognised. */
  signature: readonly string[];
}

const WAEHRUNG = ['waehrung', 'wahrung'] as const;

/** Most specific first: the first preset whose signature fits wins. */
export const BANK_PRESETS: readonly BankPreset[] = [
  {
    // PostFinance E-Finance "Bewegungen" (Switzerland): a few "Datum von:" lines above the header, money in and out in
    // a column each. Built from published descriptions of the export; the rows in the fixture are invented.
    id: 'postfinance',
    name: 'PostFinance',
    encoding: 'utf-8',
    signature: ['datum', 'avisierungstext', 'gutschrift in chf', 'lastschrift in chf'],
    layout: {
      delimiter: ';',
      decimal: '.',
      currency: 'CHF',
      columns: {
        date: ['datum'],
        amount: [],
        credit: ['gutschrift in chf'],
        debit: ['lastschrift in chf'],
        // The notice text holds the other party and the purpose in one: it becomes the payee.
        payee: ['avisierungstext'],
        purpose: [],
        bookingText: ['bewegungstyp'],
      },
    },
  },
  {
    // UBS "Kontobewegungen" (Switzerland): currency column, debit ("Belastung") and credit ("Gutschrift") apart.
    id: 'ubs',
    name: 'UBS',
    encoding: 'utf-8',
    signature: ['abschlussdatum', 'buchungsdatum', 'belastung', 'gutschrift'],
    layout: {
      delimiter: ';',
      decimal: '.',
      columns: {
        date: ['buchungsdatum'],
        amount: [],
        credit: ['gutschrift'],
        debit: ['belastung'],
        currency: WAEHRUNG,
        payee: ['beschreibung 1', 'beschreibung1'],
        purpose: ['beschreibung 2', 'beschreibung2'],
        balance: ['saldo'],
        reference: ['transaktions nr'],
      },
    },
  },
  {
    id: 'volksbank',
    name: 'Volksbank / GLS',
    encoding: 'windows-1252',
    signature: ['name zahlungsbeteiligter', 'saldo nach buchung', 'buchungstag'],
    layout: {
      delimiter: ';',
      decimal: ',',
      columns: {
        date: ['buchungstag'],
        amount: ['betrag'],
        currency: WAEHRUNG,
        payee: ['name zahlungsbeteiligter'],
        purpose: ['verwendungszweck'],
        bookingText: ['buchungstext'],
        account: ['iban auftragskonto'],
        balance: ['saldo nach buchung'],
      },
    },
  },
  {
    id: 'dkb-neu',
    name: 'DKB',
    encoding: 'utf-8',
    signature: ['buchungsdatum', 'status', 'zahlungspflichtige r', 'zahlungsempfanger in'],
    layout: {
      delimiter: ';',
      decimal: ',',
      // German accounts without a currency column: the euro, so a file never lands in an account of another one.
      currency: 'EUR',
      pendingValues: ['vorgemerkt'],
      // One column per party: the other side of the booking is the payee, whatever the direction.
      payeeOut: ['zahlungsempfanger in'],
      payeeIn: ['zahlungspflichtige r'],
      columns: {
        date: ['buchungsdatum'],
        amount: ['betrag'],
        payee: ['zahlungsempfanger in', 'zahlungspflichtige r'],
        purpose: ['verwendungszweck'],
        bookingText: ['umsatztyp'],
        status: ['status'],
      },
    },
  },
  {
    id: 'dkb-alt',
    name: 'DKB (alt)',
    encoding: 'windows-1252',
    signature: ['buchungstag', 'auftraggeber begunstigter', 'betrag eur'],
    layout: {
      delimiter: ';',
      decimal: ',',
      currency: 'EUR',
      columns: {
        date: ['buchungstag'],
        amount: ['betrag eur'],
        payee: ['auftraggeber begunstigter'],
        purpose: ['verwendungszweck'],
        bookingText: ['buchungstext'],
      },
    },
  },
  {
    id: 'ing',
    name: 'ING',
    encoding: 'windows-1252',
    signature: ['buchung', 'valuta', 'auftraggeber empfanger', 'saldo'],
    layout: {
      delimiter: ';',
      decimal: ',',
      columns: {
        date: ['buchung'],
        amount: ['betrag'],
        currency: ['wahrung'],
        payee: ['auftraggeber empfanger'],
        purpose: ['verwendungszweck'],
        bookingText: ['buchungstext'],
        balance: ['saldo'],
      },
    },
  },
  {
    id: 'comdirect',
    name: 'comdirect',
    encoding: 'windows-1252',
    signature: ['buchungstag', 'vorgang', 'buchungstext', 'umsatz in eur'],
    layout: {
      delimiter: ';',
      decimal: ',',
      // The payee and the purpose are both inside the booking text.
      textSplit: 'comdirect',
      currency: 'EUR',
      columns: {
        date: ['buchungstag'],
        amount: ['umsatz in eur'],
        payee: [],
        purpose: [],
        bookingText: ['buchungstext'],
      },
    },
  },
  {
    id: 'n26',
    name: 'N26',
    encoding: 'utf-8',
    signature: ['booking date', 'partner name', 'payment reference', 'amount eur'],
    layout: {
      delimiter: ',',
      decimal: '.',
      currency: 'EUR',
      columns: {
        date: ['booking date'],
        amount: ['amount eur'],
        payee: ['partner name'],
        purpose: ['payment reference'],
        bookingText: ['type'],
      },
    },
  },
  {
    id: 'n26-de',
    name: 'N26',
    encoding: 'utf-8',
    signature: ['datum', 'empfanger', 'transaktionstyp', 'betrag eur'],
    layout: {
      delimiter: ',',
      decimal: '.',
      currency: 'EUR',
      columns: {
        date: ['datum'],
        amount: ['betrag eur'],
        payee: ['empfanger'],
        purpose: ['verwendungszweck'],
        bookingText: ['transaktionstyp'],
      },
    },
  },
  {
    // PayPal's activity download (private account, German): every payment the bank funds comes with a row
    // "Bankgutschrift auf PayPal-Konto" – a transfer, left out like the other moves of PayPal's own balance.
    // Built from the header of a real export; the rows in the fixture are invented.
    id: 'paypal',
    name: 'PayPal',
    encoding: 'utf-8',
    signature: ['transaktionscode', 'auswirkung auf guthaben', 'brutto', 'netto'],
    layout: {
      delimiter: ',',
      decimal: ',',
      transferValues: [
        'bankgutschrift auf paypal konto',
        'von nutzer eingeleitete abbuchung',
        'ruckbuchung von ach gutschrift',
        'einbehaltung fur offene autorisierung',
        'ruckbuchung allgemeiner einbehaltung',
      ],
      payeeFromBookingText: true,
      columns: {
        date: ['datum'],
        // Netto = what the row did to the balance (Brutto less PayPal's fee).
        amount: ['netto'],
        currency: WAEHRUNG,
        payee: ['name'],
        purpose: ['artikelbezeichnung'],
        bookingText: ['typ'],
        status: ['status'],
        balance: ['guthaben'],
        reference: ['transaktionscode'],
      },
    },
  },
  {
    id: 'sparkasse-camt',
    name: 'Sparkasse (CSV-CAMT)',
    encoding: 'windows-1252',
    signature: ['buchungstext', 'beguenstigter zahlungspflichtiger', 'kontonummer iban'],
    layout: {
      delimiter: ';',
      decimal: ',',
      columns: {
        date: ['buchungstag'],
        amount: ['betrag'],
        currency: WAEHRUNG,
        payee: ['beguenstigter zahlungspflichtiger'],
        purpose: ['verwendungszweck'],
        bookingText: ['buchungstext'],
        account: ['auftragskonto'],
      },
    },
  },
  {
    id: 'sparkasse-mt940',
    name: 'Sparkasse (MT940-CSV)',
    encoding: 'windows-1252',
    signature: ['beguenstigter zahlungspflichtiger', 'blz', 'buchungstag'],
    layout: {
      delimiter: ';',
      decimal: ',',
      columns: {
        date: ['buchungstag'],
        amount: ['betrag'],
        currency: WAEHRUNG,
        payee: ['beguenstigter zahlungspflichtiger'],
        purpose: ['verwendungszweck'],
        bookingText: ['buchungstext'],
        account: ['auftragskonto'],
      },
    },
  },
];

/** The preset whose header is in the file, or undefined for an unknown layout. */
export function detectBankPreset(text: string): BankPreset | undefined {
  const body = text.replace(/^\uFEFF/, '');
  for (const preset of BANK_PRESETS) {
    const hit = locateHeader(
      body,
      (keys) =>
        preset.signature.every((k) => keys.has(k)) &&
        preset.layout.columns.date.some((k) => keys.has(k)) &&
        hasAmount(keys, preset.layout.columns),
      preset.layout.delimiter,
    );
    if (hit) return preset;
  }
  return undefined;
}
