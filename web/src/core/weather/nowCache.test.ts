// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cacheKey, WEATHER_RETRY_MS } from './cache';
import {
  clearNowStore,
  NOW_CACHE_KEY,
  NOW_TTL_MS,
  noteNowFailed,
  nowDue,
  readNowStore,
  storeNow,
} from './nowCache';

const T = 1_800_000_000_000;
const value = { temp: 12, group: 'cloudy' as const, night: false };

describe('nowCache (the clock weather, per place)', () => {
  beforeEach(() => clearNowStore());

  it('stores per position and keeps the weather module cache apart', () => {
    storeNow(35.7, 139.7, value, T);
    storeNow(40.7, -74, { ...value, temp: 3 }, T);
    const store = readNowStore();
    expect(store[cacheKey(35.7, 139.7)]).toEqual({ at: T, value });
    expect(store[cacheKey(40.7, -74)]!.value!.temp).toBe(3);
    expect(localStorage.getItem('tm-weather')).toBeNull();
    expect(NOW_CACHE_KEY).not.toBe('tm-weather');
  });

  it('asks at most once an hour, never offline, not within 5 minutes after a failure', () => {
    expect(nowDue(undefined, T, true)).toBe(true);
    expect(nowDue(undefined, T, false)).toBe(false);
    expect(nowDue({ at: T, value }, T + NOW_TTL_MS - 1, true)).toBe(false);
    expect(nowDue({ at: T, value }, T + NOW_TTL_MS, true)).toBe(true);
    expect(nowDue({ failed: T }, T + WEATHER_RETRY_MS - 1, true)).toBe(false);
    expect(nowDue({ failed: T }, T + WEATHER_RETRY_MS, true)).toBe(true);
    // a stored time in the future (clock set back) never blocks a request
    expect(nowDue({ at: T, value }, T - 60_000, true)).toBe(true);
    expect(nowDue({ failed: T }, T - 60_000, true)).toBe(true);
  });

  it('keeps the old value after a failed request', () => {
    storeNow(1, 2, value, T);
    noteNowFailed(1, 2, T + NOW_TTL_MS);
    expect(readNowStore()[cacheKey(1, 2)]).toEqual({ at: T, value, failed: T + NOW_TTL_MS });
  });

  it('reads a broken or foreign value as empty', () => {
    localStorage.setItem(
      NOW_CACHE_KEY,
      '{"1,2":{"value":{"temp":1,"group":"lava","night":false}}}',
    );
    expect(readNowStore()).toEqual({});
    localStorage.setItem(NOW_CACHE_KEY, 'nope');
    expect(readNowStore()).toEqual({});
  });
});
