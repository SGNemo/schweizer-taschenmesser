import { bookmarkRepo } from '../repo';

/** The widget's data: the first `max` saved pages and how many there are (a count, the rest is never read). */
export async function loadBookmarkTiles(max = 8) {
  const [marks, total] = await Promise.all([
    bookmarkRepo.active().limit(max).toArray(),
    bookmarkRepo.active().count(),
  ]);
  return { marks, total };
}
