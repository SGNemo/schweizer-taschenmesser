import { useEffect, useRef, useState, type RefObject } from 'react';
import type { SetURLSearchParams } from 'react-router';
import { hasSeenNotice, requireNotice } from '@/core/legal/notices';
import type { PageView } from './pageShared';

/**
 * How the page is entered: the notice before the online tiles, `?new=1` and `?q=` (the map with the search ready),
 * and "Ort eintragen" (the search focused, the next hit opens the form).
 */
export function useMapEntry({
  view,
  params,
  setParams,
  ready,
  setReady,
  searchInput,
}: {
  view: PageView;
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  ready: boolean;
  setReady: (ready: boolean) => void;
  searchInput: RefObject<HTMLInputElement | null>;
}) {
  // The online tiles start once the notice is read: at once when it was read on an earlier visit; with `view=map`
  // (the map was asked for: a place from the Overview, an appointment, "Ort eintragen") the notice shows now;
  // otherwise the stage offers "Karte zeigen".
  useEffect(() => {
    if (ready) return;
    let alive = true;
    if (view === 'map') void requireNotice('maps').then(() => alive && setReady(true));
    else
      void hasSeenNotice('maps')
        .then((seen) => alive && seen && setReady(true))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [view, ready, setReady]);
  const showMap = () => void requireNotice('maps').then(() => setReady(true));

  // "Ort eintragen": focus the search once its one-time notice is read; a notice that opened after the focus would
  // take the words typed into the search. Pending until then; checked after every render.
  const focusSearchRef = useRef(false);
  // "Ort eintragen" was pressed: the next hit of the search opens the form with that place, not only the map.
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!focusSearchRef.current || !ready || !searchInput.current) return;
    searchInput.current.focus();
    focusSearchRef.current = false;
  });

  // `?new=1` (Quick-Add): the map with the search field ready.
  useEffect(() => {
    if (!params.get('new')) return;
    focusSearchRef.current = true;
    setParams({ view: 'map' }, { replace: true });
  }, [params, setParams]);

  // `?q=` (from an appointment's location): the map with the words in the search field – the
  // search itself only runs when the user presses the button.
  useEffect(() => {
    const q = params.get('q');
    if (!q) return;
    focusSearchRef.current = true;
    setParams({ view: 'map' }, { replace: true });
  }, [params, setParams]);

  return { showMap, focusSearchRef, adding, setAdding };
}
