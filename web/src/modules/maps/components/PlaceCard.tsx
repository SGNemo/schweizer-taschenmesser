import type { CSSProperties, Ref } from 'react';
import { t } from '@/strings';
import { tMaps } from '@/strings.maps';
import { Icon, IconButton, RowMenu, type RowMenuItem } from '@/ui';
import { CATEGORY_ICON, categoryHue } from '../icons';
import { placeLink, roundCoord } from '../logic';
import {
  CARD_AIR,
  apps,
  asEnd,
  isAndroid,
  openUrl,
  shortLabel,
  type Selection,
} from '../pageShared';
import styles from '../routes/maps.module.css';
import type { PlaceTarget } from './PlaceEditor';
import type { RouteTarget } from './RouteEditor';

/**
 * The card of the chosen point on the map (K1b): its plate, name and one fact line, then three actions as icons with
 * a word – Route, Karten-App, Bearbeiten (or "Speichern" for a point that is no place yet) – and the rarer ones in
 * "⋯". It floats above the phone's sheet (on the desktop at the map's lower left); no pin is drawn under it.
 */
export function PlaceCard({
  selected,
  cardRef,
  sheetCover,
  menuOpen,
  onMenuOpen,
  onClear,
  onRoute,
  onPlace,
  onBuild,
}: {
  selected: Selection;
  cardRef: Ref<HTMLElement>;
  sheetCover: number;
  menuOpen: boolean;
  onMenuOpen: (open: boolean) => void;
  onClear: () => void;
  onRoute: (target: RouteTarget) => void;
  onPlace: (target: PlaceTarget) => void;
  onBuild: () => void;
}) {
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
      onSelect: () => onRoute({ draft: true, from: asEnd(selected) }),
    },
    ...apps().map((a) => ({
      id: `open-${a}`,
      group: tMaps.map.openIn,
      label: tMaps.apps[a],
      onSelect: () => openUrl(placeLink(a, here)),
    })),
    ...(selected.bbox && !place
      ? [{ id: 'build', label: tMaps.own.build, onSelect: onBuild }]
      : []),
  ];
  return (
    <section
      ref={cardRef}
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
          style={place ? ({ '--cat': categoryHue(place.category) } as CSSProperties) : undefined}
        >
          <Icon name={place ? CATEGORY_ICON[place.category] : 'mapPin'} size={20} />
        </span>
        <div className={styles.placeText}>
          <p className={styles.cardTitle}>{title}</p>
          {fact && fact !== title ? <p className={styles.fact}>{fact}</p> : null}
        </div>
        <IconButton label={tMaps.map.clear} onClick={onClear}>
          <Icon name="close" size={18} />
        </IconButton>
      </div>
      <div className={styles.cardActions}>
        <button
          type="button"
          className={styles.cardAction}
          aria-label={tMaps.map.routeTo}
          onClick={() => onRoute({ draft: true, to: asEnd(selected) })}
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
          <button type="button" className={styles.cardAction} onClick={() => onPlace(place)}>
            <Icon name="edit" size={20} />
            <span>{t.actions.edit}</span>
          </button>
        ) : (
          <button
            type="button"
            className={`${styles.cardAction} ${styles.cardPrimary}`}
            aria-label={tMaps.map.saveHere}
            onClick={() =>
              onPlace({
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
        <RowMenu label={tMaps.card.more} open={menuOpen} onOpenChange={onMenuOpen} items={more} />
      </div>
    </section>
  );
}
