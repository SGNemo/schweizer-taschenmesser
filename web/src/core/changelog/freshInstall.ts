/**
 * A fresh installation has nothing to catch up on: the changes of the build it starts with count as read, so the
 * quiet "Neu" mark comes only with an update (QA 8, R3). Reads only the token data (a few bytes, not the changelog),
 * writes device-local `_meta` only.
 */
import tokenData from 'virtual:changelog-token';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { getPlatform } from '@/core/platform';
import { markSeen } from './seen';
import { tokenFor } from './token';

export async function markChangelogReadOnFreshInstall(
  fresh: boolean,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  if (!fresh) return;
  const token = tokenFor(tokenData, await getPlatform().app.version());
  if (token) await markSeen(token, database);
}
