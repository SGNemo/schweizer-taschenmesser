import { useEffect, useMemo, useState } from 'react';
import { useModuleStates } from './activation';
import { activeManifests } from './contributions';
import type { Arrival, ArrivalsSource, ModuleManifest } from './types';

/** One module's arrivals with the source that acts on them. */
export interface ArrivalGroup {
  moduleId: string;
  items: Arrival[];
  source: ArrivalsSource;
}

/**
 * The arrivals of the given (active) modules; a failing source never breaks the others. Asked only by Downloads'
 * „Eingang“. `accounts` never contributes (`modules/accounts/__tests__/exclusion.test.ts`).
 */
export async function collectArrivals(
  manifests: readonly ModuleManifest[],
): Promise<{ moduleId: string; source: ArrivalsSource }[]> {
  const loaded = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.arrivals;
      if (!load || m.id === 'accounts') return null;
      try {
        return { moduleId: m.id, source: (await load()).default };
      } catch (e) {
        console.error(`[arrivals] source "${m.id}" failed`, e);
        return null;
      }
    }),
  );
  return loaded.filter((x): x is { moduleId: string; source: ArrivalsSource } => x !== null);
}

/**
 * Live arrivals of every switched-on module that offers them, newest first within a source. `undefined` while the
 * module states load. Follows each source's own change signal; a module switched off drops out with its items.
 */
export function useArrivals(): ArrivalGroup[] | undefined {
  const states = useModuleStates();
  const ids = useMemo(
    () =>
      activeManifests(states)
        .filter((m) => m.contributions?.arrivals)
        .map((m) => m.id)
        .join(','),
    [states],
  );
  const [groups, setGroups] = useState<{ ids: string; list: ArrivalGroup[] } | null>(null);

  useEffect(() => {
    if (states === undefined) return;
    let alive = true;
    const offs: (() => void)[] = [];
    const wanted = new Set(ids.split(',').filter(Boolean));
    void (async () => {
      const sources = await collectArrivals(
        activeManifests(states).filter((m) => wanted.has(m.id)),
      );
      if (!alive) return;
      const current = new Map<string, ArrivalGroup>();
      const publish = () => {
        if (alive) setGroups({ ids, list: sources.flatMap((s) => current.get(s.moduleId) ?? []) });
      };
      const read = async (s: { moduleId: string; source: ArrivalsSource }) => {
        try {
          const items = (await s.source.list()).slice().sort((a, b) => b.at - a.at);
          current.set(s.moduleId, { moduleId: s.moduleId, items, source: s.source });
        } catch (e) {
          console.error(`[arrivals] source "${s.moduleId}" failed`, e);
          current.delete(s.moduleId);
        }
        publish();
      };
      for (const s of sources) {
        offs.push(s.source.subscribe(() => void read(s)));
        void read(s);
      }
      if (sources.length === 0) publish();
    })();
    return () => {
      alive = false;
      for (const off of offs) off();
    };
    // `states` only matters through `ids` (which modules offer arrivals and are on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, states === undefined]);

  if (states === undefined) return undefined;
  // a stale answer for another set of modules is not shown
  return groups && groups.ids === ids ? groups.list : ids === '' ? [] : undefined;
}
