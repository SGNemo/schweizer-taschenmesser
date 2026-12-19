import { useMemo, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { roundCoord } from './logic';
import type { Selection } from './pageShared';
import type { Place } from './schema';

/** The point chosen on the map (a pin, a search hit, a tap), kept in step with the saved places. */
export function useSelection(places: Stored<Place>[] | undefined) {
  const [picked, setSelected] = useState<Selection>();
  // A picked point that was saved since (or always was) a place is that place: its card offers "Bearbeiten", no second
  // "Als Ort speichern", and the map draws its own pin instead of the picked mark.
  const selected = useMemo((): Selection | undefined => {
    if (!picked) return undefined;
    const same = (places ?? []).find((p) =>
      picked.place
        ? p.id === picked.place.id
        : roundCoord(p.lat) === roundCoord(picked.lat) &&
          roundCoord(p.lon) === roundCoord(picked.lon),
    );
    if (same) return { lat: same.lat, lon: same.lon, label: same.name, place: same };
    // The place was deleted while its card was open: the card goes with it.
    return picked.place ? undefined : picked;
  }, [picked, places]);
  return [selected, setSelected] as const;
}
