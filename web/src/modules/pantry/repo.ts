import { createRepo } from '@/core/db/repo';
import { tableName } from '@/core/db/schema';
import { itemSchema } from './schema';

export const itemRepo = createRepo(tableName('pantry', 'item'), itemSchema);

export const MAX_COUNT = 9999;

/**
 * Changes a stock count by `delta` (kept within 0…9999) as one read-modify-write inside the write
 * transaction: quick taps on − / + each count, none starts from a stale value on screen.
 */
export async function changeCount(
  id: string,
  delta: number,
): Promise<{ before: number; after: number }> {
  let before = 0;
  const row = await itemRepo.updateWith(id, (current) => {
    before = current.count;
    return { count: Math.min(MAX_COUNT, Math.max(0, current.count + delta)) };
  });
  return { before, after: row.count };
}
