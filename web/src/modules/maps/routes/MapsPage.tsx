import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { Stored } from '@/core/db/types';
import { formatNumber } from '@/core/i18n/format';
import { getLang } from '@/core/i18n/lang';
import { requireNotice } from '@/core/legal/notices';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import {
  Button,
  EmptyState,
  Icon,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  Tabs,
  TextField,
  useOpenParam,
  type RowMenuItem,
} from '@/ui';
import { MapsHead } from '../components/MapsHead';
import { PlaceEditor, type PlaceTarget } from '../components/PlaceEditor';
import { RouteEditor, type RouteTarget } from '../components/RouteEditor';
import { RegionsCard } from '../components/RegionsCard';
import { TileMap, type MapMarker, type TileResolver } from '../components/TileMap';
import { TransitCard, type Trip } from '../components/TransitCard';
import { SignatureMark } from '@/ui/identity';
import { searchPlaces, MapsError, type Hit } from '../geocode';
import { lastPlace, viewPlaces, type PlaceSort } from '../placesView';
import { CATEGORY_ICON, MODE_ICON } from '../icons';
import {
  MAP_APPS,
  distanceMeters,
  fitView,
  formatDistance,
  parseCoordinates,
  placeLink,
  roundCoord,
  routeLink,
  type MapApp,
  type View,
} from '../logic';
import { getBuilder, setOverpassUrl, useBuildStore } from '../own/builder';
import type { Bbox } from '../own/cut';
import { createLocalTiles } from '../own/local';
import { tileId, tilesCovering } from '../own/cut';
import { CELL_ZOOM, regionName, viewportBbox } from '../own/plan';
import { watchTheme } from '../own/theme';
import { searchOwn, type OwnHit } from '../own/search';
import { nameRepo, placeRepo, regionRepo, routeRepo, tileRepo } from '../repo';
import { connectionPath, fetchConnections } from '../transit';
import { describeStep, fetchPlan, isDrivingMode, splitDuration, type Plan } from '../routing';
import {
  PLACE_CATEGORIES,
  type Endpoint,
  type Place,
  type PlaceCategory,
  type Route,
} from '../schema';
import {
  offlineOnlyOf,
  servicesOf,
  settings,
  showBuildProgressOf,
  DEFAULT_TILE_URL,
} from '../settings';
import { loadTile } from '../tiles';
import styles from './maps.module.css';
import { tMaps } from '@/strings.maps';

type Tab = 'places' | 'routes' | 'map';
const TABS: readonly Tab[] = ['places', 'routes', 'map'];
const GERMANY: View = { lat: 51.1657, lon: 10.4515, zoom: 5 };

interface Shown {
  route: Stored<Route>;
  status: 'busy' | 'ok' | 'noroute' | 'blocked' | 'error';
  plan?: Plan;
}

interface Selection {
  lat: number;
  lon: number;
  label: string;
  /** Set when the point is a saved place. */
  place?: Stored<Place>;
  /** The area of a search hit (a town, a district): the own map can be built for it. */
  bbox?: Bbox;
}

/** "Schlossplatz, Erlangen, Bayern" → "Schlossplatz"; coordinates stay whole. */
const shortLabel = (label: string): string =>
  parseCoordinates(label) ? label : label.split(',')[0]!.trim() || label;

const openUrl = (url: string) => void getPlatform().app.openUrl(url);
const isAndroid = () => getPlatform().kind === 'android';
const apps = (): MapApp[] => MAP_APPS.filter((a) => a !== 'geo' || isAndroid());

const formatTime = (seconds: number): string => {
  const { h, m } = splitDuration(seconds);
  return h > 0
    ? `${h} ${tMaps.plan.hours} ${m} ${tMaps.plan.minutes}`
    : `${m} ${tMaps.plan.minutes}`;
};

function stepText(step: Plan['steps'][number]): string {
  const d = describeStep(step);
  const p = tMaps.plan;
  const onto = d.name ? ` ${p.onto(d.name)}` : '';
  switch (d.kind) {
    case 'depart':
      return `${p.depart}${onto}`;
    case 'arrive':
      return p.arrive;
    case 'roundabout':
      return `${p.roundabout}${onto}`;
    case 'continue':
      return `${p.continue}${onto}`;
    default:
      return `${p.turn[d.direction ?? 'straight']}${onto}`;
  }
}

function PlanCard({ shown, onHide }: { shown: Shown; onHide: () => void }) {
  const { route, status, plan } = shown;
  const p = tMaps.plan;
  const message =
    status === 'busy'
      ? p.busy
      : status === 'noroute'
        ? p.noRoute
        : status === 'blocked'
          ? p.blocked
          : status === 'error'
            ? p.unreachable
            : undefined;
  return (
    <section
      className={styles.card}
      data-testid="map-plan"
      aria-label={route.name}
      aria-live="polite"
    >
      <p className={styles.cardTitle}>{route.name}</p>
      {message ? <p className={styles.note}>{message}</p> : null}
      {plan ? (
        <>
          <p className={styles.note} data-testid="map-plan-summary">
            {p.summary(
              (() => {
                const d = formatDistance(plan.distance, (n) =>
                  formatNumber(n, { maximumFractionDigits: 1 }),
                );
                return `${d.value} ${d.unit}`;
              })(),
              formatTime(plan.duration),
            )}
          </p>
          <h3 className={styles.stepsTitle}>{p.steps}</h3>
          <ol className={styles.steps} data-testid="map-plan-steps">
            {plan.steps.map((s, i) => (
              <li key={i}>{stepText(s)}</li>
            ))}
          </ol>
          <p className={styles.note}>{p.attribution}</p>
        </>
      ) : null}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onHide}>
          {p.hide}
        </Button>
      </div>
    </section>
  );
}

export default function MapsPage() {
  const places = useLiveQuery(() => placeRepo.active().sortBy('createdAt'), []);
  const routes = useLiveQuery(() => routeRepo.active().sortBy('createdAt'), []);
  const regions = useLiveQuery(() => regionRepo.active().sortBy('createdAt'), []);
  const [prefs] = useSettings('module.maps', settings.schema, settings.defaults);
  const { tileUrl, searchUrl, routingUrl, transitUrl, overpassUrl, regionUrl } = servicesOf(
    prefs as Record<string, unknown> | undefined,
  );
  const offlineOnly = offlineOnlyOf(prefs as { offlineOnly?: unknown } | undefined);
  const showProgress = showBuildProgressOf(prefs as { showBuildProgress?: unknown } | undefined);

  // The builder of the own map: one request per cell, only after a click, never after a restart.
  useEffect(() => setOverpassUrl(overpassUrl), [overpassUrl]);
  const builder = useMemo(() => getBuilder(), []);
  const build = useBuildStore();
  useEffect(() => {
    void builder.settle();
  }, [builder]);
  const activeRegion = build.active ? regions?.find((r) => r.id === build.active) : undefined;

  // The own map (stored vector tiles, docs/features/map-own.md) answers first; the online tiles only
  // fill what it does not cover, and nothing at all in offline-only mode. The map waits for the
  // regions and the settings, so the first frame never asks the internet for a covered area.
  const ownMaxZoom = useRef<number | undefined>(undefined);
  ownMaxZoom.current = regions?.length ? Math.max(...regions.map((r) => r.zooms.max)) : undefined;
  const local = useMemo(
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
  const resolve: TileResolver = async (z, x, y, url) =>
    (await local.get(z, x, y)) ?? (offlineOnly ? {} : loadTile(url));
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.includes(params.get('view') as Tab)
    ? (params.get('view') as Tab)
    : 'places';
  const setTab = (next: Tab) =>
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.set('view', next);
        return q;
      },
      { replace: true },
    );

  const [placeTarget, setPlaceTarget] = useState<PlaceTarget>(null);
  const [routeTarget, setRouteTarget] = useState<RouteTarget>(null);
  const [selected, setSelected] = useState<Selection>();
  const [mapView, setMapView] = useState<View>();
  const [ready, setReady] = useState(false);
  // `?q=` (an appointment's location) prefills the map search on arrival; nothing runs until the button is pressed.
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  // The places tab: its own filter, never mixed up with the map search.
  const [placeQuery, setPlaceQuery] = useState('');
  const [category, setCategory] = useState<PlaceCategory | 'all'>('all');
  const [sort, setSort] = useState<PlaceSort>('recent');
  const [hits, setHits] = useState<Hit[]>();
  const [ownHits, setOwnHits] = useState<Hit[]>();
  const [searching, setSearching] = useState<'idle' | 'busy' | 'error'>('idle');
  const [note, setNote] = useState('');
  const [shown, setShown] = useState<Shown>();
  const [trip, setTrip] = useState<Trip>();
  const searchInput = useRef<HTMLInputElement>(null);
  const shownPlaces = useMemo(
    () => viewPlaces(places ?? [], { category, query: placeQuery, sort }),
    [places, category, placeQuery, sort],
  );
  const view = mapView ?? fitView(places ?? [], 800, 480) ?? GERMANY;

  // "Hier erweitern": offered when the shown area has cells no own map holds yet (checked calmly,
  // from the rounded view, never per frame).
  const [mapSize, setMapSize] = useState({ w: 800, h: 480 });
  const [uncovered, setUncovered] = useState(0);
  const viewKey = `${Math.round(view.lat * 500)}:${Math.round(view.lon * 500)}:${Math.round(view.zoom)}:${mapSize.w}x${mapSize.h}`;
  const extendable = (regions?.length ?? 0) > 0 && view.zoom >= 11;
  useEffect(() => {
    if (!extendable) return;
    let alive = true;
    const cells = tilesCovering(viewportBbox(view, mapSize.w, mapSize.h), CELL_ZOOM.lean);
    void Promise.all(cells.map((c) => tileRepo.get(tileId(c.z, c.x, c.y)))).then((rows) => {
      if (alive) setUncovered(rows.filter((r) => !r).length);
    });
    return () => {
      alive = false;
    };
    // The rounded view key stands for the view: one check per settled position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey, regionsKey, extendable]);

  // The map (and with it every tile request) only starts once its tab is open and the notice is read.
  useEffect(() => {
    if (tab !== 'map' || ready) return;
    void requireNotice('maps').then(() => setReady(true));
  }, [tab, ready]);

  // "Ort eintragen": focus the search once the map tab (and its field) has rendered and its one-time notice is read;
  // a notice that opened after the focus would take the words typed into the search.
  // Pending until then; checked after every render (the tab, the notice and the address each bring one).
  const focusSearch = useRef(false);
  // "Ort eintragen" was pressed: the next hit of the search opens the form with that place, not only the map.
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!focusSearch.current || tab !== 'map' || !ready || !searchInput.current) return;
    searchInput.current.focus();
    focusSearch.current = false;
  });

  // `?new=1` (Quick-Add): the map tab with the search field ready.
  useEffect(() => {
    if (!params.get('new')) return;
    focusSearch.current = true;
    setParams({ view: 'map' }, { replace: true });
  }, [params, setParams]);

  // `?q=` (from an appointment's location): the map tab with the words in the search field – the
  // search itself only runs when the user presses the button.
  useEffect(() => {
    const q = params.get('q');
    if (!q) return;
    focusSearch.current = true;
    setParams({ view: 'map' }, { replace: true });
  }, [params, setParams]);

  useOpenParam(
    async (id) =>
      ((await placeRepo.get(id)) as Stored<Place> | Stored<Route> | undefined) ?? routeRepo.get(id),
    (record) => {
      if ('lat' in record) {
        show({ lat: record.lat, lon: record.lon, label: record.name, place: record });
        return { view: 'map' };
      }
      setRouteTarget(record);
      return { view: 'routes' };
    },
  );

  function show(s: Selection) {
    setSelected(s);
    setMapView({ lat: s.lat, lon: s.lon, zoom: Math.max(view.zoom, 15) });
    setTab('map');
  }

  const online = () => searchPlaces(query, { baseUrl: searchUrl, lang: getLang().split('-')[0]! });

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

  /**
   * The own map answers first (nothing leaves the device); the online search follows only when the
   * own map knows nothing, and never by itself with "Nur eigene Karte". Coordinates need no service.
   */
  async function search(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching('busy');
    setNote('');
    setHits(undefined);
    setOwnHits(undefined);
    try {
      await requireNotice('maps');
      setReady(true);
      if (parseCoordinates(query)) {
        setHits(await online());
      } else {
        await builder.ensureIndexed();
        const own = await searchOwn(query, nameRepo, { lat: view.lat, lon: view.lon });
        const regionNames = new Map(
          (await regionRepo.active().toArray()).map((r) => [r.id, r.name] as const),
        );
        setOwnHits(own.map((h) => ownToHit(h, regionNames)));
        if (own.length === 0 && !offlineOnly) setHits(await online());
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

  const hitList = (list: Hit[], testId: string) => (
    <ul className={styles.hits} data-testid={testId}>
      {list.map((h) => (
        <li key={`${h.lat},${h.lon},${h.label}`}>
          <button type="button" className={styles.hit} onClick={() => choose(h)}>
            <Icon name="mapPin" size={18} />
            <span className={styles.hitText}>
              {h.label}
              {h.detail ? <span className={styles.hitDetail}>{h.detail}</span> : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  /** Only on click and after the notice: asks the routing service, then shows the line on the map. */
  async function calculate(r: Stored<Route>) {
    if (!isDrivingMode(r.mode)) return;
    setTab('map');
    setSelected(undefined);
    setTrip(undefined);
    setShown({ route: r, status: 'busy' });
    try {
      await requireNotice('maps-route');
      setReady(true);
      const plan = await fetchPlan(r.mode, [r.from, ...r.via, r.to], { template: routingUrl });
      setShown({ route: r, status: 'ok', plan });
      setMapView(fitView(plan.line, 800, 480) ?? undefined);
    } catch (e) {
      const why = e instanceof MapsError ? e.message : 'error';
      setShown({
        route: r,
        status: why === 'noroute' ? 'noroute' : why === 'blocked' ? 'blocked' : 'error',
      });
    }
  }

  /** Only on click and after the notice: asks the timetable service for connections from now. */
  async function findConnections(r: Stored<Route>) {
    setTab('map');
    setSelected(undefined);
    setShown(undefined);
    setTrip({ name: r.name, status: 'busy', index: 0 });
    try {
      await requireNotice('maps-transit');
      setReady(true);
      const options = await fetchConnections(r.from, r.to, { template: transitUrl });
      setTrip({ name: r.name, status: 'ok', options, index: 0 });
      setMapView(fitView(connectionPath(options[0]!), 800, 480) ?? undefined);
    } catch (e) {
      const why = e instanceof MapsError ? e.message : 'error';
      setTrip({
        name: r.name,
        status: why === 'noroute' ? 'none' : why === 'blocked' ? 'blocked' : 'error',
        index: 0,
      });
    }
  }

  function pickConnection(index: number) {
    if (!trip?.options?.[index]) return;
    setTrip({ ...trip, index });
    setMapView(fitView(connectionPath(trip.options[index]), 800, 480) ?? undefined);
  }

  function choose(h: Hit) {
    setHits(undefined);
    setOwnHits(undefined);
    setQuery('');
    setSelected({ lat: h.lat, lon: h.lon, label: h.label, ...(h.bbox ? { bbox: h.bbox } : {}) });
    setMapView({ lat: h.lat, lon: h.lon, zoom: 16 });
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

  /** Only on click and after its notice: the own map of the selected area starts to build. */
  async function buildOwnMap() {
    if (!selected?.bbox) return;
    await requireNotice('maps-build');
    setReady(true);
    const { capped, file } = await builder.createAndStart({
      name: regionName(selected.label),
      bbox: selected.bbox,
      centre: { lat: selected.lat, lon: selected.lon },
      level: 'lean',
      ...(regionUrl ? { fileUrl: regionUrl } : {}),
    });
    setNote(buildNote(capped, file));
  }

  /** The calm line after a build started: where it comes from, whether the area was cut down. */
  function buildNote(capped: boolean, file: 'used' | 'miss' | 'unreachable' | undefined): string {
    const o = tMaps.own;
    const parts: string[] = [o.started];
    if (file === 'miss') parts.push(o.fileMiss);
    if (file === 'unreachable') parts.push(o.fileUnreachable);
    if (capped) parts.push(o.capped);
    return parts.join(' ');
  }

  /** Only on click: the shown area joins the own map (cells already built are left out). */
  async function extendHere() {
    await requireNotice('maps-build');
    setReady(true);
    const { cells, capped, file } = await builder.createAndStart({
      name: tMaps.own.viewportName,
      bbox: viewportBbox(view, mapSize.w, mapSize.h),
      centre: { lat: view.lat, lon: view.lon },
      level: 'lean',
      skipBuilt: true,
      ...(regionUrl ? { fileUrl: regionUrl } : {}),
    });
    setNote(cells === 0 ? tMaps.own.covered : buildNote(capped, file));
  }

  function locate() {
    if (!('geolocation' in navigator)) return setNote(tMaps.map.locateFailed);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = roundCoord(pos.coords.latitude);
        const lon = roundCoord(pos.coords.longitude);
        setSelected({ lat, lon, label: tMaps.map.picked });
        setMapView({ lat, lon, zoom: 16 });
      },
      () => setNote(tMaps.map.locateFailed),
      { timeout: 8000 },
    );
  }

  const markers: MapMarker[] = (places ?? []).map((p) => ({
    id: p.id,
    lat: p.lat,
    lon: p.lon,
    label: p.name,
    kind: 'place',
  }));
  const asEnd = (s: Selection): Endpoint => ({
    label: shortLabel(s.label),
    lat: s.lat,
    lon: s.lon,
  });
  const km = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
  const dist = (a: Endpoint, b: Endpoint) => {
    const d = formatDistance(distanceMeters(a, b), (n) =>
      formatNumber(n, { maximumFractionDigits: 1 }),
    );
    return `${d.value} ${d.unit}`;
  };
  void km;

  /** Opens the place in the device's map app (geo: on Android, OpenStreetMap elsewhere). */
  const navigateTo = (p: Stored<Place>) =>
    openUrl(placeLink(isAndroid() ? 'geo' : 'osm', { lat: p.lat, lon: p.lon, label: p.name }));
  /** "Ort eintragen": places come from the map, so it opens the map with the search ready; the hit picked there
   *  opens the form right away (2 clicks + 2 × Enter instead of a third click on "Als Ort speichern"). */
  const addPlace = () => {
    focusSearch.current = true;
    setTab('map');
    setAdding(true);
  };
  const removePlace = (p: Stored<Place>) => void deleteWithUndo(() => placeRepo.remove(p.id));
  const removeRoute = (r: Stored<Route>) => void deleteWithUndo(() => routeRepo.remove(r.id));
  const placeMenu = (p: Stored<Place>): RowMenuItem[] => [
    // "Navigieren" moved from every row into the menu (U14); a swipe to the right keeps it one gesture.
    { id: 'navigate', label: tMaps.placesBar.navigate, onSelect: () => navigateTo(p) },
    {
      id: 'show',
      label: tMaps.map.showOnMap,
      onSelect: () => show({ lat: p.lat, lon: p.lon, label: p.name, place: p }),
    },
    ...apps().map((a) => ({
      id: `open-${a}`,
      group: tMaps.map.openIn,
      label: tMaps.apps[a],
      onSelect: () => openUrl(placeLink(a, { lat: p.lat, lon: p.lon, label: p.name })),
    })),
    { id: 'edit', label: t.actions.edit, onSelect: () => setPlaceTarget(p) },
    {
      id: 'delete',
      label: t.actions.delete,
      danger: true,
      onSelect: () => removePlace(p),
    },
  ];
  const routeMenu = (r: Stored<Route>): RowMenuItem[] => [
    ...(isDrivingMode(r.mode)
      ? [{ id: 'calculate', label: tMaps.plan.show, onSelect: () => void calculate(r) }]
      : [
          {
            id: 'connections',
            label: tMaps.transit.show,
            onSelect: () => void findConnections(r),
          },
        ]),
    ...apps().flatMap((a) => {
      const url = routeLink(a, r.mode, r.from, r.to, r.via);
      return url
        ? [
            {
              id: `open-${a}`,
              group: tMaps.route.openIn,
              label: tMaps.apps[a],
              onSelect: () => openUrl(url),
            },
          ]
        : [];
    }),
    { id: 'edit', label: t.actions.edit, onSelect: () => setRouteTarget(r) },
    {
      id: 'delete',
      label: t.actions.delete,
      danger: true,
      onSelect: () => removeRoute(r),
    },
  ];

  // The own map is OpenStreetMap data as well: the credit stays whatever the online source is.
  const attribution =
    tileUrl === DEFAULT_TILE_URL || (regions?.length ?? 0) > 0 ? (
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">
        {tMaps.map.attribution}
      </a>
    ) : (
      tMaps.map.source(new URL(tileUrl.replace(/\{[zxy]\}/g, '0')).host)
    );

  return (
    <>
      {places ? <MapsHead count={places.length} last={lastPlace(places)?.name} /> : null}
      <PageHeader
        title={t.maps.meta.name}
        views={
          <Tabs
            label={tMaps.tabs.label}
            value={tab}
            options={TABS.map((v) => ({ value: v, label: tMaps.tabs[v] }))}
            onChange={(next) => {
              setAdding(false);
              setTab(next);
            }}
          />
        }
      >
        {/* The primary follows the tab (U14): places are added on the map, routes on "Routen". On the map the
            search and the picked point lead; adding a route stays at hand as a secondary button. */}
        {tab === 'places' ? (
          <PageAction short={t.nav.plusThings.place} onClick={addPlace}>
            <Icon name="plus" size={18} />
            {tMaps.add.place}
          </PageAction>
        ) : (
          <PageAction
            short={t.nav.plusThings.route}
            variant={tab === 'routes' ? 'primary' : 'secondary'}
            onClick={() => setRouteTarget({ draft: true })}
          >
            <Icon name="route" size={18} />
            {tMaps.add.route}
          </PageAction>
        )}
        {/* QA 7 (HD3): the other way to add, and the import, in the head's ⋯ beside the gear. */}
        <StartDataMenu
          moduleId="maps"
          items={
            tab === 'places'
              ? [
                  {
                    id: 'route',
                    label: tMaps.add.route,
                    onSelect: () => setRouteTarget({ draft: true }),
                  },
                ]
              : [{ id: 'place', label: tMaps.add.place, onSelect: addPlace }]
          }
        />
      </PageHeader>

      {tab === 'places' ? (
        places && places.length === 0 ? (
          <EmptyState
            title={tMaps.empty.places}
            testId="maps-empty"
            motif={<SignatureMark id="pin" size={64} />}
          >
            <Button onClick={addPlace}>{tMaps.add.place}</Button>
          </EmptyState>
        ) : (
          <>
            <div className={styles.placesBar}>
              <TextField
                label={tMaps.placesBar.search}
                labelHidden
                placeholder={tMaps.placesBar.search}
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                type="search"
                autoComplete="off"
              />
              <div className={styles.chipRow} role="group" aria-label={tMaps.place.category}>
                {(
                  [
                    'all',
                    ...PLACE_CATEGORIES.filter((c) => (places ?? []).some((p) => p.category === c)),
                  ] as const
                ).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={styles.catChip}
                    aria-pressed={category === c}
                    onClick={() => setCategory(c)}
                  >
                    {c === 'all' ? tMaps.placesBar.all : tMaps.categories[c]}
                  </button>
                ))}
              </div>
              <div className={styles.chipRow} role="group" aria-label={tMaps.placesBar.sortLabel}>
                {(['recent', 'name'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={styles.catChip}
                    aria-pressed={sort === k}
                    onClick={() => setSort(k)}
                  >
                    {tMaps.placesBar[k]}
                  </button>
                ))}
              </div>
            </div>
            {shownPlaces.length === 0 ? (
              <p className={styles.note}>{tMaps.placesBar.none}</p>
            ) : null}
            <ItemList>
              {shownPlaces.map((p) => (
                <ItemRow
                  key={p.id}
                  title={p.name}
                  meta={[tMaps.categories[p.category], p.address].filter(Boolean).join(' · ')}
                  lead={
                    <span className={styles.plate} aria-hidden="true">
                      <Icon name={CATEGORY_ICON[p.category]} size={20} />
                    </span>
                  }
                  onOpen={() => show({ lat: p.lat, lon: p.lon, label: p.name, place: p })}
                  onSwipeRight={() => navigateTo(p)}
                  swipeRightLabel={tMaps.placesBar.navigate}
                  onSwipeLeft={() => removePlace(p)}
                  swipeLeftLabel={t.actions.delete}
                  menu={placeMenu(p)}
                  menuLabel={t.maps.meta.name}
                />
              ))}
            </ItemList>
          </>
        )
      ) : null}

      {tab === 'routes' ? (
        routes && routes.length === 0 ? (
          <EmptyState title={tMaps.empty.routes} motif={<SignatureMark id="pin" size={64} />}>
            <Button onClick={() => setRouteTarget({ draft: true })}>{tMaps.add.route}</Button>
          </EmptyState>
        ) : (
          <div>
            <ItemList>
              {(routes ?? []).map((r) => (
                <ItemRow
                  key={r.id}
                  title={r.name}
                  meta={`${tMaps.modes[r.mode]} · ${r.from.label} → ${r.to.label} · ${tMaps.route.distance(dist(r.from, r.to))}`}
                  lead={<Icon name={MODE_ICON[r.mode]} size={20} />}
                  onOpen={() => setRouteTarget(r)}
                  onSwipeLeft={() => removeRoute(r)}
                  swipeLeftLabel={t.actions.delete}
                  menu={routeMenu(r)}
                  menuLabel={t.maps.meta.name}
                />
              ))}
            </ItemList>
          </div>
        )
      ) : null}

      {tab === 'map' ? (
        <div className={styles.mapTab}>
          <form className={styles.search} onSubmit={(e) => void search(e)}>
            <div className={styles.searchField}>
              <TextField
                ref={searchInput}
                label={tMaps.map.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
              />
            </div>
            <Button type="submit" disabled={query.trim().length < 2 || searching === 'busy'}>
              <Icon name="search" size={18} />
              {searching === 'busy' ? tMaps.map.searching : tMaps.map.searchButton}
            </Button>
          </form>
          <p className={styles.note}>{tMaps.map.searchHint}</p>
          {searching === 'error' ? <p className={styles.note}>{tMaps.map.unreachable}</p> : null}
          {ownHits && ownHits.length > 0 ? (
            <>
              <p className={styles.note}>{tMaps.map.ownHits}</p>
              {hitList(ownHits, 'map-own-hits')}
            </>
          ) : null}
          {ownHits && ownHits.length === 0 && !hits && searching === 'idle' ? (
            <p className={styles.note}>{tMaps.map.noneOwn}</p>
          ) : null}
          {ownHits && !hits && searching === 'idle' ? (
            <div>
              <Button
                variant="secondary"
                onClick={() => void searchOnline()}
                data-testid="map-search-online"
              >
                {tMaps.map.searchOnline}
              </Button>
            </div>
          ) : null}
          {hits && ownHits && ownHits.length > 0 ? (
            <p className={styles.note}>{tMaps.map.onlineHits}</p>
          ) : null}
          {hits && hits.length === 0 ? <p className={styles.note}>{tMaps.map.noResults}</p> : null}
          {hits && hits.length > 0 ? hitList(hits, 'map-hits') : null}
          {note ? <p className={styles.note}>{note}</p> : null}

          {ready && regions && prefs ? (
            <TileMap
              view={view}
              onView={setMapView}
              template={tileUrl}
              resolve={resolve}
              resolveKey={`${sourceVersion}:${offlineOnly ? 'own' : 'all'}`}
              onSize={(w, h) => setMapSize((s) => (s.w === w && s.h === h ? s : { w, h }))}
              markers={markers}
              selected={selected && !selected.place ? selected : undefined}
              line={
                shown?.plan?.line ??
                (trip?.options ? connectionPath(trip.options[trip.index]!) : undefined)
              }
              onPick={(lat, lon) =>
                setSelected({
                  lat: roundCoord(lat),
                  lon: roundCoord(lon),
                  label: tMaps.map.picked,
                })
              }
              onMarker={(id) => {
                const p = (places ?? []).find((x) => x.id === id);
                if (p) setSelected({ lat: p.lat, lon: p.lon, label: p.name, place: p });
              }}
              onLocate={locate}
              labels={{
                map: tMaps.map.label,
                zoomIn: tMaps.map.zoomIn,
                zoomOut: tMaps.map.zoomOut,
                locate: tMaps.map.locate,
                blocked: tMaps.map.blocked,
                failed: tMaps.map.failed,
              }}
              attribution={attribution}
            />
          ) : (
            <p className={styles.note}>{tMaps.map.hint}</p>
          )}

          {showProgress && activeRegion ? (
            <p className={styles.note} role="status" data-testid="map-build-progress">
              {build.phase === 'overview'
                ? tMaps.own.overview
                : tMaps.own.building(activeRegion.cells.done, activeRegion.cells.total)}{' '}
              · {activeRegion.name}
            </p>
          ) : null}
          {extendable && uncovered > 0 && !build.active ? (
            <div className={styles.actions}>
              <Button onClick={() => void extendHere()} data-testid="map-extend">
                <Icon name="plus" size={18} />
                {tMaps.own.extend}
              </Button>
            </div>
          ) : null}
          <RegionsCard
            regions={regions ?? []}
            active={build.active}
            phase={build.phase}
            onPause={(id) => void builder.pause(id)}
            onResume={(id) => void builder.start(id)}
            onRemove={(id) => void builder.remove(id)}
            onUpgrade={(id) => void builder.upgrade(id)}
            onRemoveAll={() => void builder.removeAll()}
          />

          {shown ? <PlanCard shown={shown} onHide={() => setShown(undefined)} /> : null}
          {trip ? (
            <TransitCard trip={trip} onPick={pickConnection} onHide={() => setTrip(undefined)} />
          ) : null}

          {selected ? (
            <section
              className={styles.card}
              data-testid="map-selection"
              aria-label={selected.label}
            >
              <p className={styles.cardTitle}>{selected.label}</p>
              <p className={styles.note}>
                {roundCoord(selected.lat)}, {roundCoord(selected.lon)}
              </p>
              <div className={styles.actions}>
                {selected.place ? (
                  <Button onClick={() => setPlaceTarget(selected.place!)}>{t.actions.edit}</Button>
                ) : (
                  <Button
                    variant="primary"
                    onClick={() =>
                      setPlaceTarget({
                        draft: true,
                        lat: selected.lat,
                        lon: selected.lon,
                        name:
                          selected.label === tMaps.map.picked
                            ? ''
                            : selected.label.split(',')[0]!.trim(),
                        address: selected.label === tMaps.map.picked ? undefined : selected.label,
                      })
                    }
                  >
                    <Icon name="plus" size={18} />
                    {tMaps.map.saveHere}
                  </Button>
                )}
                <Button onClick={() => setRouteTarget({ draft: true, from: asEnd(selected) })}>
                  {tMaps.map.routeFrom}
                </Button>
                <Button onClick={() => setRouteTarget({ draft: true, to: asEnd(selected) })}>
                  {tMaps.map.routeTo}
                </Button>
                {selected.bbox && !selected.place ? (
                  <Button onClick={() => void buildOwnMap()}>
                    <Icon name="map" size={18} />
                    {tMaps.own.build}
                  </Button>
                ) : null}
                <Button variant="ghost" onClick={() => setSelected(undefined)}>
                  {tMaps.map.clear}
                </Button>
              </div>
              <p className={styles.openIn}>
                <span>{tMaps.map.openIn}:</span>
                {apps().map((a) => (
                  <a
                    key={a}
                    href={placeLink(a, {
                      lat: selected.lat,
                      lon: selected.lon,
                      label: selected.label,
                    })}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {tMaps.apps[a]}
                  </a>
                ))}
              </p>
            </section>
          ) : null}
        </div>
      ) : null}

      <PlaceEditor target={placeTarget} onClose={() => setPlaceTarget(null)} />
      <RouteEditor
        target={routeTarget}
        places={places ?? []}
        searchUrl={searchUrl}
        onClose={() => setRouteTarget(null)}
      />
    </>
  );
}
