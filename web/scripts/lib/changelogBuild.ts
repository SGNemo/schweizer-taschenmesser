/** Build-time data for the app: released versions (committed JSON) plus, in previews, the open notes. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  entriesWithBuilds,
  entryDate,
  firstParentBuilds,
  noteBuilds,
  noteDates,
  type GitRunner,
  type NoteDates,
} from './changesBuild.ts';
import { loadChanges } from './changesDir.ts';
import { upsertVersion, type ChangelogData } from './changelogRelease.ts';

export function buildChangelogData(opts: {
  webDir: string;
  rootDir: string;
  includeUnreleased: boolean;
  /** 'YYYY-MM-DD' of this build: the date of open notes not committed yet. */
  today?: string;
}): ChangelogData {
  const file = join(opts.webDir, 'src/generated/changelog.json');
  let data: ChangelogData = { areas: {}, versions: [] };
  if (existsSync(file)) {
    try {
      data = JSON.parse(readFileSync(file, 'utf8')) as ChangelogData;
    } catch {
      /* a broken file must not break the build: start empty */
    }
  }
  const git: GitRunner = (a) =>
    execFileSync('git', a, {
      cwd: opts.rootDir,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const dates = noteDates(git);
  const now = new Date();
  const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const today = opts.today ?? local;
  data = withDates(data, dates);
  if (opts.includeUnreleased) {
    const loaded = loadChanges(join(opts.rootDir, '.changes'));
    const entries = entriesWithBuilds(
      loaded.byFile.map(({ file, entries: list }) => ({
        file,
        entries: list.map((e) => ({ ...e, date: dates.adds.get(file)?.[0] ?? today })),
      })),
      noteBuilds(loaded.files, '.changes', git),
    );
    if (entries.length > 0) {
      const floor = Math.min(...entries.map((e) => e.build ?? Infinity));
      const builds = Number.isFinite(floor) ? firstParentBuilds(git, floor) : [];
      const withUnreleased = upsertVersion(data, {
        version: 'unreleased',
        date: '',
        entries,
        ...(builds.length > 0 ? { builds } : {}),
      });
      data = withUnreleased;
    }
  }
  return data;
}

/** Every released entry gets the date its note was added (`entryDate`), else its version date. */
export function withDates(data: ChangelogData, dates: NoteDates): ChangelogData {
  return {
    ...data,
    versions: data.versions.map((v) => ({
      ...v,
      entries: v.entries.map((e) => {
        const date = e.date ?? entryDate(e, dates, v.date) ?? v.date;
        return date ? { ...e, date } : e;
      }),
    })),
  };
}

/** Previews (Dev-Preview channel, pre-release versions, the dev server) show the open notes. */
export const wantsUnreleased = (opts: {
  channel?: string;
  version: string;
  serve: boolean;
}): boolean =>
  opts.serve || opts.channel === 'dev' || /^\d+\.\d+\.\d+-/.test(opts.version.replace(/\+.*$/, ''));
