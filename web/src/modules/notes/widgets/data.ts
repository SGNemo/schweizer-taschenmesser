import { notDeleted } from '@/core/db/repo';
import { SCRATCH_ID } from '../logic';
import { noteRepo } from '../repo';

/**
 * The widget's data: the scratch pad and the three pages changed last. Through the `updatedAt` index, newest first,
 * so only the first matching rows are read, never the whole table.
 */
export async function loadRecentNotes() {
  const [scratch, recent] = await Promise.all([
    noteRepo.get(SCRATCH_ID),
    noteRepo.table
      .orderBy('updatedAt')
      .reverse()
      .filter((n) => notDeleted(n) && n.id !== SCRATCH_ID)
      .limit(3)
      .toArray(),
  ]);
  return { scratch, recent };
}
