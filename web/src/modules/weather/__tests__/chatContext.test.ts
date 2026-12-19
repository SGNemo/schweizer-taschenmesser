import { describe, expect, it } from 'vitest';
import type { Forecast } from '@/core/weather/api';
import { weatherText } from '../chatContext';

const at = Date.UTC(2026, 11, 19, 13, 0);
const forecast: Forecast = {
  temp: 3.4,
  group: 'cloudy',
  time: '2026-12-19T14:00',
  now: { feels: 0.2, wind: 12, hum: 80 },
  hours: Array.from({ length: 24 }, (_, i) => ({
    time: `2026-12-19T${String(i).padStart(2, '0')}:00`,
    temp: i / 2,
    group: 'rain' as const,
    rain: 40,
  })),
  days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${19 + i}`,
    min: -1,
    max: 4,
    group: 'snow' as const,
    rain: 60,
    mm: 3.24,
  })),
};

describe('weather chat context', () => {
  it('place, time of the values, now, hours in steps and seven days', () => {
    const { text, dropped } = weatherText({ place: 'Bern, Schweiz' }, { at, forecast }, at, 4000);
    expect(dropped).toBeUndefined();
    expect(text).toContain('Wetter für Bern, Schweiz (Werte von 2026-12-19 14:00)');
    expect(text).toContain('Jetzt: 3 °C, bedeckt, gefühlt 0 °C, Wind 12 km/h, Luftfeuchte 80 %');
    expect(text).toContain('Nächste Stunden: 14:00 7 °C Regen, Regen 40 % · 17:00');
    expect(text).toContain('- Sa 2026-12-19: -1 °C bis 4 °C, Schnee, Regen 60 % (3,2 mm)');
    expect(text.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(7);
  });

  it('later reading: the hours start at the place time now', () => {
    const later = at + 3 * 3600_000;
    const { text } = weatherText({ place: 'Bern' }, { at, forecast }, later, 4000);
    expect(text).toContain('Nächste Stunden: 17:00');
    expect(text).toContain('(Werte von 2026-12-19 14:00)');
    // Three hours after the reading the values are stale: "Jetzt" would claim too much.
    expect(text).toContain('Zuletzt gemessen:');
    const old = weatherText({ place: 'Bern' }, { at, forecast }, at + 2 * 86_400_000, 4000);
    expect(old.text).toContain('Zuletzt gemessen:');
  });

  it('within the budget: the farthest days go first', () => {
    const { text, dropped } = weatherText({ place: 'Bern' }, { at, forecast }, at, 300);
    expect(text.length).toBeLessThanOrEqual(300);
    expect(text).toContain('Jetzt:');
    expect(text).not.toContain('2026-12-25');
    expect(dropped).toMatch(/Zeilen$/);
  });
});
