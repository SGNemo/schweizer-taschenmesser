import { dateTimeFormat, formatNumber } from '@/core/i18n/format';
import { Button, Icon } from '@/ui';
import { MODE_ICON } from '../icons';
import { formatDistance } from '../logic';
import { splitDuration } from '../routing';
import type { Route } from '../schema';
import type { Connection, Leg } from '../transit';
import styles from '../routes/maps.module.css';
import { tMaps } from '@/strings.maps';

export interface Trip {
  /** The route the connections are for: its card head names it with its ends (K1b). */
  route?: Pick<Route, 'name' | 'mode' | 'from' | 'to'>;
  name: string;
  status: 'busy' | 'ok' | 'none' | 'blocked' | 'error';
  options?: Connection[];
  index: number;
}

const clock = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : dateTimeFormat({ hour: '2-digit', minute: '2-digit' }).format(d);
};
const minutes = (seconds: number): string =>
  `${formatNumber(Math.max(1, Math.round(seconds / 60)))} ${tMaps.plan.minutes}`;

function legText(l: Leg): string {
  const k = tMaps.transit.kinds[l.kind];
  const label = l.kind === 'walk' ? k : [k, l.line].filter(Boolean).join(' ');
  return l.kind === 'walk' || !l.headsign ? label : `${label} → ${l.headsign}`;
}

/** "2,3 km" in the language's decimal mark. */
export const distanceText = (meters: number): { value: string; unit: string } =>
  formatDistance(meters, (n) => formatNumber(n, { maximumFractionDigits: 1 }));

/**
 * The head of a route card (K1b): the mode's icon, the route's name, one line "from → to", then the figures large –
 * distance and time – each with its unit; `rough` marks figures estimated on the device ("ca.").
 */
export function RouteHead({
  route,
  distance,
  seconds,
  rough = false,
}: {
  route: Pick<Route, 'name' | 'mode' | 'from' | 'to'>;
  distance?: number;
  seconds?: number;
  rough?: boolean;
}) {
  const time = seconds === undefined ? undefined : splitDuration(seconds);
  const d = distance === undefined ? undefined : distanceText(distance);
  return (
    <div className={styles.routeHead}>
      <span className={styles.plate} aria-hidden="true">
        <Icon name={MODE_ICON[route.mode]} size={20} />
      </span>
      <div className={styles.routeText}>
        <p className={styles.cardTitle}>{route.name}</p>
        <p className={styles.fromTo}>
          {route.from.label} → {route.to.label}
        </p>
      </div>
      {d || time ? (
        <p className={styles.figures} data-testid="route-figures">
          {d ? (
            <span className={styles.figure}>
              {rough ? <span className={styles.figureUnit}>{tMaps.route.about} </span> : null}
              {d.value}
              <span className={styles.figureUnit}> {d.unit}</span>
            </span>
          ) : null}
          {time ? (
            <span className={styles.figure}>
              {time.h > 0 ? (
                <>
                  {formatNumber(time.h)}
                  <span className={styles.figureUnit}> {tMaps.plan.hours} </span>
                </>
              ) : null}
              {formatNumber(time.m)}
              <span className={styles.figureUnit}> {tMaps.plan.minutes}</span>
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** The connections found for a public transport route: a short list to choose from, the steps of the chosen one. */
export function TransitCard({
  trip,
  onPick,
  onHide,
}: {
  trip: Trip;
  onPick: (index: number) => void;
  onHide: () => void;
}) {
  const p = tMaps.transit;
  const message =
    trip.status === 'busy'
      ? p.busy
      : trip.status === 'none'
        ? p.none
        : trip.status === 'blocked'
          ? p.blocked
          : trip.status === 'error'
            ? p.unreachable
            : undefined;
  const chosen = trip.options?.[trip.index];
  return (
    <section
      className={styles.card}
      data-testid="map-transit"
      aria-label={trip.name}
      aria-live="polite"
    >
      {trip.route ? (
        <RouteHead route={trip.route} seconds={chosen?.duration} />
      ) : (
        <p className={styles.cardTitle}>{trip.name}</p>
      )}
      {chosen ? (
        <p className={styles.note}>
          {clock(chosen.start)} → {clock(chosen.end)} · {p.changes(chosen.transfers)}
        </p>
      ) : (
        <p className={styles.note}>{p.title}</p>
      )}
      {message ? <p className={styles.note}>{message}</p> : null}
      {trip.status === 'none' || trip.status === 'error' ? (
        <p className={styles.note}>{p.fallback}</p>
      ) : null}
      {trip.options ? (
        <ul className={styles.hits} aria-label={p.pick} data-testid="map-transit-options">
          {trip.options.map((c, i) => (
            <li key={`${c.start}-${i}`}>
              <button
                type="button"
                className={styles.hit}
                aria-pressed={i === trip.index}
                onClick={() => onPick(i)}
              >
                <Icon name="train" size={18} />
                <span>
                  {clock(c.start)} → {clock(c.end)} · {minutes(c.duration)} ·{' '}
                  {p.changes(c.transfers)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {chosen ? (
        <ol className={styles.steps} data-testid="map-transit-steps">
          {chosen.legs.map((l, i) => (
            <li key={i}>
              {l.kind === 'walk'
                ? `${legText(l)} · ${minutes((Date.parse(l.end) - Date.parse(l.start)) / 1000)}`
                : `${clock(l.start)} ${l.from.name} · ${legText(l)} · ${clock(l.end)} ${l.to.name}`}
            </li>
          ))}
        </ol>
      ) : null}
      {trip.options ? <p className={styles.note}>{p.attribution}</p> : null}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onHide}>
          {p.hide}
        </Button>
      </div>
    </section>
  );
}
