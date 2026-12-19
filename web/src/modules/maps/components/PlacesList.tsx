import type { CSSProperties } from 'react';
import type { Stored } from '@/core/db/types';
import { deleteWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import { tMaps } from '@/strings.maps';
import { Button, EmptyState, Icon, ItemList, ItemRow, type RowMenuItem } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { CATEGORY_ICON, categoryHue } from '../icons';
import { placeLink } from '../logic';
import { apps, isAndroid, openUrl } from '../pageShared';
import { placeRepo } from '../repo';
import { PLACE_CATEGORIES, type Place, type PlaceCategory } from '../schema';
import styles from '../routes/maps.module.css';

/** Opens the place in the device's map app (geo: on Android, OpenStreetMap elsewhere). */
const navigateTo = (p: Stored<Place>) =>
  openUrl(placeLink(isAndroid() ? 'geo' : 'osm', { lat: p.lat, lon: p.lon, label: p.name }));
const removePlace = (p: Stored<Place>) => void deleteWithUndo(() => placeRepo.remove(p.id));

/** The saved places: the category chips, then one row per place (filtered and sorted by the page). */
export function PlacesList({
  places,
  shownPlaces,
  category,
  onCategory,
  currentId,
  onAdd,
  onShow,
  onEdit,
}: {
  places: Stored<Place>[] | undefined;
  shownPlaces: Stored<Place>[];
  category: PlaceCategory | 'all';
  onCategory: (c: PlaceCategory | 'all') => void;
  /** The place whose card is open on the map. */
  currentId: string | undefined;
  onAdd: () => void;
  onShow: (p: Stored<Place>) => void;
  onEdit: (p: Stored<Place>) => void;
}) {
  const usedCategories = PLACE_CATEGORIES.filter((c) =>
    (places ?? []).some((p) => p.category === c),
  );
  const placeMenu = (p: Stored<Place>): RowMenuItem[] => [
    // "Navigieren" moved from every row into the menu (U14); a swipe to the right keeps it one gesture.
    { id: 'navigate', label: tMaps.placesBar.navigate, onSelect: () => navigateTo(p) },
    {
      id: 'show',
      label: tMaps.map.showOnMap,
      onSelect: () => onShow(p),
    },
    ...apps().map((a) => ({
      id: `open-${a}`,
      group: tMaps.map.openIn,
      label: tMaps.apps[a],
      onSelect: () => openUrl(placeLink(a, { lat: p.lat, lon: p.lon, label: p.name })),
    })),
    { id: 'edit', label: t.actions.edit, onSelect: () => onEdit(p) },
    {
      id: 'delete',
      label: t.actions.delete,
      danger: true,
      onSelect: () => removePlace(p),
    },
  ];

  if (places && places.length === 0)
    return (
      <EmptyState
        title={tMaps.empty.places}
        testId="maps-empty"
        motif={<SignatureMark id="pin" size={64} />}
      >
        <Button onClick={onAdd}>{tMaps.add.place}</Button>
      </EmptyState>
    );
  return (
    <>
      {usedCategories.length > 1 ? (
        <div className={styles.chipRow} role="group" aria-label={tMaps.place.category}>
          {(['all', ...usedCategories] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={styles.catChip}
              aria-pressed={category === c}
              onClick={() => onCategory(c)}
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
            current={currentId === p.id}
            onOpen={() => onShow(p)}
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
}
