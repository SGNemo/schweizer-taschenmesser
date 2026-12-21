import type { Stored } from '@/core/db/types';
import { tMaps } from '@/strings.maps';
import type { PlaceTarget } from './components/PlaceEditor';
import type { Hit } from './geocode';
import { MAX_ZOOM, clampZoom, roundCoord, type View } from './logic';
import type { Focus, PageView, Selection } from './pageShared';
import type { Place } from './schema';

/** What a tap, a hit or the location does on the page: choose a point, move the map, lower the phone's sheet. */
export function useMapPicks({
  places,
  camera,
  fit,
  setFocus,
  setSelected,
  split,
  sheetUp,
  closeResults,
  setQuery,
  setView,
  adding,
  setAdding,
  setPlaceTarget,
  setNote,
}: {
  places: Stored<Place>[] | undefined;
  camera: View;
  fit: (points: readonly { lat: number; lon: number }[]) => View | undefined;
  setFocus: (f: Focus | undefined) => void;
  setSelected: (s: Selection | undefined) => void;
  split: boolean;
  sheetUp: boolean;
  closeResults: () => void;
  setQuery: (q: string) => void;
  setView: (next: PageView) => void;
  adding: boolean;
  setAdding: (adding: boolean) => void;
  setPlaceTarget: (target: PlaceTarget) => void;
  setNote: (note: string) => void;
}) {
  /** A pin tapped on the map: its card opens, the map moves only if the card would cover the pin (S13). */
  function pickPlace(p: Stored<Place>) {
    pickPoint({ lat: p.lat, lon: p.lon, label: p.name, place: p });
  }

  /** A pin or a point tapped on the map: on the phone the sheet goes down, so the card can show. */
  function pickPoint(s: Selection) {
    setSelected(s);
    setFocus({ keep: { lat: s.lat, lon: s.lon }, base: camera });
    // As a drag on the grip: the search's answers close with the sheet (S10, K1b review).
    if (!split && sheetUp) {
      closeResults();
      setView('map');
    }
  }

  /** A point on the map: the map moves there; the phone's sheet goes down so the map has the room. */
  function show(s: Selection) {
    setSelected(s);
    setFocus({ at: { lat: s.lat, lon: s.lon, zoom: Math.max(camera.zoom, 15) } });
    setView('map');
  }
  const showPlace = (p: Stored<Place>) => show({ lat: p.lat, lon: p.lon, label: p.name, place: p });

  function choose(h: Hit) {
    closeResults();
    setQuery('');
    setSelected({ lat: h.lat, lon: h.lon, label: h.label, ...(h.bbox ? { bbox: h.bbox } : {}) });
    setFocus({ at: { lat: h.lat, lon: h.lon, zoom: 16 } });
    setView('map');
    if (adding) {
      setAdding(false);
      setPlaceTarget({
        draft: true,
        lat: h.lat,
        lon: h.lon,
        name: h.label.split(',')[0]!.trim(),
        address: h.label,
      });
    }
  }

  function locate() {
    if (!('geolocation' in navigator)) return setNote(tMaps.map.locateFailed);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = roundCoord(pos.coords.latitude);
        const lon = roundCoord(pos.coords.longitude);
        setSelected({ lat, lon, label: tMaps.map.picked });
        setFocus({ at: { lat, lon, zoom: 16 } });
      },
      () => setNote(tMaps.map.locateFailed),
      { timeout: 8000 },
    );
  }

  /** A group of pins tapped: closer either way, the group's fit or two steps in where the fit would not zoom in. */
  function openCluster(ids: readonly string[]) {
    const group = (places ?? []).filter((p) => ids.includes(p.id));
    if (!group.length) return;
    // At the closest zoom (the same address saved twice, a few metres apart) the first place is picked;
    // the list holds the others.
    const first = group[0]!;
    if (Math.round(camera.zoom) >= MAX_ZOOM) {
      pickPlace(first);
      return;
    }
    const v = fit(group);
    if (v && Math.round(v.zoom) > Math.round(camera.zoom)) setFocus({ points: group });
    else
      setFocus({
        at: {
          lat: group.reduce((a, p) => a + p.lat, 0) / group.length,
          lon: group.reduce((a, p) => a + p.lon, 0) / group.length,
          zoom: clampZoom(Math.round(camera.zoom) + 2),
        },
      });
  }

  return { pickPlace, pickPoint, show, showPlace, choose, locate, openCluster };
}
