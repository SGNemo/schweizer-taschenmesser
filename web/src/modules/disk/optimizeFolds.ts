import { useCallback, useEffect, useRef, useState } from 'react';
import { getMeta, setMeta } from '@/core/db/metaKv';

/**
 * Fold states of the tab "Optimieren" (FOCUS item 1–2): one boolean per section or group in the
 * device-local `_meta` table – never synced, never in a backup, and never a PC value, a read or a
 * count. `true` = open.
 */
export const FOLD_KEYS = {
  befund: 'disk.optimizeOpen.befund',
  since: 'disk.optimizeOpen.since',
  start: 'disk.optimizeOpen.start',
  spielen: 'disk.optimizeOpen.spielen',
  energie: 'disk.optimizeOpen.energie',
  ruhiger: 'disk.optimizeOpen.ruhiger',
  windows: 'disk.optimizeOpen.windows',
  ansehen: 'disk.optimizeOpen.ansehen',
} as const;
export type FoldId = keyof typeof FOLD_KEYS;

/** Writes one fold state; only a boolean ever goes in. */
export function saveFold(id: FoldId, open: boolean): Promise<void> {
  return setMeta(FOLD_KEYS[id], open === true);
}

/** Reads one fold state; anything that is not a boolean counts as never set. */
export async function loadFold(id: FoldId): Promise<boolean | undefined> {
  const v = await getMeta<unknown>(FOLD_KEYS[id]);
  return typeof v === 'boolean' ? v : undefined;
}

/**
 * A remembered fold: open while nothing is stored (`closed`: closed while nothing is stored, as
 * "Nur zum Ansehen"). `thenClosed` stores "closed" right away, so the section starts folded from
 * the next visit on (the comparison, CONCEPT §2.3) while it is open this time.
 */
export function useFold(
  id: FoldId,
  { thenClosed = false, closed = false }: { thenClosed?: boolean; closed?: boolean } = {},
): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(!closed);
  // A click before the stored state arrives wins over it.
  const touched = useRef(false);
  useEffect(() => {
    let alive = true;
    loadFold(id)
      .then((v) => {
        if (!alive || touched.current) return;
        if (v === undefined) {
          if (thenClosed) void saveFold(id, false).catch(() => undefined);
          return;
        }
        setOpen(v);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id, thenClosed]);
  const set = useCallback(
    (next: boolean) => {
      touched.current = true;
      setOpen(next);
      void saveFold(id, next).catch(() => undefined);
    },
    [id],
  );
  return [open, set];
}
