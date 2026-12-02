import { getLocal, setLocal } from '@/core/connectors/state';
import { getSettings } from '@/core/settings/settings';
import { settings, type ExchangeSettings } from './settings';

/**
 * The PC's notification (package 4): what came from the phone in one burst – counts only, never a text, a link, a
 * file name or a size. Kept device-local (`_meta`, never synced, never in a backup) for the notification source
 * (`notifications.ts`), which turns each burst into one `soft` notification after its window closed.
 */
export interface Burst {
  /** When the burst's window closes: the notification is due then (it carries everything of the window). */
  at: number;
  items: number;
  files: number;
  /** Files of the burst that wait for _Annehmen_. */
  asking: number;
}

/** Arrivals within this time of the first are one burst: one notification. */
export const BURST_MS = 30_000;
/** Bursts older than this are dropped (the scheduler replays at most a day). */
const KEEP_MS = 48 * 60 * 60 * 1000;
const MAX_BURSTS = 50;
const KEY = 'exchange.notice';

export async function loadBursts(): Promise<Burst[]> {
  return (await getLocal<Burst[]>(KEY)) ?? [];
}

/**
 * Adds arrivals to the open burst (its window has not closed) or opens a new one. Pure: the caller stores the list.
 */
export function addArrival(
  bursts: readonly Burst[],
  got: { items: number; files: number; asking: number },
  at: number,
): Burst[] {
  if (got.items + got.files <= 0) return [...bursts];
  const kept = bursts.filter((b) => at - b.at < KEEP_MS).slice(-MAX_BURSTS + 1);
  const open = kept[kept.length - 1];
  if (open && at < open.at) {
    return [
      ...kept.slice(0, -1),
      {
        ...open,
        items: open.items + got.items,
        files: open.files + got.files,
        asking: open.asking + got.asking,
      },
    ];
  }
  return [...kept, { at: at + BURST_MS, ...got }];
}

/** One step at a time: two arrivals at once never lose each other. */
let queue: Promise<void> = Promise.resolve();

/** Notes arrivals for the notification – only while the switch is on (off by default). */
export function noteArrival(
  got: { items: number; files: number; asking: number },
  at: number,
): Promise<void> {
  const run = queue.then(async () => {
    const prefs = (await getSettings(
      'module.exchange',
      settings.schema,
      settings.defaults,
    )) as ExchangeSettings;
    // switched off: what was noted goes too
    if (!prefs.notify) return setLocal(KEY, undefined);
    await setLocal(KEY, addArrival(await loadBursts(), got, at));
  });
  queue = run.catch(() => undefined);
  return run;
}
