// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { cacheKey } from '@/core/weather/cache';
import { rowWeather, SHOW_OLD_MS } from '../components/PlaceWeather';
import manifest from '../manifest';
import { migrations } from '../migrations';
import { addPlace, placeCoords } from '../repo';
import { settings } from '../settings';

const T = 1_800_000_000_000;
const value = { temp: 21, group: 'clear' as const, night: false };

describe('clock: weather at places (package 4)', () => {
  beforeEach(async () => {
    await db.table('clock_place').clear();
  });

  it('is off by default', () => {
    expect(settings.defaults).toMatchObject({ weather: false });
  });

  it('stores the offline position of a city when it is added, none for a bare zone', async () => {
    const tokyo = await addPlace('Tokio', 'Asia/Tokyo');
    expect([tokyo.lat, tokyo.lon]).toEqual([35.7, 139.7]);
    const zone = await addPlace('Asia/Kolkata', 'Asia/Kolkata');
    expect(zone.lat).toBeUndefined();
  });

  it('keeps the position after a rename and looks it up for older places', () => {
    expect(placeCoords({ label: 'Mama', zone: 'Asia/Tokyo', lat: 35.7, lon: 139.7 })).toEqual([
      35.7, 139.7,
    ]);
    expect(placeCoords({ label: 'New York', zone: 'America/New_York' })).toEqual([40.7, -74]);
    expect(placeCoords({ label: 'Mama', zone: 'Asia/Tokyo' })).toBeUndefined();
  });

  it('never sends more than 0.1°, also for a position imported with more digits', () => {
    expect(
      placeCoords({ label: 'Zuhause', zone: 'Europe/Berlin', lat: 52.51234, lon: 13.38765 }),
    ).toEqual([52.5, 13.4]);
  });

  it('migration 2 fills the position of table cities and leaves the rest', async () => {
    expect(manifest.version).toBe(2);
    const rows: Record<string, unknown>[] = [
      { label: 'Wien', zone: 'Europe/Vienna' },
      { label: 'Mama', zone: 'Asia/Tokyo' },
      { label: 'Paris', zone: 'Europe/Paris', lat: 1, lon: 2 },
    ];
    const patches: unknown[] = [];
    await migrations![2]!({
      moduleId: 'clock',
      forEachRecord: async (_c, fn) => {
        for (const r of rows) patches.push(fn(r));
      },
    });
    expect(patches).toEqual([{ lat: 48.2, lon: 16.4 }, undefined, undefined]);
  });

  it('a row shows the value, a calm line for zones and failures, nothing while loading', () => {
    const tokyo = { label: 'Tokio', zone: 'Asia/Tokyo' };
    const key = cacheKey(35.7, 139.7);
    expect(rowWeather({ label: 'UTC', zone: 'UTC' }, {}, T, true)).toEqual({ kind: 'zone' });
    expect(rowWeather(tokyo, {}, T, true)).toBeUndefined();
    expect(rowWeather(tokyo, {}, T, false)).toEqual({ kind: 'unavailable' });
    expect(rowWeather(tokyo, { [key]: { at: T, value } }, T, true)).toEqual({
      kind: 'value',
      value,
    });
    // too old to pass for "now": a recent failure says so, an old one shows nothing while the next request runs
    const old = T + SHOW_OLD_MS;
    expect(rowWeather(tokyo, { [key]: { at: T, value, failed: old - 1000 } }, old, true)).toEqual({
      kind: 'unavailable',
    });
    expect(rowWeather(tokyo, { [key]: { at: T, value, failed: T } }, old, true)).toBeUndefined();
    // the device clock set back: a value from the "future" is not shown as now
    expect(rowWeather(tokyo, { [key]: { at: T, value } }, T - 60_000, true)).toBeUndefined();
  });
});
