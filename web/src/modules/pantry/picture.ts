import { useLiveQuery } from 'dexie-react-hooks';
import { shelfJars } from './logic';
import { itemRepo } from './repo';
import { tPantry } from '@/strings.pantry';

/** The vars of the sign "Vorräte" (`picture.vars`): jars per board; `undefined` while loading. */
export default function usePantrySign(): { sign: number[] } | undefined {
  const items = useLiveQuery(() => itemRepo.active().toArray(), []);
  if (!items) return undefined;
  return { sign: shelfJars(items, tPantry.places) };
}
