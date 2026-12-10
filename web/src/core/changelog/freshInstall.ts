/**
 * A fresh installation has nothing to catch up on: the changes of the build it starts with count as read, so the
 * quiet "Neu" mark comes only with an update (QA 8, R3). Reads the embedded data, writes device-local `_meta` only.
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { getPlatform } from '@/core/platform';
import { loadChangelog } from './load';
import { markSeen } from './seen';
import { newToken, selectChangelog } from './select';

export async function markChangelogReadOnFreshInstall(
  fresh: boolean,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  if (!fresh) return;
  const [version, data] = await Promise.all([getPlatform().app.version(), loadChangelog()]);
  const token = newToken(selectChangelog(data, version));
  if (token) await markSeen(token, database);
}
