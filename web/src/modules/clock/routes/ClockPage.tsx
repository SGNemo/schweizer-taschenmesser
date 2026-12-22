import { useLiveQuery } from 'dexie-react-hooks';
import { Fragment, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useFormatLocale } from '@/core/i18n/format';
import { useSettings } from '@/core/settings/settings';
import { localZone } from '@/core/time/placeSearch';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { useTools } from '@/core/tools/state';
import { changeWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import {
  Button,
  EmptyState,
  Icon,
  PageAction,
  PageHeader,
  RowMenu,
  Tabs,
  useOpenParam,
  SectionTitle,
} from '@/ui';
import { SortableList } from '@/ui/SortableList';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { AddPlaceDialog } from '../components/AddPlaceDialog';
import { MeetingPlanner } from '../components/MeetingPlanner';
import { RemindDialog } from '../components/RemindDialog';
import { RenameDialog } from '../components/RenameDialog';
import { PlaceWeatherLine, usePlaceWeather, weatherAria } from '../components/PlaceWeather';
import { SkyPanel, useClockSkies, usePlaceScene } from '../components/PlaceSky';
import { MAX_PLACES, listPlaces, placeRepo, reorderPlaces, type StoredPlace } from '../repo';
import { ownWork, settings, type ClockPrefs } from '../settings';
import { formatZoneTime, placeLine } from '../view';
import styles from '../clock.module.css';

/**
 * The places with their time, big; the local time above as the reference. Sorting by drag (handle) or the ⋯ menu,
 * renaming and removing (with undo). The time changes once a minute, nothing moves in between.
 */
/**
 * A zone id ("America/New_York") with a soft break after each "/" and "_": a narrow place card wraps between the words
 * and not in the middle of one (QA 8 O20; the browser has no break opportunity inside the id by itself).
 */
function zoneWords(zone: string) {
  return (zone.match(/[^/_]*[/_]?/g) ?? [zone]).filter(Boolean).map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}

export default function ClockPage() {
  useFormatLocale();
  const at = useMinuteNow();
  const here = localZone();
  const places = useLiveQuery(listPlaces, []);
  const [prefs] = useSettings('module.clock', settings.schema, settings.defaults);
  const showZone = (prefs as ClockPrefs | undefined)?.showZone ?? true;
  const [params, setParams] = useSearchParams();
  // Two views (package 3): the places, and the meeting planner over them (`?view=plan`, kept in the URL).
  const view: 'places' | 'plan' = params.get('view') === 'plan' ? 'plan' : 'places';
  const setView = (next: 'places' | 'plan') => {
    const p = new URLSearchParams(params);
    if (next === 'plan') p.set('view', 'plan');
    else p.delete('view');
    setParams(p, { replace: true });
  };
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<StoredPlace | null>(null);
  const [reminding, setReminding] = useState<StoredPlace | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [headMenu, setHeadMenu] = useState(false);
  // The Timer stays a tool (decision 2026-11-15): the page only opens it, there is no second timer here.
  const timer = useTools()?.active.find((tool) => tool.id === 'timer');
  useOpenParam((id) => placeRepo.get(id), setRenaming);
  const skies = useClockSkies();
  const sceneOf = usePlaceScene();
  const weatherOf = usePlaceWeather(places, at);

  // `?new=1` (Quick-Add, widget, palette) opens the search; closing drops the parameter.
  const addOpen = adding || !!params.get('new');
  const closeAdd = () => {
    setAdding(false);
    if (params.get('new')) {
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  };

  const list = places ?? [];
  const full = list.length >= MAX_PLACES;
  const move = (index: number, by: -1 | 1) => {
    const ids = list.map((p) => p.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id!);
    void changeWithUndo(() => reorderPlaces(ids), t.clock.moved);
  };
  const remove = (p: StoredPlace) =>
    void undoableWithToast(p.label, t.clock.removed(p.label), () => placeRepo.remove(p.id));

  return (
    <>
      <PageHeader
        title={t.clock.title}
        views={
          <Tabs
            label={t.clock.views.label}
            value={view}
            options={[
              { value: 'places', label: t.clock.views.places },
              { value: 'plan', label: t.clock.views.plan },
            ]}
            onChange={setView}
          />
        }
        // Phone: the "⋯" (Timer) lies beside the view's short first row, not in a row of its own.
        besideContent={!!timer && list.length > 0}
      >
        <PageAction
          short={t.nav.plusThings.place}
          variant={places && list.length === 0 ? 'secondary' : 'primary'}
          onClick={() => setAdding(true)}
          disabled={full}
        >
          <Icon name="plus" size={18} />
          {t.clock.add}
        </PageAction>
        {timer ? (
          <RowMenu
            label={t.clock.more}
            open={headMenu}
            onOpenChange={setHeadMenu}
            items={[
              {
                id: 'timer',
                label: t.clock.timer,
                onSelect: () => useUiStore.getState().openTools(timer.id),
              },
            ]}
          />
        ) : null}
      </PageHeader>
      <HeroSlot area="figure">
        <HeroFigure
          label={t.clock.here}
          value={formatZoneTime(at, here)}
          detail={t.clock.hereLine(here)}
          testId="clock-here"
        />
      </HeroSlot>

      {places && list.length === 0 ? (
        <EmptyState
          title={t.clock.empty}
          testId="clock-empty"
          motif={<SignatureMark id="dial" size={64} />}
        >
          <Button variant="primary" onClick={() => setAdding(true)}>
            {t.clock.addFirst}
          </Button>
        </EmptyState>
      ) : null}

      {view === 'plan' && list.length > 0 ? (
        <MeetingPlanner
          places={list}
          here={here}
          ownWork={ownWork(prefs as ClockPrefs | undefined)}
        />
      ) : null}

      {view === 'places' && list.length > 0 ? (
        <section aria-labelledby="clock-list-head">
          <SectionTitle id="clock-list-head" className={styles.listHead}>
            {t.clock.list}
          </SectionTitle>
          {full ? <p className={styles.note}>{t.clock.full(MAX_PLACES)}</p> : null}
          {/* SortableList wraps each row in a div, so the list semantics are roles. */}
          <div className={styles.list} role="list" data-testid="clock-list">
            <SortableList
              items={list}
              getId={(p) => p.id}
              getLabel={(p) => p.label}
              onReorder={(ids) => void changeWithUndo(() => reorderPlaces(ids), t.clock.moved)}
              renderItem={(p, index, handle) => {
                const line = placeLine(at, p.zone, here);
                const weather = weatherOf?.(p);
                const weatherPart = weatherAria(weather);
                return (
                  <div
                    className={`${styles.row} ${skies ? styles.skyRow : ''}`}
                    role="listitem"
                    data-testid="clock-place"
                    data-band={line.band}
                  >
                    {handle}
                    <div
                      className={styles.body}
                      aria-label={t.clock.aria(
                        p.label,
                        line.shown,
                        `${line.dayPart}, ${line.context}${weatherPart ? `, ${weatherPart}` : ''}`,
                      )}
                      role="group"
                    >
                      <span className={styles.name}>{p.label}</span>
                      {showZone ? <span className={styles.zone}>{zoneWords(p.zone)}</span> : null}
                      <span className={styles.context}>
                        <Icon name={line.night ? 'moon' : 'sun'} size={16} />
                        {line.dayPart} · {line.context}
                      </span>
                      <PlaceWeatherLine weather={weather} />
                    </div>
                    <time className={styles.time} dateTime={`${line.date}T${line.time}`}>
                      {line.shown}
                    </time>
                    {/* before the menu: the phone's grid places the row's first and last child by name */}
                    {skies ? <SkyPanel sky={sceneOf(at, p.zone)} /> : null}
                    <RowMenu
                      label={t.clock.menu.label(p.label)}
                      open={menu === p.id}
                      onOpenChange={(o) => setMenu(o ? p.id : null)}
                      items={[
                        {
                          id: 'remind',
                          label: t.clock.menu.remind,
                          onSelect: () => setReminding(p),
                        },
                        {
                          id: 'rename',
                          label: t.clock.menu.rename,
                          onSelect: () => setRenaming(p),
                        },
                        ...(index > 0
                          ? [{ id: 'up', label: t.clock.menu.up, onSelect: () => move(index, -1) }]
                          : []),
                        ...(index < list.length - 1
                          ? [
                              {
                                id: 'down',
                                label: t.clock.menu.down,
                                onSelect: () => move(index, 1),
                              },
                            ]
                          : []),
                        {
                          id: 'remove',
                          label: t.clock.menu.remove,
                          danger: true,
                          onSelect: () => remove(p),
                        },
                      ]}
                    />
                  </div>
                );
              }}
            />
          </div>
        </section>
      ) : null}

      <AddPlaceDialog open={addOpen && !full} onClose={closeAdd} />
      <RemindDialog
        key={`remind-${reminding?.id ?? 'none'}`}
        place={reminding}
        hereZone={here}
        onClose={() => setReminding(null)}
      />
      <RenameDialog
        key={renaming?.id ?? 'none'}
        place={renaming}
        onClose={() => setRenaming(null)}
      />
    </>
  );
}
