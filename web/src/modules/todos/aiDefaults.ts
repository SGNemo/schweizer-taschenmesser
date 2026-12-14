import { ensureInbox, listRepo } from './repo';
import { tTodos } from '@/strings.todos';

/** Tasks created by the assistant land in the first list (the inbox on a fresh install). */
export default async function defaults(collection: string): Promise<Record<string, unknown>> {
  if (collection !== 'task') return {};
  await ensureInbox(tTodos.inbox);
  const first = (await listRepo.active().sortBy('order'))[0];
  return first ? { listId: first.id } : {};
}
