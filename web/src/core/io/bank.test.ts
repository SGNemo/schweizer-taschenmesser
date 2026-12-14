// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { setFormatPref } from '@/core/i18n/format';
import { BankFormatError, bankDedupeKey, parseBankCsv, parseBankFile, parseCamt } from './bank';

// Invented data in the layout of the savings banks' "CSV-CAMT" export (semicolon, quotes, dd.MM.yy).
const HEADER =
  '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
const CSV = [
  HEADER,
  '"DE00123456780000000001";"03.09.26";"03.09.26";"LASTSCHRIFT";"Streaming Monatsbeitrag Sep";"";"";"";"";"";"";"Filmfreund GmbH";"DE00999999990000000002";"TESTDEFFXXX";"-9,99";"EUR";"Umsatz gebucht"',
  '"DE00123456780000000001";"01.09.26";"01.09.26";"GEHALT/RENTE";"Gehalt September";"";"";"";"";"";"";"Beispiel AG";"DE00999999990000000003";"TESTDEFFXXX";"2.345,67";"EUR";"Umsatz gebucht"',
  '"DE00123456780000000001";"kaputt";"";"";"";"";"";"";"";"";"";"";"";"";"12,00";"EUR";""',
].join('\r\n');

describe('parseBankCsv: payee column with real umlauts (QA B28)', () => {
  it.each([
    'Auftraggeber/Empfänger',
    'Empfänger',
    'Begünstigter/Zahlungspflichtiger',
    'Zahlungsempfänger',
  ])('reads the payee from "%s"', (name) => {
    const csv = `Buchungstag;Wertstellung;${name};Buchungstext;Verwendungszweck;Betrag;Währung\n05.10.2026;05.10.2026;Müller GmbH;Gutschrift;Rechnung 2026-041 Beratung Oktober;2.400,00;EUR\n`;
    const [tx] = parseBankCsv(csv).transactions;
    expect(tx).toMatchObject({
      payee: 'Müller GmbH',
      purpose: 'Rechnung 2026-041 Beratung Oktober',
    });
  });
});

describe('parseBankCsv', () => {
  it('reads dates, signed amounts, payee, purpose and own account', () => {
    const r = parseBankCsv(CSV);
    expect(r.format).toBe('csv');
    expect(r.skipped).toBe(1);
    expect(r.transactions).toEqual([
      {
        date: '2026-09-03',
        amountMinor: -999,
        currency: 'EUR',
        payee: 'Filmfreund GmbH',
        purpose: 'Streaming Monatsbeitrag Sep',
        accountIban: 'DE00123456780000000001',
      },
      {
        date: '2026-09-01',
        amountMinor: 234567,
        currency: 'EUR',
        payee: 'Beispiel AG',
        purpose: 'Gehalt September',
        accountIban: 'DE00123456780000000001',
      },
    ]);
  });

  it('accepts a byte order mark and other common column names', () => {
    const text =
      '﻿Buchungstag;Verwendungszweck;Name Zahlungsbeteiligter;Betrag;Währung\n05.10.2026;Miete;Vermieter Mustermann;-650,00;EUR';
    expect(parseBankCsv(text).transactions[0]).toMatchObject({
      date: '2026-10-05',
      amountMinor: -65000,
      payee: 'Vermieter Mustermann',
    });
  });

  it('a file without a currency column leaves the currency to the target account', () => {
    const text =
      'Buchungstag;Verwendungszweck;Empfänger;Betrag\n05.10.2026;Miete;Vermieter;-650,00';
    expect(parseBankCsv(text).transactions[0]!.currency).toBe('');
  });

  it('rejects files without date and amount columns', () => {
    expect(() => parseBankCsv('a;b\n1;2')).toThrow(BankFormatError);
  });
});

const CAMT = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02">
  <BkToCstmrStmt>
    <Stmt>
      <Acct><Id><IBAN>DE00123456780000000001</IBAN></Id></Acct>
      <Ntry>
        <Amt Ccy="EUR">9.99</Amt>
        <CdtDbtInd>DBIT</CdtDbtInd>
        <BookgDt><Dt>2026-09-03</Dt></BookgDt>
        <NtryDtls><TxDtls>
          <RltdPties><Cdtr><Nm>Filmfreund GmbH</Nm></Cdtr></RltdPties>
          <RmtInf><Ustrd>Streaming Monatsbeitrag</Ustrd><Ustrd>Sep</Ustrd></RmtInf>
        </TxDtls></NtryDtls>
      </Ntry>
      <Ntry>
        <Amt Ccy="EUR">2345.67</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <BookgDt><Dt>2026-09-01</Dt></BookgDt>
        <NtryDtls><TxDtls>
          <RltdPties><Dbtr><Nm>Beispiel AG</Nm></Dbtr></RltdPties>
        </TxDtls></NtryDtls>
        <AddtlNtryInf>Gehalt</AddtlNtryInf>
      </Ntry>
      <Ntry><Amt Ccy="EUR">1.00</Amt><CdtDbtInd>DBIT</CdtDbtInd></Ntry>
    </Stmt>
  </BkToCstmrStmt>
</Document>`;

describe('comdirect text split on a hostile cell (bank-import review 2026-11)', () => {
  it('a booking text with a long run of spaces is read in linear time', async () => {
    const { BANK_PRESETS } = await import('./bankPresets');
    const preset = BANK_PRESETS.find((p) => p.id === 'comdirect')!;
    const header = 'Buchungstag;Wertstellung (Valuta);Vorgang;Buchungstext;Umsatz in EUR';
    const cell = `Auftraggeber: x${' '.repeat(400_000)}y Buchungstext: z`;
    const started = performance.now();
    const r = parseBankFile(`${header}\n01.11.2026;01.11.2026;Lastschrift;"${cell}";-1,00`, {
      layout: preset.layout,
    });
    expect(performance.now() - started).toBeLessThan(2000);
    expect(r.transactions[0]).toMatchObject({ payee: 'x y', purpose: 'z' });
  });
});

describe('parseCamt', () => {
  it('reads debits and credits with the right party and sign', () => {
    const r = parseCamt(CAMT);
    expect(r.format).toBe('camt');
    expect(r.skipped).toBe(1); // entry without a date
    expect(r.transactions).toEqual([
      {
        date: '2026-09-03',
        amountMinor: -999,
        currency: 'EUR',
        payee: 'Filmfreund GmbH',
        purpose: 'Streaming Monatsbeitrag Sep',
        accountIban: 'DE00123456780000000001',
      },
      {
        date: '2026-09-01',
        amountMinor: 234567,
        currency: 'EUR',
        payee: 'Beispiel AG',
        purpose: 'Gehalt',
        accountIban: 'DE00123456780000000001',
      },
    ]);
  });

  it('reads the reference: entry AcctSvcrRef, else the transaction one, else the end-to-end id', () => {
    const entry = (refs: string, own = '') => `<Document><BkToCstmrStmt><Stmt>
      <Ntry><Amt Ccy="EUR">12.90</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-11-12</Dt></BookgDt>${own}
        <NtryDtls><TxDtls><Refs>${refs}</Refs></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>`;
    const ref = (xml: string) => parseCamt(xml).transactions[0]!.bankRef;
    expect(ref(entry('<AcctSvcrRef>TX-1</AcctSvcrRef>', '<AcctSvcrRef>NTRY-1</AcctSvcrRef>'))).toBe(
      'NTRY-1',
    );
    expect(ref(entry('<AcctSvcrRef>TX-1</AcctSvcrRef><EndToEndId>E2E-1</EndToEndId>'))).toBe(
      'TX-1',
    );
    expect(ref(entry('<EndToEndId>E2E-1</EndToEndId>'))).toBe('E2E-1');
    // The placeholder of a payment without an end-to-end id is no reference.
    expect(ref(entry('<EndToEndId>NOTPROVIDED</EndToEndId>'))).toBeUndefined();
    expect(ref(entry(''))).toBeUndefined();
  });

  it('refuses XML with a document type or entity declaration before parsing (no entity expansion)', () => {
    const dtd = CAMT.replace(
      '<Document',
      '<!DOCTYPE Document [<!ENTITY x SYSTEM "file:///etc/passwd">]>\n<Document',
    );
    expect(() => parseCamt(dtd)).toThrow(BankFormatError);
    expect(() => parseBankFile(dtd)).toThrow(BankFormatError);
    expect(() => parseCamt(CAMT.replace('<Document', '<!doctype Document>\n<Document'))).toThrow(
      BankFormatError,
    );
  });

  it('works for another camt version namespace and rejects non-CAMT XML', () => {
    expect(parseCamt(CAMT.replace('camt.053.001.02', 'camt.052.001.08')).transactions).toHaveLength(
      2,
    );
    expect(() => parseCamt('<a><b/></a>')).toThrow(BankFormatError);
    expect(() => parseCamt('<a>')).toThrow(BankFormatError);
  });

  describe('amounts always use "." as the decimal mark, whatever the format region (X23)', () => {
    const one = (amount: string) =>
      CAMT.replace('<Amt Ccy="EUR">9.99</Amt>', `<Amt Ccy="EUR">${amount}</Amt>`);
    afterEach(() => setFormatPref('auto'));

    it.each(['de-DE', 'en-US', 'de-CH'] as const)('in %s', (region) => {
      setFormatPref(region);
      const amountOf = (amount: string) => parseCamt(one(amount)).transactions[0]!.amountMinor;
      expect(amountOf('12.500')).toBe(-1250);
      expect(amountOf('12.50000')).toBe(-1250);
      expect(amountOf('12.5')).toBe(-1250);
      expect(amountOf('1234')).toBe(-123400);
      expect(amountOf('9.99')).toBe(-999);
    });

    it('skips an amount with a sub-cent part or a group mark', () => {
      setFormatPref('de-DE');
      for (const amount of ['12.505', '1,50', '1.234,56', '12.123456', '-5.00']) {
        const r = parseCamt(one(amount));
        expect(r.skipped, amount).toBe(2);
        expect(r.transactions, amount).toHaveLength(1);
      }
    });
  });
});

describe('parseBankFile / bankDedupeKey', () => {
  it('picks the parser from the content', () => {
    expect(parseBankFile(CSV).format).toBe('csv');
    expect(parseBankFile(CAMT).format).toBe('camt');
  });

  it('gives the same key for the same booking from either format', () => {
    const a = parseBankFile(CSV).transactions[0]!;
    const b = parseBankFile(CAMT).transactions[0]!;
    expect(bankDedupeKey(a)).toBe(bankDedupeKey(b));
  });
});

describe('B10 (round 5): skipped rows are named by line, reason and payee', () => {
  const row = (date: string, payee: string, amount: string) =>
    `"DE00123456780000000001";"${date}";"${date}";"KARTENZAHLUNG";"Einkauf";"";"";"";"";"";"";"${payee}";"DE00999999990000000002";"TESTDEFFXXX";"${amount}";"EUR";"Umsatz gebucht"`;

  it('counts file lines (blank lines included) and keeps the cell as written', () => {
    const text = [
      HEADER,
      row('05.11.26', 'Stadtwerke', '-78,00'),
      '',
      row('28.10.26', 'Max Beispiel', '1e3'),
      row('31.02.26', 'Tankstelle Süd', '-60,00'),
    ].join('\r\n');
    const r = parseBankCsv(text);
    expect(r.skipped).toBe(2);
    expect(r.skippedRows).toEqual([
      { line: 4, reason: 'amount', value: '1e3', label: 'Max Beispiel' },
      { line: 5, reason: 'date', value: '31.02.26', label: 'Tankstelle Süd' },
    ]);
  });

  it('names at most three rows, the count stays complete', () => {
    const bad = Array.from({ length: 5 }, (_, i) => row('kaputt', `Laden ${i}`, '-1,00'));
    const r = parseBankCsv([HEADER, ...bad].join('\n'));
    expect(r.skipped).toBe(5);
    expect(r.skippedRows?.map((x) => x.line)).toEqual([2, 3, 4]);
  });

  it('a clean file carries no list', () => {
    expect(parseBankCsv([HEADER, row('05.11.26', 'A', '-1,00')].join('\n')).skippedRows).toBe(
      undefined,
    );
  });
});
