import { useLiveQuery } from 'dexie-react-hooks';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router';
import type { Stored } from '@/core/db/types';
import { getLang } from '@/core/i18n/lang';
import { hasSeenNotice, requireNotice } from '@/core/legal/notices';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import {
  Button,
  EmptyState,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  RowMenu,
  Tabs,
  TextField,
  useOpenParam,
  useSplitView,
  type RowMenuItem,
} from '@/ui';
import { MapsHead } from '../components/MapsHead';
import { PlaceEditor, type PlaceTarget } from '../components/PlaceEditor';
import { RouteEditor, type RouteTarget } from '../components/RouteEditor';
import { RegionsCard } from '../components/RegionsCard';
import { TileMap, type MapMarker, type TileResolver } from '../components/TileMap';
import { RouteHead, TransitCard, distanceText, type Trip } from '../components/TransitCard';
import { SignatureMark } from '@/ui/identity';
import { searchPlaces, MapsError, type Hit } from '../geocode';
import { lastPlace, viewPlaces, type PlaceSort } from '../placesView';
import { CATEGORY_ICON, MODE_ICON, categoryHue } from '../icons';
import {
  MAP_APPS,
  MAX_ZOOM,
  clampZoom,
  distanceMeters,
  fitView,
  keepInView,
  panBy,
  parseCoordinates,
  placeLink,
  roughSeconds,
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

type PageView = 'places' | 'routes' | 'map';
const VIEWS: readonly PageView[] = ['places', 'routes', 'map'];
const LISTS = ['places', 'routes'] as const;
type Focus =
  | { at: View }
  | { points: readonly { lat: number; lon: number }[] }
  /** A tapped pin or point: the map moves only as far as needed to keep it clear of its card (K1b, S13). */
  | { keep: { lat: number; lon: number }; base: View };
/** Room the floating search takes at the map's top (px); fits and centring leave it out. */
const SEARCH_ROOM = 64;
const GERMANY: View = { lat: 51.1657, lon: 10.4515, zoom: 5 };
/** Air (px) between the place card and what lies below it (the map's edge or the phone sheet): the credit fits in. */
const CARD_AIR = 28;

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
      {/* Until the plan is there, the rough figures (straight line, average speed), marked "ca.". */}
      <RouteHead
        route={route}
        distance={plan?.distance ?? distanceMeters(route.from, route.to)}
        seconds={plan?.duration ?? roughSeconds(route.mode, distanceMeters(route.from, route.to))}
        rough={!plan}
      />
      {message ? <p className={styles.note}>{message}</p> : null}
      {plan ? (
        <>
          <p className={styles.srOnly} data-testid="map-plan-summary">
            {p.summary(
              (() => {
                const d = distanceText(plan.distance);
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

/**
 * The height of the map stage: what the window has left below the stage's top (the head stays above it), never below
 * `min` px. Measured, not guessed, because the head's height differs per window and module; the phone's bottom bar
 * is counted where it stands.
 */
function useStageHeight(min: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      let scroller: HTMLElement | null = el.parentElement;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
        scroller = scroller.parentElement;
      const top = el.getBoundingClientRect().top + (scroller ? scroller.scrollTop : window.scrollY);
      // The page's own spacing below the stage (the frames' bottom padding and margins), so nothing scrolls.
      let below = 0;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        below += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        if (a === scroller) break;
        below += parseFloat(cs.marginBottom) || 0;
      }
      const bar = document.querySelector('[data-bottom-bar]')?.getBoundingClientRect();
      const bottom = Math.max(below, bar && bar.height > 0 ? bar.height + 8 : 8);
      const room = Math.floor(window.innerHeight - top - bottom);
      setHeight(Math.max(min, room));
    };
    measure();
    window.addEventListener('resize', measure);
    const head = document.querySelector('[data-testid="module-frame"]');
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    if (head) ro?.observe(head);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [min]);
  return { ref, height };
}

/**
 * The phone's bottom sheet over the map: its head (grip, cards, the switch) always shows, the list below it only while
 * the sheet is up. Its height is measured so the map's credit and messages stay above it.
 */
function useCoverHeight<T extends HTMLElement = HTMLDivElement>(present: boolean) {
  const ref = useRef<T>(null);
  const [cover, setCover] = useState(0);
  // Measured before paint, so a focus centred against the sheet does not jump a frame later; `present` says whether
  // the element is there (it comes and goes with the window's width, the card with the choice).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!present || !el) return;
    const measure = () => setCover(el.offsetHeight);
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      setCover(0);
    };
  }, [present]);
  return { ref, cover };
}

type Box = { left: number; top: number; right: number; bottom: number };
const NO_BOXES: readonly Box[] = [];

/**
 * Where the things floating on the map lie (every `[data-map-cover]` in the map area: the search, its notes,
 * "Hier erweitern", "Karte zeigen"), in map px, measured before paint and on every resize: the map draws no pin under
 * them. `key` names what can add, drop or move one; it re-measures then, not on every frame.
 */
function useCovers(key: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<readonly Box[]>(NO_BOXES);
  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    const measure = () => {
      const a = area.getBoundingClientRect();
      const next = [...area.querySelectorAll<HTMLElement>('[data-map-cover]')]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            left: r.left - a.left,
            top: r.top - a.top,
            right: r.right - a.left,
            bottom: r.bottom - a.top,
          };
        })
        .filter((b) => b.right > b.left && b.bottom > b.top);
      setBoxes((prev) =>
        prev.length === next.length &&
        prev.every(
          (b, i) =>
            b.left === next[i]!.left &&
            b.top === next[i]!.top &&
            b.right === next[i]!.right &&
            b.bottom === next[i]!.bottom,
        )
          ? prev
          : next,
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    area.querySelectorAll('[data-map-cover]').forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [key]);
  return { ref, boxes };
}

type ListTab = 'places' | 'routes';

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
  // K1a: one view. Wide enough → the list beside the map; else the list is a sheet over it.
  const split = useSplitView();
  const stage = useStageHeight(split ? 448 : 416);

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
  const [ready, setReady] = useState(false);
  // Until the notice is read the stage draws the own map only: nothing leaves the device (decision maps, K1a).
  const resolve: TileResolver = async (z, x, y, url) =>
    (await local.get(z, x, y)) ?? (offlineOnly || !ready ? {} : loadTile(url));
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

  const [placeTarget, setPlaceTarget] = useState<PlaceTarget>(null);
  const [routeTarget, setRouteTarget] = useState<RouteTarget>(null);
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
  const [mapView, setMapView] = useState<View>();
  // `?q=` (an appointment's location) prefills the map search on arrival; nothing runs until the button is pressed.
  // The same words filter the saved places as they are typed (on the device only).
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [category, setCategory] = useState<PlaceCategory | 'all'>('all');
  const [sort, setSort] = useState<PlaceSort>('recent');
  const [sortOpen, setSortOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState(false);
  const [hits, setHits] = useState<Hit[]>();
  const [ownHits, setOwnHits] = useState<Hit[]>();
  const [searching, setSearching] = useState<'idle' | 'busy' | 'error'>('idle');
  const [note, setNote] = useState('');
  const [shown, setShown] = useState<Shown>();
  const [trip, setTrip] = useState<Trip>();
  // What a calculation found per route (this visit only): its row shows those figures instead of the rough ones.
  // Keyed by the route's id and `updatedAt`: an edited route shows its rough figures again (S2, K1b review).
  const [measured, setMeasured] = useState<Record<string, { distance?: number; seconds: number }>>(
    {},
  );
  const searchInput = useRef<HTMLInputElement>(null);
  const shownPlaces = useMemo(
    () => viewPlaces(places ?? [], { category, query, sort }),
    [places, category, query, sort],
  );
  // Search answers (own map, online, or why not): they fill the list until closed or picked.
  const results = searching !== 'idle' || hits !== undefined || ownHits !== undefined;
  const sheetUp = view !== 'map' || results;
  const sheet = useCoverHeight(!split);
  // The card of the chosen place floats on the map above the sheet (K1b): the centring leaves it out as well.
  // On the phone the raised sheet is the list's turn: the card waits until the sheet goes down again.
  const cardShown = !!selected && (split || !sheetUp);
  const card = useCoverHeight<HTMLElement>(cardShown);
  // The size the map really has (measured by the map): the first frame fits the places into it. What floats on the
  // map (the search on top, the phone's sheet below) is left out, so no place lies under it.
  const [mapSize, setMapSize] = useState({ w: 800, h: 480 });
  const sheetCover = split ? 0 : sheet.cover;
  const inset = {
    top: SEARCH_ROOM,
    bottom: sheetCover + (card.cover > 0 ? card.cover + CARD_AIR : 0),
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

  // "Hier erweitern": offered when the shown area has cells no own map holds yet (checked calmly,
  // from the rounded view, never per frame).
  const [uncovered, setUncovered] = useState(0);
  const viewKey = `${Math.round(camera.lat * 500)}:${Math.round(camera.lon * 500)}:${Math.round(camera.zoom)}:${mapSize.w}x${mapSize.h}`;
  const extendable = (regions?.length ?? 0) > 0 && camera.zoom >= 11;
  const covers = useCovers(
    [
      ready,
      offlineOnly,
      split,
      sheet.cover,
      // The card comes with a choice and moves with the sheet and the stage: each moves what lies on the map.
      cardShown,
      card.cover,
      mapSize.h,
      stage.height,
      note,
      showProgress && !!activeRegion,
      extendable && uncovered > 0 && !build.active,
    ].join(':'),
  );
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
    // The rounded view key stands for the view: one check per settled position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey, regionsKey, extendable]);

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
  }, [view, ready]);
  const showMap = () => void requireNotice('maps').then(() => setReady(true));

  // "Ort eintragen": focus the search once its one-time notice is read; a notice that opened after the focus would
  // take the words typed into the search. Pending until then; checked after every render.
  const focusSearch = useRef(false);
  // "Ort eintragen" was pressed: the next hit of the search opens the form with that place, not only the map.
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!focusSearch.current || !ready || !searchInput.current) return;
    searchInput.current.focus();
    focusSearch.current = false;
  });

  // `?new=1` (Quick-Add): the map with the search field ready.
  useEffect(() => {
    if (!params.get('new')) return;
    focusSearch.current = true;
    setParams({ view: 'map' }, { replace: true });
  }, [params, setParams]);

  // `?q=` (from an appointment's location): the map with the words in the search field – the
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
        const own = await searchOwn(query, nameRepo, { lat: camera.lat, lon: camera.lon });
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

  /** Closes the answers of the search; the words stay (they still filter the saved places). */
  function closeResults() {
    setHits(undefined);
    setOwnHits(undefined);
    setSearching('idle');
  }

  const hitList = (items: Hit[], testId: string) => (
    <ul className={styles.hits} data-testid={testId}>
      {items.map((h) => (
        <li key={`${h.lat},${h.lon},${h.label}`}>
          <button type="button" className={styles.hit} onClick={() => choose(h)}>
            <span className={styles.hitPlate} aria-hidden="true">
              <Icon name="mapPin" size={18} />
            </span>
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
    setView('map');
    setSelected(undefined);
    setTrip(undefined);
    setShown({ route: r, status: 'busy' });
    try {
      await requireNotice('maps-route');
      const plan = await fetchPlan(r.mode, [r.from, ...r.via, r.to], { template: routingUrl });
      setShown({ route: r, status: 'ok', plan });
      setMeasured((m) => ({
        ...m,
        [`${r.id}@${r.updatedAt}`]: { distance: plan.distance, seconds: plan.duration },
      }));
      setFocus({ points: plan.line });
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
    setView('map');
    setSelected(undefined);
    setShown(undefined);
    setTrip({ route: r, name: r.name, status: 'busy', index: 0 });
    try {
      await requireNotice('maps-transit');
      const options = await fetchConnections(r.from, r.to, { template: transitUrl });
      setTrip({ route: r, name: r.name, status: 'ok', options, index: 0 });
      setMeasured((m) => ({
        ...m,
        [`${r.id}@${r.updatedAt}`]: { seconds: Math.min(...options.map((o) => o.duration)) },
      }));
      setFocus({ points: connectionPath(options[0]!) });
    } catch (e) {
      const why = e instanceof MapsError ? e.message : 'error';
      setTrip({
        route: r,
        name: r.name,
        status: why === 'noroute' ? 'none' : why === 'blocked' ? 'blocked' : 'error',
        index: 0,
      });
    }
  }

  function pickConnection(index: number) {
    if (!trip?.options?.[index]) return;
    setTrip({ ...trip, index });
    setFocus({ points: connectionPath(trip.options[index]) });
  }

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

  /** Only on click and after its notice: the own map of the selected area starts to build. */
  async function buildOwnMap() {
    if (!selected?.bbox) return;
    await requireNotice('maps-build');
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
    const { cells, capped, file } = await builder.createAndStart({
      name: tMaps.own.viewportName,
      bbox: viewportBbox(camera, mapSize.w, mapSize.h),
      centre: { lat: camera.lat, lon: camera.lon },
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
        setFocus({ at: { lat, lon, zoom: 16 } });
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
    icon: CATEGORY_ICON[p.category],
    hue: categoryHue(p.category),
  }));
  const asEnd = (s: Selection): Endpoint => ({
    label: shortLabel(s.label),
    lat: s.lat,
    lon: s.lon,
  });

  /** Opens the place in the device's map app (geo: on Android, OpenStreetMap elsewhere). */
  const navigateTo = (p: Stored<Place>) =>
    openUrl(placeLink(isAndroid() ? 'geo' : 'osm', { lat: p.lat, lon: p.lon, label: p.name }));
  /** "Ort eintragen": places come from the map, so it gives the map the room with the search ready; the hit picked
   *  there opens the form right away (2 clicks + 2 × Enter instead of a third click on "Als Ort speichern"). */
  const addPlace = () => {
    focusSearch.current = true;
    setView('map');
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

  const usedCategories = PLACE_CATEGORIES.filter((c) =>
    (places ?? []).some((p) => p.category === c),
  );

  /** A calculated route or connections: the detail beside the list (P7); a place's card floats on the map. */
  const cards = (
    <>
      {shown ? <PlanCard shown={shown} onHide={() => setShown(undefined)} /> : null}
      {trip ? (
        <TransitCard trip={trip} onPick={pickConnection} onHide={() => setTrip(undefined)} />
      ) : null}
    </>
  );

  /**
   * The card of the chosen point on the map (K1b): its plate, name and one fact line, then three actions as icons with
   * a word – Route, Karten-App, Bearbeiten (or "Speichern" for a point that is no place yet) – and the rarer ones in
   * "⋯". It floats above the phone's sheet (on the desktop at the map's lower left); no pin is drawn under it.
   */
  const placeCard =
    selected && cardShown
      ? (() => {
          const place = selected.place;
          const title = place ? place.name : shortLabel(selected.label);
          const fact = place
            ? [tMaps.categories[place.category], place.address].filter(Boolean).join(' · ')
            : selected.label !== title && selected.label !== tMaps.map.picked
              ? selected.label.slice(selected.label.indexOf(',') + 1).trim()
              : `${roundCoord(selected.lat)}, ${roundCoord(selected.lon)}`;
          const here = { lat: selected.lat, lon: selected.lon, label: title };
          const more: RowMenuItem[] = [
            {
              id: 'route-from',
              label: tMaps.map.routeFrom,
              onSelect: () => setRouteTarget({ draft: true, from: asEnd(selected) }),
            },
            ...apps().map((a) => ({
              id: `open-${a}`,
              group: tMaps.map.openIn,
              label: tMaps.apps[a],
              onSelect: () => openUrl(placeLink(a, here)),
            })),
            ...(selected.bbox && !place
              ? [{ id: 'build', label: tMaps.own.build, onSelect: () => void buildOwnMap() }]
              : []),
          ];
          return (
            <section
              ref={card.ref}
              className={styles.placeCard}
              style={{ bottom: sheetCover + CARD_AIR } as CSSProperties}
              data-testid="map-selection"
              aria-label={title}
              data-map-cover
            >
              <div className={styles.placeHead}>
                <span
                  className={styles.plate}
                  aria-hidden="true"
                  style={
                    place ? ({ '--cat': categoryHue(place.category) } as CSSProperties) : undefined
                  }
                >
                  <Icon name={place ? CATEGORY_ICON[place.category] : 'mapPin'} size={20} />
                </span>
                <div className={styles.placeText}>
                  <p className={styles.cardTitle}>{title}</p>
                  {fact && fact !== title ? <p className={styles.fact}>{fact}</p> : null}
                </div>
                <IconButton
                  label={tMaps.map.clear}
                  onClick={() => {
                    // The map stays where it is: without the card the focus would centre anew.
                    moveMap(camera);
                    setSelected(undefined);
                  }}
                >
                  <Icon name="close" size={18} />
                </IconButton>
              </div>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  className={styles.cardAction}
                  aria-label={tMaps.map.routeTo}
                  onClick={() => setRouteTarget({ draft: true, to: asEnd(selected) })}
                >
                  <Icon name="route" size={20} />
                  <span>{tMaps.card.route}</span>
                </button>
                <button
                  type="button"
                  className={styles.cardAction}
                  aria-label={tMaps.map.openIn}
                  onClick={() => openUrl(placeLink(isAndroid() ? 'geo' : 'osm', here))}
                >
                  <Icon name="navigation" size={20} />
                  <span>{tMaps.card.app}</span>
                </button>
                {place ? (
                  <button
                    type="button"
                    className={styles.cardAction}
                    onClick={() => setPlaceTarget(place)}
                  >
                    <Icon name="edit" size={20} />
                    <span>{t.actions.edit}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`${styles.cardAction} ${styles.cardPrimary}`}
                    aria-label={tMaps.map.saveHere}
                    onClick={() =>
                      setPlaceTarget({
                        draft: true,
                        lat: selected.lat,
                        lon: selected.lon,
                        name: selected.label === tMaps.map.picked ? '' : title,
                        address: selected.label === tMaps.map.picked ? undefined : selected.label,
                      })
                    }
                  >
                    <Icon name="plus" size={20} />
                    <span>{tMaps.card.save}</span>
                  </button>
                )}
                <RowMenu
                  label={tMaps.card.more}
                  open={cardMenu}
                  onOpenChange={setCardMenu}
                  items={more}
                />
              </div>
            </section>
          );
        })()
      : null;

  /** "Orte · Routen" inside the list, with the sort of the places in its "⋯". */
  const switchRow = (
    <div className={styles.switchRow}>
      <Tabs
        label={tMaps.tabs.label}
        value={list}
        options={LISTS.map((v) => ({ value: v, label: tMaps.tabs[v] }))}
        onChange={(next) => {
          setAdding(false);
          setView(next);
        }}
      />
      {list === 'places' && (places?.length ?? 0) > 1 ? (
        <RowMenu
          label={tMaps.placesBar.sortLabel}
          open={sortOpen}
          onOpenChange={setSortOpen}
          items={(['recent', 'name'] as const).map((k) => ({
            id: `sort-${k}`,
            group: tMaps.placesBar.sortLabel,
            label: tMaps.placesBar[k],
            checked: sort === k,
            onSelect: () => setSort(k),
          }))}
        />
      ) : null}
    </div>
  );

  /** The answers of the search: they fill the list until one is picked or they are closed. */
  const resultsBlock = (
    <section className={styles.results} aria-label={tMaps.map.results} data-testid="map-results">
      <div className={styles.resultsHead}>
        <h2 className={styles.resultsTitle}>{tMaps.map.results}</h2>
        <IconButton label={tMaps.map.closeResults} onClick={closeResults}>
          <Icon name="close" size={18} />
        </IconButton>
      </div>
      {searching === 'busy' ? (
        <p className={styles.note} role="status">
          {tMaps.map.searching}
        </p>
      ) : null}
      {searching === 'error' ? <p className={styles.note}>{tMaps.map.unreachable}</p> : null}
      {ownHits && ownHits.length > 0 ? (
        <>
          <p className={styles.groupLabel}>{tMaps.map.ownHits}</p>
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
        <p className={styles.groupLabel}>{tMaps.map.onlineHits}</p>
      ) : null}
      {hits && hits.length === 0 ? <p className={styles.note}>{tMaps.map.noResults}</p> : null}
      {hits && hits.length > 0 ? hitList(hits, 'map-hits') : null}
    </section>
  );

  const placesList =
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
        {usedCategories.length > 1 ? (
          <div className={styles.chipRow} role="group" aria-label={tMaps.place.category}>
            {(['all', ...usedCategories] as const).map((c) => (
              <button
                key={c}
                type="button"
                className={styles.catChip}
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                style={c === 'all' ? undefined : ({ '--cat': categoryHue(c) } as CSSProperties)}
              >
                <Icon name={c === 'all' ? 'map' : CATEGORY_ICON[c]} size={16} />
                {c === 'all' ? tMaps.placesBar.all : tMaps.categories[c]}
              </button>
            ))}
          </div>
        ) : null}
        {shownPlaces.length === 0 ? <p className={styles.note}>{tMaps.placesBar.none}</p> : null}
        <ItemList>
          {shownPlaces.map((p) => (
            <ItemRow
              key={p.id}
              title={p.name}
              meta={[tMaps.categories[p.category], p.address].filter(Boolean).join(' · ')}
              lead={
                <span
                  className={styles.plate}
                  aria-hidden="true"
                  style={
                    {
                      '--cat': categoryHue(p.category),
                    } as CSSProperties
                  }
                >
                  <Icon name={CATEGORY_ICON[p.category]} size={20} />
                </span>
              }
              // The row of the place whose card is open on the map (P7: list and detail stay linked).
              current={selected?.place?.id === p.id}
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
    );

  const routesList =
    routes && routes.length === 0 ? (
      <EmptyState title={tMaps.empty.routes} motif={<SignatureMark id="pin" size={64} />}>
        <Button onClick={() => setRouteTarget({ draft: true })}>{tMaps.add.route}</Button>
      </EmptyState>
    ) : (
      <ItemList>
        {(routes ?? []).map((r) => {
          const straight = distanceMeters(r.from, r.to);
          const found = measured[`${r.id}@${r.updatedAt}`];
          const seconds = found ? found.seconds : roughSeconds(r.mode, straight);
          const d = distanceText(found?.distance ?? straight);
          const rough = !found?.distance;
          const time = seconds === undefined ? undefined : formatTime(seconds);
          return (
            <ItemRow
              key={r.id}
              className={styles.routeRow}
              title={r.name}
              meta={`${r.from.label} → ${r.to.label}`}
              lead={
                <span className={styles.plate} aria-hidden="true">
                  <Icon name={MODE_ICON[r.mode]} size={20} />
                </span>
              }
              end={
                <span
                  className={styles.rowFigures}
                  data-testid="route-row-figures"
                  role="img"
                  aria-label={[
                    tMaps.modes[r.mode],
                    rough ? tMaps.route.distance(`${d.value} ${d.unit}`) : `${d.value} ${d.unit}`,
                    time && (found ? time : `${tMaps.route.about} ${time}`),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                >
                  <span className={styles.rowFigure} aria-hidden="true">
                    {rough ? <span className={styles.figureUnit}>{tMaps.route.about} </span> : null}
                    {d.value}
                    <span className={styles.figureUnit}> {d.unit}</span>
                  </span>
                  {time ? (
                    <span className={styles.rowTime} aria-hidden="true">
                      {found ? time : `${tMaps.route.about} ${time}`}
                    </span>
                  ) : null}
                </span>
              }
              onOpen={() => setRouteTarget(r)}
              onSwipeLeft={() => removeRoute(r)}
              swipeLeftLabel={t.actions.delete}
              menu={routeMenu(r)}
              menuLabel={t.maps.meta.name}
            />
          );
        })}
      </ItemList>
    );

  const listBody = (
    <>
      {results ? resultsBlock : null}
      {list === 'places' ? placesList : routesList}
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
    </>
  );

  const toggleSheet = () => setView(sheetUp ? 'map' : list);
  const grip = useRef<{ y: number; moved: boolean }>({ y: 0, moved: false });

  return (
    <>
      {places ? <MapsHead count={places.length} last={lastPlace(places)?.name} /> : null}
      <PageHeader title={t.maps.meta.name}>
        {/* The primary follows the list (U14): places are added on the map, routes in their form. */}
        {/* One primary on the page: while a picked point waits to be saved, its card has it. */}
        {list === 'places' ? (
          <PageAction
            short={t.nav.plusThings.place}
            variant={selected && !selected.place ? 'secondary' : 'primary'}
            onClick={addPlace}
          >
            <Icon name="plus" size={18} />
            {tMaps.add.place}
          </PageAction>
        ) : (
          <PageAction
            short={t.nav.plusThings.route}
            variant={selected && !selected.place ? 'secondary' : 'primary'}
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
            list === 'places'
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

      <div
        ref={stage.ref}
        className={split ? styles.split : styles.stage}
        style={
          {
            ...(stage.height ? { '--stage-h': `${stage.height}px` } : {}),
            ...(split ? {} : { '--sheet-cover': `${sheet.cover}px` }),
            // The map's messages stand above the place card too (S7, K1b review).
            '--card-cover': `${card.cover > 0 ? card.cover + CARD_AIR : 0}px`,
          } as CSSProperties
        }
        data-testid="maps-stage"
      >
        {split ? (
          <aside className={styles.panel} aria-label={tMaps.panel.label}>
            {cards}
            {switchRow}
            {listBody}
          </aside>
        ) : null}

        <div ref={covers.ref} className={styles.mapArea}>
          {regions && prefs ? (
            <TileMap
              fill
              view={camera}
              onView={moveMap}
              template={tileUrl}
              resolve={resolve}
              resolveKey={`${sourceVersion}:${offlineOnly ? 'own' : 'all'}:${ready ? 'on' : 'local'}`}
              onSize={(w, h) => setMapSize((s) => (s.w === w && s.h === h ? s : { w, h }))}
              markers={markers}
              selected={
                selected && !selected.place
                  ? {
                      lat: selected.lat,
                      lon: selected.lon,
                      ...(selected.label === tMaps.map.picked
                        ? {}
                        : { label: shortLabel(selected.label) }),
                    }
                  : undefined
              }
              chosen={selected?.place?.id}
              free={inset}
              line={
                shown?.plan?.line ??
                (trip?.options ? connectionPath(trip.options[trip.index]!) : undefined)
              }
              onPick={(lat, lon) =>
                pickPoint({ lat: roundCoord(lat), lon: roundCoord(lon), label: tMaps.map.picked })
              }
              onMarker={(id) => {
                const p = (places ?? []).find((x) => x.id === id);
                if (p) pickPlace(p);
              }}
              onCluster={(ids) => {
                const group = (places ?? []).filter((p) => ids.includes(p.id));
                if (!group.length) return;
                // Closer either way: the group's fit, or two steps in where the fit would not zoom in.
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
              }}
              // Only the sheet spans the map's width; the card is one of the covers (S1, K1b review).
              inset={{ top: 0, bottom: sheetCover }}
              covers={covers.boxes}
              onLocate={locate}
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
          ) : null}

          {/* Floating on the map: the search, then what the map says (build progress, a note, "Hier erweitern"). */}
          <div className={styles.overlayTop}>
            <form
              className={styles.search}
              role="search"
              onSubmit={(e) => void search(e)}
              data-map-cover
            >
              <span className={styles.searchIcon} aria-hidden="true">
                <Icon name="search" size={18} />
              </span>
              <TextField
                ref={searchInput}
                className={styles.searchInput}
                label={tMaps.map.search}
                labelHidden
                placeholder={tMaps.map.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
              />
              <span className={styles.searchButtons}>
                {query ? (
                  <IconButton
                    label={tMaps.map.clearSearch}
                    onClick={() => {
                      setQuery('');
                      closeResults();
                      searchInput.current?.focus();
                    }}
                  >
                    <Icon name="close" size={18} />
                  </IconButton>
                ) : null}
                <IconButton
                  type="submit"
                  label={tMaps.map.searchButton}
                  disabled={query.trim().length < 2 || searching === 'busy'}
                  aria-busy={searching === 'busy'}
                >
                  <Icon name="arrowRight" size={18} />
                </IconButton>
              </span>
            </form>
            {showProgress && activeRegion ? (
              <p
                className={styles.floatNote}
                role="status"
                data-testid="map-build-progress"
                data-map-cover
              >
                {build.phase === 'overview'
                  ? tMaps.own.overview
                  : tMaps.own.building(activeRegion.cells.done, activeRegion.cells.total)}{' '}
                · {activeRegion.name}
              </p>
            ) : null}
            {note ? (
              <p className={styles.floatNote} role="status" data-map-cover>
                {note}
              </p>
            ) : null}
            {/* "Nur eigene Karte": nothing goes online, so there is nothing to show more. */}
            {!ready && !offlineOnly ? (
              <div>
                <Button variant="secondary" onClick={showMap} data-testid="map-show" data-map-cover>
                  <Icon name="map" size={18} />
                  {tMaps.map.show}
                </Button>
              </div>
            ) : null}
            {extendable && uncovered > 0 && !build.active ? (
              <div data-map-cover>
                <Button
                  variant="secondary"
                  onClick={() => void extendHere()}
                  data-testid="map-extend"
                >
                  <Icon name="plus" size={18} />
                  {tMaps.own.extend}
                </Button>
              </div>
            ) : null}
          </div>

          {placeCard}

          {!split ? (
            <div
              ref={sheet.ref}
              className={styles.sheet}
              data-up={sheetUp}
              aria-label={tMaps.panel.label}
              role="region"
            >
              <div className={styles.sheetHead}>
                <button
                  type="button"
                  className={styles.grip}
                  aria-label={sheetUp ? tMaps.panel.lower : tMaps.panel.raise}
                  aria-expanded={sheetUp}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    grip.current = { y: e.clientY, moved: false };
                  }}
                  onPointerUp={(e) => {
                    const dy = e.clientY - grip.current.y;
                    if (Math.abs(dy) < 24) return;
                    grip.current.moved = true;
                    if (dy < 0 && !sheetUp) setView(list);
                    if (dy > 0 && sheetUp) {
                      closeResults();
                      setView('map');
                    }
                  }}
                  onClick={(e) => {
                    // A drag already moved the sheet; a keyboard click (`detail` 0) always toggles.
                    const dragged = grip.current.moved;
                    grip.current.moved = false;
                    if (dragged && e.detail !== 0) return;
                    if (sheetUp) closeResults();
                    toggleSheet();
                  }}
                >
                  <span className={styles.gripBar} aria-hidden="true" />
                </button>
                {cards}
                {switchRow}
              </div>
              <div className={styles.sheetBody} hidden={!sheetUp}>
                {listBody}
              </div>
            </div>
          ) : null}
        </div>
      </div>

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
