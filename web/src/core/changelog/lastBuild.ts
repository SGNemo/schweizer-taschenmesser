/**
 * Which Dev-Preview build ran here before the current one (device-local `_meta`, never synced). Settings → Updates
 * folds the changes of every build after it into one list ("since your last update").
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { getPlatform } from '@/core/platform';
import { devBuildNumber } from './select';

const KEY = 'changelog.builds';

interface BuildMemory {
  current: number;
  previous?: number;
}

const meta = (database: TaschenmesserDB) =>
  database.table<{ key: string; value: unknown }, string>('_meta');

const valid = (v: unknown): v is BuildMemory =>
  !!v &&
  typeof v === 'object' &&
  Number.isInteger((v as BuildMemory).current) &&
  ((v as BuildMemory).previous === undefined || Number.isInteger((v as BuildMemory).previous));

/**
 * Notes the running build and returns the one that ran before it (undefined on the first run, after a downgrade or
 * with nothing stored). Idempotent: the same build again changes nothing.
 */
export async function noteRunningBuild(
  build: number,
  database: TaschenmesserDB = defaultDb,
): Promise<number | undefined> {
  const stored = (await meta(database).get(KEY))?.value;
  const mem = valid(stored) ? stored : undefined;
  if (mem?.current === build) return mem.previous;
  const next: BuildMemory =
    mem && build > mem.current ? { current: build, previous: mem.current } : { current: build };
  await meta(database).put({ key: KEY, value: next });
  return next.previous;
}

/** Start-up: notes the build of a Dev-Preview install (any other build has no number and is left alone). */
export async function recordRunningBuild(): Promise<void> {
  const build = devBuildNumber(await getPlatform().app.version());
  if (build !== undefined) await noteRunningBuild(build);
}
