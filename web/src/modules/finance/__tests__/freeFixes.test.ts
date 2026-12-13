/**
 * "Noch frei" fixes from the backlog sweep §16 (finance/free.ts, services.ts): one case per finding, concrete numbers.
 * Today is 10 Dec 2026, the salary comes on 1 Jan 2027 (horizon 31 Dec), the Giro holds 1.000 € today. All data
 * invented, amounts in cents.
 */
import { describe, expect, it } from 'vitest';
import { computeFree, paidByBooking } from '../free';
import { repeatCovers } from '../services';
import { eur, invoice, salary, scenario, tx, type TxSpec } from './freeFixtures';

const TODAY = '2026-12-10';
const GIRO = { id: 'giro', name: 'Girokonto', kind: 'checking' as const, balance: eur(1000) };

const free = (o: { base?: TxSpec[]; extra?: TxSpec[]; invoices?: ReturnType<typeof invoice>[] }) =>
  computeFree(
    scenario({
      today: TODAY,
      accounts: [GIRO],
      base: [salary('2026-12-01'), ...(o.base ?? [])],
      ...(o.extra ? { extra: o.extra } : {}),
      ...(o.invoices ? { invoices: o.invoices } : {}),
    }),
  );

const sources = (r: ReturnType<typeof computeFree>) =>
  r.parts.going.map((g) => [g.source, g.ref, g.minor]);

describe('1 – a part payment never pays the rest', () => {
  // 100 € invoice, 50 € paid as a part on 5 Dec: 50 € are still open, and the part's booking equals that rest.
  const rest = invoice('i1', 'Zahnarzt Dr. Beispiel', 50, '2026-12-20', '2026-12-01');
  const part: TxSpec = {
    id: 'inv-i1-p1',
    accountId: 'giro',
    amountMinor: eur(50),
    date: '2026-12-05',
    payee: 'Zahnarzt Dr. Beispiel',
    sourceRef: 'invoice:i1',
  };

  it('the 50 € rest stays in "geht ab": 1.000 € − 50 € = 950 € free', () => {
    const r = free({ base: [part], invoices: [rest] });
    expect(sources(r)).toEqual([['invoice', 'i1', 5000]]);
    expect(r.freeMinor).toBe(eur(950));
  });

  it('only the booking of the rest (`inv-i1`) pays it; a part never, not by its text either', () => {
    expect(paidByBooking(rest, tx(part))).toBe(false);
    expect(paidByBooking(rest, tx({ ...part, sourceRef: undefined }))).toBe(false);
    expect(paidByBooking(rest, tx({ ...part, id: 'inv-i1' }))).toBe(true);
  });

  it('a booking linked to another invoice never pays this one', () => {
    expect(paidByBooking(rest, tx({ ...part, id: 'inv-i2', sourceRef: 'invoice:i2' }))).toBe(false);
  });
});

describe('2 – a one-off expense after today counts in "geht ab"', () => {
  it('400 € on 15 Dec: 1.000 € − 400 € = 600 € free; one on 5 Jan (after the horizon) does not count', () => {
    const r = free({
      extra: [
        {
          id: 'tv',
          accountId: 'giro',
          amountMinor: eur(400),
          date: '2026-12-15',
          payee: 'Elektromarkt',
        },
        { id: 'jan', accountId: 'giro', amountMinor: eur(70), date: '2027-01-05', payee: 'Später' },
      ],
    });
    expect(sources(r)).toEqual([['scheduled', 'tv', 40000]]);
    expect(r.goingMinor).toBe(eur(400));
    expect(r.freeMinor).toBe(eur(600));
  });

  it('a planned 12,99 € charge with its booking dated after today counts once', () => {
    const r = computeFree({
      ...scenario({
        today: TODAY,
        accounts: [GIRO],
        base: [salary('2026-12-01')],
        extra: [
          {
            id: 'sub-streamly-2026-12-15',
            accountId: 'giro',
            amountMinor: 1299,
            date: '2026-12-15',
            payee: 'Streamly',
            sourceRef: 'subscription:streamly',
          },
        ],
      }),
      charges: [
        {
          subscriptionId: 'streamly',
          name: 'Streamly',
          amountMinor: 1299,
          currency: 'EUR',
          date: '2026-12-15',
        },
      ],
    });
    expect(r.goingMinor).toBe(1299);
  });
});

describe('3 – a booking pays at most one invoice, and only once it has happened', () => {
  it('86,40 € with the reference, dated tomorrow: goes out once (not 172,80 €), the invoice is not paid yet', () => {
    const inv = invoice(
      'stw',
      'Stadtwerke Musterstadt',
      86.4,
      '2026-12-20',
      '2026-12-01',
      'RE-4711',
    );
    const tomorrow: TxSpec = {
      id: 'b1',
      accountId: 'giro',
      amountMinor: eur(86.4),
      date: '2026-12-11',
      payee: 'Überweisung',
      note: 'RE-4711',
    };
    expect(paidByBooking(inv, tx(tomorrow), TODAY)).toBe(false);
    expect(paidByBooking(inv, tx({ ...tomorrow, date: TODAY }), TODAY)).toBe(true);
    const r = free({ extra: [tomorrow], invoices: [inv] });
    expect(r.goingMinor).toBe(eur(86.4));
    expect(r.freeMinor).toBe(eur(1000 - 86.4));
  });

  it('two 80 € invoices of one payee, one 80 € booking: the later one (22 Dec) stays, 920 € free', () => {
    const r = free({
      base: [
        {
          id: 'b2',
          accountId: 'giro',
          amountMinor: eur(80),
          date: '2026-12-08',
          payee: 'Stadtwerke Musterstadt',
        },
      ],
      invoices: [
        invoice('a', 'Stadtwerke Musterstadt', 80, '2026-12-15', '2026-12-01'),
        invoice('b', 'Stadtwerke Musterstadt', 80, '2026-12-22', '2026-12-01'),
      ],
    });
    expect(sources(r)).toEqual([['invoice', 'b', 8000]]);
    expect(r.freeMinor).toBe(eur(920));
  });
});

describe('4 – a series stands for an invoice only inside the invoice’s window', () => {
  const rent: TxSpec = {
    id: 'miete',
    accountId: 'giro',
    amountMinor: eur(650),
    date: '2026-11-15',
    payee: 'Hausverwaltung Muster',
    repeat: 'monthly',
  };

  it('rent on 15 Dec, a 650 € invoice dated 20 Dec due 28 Dec: both go out, 1.000 € − 1.300 € = −300 €', () => {
    const r = free({
      base: [rent],
      invoices: [invoice('nk', 'Hausverwaltung Muster', 650, '2026-12-28', '2026-12-20')],
    });
    expect(r.goingMinor).toBe(eur(1300));
    expect(r.freeMinor).toBe(eur(-300));
  });

  it('the same invoice dated 1 Dec due 14 Dec: the rent on 15 Dec stands for it, 650 € once', () => {
    const r = free({
      base: [rent],
      invoices: [invoice('nk', 'Hausverwaltung Muster', 650, '2026-12-14', '2026-12-01')],
    });
    expect(sources(r)).toEqual([['repeat', 'miete', 65000]]);
  });
});

describe('5 – a paid invoice is covered by a series only when it lives, is near and in its currency', () => {
  const accounts = [{ id: 'giro' }, { id: 'usd', currency: 'USD' }];
  const paid = { payee: 'Hausverwaltung Muster', amountMinor: 65000, paidAt: '2026-12-02' };
  const b = (o: Partial<TxSpec> & { id: string; date: string }) =>
    tx({ accountId: 'giro', amountMinor: 65000, payee: 'Hausverwaltung Muster', ...o });

  it('a living monthly series from 2 Nov (next 2 Dec) covers it', () => {
    expect(
      repeatCovers(paid, [b({ id: 'm', date: '2026-11-02', repeat: 'monthly' })], accounts),
    ).toBe(true);
  });

  it('the root booking of a living series, 2 days from the payment, covers it', () => {
    const series = [
      b({ id: 'm', date: '2026-11-02' }),
      b({ id: 'rep-m-2026-12-02', date: '2026-12-02', repeatOf: 'm', repeat: 'monthly' }),
    ];
    expect(repeatCovers({ ...paid, paidAt: '2026-11-04' }, series, accounts)).toBe(true);
  });

  it('an imported booking linked to the invoice (`imp-…`) pays it', () => {
    const inv = invoice('i9', 'Zahnarzt Dr. Beispiel', 50, '2026-12-20', '2026-12-01');
    expect(
      paidByBooking(
        inv,
        tx({
          id: 'imp-b-1',
          accountId: 'giro',
          amountMinor: 5000,
          date: '2026-12-05',
          sourceRef: 'invoice:i9',
        }),
      ),
    ).toBe(true);
  });

  it('an ended series (no booking repeats any more) covers nothing', () => {
    const ended = [
      b({ id: 'm', date: '2026-11-02' }),
      b({ id: 'rep-m-2026-12-01', date: '2026-12-01', repeatOf: 'm' }),
    ];
    expect(repeatCovers(paid, ended, accounts)).toBe(false);
  });

  it('a quarterly series whose bookings are 30 days and 2 months away covers nothing', () => {
    expect(
      repeatCovers(paid, [b({ id: 'q', date: '2026-11-02', repeat: 'quarterly' })], accounts),
    ).toBe(false);
  });

  it('a series on a dollar account does not cover a euro invoice', () => {
    expect(
      repeatCovers(
        paid,
        [b({ id: 'm', date: '2026-11-02', repeat: 'monthly', accountId: 'usd' })],
        accounts,
      ),
    ).toBe(false);
  });
});

describe('6 – a reminder’s amount: the booking of 105 € or of the plain 100 € pays it', () => {
  const dunned = {
    ...invoice('m', 'Stadtwerke Musterstadt', 105, '2026-12-20', '2026-11-01'),
    plainMinor: eur(100),
  };
  const paidWith = (amount: number) =>
    free({
      base: [
        {
          id: 'p',
          accountId: 'giro',
          amountMinor: eur(amount),
          date: '2026-12-08',
          payee: 'Stadtwerke Musterstadt',
        },
      ],
      invoices: [dunned],
    });

  it('unpaid: 105 € go out, 895 € free', () => {
    expect(free({ invoices: [dunned] }).freeMinor).toBe(eur(895));
  });

  it('paid with 105 € or with 100 €: nothing more goes out (not counted twice)', () => {
    expect(paidWith(105).goingMinor).toBe(0);
    expect(paidWith(100).goingMinor).toBe(0);
    expect(paidWith(90).goingMinor).toBe(eur(105));
  });
});

describe('7 – the invoice’s own date sets the earliest payment day', () => {
  it('paid on 28 Nov, invoice dated 25 Nov, entered on 5 Dec: the booking pays it', () => {
    const booking = tx({
      id: 'p',
      accountId: 'giro',
      amountMinor: eur(120),
      date: '2026-11-28',
      payee: 'Zahnarzt Dr. Beispiel',
    });
    expect(
      paidByBooking(
        invoice('z', 'Zahnarzt Dr. Beispiel', 120, '2026-12-15', '2026-11-25'),
        booking,
      ),
    ).toBe(true);
    // The old behaviour (the entry day as the invoice's date) missed it.
    expect(
      paidByBooking(
        invoice('z', 'Zahnarzt Dr. Beispiel', 120, '2026-12-15', '2026-12-05'),
        booking,
      ),
    ).toBe(false);
  });
});
