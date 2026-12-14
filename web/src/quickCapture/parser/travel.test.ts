import { describe, expect, it } from 'vitest';
import { parseCapture } from './index';

// Wednesday, 2026-09-30, 10:00 local time. All examples below are invented.
const NOW = new Date(2026, 8, 30, 10, 0);
const parse = (text: string) => parseCapture(text, { now: NOW });

describe('travel time („Losgehen“)', () => {
  const cases: [string, number, string][] = [
    ['morgen 15 Uhr Zahnarzt 20 Min Weg', 20, 'Zahnarzt'],
    ['Zahnarzt morgen 15 Uhr, Weg 20 Min', 20, 'Zahnarzt'],
    ['Freitag 14 Uhr Amt 30 Minuten Anfahrt', 30, 'Amt'],
    ['Freitag 9 Uhr Messe Fahrzeit 1,5 Std', 90, 'Messe'],
    ['morgen 15:00 dentist, travel 15 min', 15, 'Dentist'],
  ];
  it.each(cases)('%s', (text, minutes, title) => {
    const r = parse(text);
    expect(r.type).toBe('event');
    expect(r.fields.travelMin).toBe(minutes);
    expect(r.fields.title).toBe(title);
    expect(r.fields.estimateMin).toBeUndefined();
  });

  it('needs a time: a ToDo keeps no travel time and no estimate from it', () => {
    const r = parse('Formular ausfüllen 15 min');
    expect(r.fields.travelMin).toBeUndefined();
    expect(r.fields.estimateMin).toBe(15);
  });
});
