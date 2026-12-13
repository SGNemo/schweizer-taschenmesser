import { bookmarkRepo } from '../repo';

/**
 * The widget's data: the first `max` saved pages and how many there are. The count still walks the rows (bookmarks are
 * soft-deleted for undo, `deletedAt` has no index), but no array of every row is built.
 */
export async function loadBookmarkTiles(max = 8) {
  const [marks, total] = await Promise.all([
    bookmarkRepo.active().limit(max).toArray(),
    bookmarkRepo.active().count(),
  ]);
  return { marks, total };
}
