/** Which part of the embedded changelog belongs to the running build (pure; no I/O). */
import { compareSemver, parseSemver } from '@/core/update/semver';
import {
  UNRELEASED,
  type ChangelogData,
  type ChangelogEntry,
  type ChangelogVersion,
} from './types';
import { stripBuild, unreleasedToken } from './token';

export { stripBuild };

export interface ChangelogView {
  /** Notes not yet released (Dev-Preview / pre-release builds only; the data holds them only there). */
  unreleased?: ChangelogVersion;
  /** The running version, if the data has it. */
  current?: ChangelogVersion;
  /** Earlier released versions, newest first. */
  older: ChangelogVersion[];
}

export function selectChangelog(data: ChangelogData, runningVersion: string): ChangelogView {
  const running = stripBuild(runningVersion);
  const released = data.versions.filter((v) => v.version !== UNRELEASED && parseSemver(v.version));
  const sorted = [...released].sort((a, b) => compareSemver(b.version, a.version));
  const unreleased = data.versions.find((v) => v.version === UNRELEASED && v.entries.length > 0);
  // A dev/beta build of 1.1.0 is not 1.1.0 yet: it shows the unreleased notes, then 1.0.0 and older.
  const exact = sorted.find((v) => v.version === running);
  const current = exact;
  const parsed = parseSemver(running);
  // A dev/beta build of 1.1.0 sorts below 1.1.0 but is built on it: everything up to its base is "older".
  const upTo = parsed ? `${parsed.major}.${parsed.minor}.${parsed.patch}` : running;
  const older = sorted.filter(
    (v) => v !== current && (!parsed || compareSemver(v.version, upTo) <= 0),
  );
  return { ...(unreleased ? { unreleased } : {}), ...(current ? { current } : {}), older };
}

export interface AreaGroup {
  area: string;
  label: string;
  entries: ChangelogEntry[];
}

/** The entry text in the app language; every other language falls back to English. */
export const entryText = (e: ChangelogEntry, lang: string): string => (lang === 'de' ? e.de : e.en);

/**
 * What "new" refers to: the open notes in a preview build (identified by a hash of their text, so every
 * new note makes it "new" again), else the running version when the data has it.
 */
export function newToken(view: ChangelogView): string | undefined {
  if (view.unreleased) return unreleasedToken(view.unreleased.entries);
  if (view.current && view.current.entries.length > 0) return view.current.version;
  return undefined;
}

/** "1.0.0-dev.683+abc1234" → 683 (the build of a Dev-Preview version); undefined for any other version. */
export function devBuildNumber(version: string): number | undefined {
  const m = /-dev\.(\d+)/.exec(version);
  return m ? Number(m[1]) : undefined;
}
