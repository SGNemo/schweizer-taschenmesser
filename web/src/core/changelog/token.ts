/**
 * The "new" token of the embedded changelog without the changelog itself (pure, no imports: it sits on the
 * startup path). Same result as `newToken(selectChangelog(…))`; the build side is `tokenData.ts`.
 */
import type { ChangelogEntry } from './types';

/** What `useNewChangelog` needs at startup: a few bytes instead of the whole changelog. */
export interface ChangelogTokenData {
  /** Token of the open notes (preview builds); when set, it is the token for every running version. */
  unreleased?: string;
  /** Released versions that have entries (the running one is "new" only if it is listed). */
  versions: string[];
}

/** "1.2.0-dev.57+abc1234" → "1.2.0-dev.57"; "v1.2.0" → "1.2.0". */
export const stripBuild = (v: string): string => v.trim().replace(/^v/, '').replace(/\+.*$/, '');

/** The open notes are identified by a hash of their text, so every new note makes them "new" again. */
export function unreleasedToken(entries: ChangelogEntry[]): string {
  let h = 0;
  for (const ch of entries.map((e) => e.en).join('\n')) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return `unreleased:${(h >>> 0).toString(36)}`;
}

/** Run time: the token for the running version, or undefined when there is nothing to mark. */
export function tokenFor(data: ChangelogTokenData, runningVersion: string): string | undefined {
  if (data.unreleased) return data.unreleased;
  const running = stripBuild(runningVersion);
  return data.versions.includes(running) ? running : undefined;
}
