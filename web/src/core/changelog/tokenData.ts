/**
 * Build time: the data of `virtual:changelog-token` (vite.config.ts imports this file, so relative imports only).
 * Mirrors `selectChangelog` + `newToken`; `token.test.ts` pins that both give the same token.
 */
import { parseSemver } from '../update/semver.ts';
import { unreleasedToken, type ChangelogTokenData } from './token.ts';
import { UNRELEASED, type ChangelogData } from './types.ts';

/** The token data of the full changelog (mirrors `selectChangelog` + `newToken`). */
export function changelogTokenData(data: ChangelogData): ChangelogTokenData {
  const unreleased = data.versions.find((v) => v.version === UNRELEASED && v.entries.length > 0);
  // `selectChangelog` takes the first released version that matches; only that one decides.
  const first = new Map<string, number>();
  for (const v of data.versions)
    if (v.version !== UNRELEASED && parseSemver(v.version) && !first.has(v.version))
      first.set(v.version, v.entries.length);
  return {
    ...(unreleased ? { unreleased: unreleasedToken(unreleased.entries) } : {}),
    versions: [...first].filter(([, n]) => n > 0).map(([v]) => v),
  };
}
