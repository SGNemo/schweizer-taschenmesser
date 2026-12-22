import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Stored } from '@/core/db/types';
import { useSettings } from '@/core/settings/settings';
import { tMaps } from '@/strings.maps';
import { PHONE_QUERY, useMediaQuery, useOpenParam, useSplitView } from '@/ui';
import { MapOverlay } from '../components/MapOverlay';
import { MapSheet } from '../components/MapSheet';
import { MapsHead } from '../components/MapsHead';
import { MapsPageHeader } from '../components/MapsPageHeader';
import { PlaceCard } from '../components/PlaceCard';
import { PlaceEditor, type PlaceTarget } from '../components/PlaceEditor';
import { PlacesList } from '../components/PlacesList';
import { PlanCard } from '../components/PlanCard';
import { RegionsCard } from '../components/RegionsCard';
import { RouteEditor, type RouteTarget } from '../components/RouteEditor';
import { RoutesList } from '../components/RoutesList';
import { SearchResults } from '../components/SearchResults';
import { SwitchRow } from '../components/SwitchRow';
import { PlacesMap } from '../components/PlacesMap';
import { TransitCard } from '../components/TransitCard';
import { CARD_AIR } from '../pageShared';
import { lastPlace, viewPlaces, type PlaceSort } from '../placesView';
import { placeRepo, regionRepo, routeRepo } from '../repo';
import type { Place, PlaceCategory, Route } from '../schema';
import { offlineOnlyOf, servicesOf, settings, showBuildProgressOf } from '../settings';
import { useCamera } from '../useCamera';
import { useCoverHeight } from '../useCoverHeight';
import { useCovers } from '../useCovers';
import { useMapEntry } from '../useMapEntry';
import { useMapSearch } from '../useMapSearch';
import { useMapPicks } from '../useMapPicks';
import { useMapView } from '../useMapView';
import { useOwnMap } from '../useOwnMap';
import { useSelection } from '../useSelection';
import { useStageHeight } from '../useStageHeight';
import { useTrips } from '../useTrips';
import { useUncovered } from '../useUncovered';
import styles from './maps.module.css';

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
  const phone = useMediaQuery(PHONE_QUERY);
  const { ref: stageRef, height: stageHeight } = useStageHeight(split ? 448 : 416);

  const [ready, setReady] = useState(false);
  const [note, setNote] = useState('');
  const own = useOwnMap(regions, { overpassUrl, regionUrl, offlineOnly, ready, onNote: setNote });
  const { builder, build, activeRegion } = own;
  const { params, setParams, view, list, setView } = useMapView();

  const [placeTarget, setPlaceTarget] = useState<PlaceTarget>(null);
  const [routeTarget, setRouteTarget] = useState<RouteTarget>(null);
  const [selected, setSelected] = useSelection(places);
  const [category, setCategory] = useState<PlaceCategory | 'all'>('all');
  const [sort, setSort] = useState<PlaceSort>('recent');
  const [sortOpen, setSortOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState(false);
  const finder = useMapSearch({
    initialQuery: params.get('q') ?? '',
    searchUrl,
    offlineOnly,
    builder,
    onNote: setNote,
    onReady: () => setReady(true),
  });
  const { query, setQuery, results, closeResults } = finder;
  const searchInput = useRef<HTMLInputElement>(null);
  const shownPlaces = useMemo(
    () => viewPlaces(places ?? [], { category, query, sort }),
    [places, category, query, sort],
  );
  const sheetUp = view !== 'map' || results;
  const { ref: sheetRef, cover: sheetHeight } = useCoverHeight(!split);
  // The card of the chosen place floats on the map above the sheet (K1b): the centring leaves it out as well.
  // On the phone the raised sheet is the list's turn: the card waits until the sheet goes down again.
  const cardShown = !!selected && (split || !sheetUp);
  const { ref: cardRef, cover: cardHeight } = useCoverHeight<HTMLElement>(cardShown);
  const sheetCover = split ? 0 : sheetHeight;
  const { camera, inset, fit, setFocus, moveMap, mapSize, setMapSize } = useCamera({
    places,
    sheetCover,
    cardCover: cardHeight,
  });
  const trips = useTrips({ routingUrl, transitUrl, setView, setSelected, setFocus });
  const { shown, trip } = trips;

  const extendable = (regions?.length ?? 0) > 0 && camera.zoom >= 11;
  const uncovered = useUncovered(camera, mapSize, own.regionsKey, extendable);
  const canExtend = extendable && uncovered > 0 && !build.active;
  const { ref: coversRef, boxes: coverBoxes } = useCovers(
    [
      ready,
      offlineOnly,
      split,
      sheetHeight,
      // The card comes with a choice and moves with the sheet and the stage: each moves what lies on the map.
      cardShown,
      cardHeight,
      mapSize.h,
      stageHeight,
      note,
      showProgress && !!activeRegion,
      canExtend,
    ].join(':'),
  );

  const { showMap, focusSearchRef, adding, setAdding } = useMapEntry({
    view,
    params,
    setParams,
    ready,
    setReady,
    searchInput,
  });

  const { pickPlace, pickPoint, show, showPlace, choose, locate, openCluster } = useMapPicks({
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
  });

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

  /** "Ort eintragen": places come from the map, so it gives the map the room with the search ready; the hit picked
   *  there opens the form right away (2 clicks + 2 × Enter instead of a third click on "Als Ort speichern"). */
  const addPlace = () => {
    focusSearchRef.current = true;
    setView('map');
    setAdding(true);
  };
  const addRoute = () => setRouteTarget({ draft: true });

  /** A calculated route or connections: the detail beside the list (P7); a place's card floats on the map. */
  const cards = (
    <>
      {shown ? <PlanCard shown={shown} onHide={() => trips.setShown(undefined)} /> : null}
      {trip ? (
        <TransitCard
          trip={trip}
          onPick={trips.pickConnection}
          onHide={() => trips.setTrip(undefined)}
        />
      ) : null}
    </>
  );

  const switchRow = (
    <SwitchRow
      list={list}
      onList={(next) => {
        setAdding(false);
        setView(next);
      }}
      canSort={(places?.length ?? 0) > 1}
      sort={sort}
      onSort={setSort}
      sortOpen={sortOpen}
      onSortOpen={setSortOpen}
      withPageMenu={phone}
      onAddPlace={addPlace}
      onAddRoute={addRoute}
    />
  );

  const listBody = (
    <>
      {results ? (
        <SearchResults
          searching={finder.searching}
          hits={finder.hits}
          ownHits={finder.ownHits}
          onClose={closeResults}
          onSearchOnline={() => void finder.searchOnline()}
          onChoose={choose}
        />
      ) : null}
      {list === 'places' ? (
        <PlacesList
          places={places}
          shownPlaces={shownPlaces}
          category={category}
          onCategory={setCategory}
          currentId={selected?.place?.id}
          onAdd={addPlace}
          onShow={showPlace}
          onEdit={setPlaceTarget}
        />
      ) : (
        <RoutesList
          routes={routes}
          measured={trips.measured}
          onAdd={addRoute}
          onEdit={setRouteTarget}
          onCalculate={(r) => void trips.calculate(r)}
          onConnections={(r) => void trips.findConnections(r)}
        />
      )}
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

  return (
    <>
      {places ? <MapsHead count={places.length} last={lastPlace(places)?.name} /> : null}
      <MapsPageHeader
        list={list}
        phone={phone}
        primary={!(selected && !selected.place)}
        onAddPlace={addPlace}
        onAddRoute={addRoute}
      />

      <div
        ref={stageRef}
        className={split ? styles.split : styles.stage}
        style={
          {
            ...(stageHeight ? { '--stage-h': `${stageHeight}px` } : {}),
            ...(split ? {} : { '--sheet-cover': `${sheetHeight}px` }),
            // The map's messages stand above the place card too (S7, K1b review).
            '--card-cover': `${cardHeight > 0 ? cardHeight + CARD_AIR : 0}px`,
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

        <div ref={coversRef} className={styles.mapArea}>
          {regions && prefs ? (
            <PlacesMap
              places={places}
              selected={selected}
              hasRegions={(regions?.length ?? 0) > 0}
              onPickPoint={pickPoint}
              onPickPlace={pickPlace}
              view={camera}
              onView={moveMap}
              template={tileUrl}
              resolve={own.resolve}
              resolveKey={`${own.sourceVersion}:${offlineOnly ? 'own' : 'all'}:${ready ? 'on' : 'local'}`}
              onSize={(w, h) => setMapSize((s) => (s.w === w && s.h === h ? s : { w, h }))}
              free={inset}
              line={trips.line}
              onCluster={openCluster}
              // Only the sheet spans the map's width; the card is one of the covers (S1, K1b review).
              inset={{ top: 0, bottom: sheetCover }}
              covers={coverBoxes}
              onLocate={locate}
            />
          ) : null}

          <MapOverlay
            inputRef={searchInput}
            query={query}
            onQuery={setQuery}
            onSubmit={(e) => void finder.search(e, camera)}
            onClearSearch={() => {
              setQuery('');
              closeResults();
              searchInput.current?.focus();
            }}
            busy={finder.searching === 'busy'}
            progress={
              showProgress && activeRegion
                ? { region: activeRegion, phase: build.phase }
                : undefined
            }
            note={note}
            onShowMap={!ready && !offlineOnly ? showMap : undefined}
            onExtend={canExtend ? () => void own.extendHere(camera, mapSize) : undefined}
          />

          {selected && cardShown ? (
            <PlaceCard
              selected={selected}
              cardRef={cardRef}
              sheetCover={sheetCover}
              menuOpen={cardMenu}
              onMenuOpen={setCardMenu}
              onClear={() => {
                // The map stays where it is: without the card the focus would centre anew.
                moveMap(camera);
                setSelected(undefined);
              }}
              onRoute={setRouteTarget}
              onPlace={setPlaceTarget}
              onBuild={() => void own.buildOwnMap(selected)}
            />
          ) : null}

          {!split ? (
            <MapSheet
              sheetRef={sheetRef}
              up={sheetUp}
              onRaise={() => setView(list)}
              onLower={() => {
                closeResults();
                setView('map');
              }}
              onToggle={() => {
                if (sheetUp) closeResults();
                setView(sheetUp ? 'map' : list);
              }}
              head={
                <>
                  {cards}
                  {switchRow}
                </>
              }
            >
              {listBody}
            </MapSheet>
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
