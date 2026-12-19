import { useEffect, useState } from 'react';
import type { View } from './logic';
import { tileId, tilesCovering } from './own/cut';
import { CELL_ZOOM, viewportBbox } from './own/plan';
import { tileRepo } from './repo';

/**
 * "Hier erweitern": how many cells of the shown area no own map holds yet (checked calmly, from the rounded view,
 * never per frame). Only while `extendable`.
 */
export function useUncovered(
  camera: View,
  mapSize: { w: number; h: number },
  regionsKey: string,
  extendable: boolean,
) {
  const [uncovered, setUncovered] = useState(0);
  const viewKey = `${Math.round(camera.lat * 500)}:${Math.round(camera.lon * 500)}:${Math.round(camera.zoom)}:${mapSize.w}x${mapSize.h}`;
  useEffect(() => {
    if (!extendable) return;
    let alive = true;
    const cells = tilesCovering(viewportBbox(camera, mapSize.w, mapSize.h), CELL_ZOOM.lean);
    void Promise.all(cells.map((c) => tileRepo.get(tileId(c.z, c.x, c.y)))).then((rows) => {
      if (alive) setUncovered(rows.filter((r) => !r).length);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the rounded view key stands for the view: one check per settled position
  }, [viewKey, regionsKey, extendable]);
  return uncovered;
}
