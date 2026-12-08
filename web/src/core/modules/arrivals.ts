import { useEffect, useMemo, useState } from 'react';
import { useModuleStates } from './activation';
import { availableManifests } from './available';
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
      } catch {
        // nothing logged: the source may be the exchange, whose names never reach diagnostics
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
    let alive = true;
    const offs: (() => void)[] = [];
    const wanted = new Set(ids.split(',').filter(Boolean));
    void (async () => {
      // `ids` already holds only switched-on modules that offer arrivals
      const sources = await collectArrivals(availableManifests().filter((m) => wanted.has(m.id)));
      if (!alive) return;
      const current = new Map<string, ArrivalGroup>();
      const asked = new Map<string, number>();
      const publish = () => {
        if (alive) setGroups({ ids, list: sources.flatMap((s) => current.get(s.moduleId) ?? []) });
      };
      const read = async (s: { moduleId: string; source: ArrivalsSource }) => {
        // reads can overlap: only the newest one asked may publish, so an older snapshot never wins over a newer one
        const turn = (asked.get(s.moduleId) ?? 0) + 1;
        asked.set(s.moduleId, turn);
        let items: Arrival[] | null;
        try {
          items = (await s.source.list()).slice().sort((a, b) => b.at - a.at);
        } catch {
          // nothing logged: the source may be the exchange, whose names never reach diagnostics
          items = null;
        }
        if (asked.get(s.moduleId) !== turn) return;
        if (items) current.set(s.moduleId, { moduleId: s.moduleId, items, source: s.source });
        else current.delete(s.moduleId);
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
  }, [ids]);

  if (states === undefined) return undefined;
  // a stale answer for another set of modules is not shown
  return groups && groups.ids === ids ? groups.list : ids === '' ? [] : undefined;
}
