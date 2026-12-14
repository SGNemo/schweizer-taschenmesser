/**
 * Which Dev-Preview build a change note came with. The build number of a preview is the commit count
 * of HEAD (`dev-preview.mjs`), so a note belongs to the build of the commit on `develop` that added its
 * file. Pure: `git` is injected (tests, shallow clones).
 */
import type { ChangeEntry } from './changes.ts';

export type GitRunner = (args: string[]) => string;

/** file name → build number. Empty when history is missing (shallow clone) or git fails. */
export function noteBuilds(files: string[], dir: string, git: GitRunner): Map<string, number> {
  const out = new Map<string, number>();
  try {
    // A shallow clone reports every file as "added" by its one grafted commit: no attribution then.
    if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') return out;
    for (const file of files) {
      const added = git([
        'log',
        '--first-parent',
        '--diff-filter=A',
        '--format=%H',
        '--',
        `${dir}/${file}`,
      ])
        .split('\n')
        .filter(Boolean);
      const first = added.at(-1); // the oldest commit that added it
      if (!first) continue; // not committed yet (local work)
      const n = Number(git(['rev-list', '--count', first]).trim());
      if (Number.isInteger(n) && n > 0) out.set(file, n);
    }
  } catch {
    out.clear();
  }
  return out;
}

/** Entries of all notes with their `build` set where it is known. */
export function entriesWithBuilds(
  byFile: { file: string; entries: ChangeEntry[] }[],
  builds: Map<string, number>,
): ChangeEntry[] {
  return byFile.flatMap(({ file, entries }) => {
    const build = builds.get(file);
    return entries.map((e) => (build ? { ...e, build } : e));
  });
}

/** Entries grouped by build, newest build first; the entries without a build come last. */
export function groupByBuild(
  entries: ChangeEntry[],
): { build: number | undefined; entries: ChangeEntry[] }[] {
  const map = new Map<number | undefined, ChangeEntry[]>();
  for (const e of entries) map.set(e.build, [...(map.get(e.build) ?? []), e]);
  return [...map.entries()]
    .map(([build, list]) => ({ build, entries: list }))
    .sort((a, b) => (b.build ?? -1) - (a.build ?? -1));
}

/**
 * Every build number that exists on `develop` (the commit count at each first-parent commit, newest first)
 * down to `floor`. A push to `develop` is one first-parent commit, so these are the numbers a preview can
 * have; the numbers a merge commit skips never were builds. Empty without history.
 */
export function firstParentBuilds(git: GitRunner, floor: number, max = 1500): number[] {
  const out: number[] = [];
  try {
    if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') return out;
    const hashes = git(['log', '--first-parent', '--format=%H', '-n', String(max)])
      .split('\n')
      .filter(Boolean);
    for (const h of hashes) {
      const n = Number(git(['rev-list', '--count', h]).trim());
      if (!Number.isInteger(n) || n < floor) break;
      out.push(n);
    }
  } catch {
    return [];
  }
  return out;
}

/** Marks a commit in the `noteDates` log; `%cs` is the commit date as 'YYYY-MM-DD'. */
const COMMIT = '@@nemo-commit ';

/** The text of a note sentence as the release step keeps it, made comparable: quotes off, spaces collapsed. */
export const noteKey = (s: string): string =>
  s
    .trim()
    .replace(/^(["'])(.*)\1$/s, '$2')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();

type Seen = { area: string; file: string; date: string };

export interface NoteDates {
  /** File name → dates its adding commits landed, newest first (a released note's name can come back). */
  adds: Map<string, string[]>;
  /** `noteKey(de)` → the notes with that sentence when the release step deleted them (final text). */
  deleted: Map<string, Seen[]>;
  /** `noteKey(de)` → the notes with that sentence when they were added (fallback: no delete seen). */
  added: Map<string, Seen[]>;
}

const emptyDates = (): NoteDates => ({ adds: new Map(), deleted: new Map(), added: new Map() });

/**
 * When each change note was added: ONE `git log --diff-filter=AD -p` over `.changes/`, parsed leniently. A
 * released note is deleted by the release step, so its final text (edits included) is in that delete; its file
 * name leads to the commit that added it. Empty in a shallow clone (the grafted commit would "add" every open
 * note) or when git fails: callers then fall back to the version date.
 */
export function noteDates(git: GitRunner, dir = '.changes'): NoteDates {
  const out = emptyDates();
  try {
    if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') return out;
    const log = git(['log', '--diff-filter=AD', '-p', `--format=${COMMIT}%cs`, '--', `${dir}/`]);
    let date = '';
    let file = '';
    let mode: 'add' | 'delete' | '' = '';
    let kv: Record<string, string> = {};
    const close = () => {
      if (date && file && mode && kv.de) {
        const map = mode === 'add' ? out.added : out.deleted;
        const key = noteKey(kv.de);
        map.set(key, [...(map.get(key) ?? []), { area: (kv.area ?? '').trim(), file, date }]);
      }
      kv = {};
    };
    for (const line of log.split('\n')) {
      if (line.startsWith(COMMIT)) {
        close();
        date = line.slice(COMMIT.length).trim();
        mode = '';
      } else if (line.startsWith('diff --git ')) {
        close();
        const m = / b\/(.+)$/.exec(line);
        file = m ? m[1]!.slice(dir.length + 1) : '';
        mode = '';
      } else if (line.startsWith('new file mode')) {
        mode = 'add';
        if (file && date) out.adds.set(file, [...(out.adds.get(file) ?? []), date]);
      } else if (line.startsWith('deleted file mode')) {
        mode = 'delete';
      } else if (/^(\+\+\+|---) (a\/|b\/|\/dev\/null)/.test(line)) {
        // file header lines (a removed `---` fence is "----": no space)
      } else if ((mode === 'add' && line[0] === '+') || (mode === 'delete' && line[0] === '-')) {
        const text = line.slice(1);
        if (text.trim() === '---') close();
        else {
          const m = /^(area|de):\s*(.*)$/.exec(text);
          if (m) kv[m[1]!] = m[2]!;
        }
      }
    }
    close();
  } catch {
    return emptyDates();
  }
  return out;
}

const days = (a: string, b: string): number => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const pick = (all: Seen[] | undefined, area: string): Seen[] => {
  if (!all?.length) return [];
  const same = all.filter((c) => c.area === area);
  return same.length > 0 ? same : all;
};

/**
 * The date a released entry's note was added. First by its final text: the delete nearest the release date
 * (same area preferred) names the file, whose newest add on or before that delete is the date. Else by the
 * text it was added with: the latest add on or before the release date, else the oldest.
 */
export function entryDate(
  e: { area: string; de: string },
  dates: NoteDates,
  releaseDate: string,
): string | undefined {
  const key = noteKey(e.de);
  const gone = pick(dates.deleted.get(key), e.area);
  if (gone.length > 0) {
    const del = releaseDate
      ? [...gone].sort((a, b) => days(a.date, releaseDate) - days(b.date, releaseDate))[0]!
      : gone[0]!;
    const add = (dates.adds.get(del.file) ?? []).find((d) => d <= del.date);
    if (add) return add;
  }
  const list = pick(dates.added.get(key), e.area)
    .map((c) => c.date)
    .sort();
  if (list.length === 0) return undefined;
  if (!releaseDate) return list[0];
  return list.filter((d) => d <= releaseDate).at(-1) ?? list[0];
}
