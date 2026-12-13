import { createContext } from '@/core/connectors/context';
import { connectors } from '@/core/connectors/registry';
import { loadStatus } from '@/core/connectors/state';
import { startSleepService } from './sleepTimer';

/**
 * At the sleep timer's end with no player on screen: reads what plays and pauses it, only while the connection
 * allows control and the music plays. Nothing else is asked (no polling here).
 */
export async function pauseIfPlaying(): Promise<void> {
  const def = connectors.find((c) => c.nowPlaying);
  const source = def?.nowPlaying;
  if (!def || !source) return;
  const status = await loadStatus(def.id);
  if (status.state === 'disconnected' || status.state === 'expired') return;
  if (!status.features.includes('control')) return;
  const ctx = createContext(def);
  const playing = await source.read(ctx);
  if (playing?.playing) await source.control(ctx, 'pause');
}

/** Module service: the sleep timer works without the music page or widget being open. */
export default function start(): () => void {
  return startSleepService(pauseIfPlaying);
}
