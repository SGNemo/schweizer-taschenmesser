import { tMaps } from '@/strings.maps';
import { Button, Icon, IconButton } from '@/ui';
import type { Hit } from '../geocode';
import styles from '../routes/maps.module.css';

function HitList({
  items,
  testId,
  onChoose,
}: {
  items: Hit[];
  testId: string;
  onChoose: (h: Hit) => void;
}) {
  return (
    <ul className={styles.hits} data-testid={testId}>
      {items.map((h) => (
        <li key={`${h.lat},${h.lon},${h.label}`}>
          <button type="button" className={styles.hit} onClick={() => onChoose(h)}>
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
}

/** The answers of the search: they fill the list until one is picked or they are closed. */
export function SearchResults({
  searching,
  hits,
  ownHits,
  onClose,
  onSearchOnline,
  onChoose,
}: {
  searching: 'idle' | 'busy' | 'error';
  hits: Hit[] | undefined;
  ownHits: Hit[] | undefined;
  onClose: () => void;
  onSearchOnline: () => void;
  onChoose: (h: Hit) => void;
}) {
  return (
    <section className={styles.results} aria-label={tMaps.map.results} data-testid="map-results">
      <div className={styles.resultsHead}>
        <h2 className={styles.resultsTitle}>{tMaps.map.results}</h2>
        <IconButton label={tMaps.map.closeResults} onClick={onClose}>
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
          <HitList items={ownHits} testId="map-own-hits" onChoose={onChoose} />
        </>
      ) : null}
      {ownHits && ownHits.length === 0 && !hits && searching === 'idle' ? (
        <p className={styles.note}>{tMaps.map.noneOwn}</p>
      ) : null}
      {ownHits && !hits && searching === 'idle' ? (
        <div>
          <Button variant="secondary" onClick={onSearchOnline} data-testid="map-search-online">
            {tMaps.map.searchOnline}
          </Button>
        </div>
      ) : null}
      {hits && ownHits && ownHits.length > 0 ? (
        <p className={styles.groupLabel}>{tMaps.map.onlineHits}</p>
      ) : null}
      {hits && hits.length === 0 ? <p className={styles.note}>{tMaps.map.noResults}</p> : null}
      {hits && hits.length > 0 ? (
        <HitList items={hits} testId="map-hits" onChoose={onChoose} />
      ) : null}
    </section>
  );
}
