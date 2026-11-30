import { useSharedLiveQuery } from '@/core/modules/sharedQuery';
import { taskRepo } from './repo';

/**
 * Every active ToDo, as one shared live query: the ToDos page and its lake (`picture.ts`) read the same answer, so
 * the picture's count comes with the list instead of one more read of the whole table after it.
 */
export function useActiveTasks() {
  return useSharedLiveQuery('todos|tasks|active', () => taskRepo.active().toArray());
}
