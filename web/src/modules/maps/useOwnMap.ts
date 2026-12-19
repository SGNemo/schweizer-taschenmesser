import { useEffect, useMemo, useRef, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { requireNotice } from '@/core/legal/notices';
import { tMaps } from '@/strings.maps';
import type { View } from './logic';
import { buildNote, type Selection } from './pageShared';
import type { TileResolver } from './components/TileMap';
import { getBuilder, setOverpassUrl, useBuildStore } from './own/builder';
import { createLocalTiles } from './own/local';
import { regionName, viewportBbox } from './own/plan';
import { watchTheme } from './own/theme';
import { tileRepo } from './repo';
import type { Region } from './schema';
import { loadTile } from './tiles';

/**
 * The own map (stored vector tiles, docs/features/map-own.md) and its builder: the tiles answer first, the online
 * tiles only fill what they do not cover, and nothing at all in offline-only mode or before the notice is read.
 */
export function useOwnMap(
  regions: Stored<Region>[] | undefined,
  {
    overpassUrl,
    regionUrl,
    offlineOnly,
    ready,
    onNote,
  }: {
    overpassUrl: string;
    regionUrl: string;
    offlineOnly: boolean;
    ready: boolean;
    onNote: (note: string) => void;
  },
) {
  // The builder of the own map: one request per cell, only after a click, never after a restart.
  useEffect(() => setOverpassUrl(overpassUrl), [overpassUrl]);
  const builder = useMemo(() => getBuilder(), []);
  const build = useBuildStore();
  useEffect(() => {
    void builder.settle();
  }, [builder]);
  const activeRegion = build.active ? regions?.find((r) => r.id === build.active) : undefined;

  // The own map answers first; the online tiles only fill what it does not cover, and nothing at all in offline-only
  // mode. The map waits for the regions and the settings, so the first frame never asks the internet for a covered
  // area.
  const ownMaxZoom = useRef<number | undefined>(undefined);
  // eslint-disable-next-line react-hooks/refs -- read by the tile source outside render; kept in step every render
  ownMaxZoom.current = regions?.length ? Math.max(...regions.map((r) => r.zooms.max)) : undefined;
  const local = useMemo(
    // eslint-disable-next-line react-hooks/refs -- the source reads the ref when a tile loads, never during render
    () => createLocalTiles({ read: (id) => tileRepo.get(id), maxZoom: () => ownMaxZoom.current }),
    [],
  );
  const [sourceVersion, setSourceVersion] = useState(0);
  const regionsKey = (regions ?? []).map((r) => `${r.id}:${r.updatedAt}`).join(',');
  useEffect(() => {
    // Drawn tiles follow the tokens and the stored data: both changes empty the memory and ask again.
    const refresh = () => {
      local.invalidate();
      setSourceVersion((v) => v + 1);
    };
    refresh();
    return watchTheme(refresh);
  }, [local, regionsKey]);
  // Until the notice is read the stage draws the own map only: nothing leaves the device (decision maps, K1a).
  const resolve: TileResolver = async (z, x, y, url) =>
    (await local.get(z, x, y)) ?? (offlineOnly || !ready ? {} : loadTile(url));

  /** Only on click and after its notice: the own map of the selected area starts to build. */
  async function buildOwnMap(selected: Selection | undefined) {
    if (!selected?.bbox) return;
    await requireNotice('maps-build');
    const { capped, file } = await builder.createAndStart({
      name: regionName(selected.label),
      bbox: selected.bbox,
      centre: { lat: selected.lat, lon: selected.lon },
      level: 'lean',
      ...(regionUrl ? { fileUrl: regionUrl } : {}),
    });
    onNote(buildNote(capped, file));
  }

  /** Only on click: the shown area joins the own map (cells already built are left out). */
  async function extendHere(camera: View, mapSize: { w: number; h: number }) {
    await requireNotice('maps-build');
    const { cells, capped, file } = await builder.createAndStart({
      name: tMaps.own.viewportName,
      bbox: viewportBbox(camera, mapSize.w, mapSize.h),
      centre: { lat: camera.lat, lon: camera.lon },
      level: 'lean',
      skipBuilt: true,
      ...(regionUrl ? { fileUrl: regionUrl } : {}),
    });
    onNote(cells === 0 ? tMaps.own.covered : buildNote(capped, file));
  }

  return {
    buildOwnMap,
    extendHere,
    builder,
    build,
    activeRegion,
    sourceVersion,
    regionsKey,
    resolve,
  };
}
