import { describe, expect, it } from 'vitest';
import { parseCapture } from './index';

// Thursday, 2026-10-29, 10:00. Sentences from the QA round (docs/qa/CONSOLIDATED.md, B12/V17/V04).
const NOW = new Date(2026, 9, 29, 10, 0);
const parse = (text: string) => parseCapture(text, { now: NOW });

describe('weekday sets and intervals', () => {
  it.each([
    ['Mo–Fr Dienst', [1, 2, 3, 4, 5]],
    ['Mo-Fr Dienst', [1, 2, 3, 4, 5]],
    ['Montag bis Freitag Dienst', [1, 2, 3, 4, 5]],
    ['Mo und Mi Dienst', [1, 3]],
    ['Mo, Mi, Fr Dienst', [1, 3, 5]],
    ['montags und mittwochs Dienst', [1, 3]],
    ['jeden Montag und Mittwoch Dienst', [1, 3]],
    ['Fr–Mo Dienst', [5, 6, 7, 1]],
  ])('%s', (text, days) => {
    expect(parse(text).fields.recurrence).toEqual({ freq: 'weekly', interval: 1, byWeekday: days });
  });

  it('keeps plain words and lone abbreviations out of the rule', () => {
    for (const text of ['so ein Mist', 'so und so', 'do it later', 'Freitag Dienst']) {
      expect(parse(text).fields.recurrence, text).toBeUndefined();
    }
  });

  it('reads number words in "alle zwei Wochen"', () => {
    expect(parse('alle zwei Wochen Putzen').fields.recurrence).toEqual({
      freq: 'weekly',
      interval: 2,
    });
  });

  it('starts a weekday set on the earliest matching day, skipping today when its time has passed', () => {
    expect(parse('Mo-Fr Frühdienst 6 Uhr').fields.date).toBe('2026-10-30');
    expect(parse('Mo-Fr Spätdienst 22 Uhr').fields.date).toBe('2026-10-29');
  });
});

describe('end time, end date, priority', () => {
  it.each([
    ['Workshop 14:00 bis 16:00', '14:00', '16:00'],
    ['Workshop 14:00-16:00', '14:00', '16:00'],
    ['Workshop von 10 bis 12 Uhr', '10:00', '12:00'],
    ['Workshop 10–12 Uhr', '10:00', '12:00'],
    ['Nachtdienst 21:30 bis 06:30', '21:30', '06:30'],
  ])('%s', (text, time, end) => {
    const r = parse(text);
    expect(r.fields.time).toBe(time);
    expect(r.fields.endTime).toBe(end);
  });

  it('does not read counts or dates as a time range', () => {
    for (const text of ['3 bis 5 Äpfel kaufen', '1-2 Tage Urlaub', 'am 10.-12.11. Messe']) {
      expect(parse(text).fields.endTime, text).toBeUndefined();
    }
  });

  it('puts "bis <date>" next to a rule into the rule, not into the start date', () => {
    const r = parse('jeden Montag Sport bis 31.12.');
    expect(r.fields.recurrence?.until).toBe('2026-12-31');
    expect(r.fields.date).toBe('2026-11-02');
  });

  it('reads the priority only as "!word"', () => {
    expect(parse('Angebot schicken !hoch').fields.priority).toBe(3);
    expect(parse('Angebot schicken !niedrig').fields.priority).toBe(1);
    expect(parse('Angebot hoch schicken').fields.priority).toBeUndefined();
  });
});

describe('types', () => {
  it('a deadline verb makes a ToDo even with a clock time', () => {
    expect(parse('Hausarbeit freitag 12 Uhr abgeben').type).toBe('todo');
    expect(parse('Zahnarzt freitag 12 Uhr').type).toBe('event');
  });

  it('an amount next to "bis" or "fällig" is an invoice, a plain one stays an expense', () => {
    expect(parse('Strom 54,30 Euro bis Freitag').type).toBe('invoice');
    expect(parse('Rechnung Hosting 49,90 fällig 5.11.').fields.title).toBe('Hosting');
    expect(parse('Kaffee 3,50 €').type).toBe('finance');
    expect(parse('Kaffee 3,80 Ausgabe').fields.title).toBe('Kaffee');
  });

  it('an amount with a monthly or yearly rule is a subscription', () => {
    const r = parse('Netflix 12,99 monatlich');
    expect(r.type).toBe('subscription');
    expect(r.fields.amountMinor).toBe(1299);
    expect(parse('Miete 700 € monatlich').type).toBe('subscription');
    expect(parse('jeden Tag 9 Euro sparen').type).not.toBe('subscription');
  });

  it('a birthday needs a date', () => {
    expect(parse('Geburtstag Anna 14.11.').type).toBe('birthday');
    expect(parse('Geburtstag Anna planen').type).not.toBe('birthday');
  });

  it('"nächsten Freitag" is the Friday of next week', () => {
    expect(parse('bis nächsten Freitag Formular').fields.date).toBe('2026-11-06');
    expect(parse('bis Freitag Formular').fields.date).toBe('2026-10-30');
  });
});

describe('impossible dates are flagged, never replaced by an assumption (X20)', () => {
  it.each([
    ['Zahnarzt 31.11. 10 Uhr', '31.11.'],
    ['32.1. Zahnarzt', '32.1.'],
    ['Zahnarzt 15.13.', '15.13.'],
    ['Zahnarzt 31.11.2026 10 Uhr', '31.11.2026'],
    ['Party 30. Februar', '30. Februar'],
    ['Termin 2026-02-30 9 Uhr', '2026-02-30'],
  ])('%s', (text, typed) => {
    const r = parse(text);
    expect(r.notes).toContain('invalid-date');
    expect(r.notes).not.toContain('assumed-date');
    expect(r.fields.date).toBeUndefined();
    expect(r.fields.title).toContain(typed);
  });

  it('an invoice with an impossible due date gets no assumed term', () => {
    const r = parse('Rechnung Strom 120 € fällig 31.11.');
    expect(r.type).toBe('invoice');
    expect(r.fields.date).toBeUndefined();
    expect(r.notes).toEqual(['invalid-date']);
  });

  it('real dates stay as they are', () => {
    for (const text of ['Zahnarzt 30.11. 10 Uhr', 'Zahnarzt 29.2.2028', 'Party 28. Februar']) {
      const r = parse(text);
      expect(r.notes, text).not.toContain('invalid-date');
      expect(r.fields.date, text).toBeDefined();
    }
  });
});

describe('a four-digit year is taken as written (X29)', () => {
  it.each(['Zahnarzt 1.1.0001', 'Zahnarzt 0999-01-01', 'Zahnarzt 3. Oktober 0500'])(
    '%s',
    (text) => {
      const r = parse(text);
      expect(r.fields.date).toBeUndefined();
      expect(r.notes).toContain('invalid-date');
    },
  );

  it('a two-digit year still means 20xx', () => {
    expect(parse('Zahnarzt 1.1.27').fields.date).toBe('2027-01-01');
    expect(parse('Zahnarzt 1.1.2027').fields.date).toBe('2027-01-01');
  });
});

describe('"alle 0 Tage" is no rule (X33)', () => {
  it.each(['Termin alle 0 Tage', 'Sport alle 0 Wochen Montag', 'Gießen alle null Tage'])(
    '%s',
    (text) => {
      const r = parse(text);
      expect(r.fields.recurrence).toBeUndefined();
      expect(r.fields.title).toMatch(/alle (0|null)/);
    },
  );

  it('"alle 2 Tage" still repeats', () => {
    expect(parse('Gießen alle 2 Tage').fields.recurrence).toEqual({ freq: 'daily', interval: 2 });
  });
});

describe('amounts in another currency keep their code (X21)', () => {
  it.each([
    ['Ausgabe 12 USD Kaffee', 1200, 'USD', 'Kaffee'],
    ['Ausgabe ¥500 Ramen', 50000, 'JPY', 'Ramen'],
    ['Kaffee $12', 1200, 'USD', 'Kaffee'],
    ['Parken 12 CHF', 1200, 'CHF', 'Parken'],
    ['Taxi 8,50 £', 850, 'GBP', 'Taxi'],
    ['Museum 20 Dollar', 2000, 'USD', 'Museum'],
  ])('%s', (text, cents, currency, title) => {
    const r = parse(text);
    expect(r.fields).toMatchObject({ amountMinor: cents, currency, title });
  });

  it('the euro, EUR and Euro are marked as the euro; no marker stays without a code (the main currency)', () => {
    for (const text of ['Kaffee 12 €', 'Kaffee 12 EUR', 'Kaffee 12 Euro']) {
      const r = parse(text);
      expect(r.fields.amountMinor, text).toBe(1200);
      expect(r.fields.currency, text).toBe('EUR');
    }
    for (const text of ['$12 Kaffee', '$ 12 Kaffee']) {
      const r = parse(text);
      expect(r.fields.amountMinor, text).toBe(1200);
      expect(r.fields.currency, text).toBeUndefined();
    }
  });

  it('does not read seconds or plain words as a currency', () => {
    expect(parse('Plank 30 sek').fields.amountMinor).toBeUndefined();
  });
});

describe('24:00 is the end of the day (X36)', () => {
  it('as an end time it is 23:59 and leaves the title', () => {
    const r = parse('Zahnarzt morgen 12:00 bis 24:00');
    expect(r.fields).toMatchObject({
      title: 'Zahnarzt',
      date: '2026-10-30',
      time: '12:00',
      endTime: '23:59',
    });
    expect(parse('Feier 20 bis 24 Uhr').fields).toMatchObject({ time: '20:00', endTime: '23:59' });
  });

  it('as a start time it is 00:00 of the next day', () => {
    for (const text of ['Party morgen 24 Uhr', 'Party morgen 24:00']) {
      expect(parse(text).fields, text).toMatchObject({
        title: 'Party',
        date: '2026-10-31',
        time: '00:00',
      });
    }
    expect(parse('Party 24 Uhr').fields).toMatchObject({ date: '2026-10-30', time: '00:00' });
  });

  it('other hours past 23 stay text', () => {
    expect(parse('Zahnarzt 12:00 bis 25:00').fields.endTime).toBeUndefined();
    expect(parse('Party 24:30').fields.time).toBeUndefined();
  });
});
