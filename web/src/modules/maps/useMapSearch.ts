import { useState, type FormEvent } from 'react';
import { getLang } from '@/core/i18n/lang';
import { requireNotice } from '@/core/legal/notices';
import { getSettings } from '@/core/settings/settings';
import { tMaps } from '@/strings.maps';
import { searchPlaces, type Hit } from './geocode';
import { parseCoordinates } from './logic';
import type { Builder } from './own/builder';
import { searchOwn, type OwnHit } from './own/search';
import { nameRepo, regionRepo } from './repo';
import { offlineOnlyOf, settings } from './settings';

/** A hit of the own map as the list shows it: the name, kind and region underneath. */
function ownToHit(h: OwnHit, regionNames: Map<string, string>): Hit {
  const region = regionNames.get(h.regionId);
  const kind = tMaps.own.kinds[h.kind];
  return {
    label: h.name,
    lat: h.lat,
    lon: h.lon,
    detail: region ? `${kind} · ${region}` : kind,
    own: true,
  };
}

/** The map search: its words, its answers (own map, online, or why not) and the calls that fill them. */
export function useMapSearch({
  initialQuery,
  searchUrl,
  builder,
  onNote,
  onReady,
}: {
  initialQuery: string;
  searchUrl: string;
  builder: Builder;
  onNote: (note: string) => void;
  onReady: () => void;
}) {
  // `?q=` (an appointment's location) prefills the map search on arrival; nothing runs until the button is pressed.
  // The same words filter the saved places as they are typed (on the device only).
  const [query, setQuery] = useState(() => initialQuery);
  const [hits, setHits] = useState<Hit[]>();
  const [ownHits, setOwnHits] = useState<Hit[]>();
  const [searching, setSearching] = useState<'idle' | 'busy' | 'error'>('idle');
  // Search answers (own map, online, or why not): they fill the list until closed or picked.
  const results = searching !== 'idle' || hits !== undefined || ownHits !== undefined;

  const online = () => searchPlaces(query, { baseUrl: searchUrl, lang: getLang().split('-')[0]! });

  /**
   * The own map answers first (nothing leaves the device); the online search follows only when the
   * own map knows nothing, and never by itself with "Nur eigene Karte". Coordinates need no service.
   */
  async function search(e: FormEvent, near: { lat: number; lon: number }) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching('busy');
    onNote('');
    setHits(undefined);
    setOwnHits(undefined);
    try {
      await requireNotice('maps');
      onReady();
      if (parseCoordinates(query)) {
        setHits(await online());
      } else {
        await builder.ensureIndexed();
        const own = await searchOwn(query, nameRepo, { lat: near.lat, lon: near.lon });
        const regionNames = new Map(
          (await regionRepo.active().toArray()).map((r) => [r.id, r.name] as const),
        );
        // Read from the store, not from the page: right after opening, its live settings are still the defaults.
        // Before the answers show: they and the end of the search belong in one render.
        const prefs = await getSettings('module.maps', settings.schema, settings.defaults);
        setOwnHits(own.map((h) => ownToHit(h, regionNames)));
        if (own.length === 0 && !offlineOnlyOf(prefs)) setHits(await online());
      }
      setSearching('idle');
    } catch {
      setHits(undefined);
      setSearching('error');
    }
  }

  /** "Online weitersuchen": the same words go to the search service, on this click only. */
  async function searchOnline() {
    setSearching('busy');
    try {
      setHits(await online());
      setSearching('idle');
    } catch {
      setHits(undefined);
      setSearching('error');
    }
  }

  /** Closes the answers of the search; the words stay (they still filter the saved places). */
  function closeResults() {
    setHits(undefined);
    setOwnHits(undefined);
    setSearching('idle');
  }

  return { query, setQuery, hits, ownHits, searching, results, search, searchOnline, closeResults };
}
