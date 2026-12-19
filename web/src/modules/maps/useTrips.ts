import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { requireNotice } from '@/core/legal/notices';
import type { Trip } from './components/TransitCard';
import { MapsError } from './geocode';
import type { Focus, Measured, PageView, Selection, Shown } from './pageShared';
import { fetchPlan, isDrivingMode } from './routing';
import type { Route } from './schema';
import { connectionPath, fetchConnections } from './transit';

/** A route's line (driving, cycling, walking) or its connections (transit): asked for on click only. */
export function useTrips({
  routingUrl,
  transitUrl,
  setView,
  setSelected,
  setFocus,
}: {
  routingUrl: string;
  transitUrl: string;
  setView: (next: PageView) => void;
  setSelected: (s: Selection | undefined) => void;
  setFocus: (f: Focus | undefined) => void;
}) {
  const [shown, setShown] = useState<Shown>();
  const [trip, setTrip] = useState<Trip>();
  // What a calculation found per route (this visit only): its row shows those figures instead of the rough ones.
  // Keyed by the route's id and `updatedAt`: an edited route shows its rough figures again (S2, K1b review).
  const [measured, setMeasured] = useState<Measured>({});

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

  const line =
    shown?.plan?.line ?? (trip?.options ? connectionPath(trip.options[trip.index]!) : undefined);
  return {
    shown,
    setShown,
    trip,
    setTrip,
    measured,
    calculate,
    findConnections,
    pickConnection,
    line,
  };
}
