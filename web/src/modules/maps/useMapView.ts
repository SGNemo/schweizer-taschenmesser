import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { ListTab, PageView } from './pageShared';

const VIEWS: readonly PageView[] = ['places', 'routes', 'map'];

/** `view` in the address: `places` and `routes` raise the list (the phone's sheet), `map` lowers it. */
export function useMapView() {
  const [params, setParams] = useSearchParams();
  // `view`: `places` and `routes` raise the list (the phone's sheet), `map` lowers it and gives the map the room.
  const view: PageView = VIEWS.includes(params.get('view') as PageView)
    ? (params.get('view') as PageView)
    : 'places';
  // The list shown: follows `places`/`routes` in the address; `map` keeps the one that was open.
  const [list, setList] = useState<ListTab>(view === 'routes' ? 'routes' : 'places');
  if (view !== 'map' && view !== list) setList(view);
  const setView = (next: PageView) =>
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.set('view', next);
        return q;
      },
      { replace: true },
    );
  return { params, setParams, view, list, setView };
}
