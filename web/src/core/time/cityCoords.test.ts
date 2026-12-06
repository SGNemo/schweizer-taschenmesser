import { describe, expect, it } from 'vitest';
import { CITIES } from './cities';
import { coordsOf, rowCoords } from './cityCoords';

describe('cityCoords (clock package 4: weather at places, offline)', () => {
  it('has a position for every row of the city table except UTC, in range and rounded to 0.1°', () => {
    const missing: string[] = [];
    for (const [zone, , en] of CITIES) {
      if (zone === 'UTC') continue;
      const c = rowCoords(zone, en);
      if (!c) {
        missing.push(`${zone}|${en}`);
        continue;
      }
      const [lat, lon] = c;
      expect([en, lat >= -90 && lat <= 90, lon >= -180 && lon <= 180]).toEqual([en, true, true]);
      expect([en, Math.round(lat * 10) / 10, Math.round(lon * 10) / 10]).toEqual([en, lat, lon]);
    }
    expect(missing).toEqual([]);
  });

  it('finds a place by its German, English or alias name in its zone', () => {
    expect(coordsOf('Europe/Berlin', 'München')).toEqual([48.1, 11.6]);
    expect(coordsOf('Europe/Berlin', 'munich')).toEqual([48.1, 11.6]);
    expect(coordsOf('Europe/Berlin', 'Muenchen')).toEqual([48.1, 11.6]);
    expect(coordsOf('Asia/Tokyo', 'Tokio')).toEqual([35.7, 139.7]);
  });

  it('has none for a renamed place, a bare zone, UTC or a name in another zone', () => {
    expect(coordsOf('Asia/Tokyo', 'Mama')).toBeUndefined();
    expect(coordsOf('UTC', 'UTC')).toBeUndefined();
    expect(coordsOf('Europe/Vienna', 'München')).toBeUndefined();
  });
});
