import { createRepo } from '@/core/db/repo';
import { coordsOf } from '@/core/time/cityCoords';
import { tableName } from '@/core/db/schema';
import type { Stored } from '@/core/db/types';
import { DEFAULT_WORK } from './planner';
import { placeSchema, type Place } from './schema';

export const placeRepo = createRepo(tableName('clock', 'place'), placeSchema);

/** More would no longer fit a calm list; the widget shows 2, 4 or 6 of them. */
export const MAX_PLACES = 12;

export type StoredPlace = Stored<Place>;

/** The live places in their order. */
export const listPlaces = (): Promise<StoredPlace[]> => placeRepo.active().sortBy('order');

/** Adds a place at the end of the list; a city of the table keeps its offline position (for the weather). */
export async function addPlace(label: string, zone: string): Promise<StoredPlace> {
  const all = await listPlaces();
  const order = all.reduce((max, p) => Math.max(max, p.order + 1), 0);
  const at = coordsOf(zone, label);
  return placeRepo.create({
    label: label.trim(),
    zone,
    order,
    workFrom: DEFAULT_WORK.from,
    workTo: DEFAULT_WORK.to,
    ...(at ? { lat: at[0], lon: at[1] } : {}),
  });
}

const tenth = (n: number): number => Math.round(n * 10) / 10;

/**
 * The position of a place: stored, or looked up offline by its zone and name; `undefined` for a bare zone. Always
 * rounded to 0.1° (about 10 km): a position imported or synced with more digits never leaves the device as it is.
 */
export function placeCoords(
  p: Pick<StoredPlace, 'lat' | 'lon' | 'zone' | 'label'>,
): readonly [number, number] | undefined {
  if (p.lat !== undefined && p.lon !== undefined) return [tenth(p.lat), tenth(p.lon)];
  return coordsOf(p.zone, p.label);
}

/** Stores a new order (ids first to last); only rows whose position changed are written. */
export async function reorderPlaces(ids: readonly string[]): Promise<void> {
  const all = new Map((await listPlaces()).map((p) => [p.id, p]));
  for (const [order, id] of ids.entries()) {
    const p = all.get(id);
    if (p && p.order !== order) await placeRepo.update(id, { order });
  }
}
