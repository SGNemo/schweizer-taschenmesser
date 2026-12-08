import { createRepo } from '@/core/db/repo';
import { tableName } from '@/core/db/schema';
import { messageSchema, profileSchema, threadSchema } from './schema';

export const threadRepo = createRepo(tableName('chat', 'thread'), threadSchema);
export const messageRepo = createRepo(tableName('chat', 'message'), messageSchema);
/** Profiles stay on this device: nothing is queued for sync (decisions/local-model.md, „Chat playground“). */
export const profileRepo = createRepo(tableName('chat', 'profile'), profileSchema, undefined, {
  local: true,
});
