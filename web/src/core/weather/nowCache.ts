/**
 * Device-local cache of "Wetter bei Orten" (clock package 4; localStorage `tm-clock-weather`, never synced). Its own
 * store, apart from the weather module's single-place cache (`cache.ts`), so the clock never pushes the weather page's
 * forecast out. Per place: at most one request an hour, none while offline, none within 5 minutes after a failure.
 */
import { z } from 'zod';
import type { NowShort } from './api';
import { cacheKey, groupSchema, WEATHER_RETRY_MS } from './cache';

export const NOW_CACHE_KEY = 'tm-clock-weather';
/** A place's value stays fresh for an hour. */
export const NOW_TTL_MS = 60 * 60 * 1000;
/** More entries than places the clock can hold are never needed; the oldest go first. */
const MAX_ENTRIES = 24;

export interface NowEntry {
  /** When it was stored (epoch ms); absent = only a failed try. */
  at?: number;
  value?: NowShort;
  /** The last failed request (epoch ms). */
  failed?: number;
}

const entrySchema = z.object({
  at: z.number().optional(),
  value: z
    .object({
      temp: z.number().finite(),
      group: groupSchema,
      night: z.boolean(),
    })
    .optional(),
  failed: z.number().optional(),
});
const storeSchema = z.record(z.string(), entrySchema);
export type NowStore = Record<string, NowEntry>;

export function readNowStore(): NowStore {
  try {
    const raw = localStorage.getItem(NOW_CACHE_KEY);
    if (!raw) return {};
    const out = storeSchema.safeParse(JSON.parse(raw));
    return out.success ? out.data : {};
  } catch {
    return {};
  }
}

function writeNowStore(store: NowStore): void {
  const keys = Object.keys(store)
    .sort(
      (a, b) => (store[b]!.at ?? store[b]!.failed ?? 0) - (store[a]!.at ?? store[a]!.failed ?? 0),
    )
    .slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(
      NOW_CACHE_KEY,
      JSON.stringify(Object.fromEntries(keys.map((k) => [k, store[k]]))),
    );
  } catch {
    // Storage blocked: the row asks again next time, nothing else.
  }
}

/** Stores a fresh value of a place (a former failure is forgotten). */
export function storeNow(lat: number, lon: number, value: NowShort, at: number): void {
  writeNowStore({ ...readNowStore(), [cacheKey(lat, lon)]: { at, value } });
}

/** Notes a failed request; the stored value (if any) stays and is still shown for a short while (`SHOW_OLD_MS`). */
export function noteNowFailed(lat: number, lon: number, at: number): void {
  const store = readNowStore();
  const key = cacheKey(lat, lon);
  writeNowStore({ ...store, [key]: { ...store[key], failed: at } });
}

export function clearNowStore(): void {
  try {
    localStorage.removeItem(NOW_CACHE_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** `since` lies less than `ms` before `at`; a time in the future (the device clock was set back) never does. */
const within = (since: number | undefined, at: number, ms: number): boolean =>
  since !== undefined && at - since >= 0 && at - since < ms;

/** The last request of this place failed within the retry pause (5 minutes). */
export const recentlyFailed = (entry: NowEntry | undefined, at: number): boolean =>
  within(entry?.failed, at, WEATHER_RETRY_MS);

/** A value younger than `ms` (a future time counts as old). */
export const youngerThan = (entry: NowEntry | undefined, at: number, ms: number): boolean =>
  within(entry?.at, at, ms);

/** A request is due: online, no value younger than an hour, and no failure within the last 5 minutes. */
export const nowDue = (entry: NowEntry | undefined, at: number, online: boolean): boolean =>
  online && !youngerThan(entry, at, NOW_TTL_MS) && !recentlyFailed(entry, at);
