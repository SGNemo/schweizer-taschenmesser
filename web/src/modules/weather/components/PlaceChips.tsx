import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PlaceSearch } from '@/core/weather/PlaceSearch';
import {
  addExtraPlace,
  MAX_EXTRA_PLACES,
  removeExtraPlace,
  useWeatherSettings,
} from '@/core/weather/settings';
import { tWeatherPage } from '@/strings.weatherPage';
import { Button, Dialog, Icon, IconButton } from '@/ui';
import { PlacesDialog } from './PlacesDialog';
import styles from '../routes/weather.module.css';

/**
 * The places of the page as chips (the first is the main place from the settings): a tap shows that place, "+ Ort" opens a short
 * search dialog (a short task, so a dialog is right), a small × takes an extra place away again. Three places at most.
 */
/** The address of a place chip: the shown day and hour stay (CONCEPT-DAYS §3: kept if that place has the day). */
function placeHref(i: number, params: URLSearchParams): string {
  const next = new URLSearchParams();
  if (i > 0) next.set('place', String(i));
  for (const k of ['day', 'hour']) {
    const v = params.get(k);
    if (v != null) next.set(k, v);
  }
  return `?${next.toString()}`;
}

export function PlaceChips({ index, places }: { index: number; places: string[] }) {
  const [params] = useSearchParams();
  const tp = tWeatherPage.use();
  const [settings] = useWeatherSettings();
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const full = (settings?.extra.length ?? 0) >= MAX_EXTRA_PLACES;

  return (
    <>
      <nav className={styles.places} aria-label={tp.placesLabel}>
        {places.map((name, i) => (
          <span
            key={`${name}-${i}`}
            className={styles.placeChip}
            data-on={i === index ? 'true' : undefined}
          >
            <Link
              to={placeHref(i, params)}
              // No history state: "Heute" after a change of place replaces instead of going back to the old place.
              replace
              aria-current={i === index ? 'true' : undefined}
            >
              {name.split(',')[0]}
            </Link>
            {i > 0 ? (
              <IconButton
                label={tp.removePlace(name.split(',')[0]!)}
                onClick={() => void removeExtraPlace(i - 1)}
              >
                <Icon name="close" size={14} />
              </IconButton>
            ) : null}
          </span>
        ))}
        <Button
          variant="ghost"
          onClick={() => setOpen(true)}
          disabled={full}
          title={full ? tp.addPlaceFull : undefined}
          data-testid="weather-add-place"
        >
          <Icon name="plus" size={16} />
          {tp.addPlace}
        </Button>
        {places.length > 1 ? (
          <Button variant="ghost" onClick={() => setManaging(true)} data-testid="weather-manage">
            {tp.managePlaces}
          </Button>
        ) : null}
      </nav>
      <PlacesDialog open={managing} onClose={() => setManaging(false)} />
      <Dialog open={open} onClose={() => setOpen(false)} title={tp.addPlace} size="default">
        <PlaceSearch
          testId="weather-extra-results"
          inDialog
          onPick={async (p) => {
            if (!(await addExtraPlace(p.label, p.lat, p.lon))) return tp.placeNotAdded;
            setOpen(false);
          }}
        />
      </Dialog>
    </>
  );
}
