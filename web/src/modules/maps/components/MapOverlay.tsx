import type { FormEvent, Ref } from 'react';
import type { Stored } from '@/core/db/types';
import { tMaps } from '@/strings.maps';
import { Button, Icon, IconButton, TextField } from '@/ui';
import type { Region } from '../schema';
import styles from '../routes/maps.module.css';

/** Floating on the map: the search, then what the map says (build progress, a note, "Hier erweitern"). */
export function MapOverlay({
  inputRef,
  query,
  onQuery,
  onSubmit,
  onClearSearch,
  busy,
  progress,
  note,
  onShowMap,
  onExtend,
}: {
  inputRef: Ref<HTMLInputElement>;
  query: string;
  onQuery: (q: string) => void;
  onSubmit: (e: FormEvent) => void;
  onClearSearch: () => void;
  busy: boolean;
  /** The region being built, when its progress shows. */
  progress: { region: Stored<Region>; phase: string | undefined } | undefined;
  note: string;
  /** Set while "Karte zeigen" is offered. */
  onShowMap: (() => void) | undefined;
  /** Set while "Hier erweitern" is offered. */
  onExtend: (() => void) | undefined;
}) {
  return (
    <div className={styles.overlayTop}>
      <form className={styles.search} role="search" onSubmit={onSubmit} data-map-cover>
        <span className={styles.searchIcon} aria-hidden="true">
          <Icon name="search" size={18} />
        </span>
        <TextField
          ref={inputRef}
          className={styles.searchInput}
          label={tMaps.map.search}
          labelHidden
          placeholder={tMaps.map.search}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
        <span className={styles.searchButtons}>
          {query ? (
            <IconButton label={tMaps.map.clearSearch} onClick={onClearSearch}>
              <Icon name="close" size={18} />
            </IconButton>
          ) : null}
          <IconButton
            type="submit"
            label={tMaps.map.searchButton}
            disabled={query.trim().length < 2 || busy}
            aria-busy={busy}
          >
            <Icon name="arrowRight" size={18} />
          </IconButton>
        </span>
      </form>
      {progress ? (
        <p
          className={styles.floatNote}
          role="status"
          data-testid="map-build-progress"
          data-map-cover
        >
          {progress.phase === 'overview'
            ? tMaps.own.overview
            : tMaps.own.building(progress.region.cells.done, progress.region.cells.total)}{' '}
          · {progress.region.name}
        </p>
      ) : null}
      {note ? (
        <p className={styles.floatNote} role="status" data-map-cover>
          {note}
        </p>
      ) : null}
      {/* "Nur eigene Karte": nothing goes online, so there is nothing to show more. */}
      {onShowMap ? (
        <div>
          <Button variant="secondary" onClick={onShowMap} data-testid="map-show" data-map-cover>
            <Icon name="map" size={18} />
            {tMaps.map.show}
          </Button>
        </div>
      ) : null}
      {onExtend ? (
        <div data-map-cover>
          <Button variant="secondary" onClick={onExtend} data-testid="map-extend">
            <Icon name="plus" size={18} />
            {tMaps.own.extend}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
