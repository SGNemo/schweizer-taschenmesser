/**
 * While the module is on it takes the built-in browser's hand-over (`downloads.addRequested`, L1 „Eingang“): the
 * user clicked „Herunterladen“ in the browser's offer bar, so the plain `http(s)` address loads into the folder
 * chosen here (or the system's Downloads folder). The shell checks the folder (`allowed`) and the scheme again,
 * marks the file as from the internet (Windows) and never opens it.
 *
 * Switching the module off stops the torrent engine, so its peer listener, DHT and trackers end with the module
 * (security review 2026-11, DL2). The torrents stay in the list, paused.
 */
import { bus } from '@/core/events';
import { getPlatform } from '@/core/platform';
import { getSettings } from '@/core/settings/settings';
import { readDevicePrefs } from './devicePrefs';
import { markNew } from './lib/arrivals';
import { settings, type DownloadsPrefs } from './settings';

/** Only a plain web address is taken; anything else (magnet, file, data, script) is refused here already. */
export function isHandOverUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '';
  } catch {
    return false;
  }
}

export async function addFromBrowser(url: string): Promise<'started' | 'failed'> {
  const platform = getPlatform().downloads;
  if (!platform.supported || !isHandOverUrl(url)) return 'failed';
  try {
    // The page sets the speed limit while it is open; a hand-over may come while it never was (council L1).
    const { limitKb } = (await getSettings(
      'module.downloads',
      settings.schema,
      settings.defaults,
    )) as DownloadsPrefs;
    await platform.setLimit(Math.round(limitKb * 1024));
    const dir = readDevicePrefs().folder || (await platform.defaultDir());
    markNew((await platform.add(url, dir)).id);
    return 'started';
  } catch {
    return 'failed';
  }
}

export default function startDownloadsServices(): () => void {
  const off = bus.on('downloads.addRequested', ({ url, reply }) => addFromBrowser(url).then(reply));
  return () => {
    off();
    const torrent = getPlatform().torrent;
    if (torrent.supported) void torrent.stop().catch(() => undefined);
  };
}
