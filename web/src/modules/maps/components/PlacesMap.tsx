import type { ComponentProps } from 'react';
import type { Stored } from '@/core/db/types';
import { tMaps } from '@/strings.maps';
import { CATEGORY_ICON, categoryHue } from '../icons';
import { roundCoord } from '../logic';
import { shortLabel, type Selection } from '../pageShared';
import type { Place } from '../schema';
import { DEFAULT_TILE_URL } from '../settings';
import { TileMap, type MapMarker } from './TileMap';

type Passed = Omit<
  ComponentProps<typeof TileMap>,
  'fill' | 'markers' | 'selected' | 'chosen' | 'onPick' | 'onMarker' | 'labels' | 'attribution'
>;

/** The map of the page: the saved places as pins, the picked point, the credit and the labels. */
export function PlacesMap({
  places,
  selected,
  hasRegions,
  onPickPoint,
  onPickPlace,
  ...map
}: Passed & {
  places: Stored<Place>[] | undefined;
  selected: Selection | undefined;
  /** An own map exists: its data is OpenStreetMap's as well. */
  hasRegions: boolean;
  onPickPoint: (s: Selection) => void;
  onPickPlace: (p: Stored<Place>) => void;
}) {
  const markers: MapMarker[] = (places ?? []).map((p) => ({
    id: p.id,
    lat: p.lat,
    lon: p.lon,
    label: p.name,
    kind: 'place',
    icon: CATEGORY_ICON[p.category],
    hue: categoryHue(p.category),
  }));
  // The own map is OpenStreetMap data as well: the credit stays whatever the online source is.
  const attribution =
    map.template === DEFAULT_TILE_URL || hasRegions ? (
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">
        {tMaps.map.attribution}
      </a>
    ) : (
      tMaps.map.source(new URL(map.template.replace(/\{[zxy]\}/g, '0')).host)
    );
  return (
    <TileMap
      fill
      {...map}
      markers={markers}
      selected={
        selected && !selected.place
          ? {
              lat: selected.lat,
              lon: selected.lon,
              ...(selected.label === tMaps.map.picked ? {} : { label: shortLabel(selected.label) }),
            }
          : undefined
      }
      chosen={selected?.place?.id}
      onPick={(lat, lon) =>
        onPickPoint({ lat: roundCoord(lat), lon: roundCoord(lon), label: tMaps.map.picked })
      }
      onMarker={(id) => {
        const p = (places ?? []).find((x) => x.id === id);
        if (p) onPickPlace(p);
      }}
      labels={{
        map: tMaps.map.label,
        zoomIn: tMaps.map.zoomIn,
        zoomOut: tMaps.map.zoomOut,
        locate: tMaps.map.locate,
        cluster: tMaps.map.cluster,
        blocked: tMaps.map.blocked,
        failed: tMaps.map.failed,
      }}
      attribution={attribution}
    />
  );
}
