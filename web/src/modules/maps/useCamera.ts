import { useState } from 'react';
import { fitView, keepInView, panBy, type View } from './logic';
import { CARD_AIR, type Focus } from './pageShared';

/** Room the floating search takes at the map's top (px); fits and centring leave it out. */
const SEARCH_ROOM = 64;
const GERMANY: View = { lat: 51.1657, lon: 10.4515, zoom: 5 };

/**
 * Where the map looks: the user's own move, else what it was sent to (a point, a line), else the saved places, else
 * Germany; always centred against what floats on the map (the search on top, the phone's sheet and the card below).
 */
export function useCamera({
  places,
  sheetCover,
  cardCover,
}: {
  places: readonly { lat: number; lon: number }[] | undefined;
  /** The phone sheet's height over the map (0 beside the list). */
  sheetCover: number;
  /** The place card's height (0 without one). */
  cardCover: number;
}) {
  const [mapView, setMapView] = useState<View>();
  // The size the map really has (measured by the map): the first frame fits the places into it. What floats on the
  // map (the search on top, the phone's sheet below) is left out, so no place lies under it.
  const [mapSize, setMapSize] = useState({ w: 800, h: 480 });
  const inset = {
    top: SEARCH_ROOM,
    bottom: sheetCover + (cardCover > 0 ? cardCover + CARD_AIR : 0),
  };
  const centred = (v: View, bottom = inset.bottom): View => panBy(v, 0, (inset.top - bottom) / 2);
  const fit = (points: readonly { lat: number; lon: number }[]) => {
    const v = fitView(points, mapSize.w, Math.max(160, mapSize.h - inset.top - inset.bottom));
    return v ? centred(v) : undefined;
  };
  // What the map was sent to (a point, a line): centred anew on every render, against the sheet and the map as they
  // are now, so a card that lowers with the sheet never covers it; the user's own move ends it.
  const [focus, setFocus] = useState<Focus>();
  const focused = focus
    ? 'at' in focus
      ? centred(focus.at)
      : 'keep' in focus
        ? keepInView(focus.base, focus.keep, mapSize.w, mapSize.h, inset)
        : fit(focus.points)
    : undefined;
  const camera = focused ?? mapView ?? fit(places ?? []) ?? GERMANY;
  const moveMap = (v: View) => {
    setFocus(undefined);
    setMapView(v);
  };
  return { camera, inset, fit, setFocus, moveMap, mapSize, setMapSize };
}
