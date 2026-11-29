import { useLiveQuery } from 'dexie-react-hooks';
import { t } from '@/strings';
import { shelfJars } from './logic';
import { itemRepo } from './repo';

/** The vars of the sign "Vorräte" (`picture.vars`): jars per board; `undefined` while loading. */
export default function usePantrySign(): { sign: number[] } | undefined {
  const items = useLiveQuery(() => itemRepo.active().toArray(), []);
  if (!items) return undefined;
  return { sign: shelfJars(items, t.pantry.places) };
}
