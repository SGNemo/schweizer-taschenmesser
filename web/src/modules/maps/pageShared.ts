import type { Stored } from '@/core/db/types';
import { getPlatform } from '@/core/platform';
import { tMaps } from '@/strings.maps';
import type { RowMenuItem } from '@/ui';
import { MAP_APPS, parseCoordinates, type MapApp, type View } from './logic';
import type { Bbox } from './own/cut';
import { splitDuration, type Plan } from './routing';
import type { Endpoint, Place, Route } from './schema';

/** Shared pieces of the maps page (`routes/MapsPage.tsx`) and the parts it is built from. */

export type PageView = 'places' | 'routes' | 'map';
export type ListTab = 'places' | 'routes';
export type Focus =
  | { at: View }
  | { points: readonly { lat: number; lon: number }[] }
  /** A tapped pin or point: the map moves only as far as needed to keep it clear of its card (K1b, S13). */
  | { keep: { lat: number; lon: number }; base: View };
/** Air (px) between the place card and what lies below it (the map's edge or the phone sheet): the credit fits in. */
export const CARD_AIR = 28;

export interface Shown {
  route: Stored<Route>;
  status: 'busy' | 'ok' | 'noroute' | 'blocked' | 'error';
  plan?: Plan;
}

export interface Selection {
  lat: number;
  lon: number;
  label: string;
  /** Set when the point is a saved place. */
  place?: Stored<Place>;
  /** The area of a search hit (a town, a district): the own map can be built for it. */
  bbox?: Bbox;
}

/** What a calculation found per route, keyed `id@updatedAt`. */
export type Measured = Record<string, { distance?: number; seconds: number }>;

/** "Schlossplatz, Erlangen, Bayern" → "Schlossplatz"; coordinates stay whole. */
export const shortLabel = (label: string): string =>
  parseCoordinates(label) ? label : label.split(',')[0]!.trim() || label;

export const openUrl = (url: string) => void getPlatform().app.openUrl(url);
export const isAndroid = () => getPlatform().kind === 'android';
export const apps = (): MapApp[] => MAP_APPS.filter((a) => a !== 'geo' || isAndroid());

export const formatTime = (seconds: number): string => {
  const { h, m } = splitDuration(seconds);
  return h > 0
    ? `${h} ${tMaps.plan.hours} ${m} ${tMaps.plan.minutes}`
    : `${m} ${tMaps.plan.minutes}`;
};

export const asEnd = (s: Selection): Endpoint => ({
  label: shortLabel(s.label),
  lat: s.lat,
  lon: s.lon,
});

/** The calm line after a build started: where it comes from, whether the area was cut down. */
export function buildNote(
  capped: boolean,
  file: 'used' | 'miss' | 'unreachable' | undefined,
): string {
  const o = tMaps.own;
  const parts: string[] = [o.started];
  if (file === 'miss') parts.push(o.fileMiss);
  if (file === 'unreachable') parts.push(o.fileUnreachable);
  if (capped) parts.push(o.capped);
  return parts.join(' ');
}

/** The page's own menu entries: the other way to add (the primary follows the list). */
export const addItems = (
  list: ListTab,
  addPlace: () => void,
  addRoute: () => void,
): RowMenuItem[] =>
  list === 'places'
    ? [{ id: 'route', label: tMaps.add.route, onSelect: addRoute }]
    : [{ id: 'place', label: tMaps.add.place, onSelect: addPlace }];
