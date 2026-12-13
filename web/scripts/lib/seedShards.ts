/**
 * Splits the seed-project spec files into shards of about equal run time (CI job `e2e-seed`, part "other").
 * Erasable TypeScript.
 *
 * Playwright's `--shard` cuts the alphabetically sorted test list into slices of equal test count; the slow
 * seed files (click-content, a11y, pages-content, …) sit early in the alphabet, so two of three slices took
 * 14 to 15 min and the third 8 (Dec 2026). Here every file gets its measured seconds from
 * `e2e/seed/timings.json` (a file without an entry gets the median), and files are dealt out longest first to
 * the shard with the least time so far (LPT). Same input, same split: ties go by file name.
 */

/** Measured seconds per spec file, keyed by the path relative to `web/` (`e2e/seed/a11y.seed.spec.ts`). */
export type SeedTimings = Readonly<Record<string, number>>;

export function median(values: readonly number[]): number {
  if (values.length === 0) return 1;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** The files of every shard (index 0 = shard 1), each list sorted by name. */
export function splitIntoShards(
  files: readonly string[],
  timings: SeedTimings,
  shards: number,
): string[][] {
  if (!Number.isInteger(shards) || shards < 1)
    throw new Error(`shards must be a whole number ≥ 1, got ${shards}`);
  const known = files
    .map((f) => timings[f])
    .filter((s): s is number => typeof s === 'number' && s > 0);
  const fallback = median(known);
  const weighted = [...new Set(files)]
    .map((file) => ({ file, s: timings[file] && timings[file]! > 0 ? timings[file]! : fallback }))
    .sort((a, b) => b.s - a.s || a.file.localeCompare(b.file));
  const out = Array.from({ length: shards }, () => ({ files: [] as string[], s: 0 }));
  for (const { file, s } of weighted) {
    let target = out[0]!;
    for (const shard of out) if (shard.s < target.s) target = shard;
    target.files.push(file);
    target.s += s;
  }
  return out.map((shard) => shard.files.sort((a, b) => a.localeCompare(b)));
}

/**
 * Seconds per file from a Playwright JSON report (`--reporter=json`), for `--update`. Sums every result of
 * every test (retries included, so a flaky file weighs what it really costs); `prefix` turns the report's
 * paths (relative to `testDir`, e.g. `seed/a11y.seed.spec.ts`) into keys relative to `web/`.
 */
export function timingsFromReport(report: unknown, prefix = 'e2e/'): Record<string, number> {
  const ms: Record<string, number> = {};
  type Suite = {
    file?: string;
    suites?: Suite[];
    specs?: { tests: { results: { duration: number }[] }[] }[];
  };
  const walk = (suite: Suite, file: string | undefined) => {
    const f = suite.file ?? file;
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests)
        for (const r of test.results) if (f) ms[prefix + f] = (ms[prefix + f] ?? 0) + r.duration;
    for (const child of suite.suites ?? []) walk(child, f);
  };
  for (const s of (report as { suites?: Suite[] }).suites ?? []) walk(s, undefined);
  return Object.fromEntries(
    Object.entries(ms)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([f, v]) => [f, Math.max(1, Math.round(v / 1000))]),
  );
}
