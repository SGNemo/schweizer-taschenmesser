/**
 * Bundle report and budget: pure logic over Vite's build manifest (`dist/.vite/manifest.json`, written when
 * `VITE_BUNDLE_REPORT=1`), the file sizes and the service worker's precache list. No file access here, see
 * scripts/check-bundle.mjs. Recipe: docs/perf/COLD-START-2026-10.md.
 */

/** One entry of Vite's `manifest.json` (only the fields used here). */
export interface ManifestChunk {
  file: string;
  src?: string;
  name?: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
  css?: string[];
}
export type ViteManifest = Record<string, ManifestChunk>;

/** Size of one emitted file: raw bytes and gzip bytes. */
export interface FileSize {
  bytes: number;
  gzip: number;
}
export type SizeOf = (file: string) => FileSize;

export interface PathFile extends FileSize {
  file: string;
}

export interface CriticalPath {
  entry: string;
  files: PathFile[];
  bytes: number;
  gzip: number;
  /** Requests on the critical path (JS + CSS files). */
  requests: number;
}

/**
 * The critical path of one entry: the entry chunk, every chunk it imports statically (transitively)
 * and their CSS. Dynamic imports are not followed: they load when the code asks for them.
 */
export function criticalPath(
  manifest: ViteManifest,
  entryKey: string,
  sizeOf: SizeOf,
): CriticalPath {
  const seen = new Set<string>();
  const files = new Set<string>();
  const stack = [entryKey];
  while (stack.length) {
    const key = stack.pop()!;
    if (seen.has(key)) continue;
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) continue;
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    for (const imp of chunk.imports ?? []) stack.push(imp);
  }
  const list = [...files]
    .map((file) => ({ file, ...sizeOf(file) }))
    .sort((a, b) => b.gzip - a.gzip);
  return {
    entry: entryKey,
    files: list,
    bytes: list.reduce((s, f) => s + f.bytes, 0),
    gzip: list.reduce((s, f) => s + f.gzip, 0),
    requests: list.length,
  };
}

/** Entry keys of the manifest (one per HTML page), sorted. */
export function entries(manifest: ViteManifest): string[] {
  return Object.keys(manifest)
    .filter((k) => manifest[k]?.isEntry)
    .sort();
}

/** Every emitted JS/CSS file that is on no entry's critical path (= loads later, on demand). */
export function lazyFiles(
  manifest: ViteManifest,
  critical: Iterable<string>,
  sizeOf: SizeOf,
): PathFile[] {
  const onPath = new Set(critical);
  const all = new Set<string>();
  for (const c of Object.values(manifest)) {
    all.add(c.file);
    for (const css of c.css ?? []) all.add(css);
  }
  return [...all]
    .filter((f) => !onPath.has(f) && /\.(js|css)$/.test(f))
    .map((file) => ({ file, ...sizeOf(file) }))
    .sort((a, b) => b.gzip - a.gzip);
}

/** URLs of the precache list that the build injected into the service worker (`self.__WB_MANIFEST`). */
export function precacheUrls(swSource: string): string[] {
  return [...swSource.matchAll(/"url":"([^"]+)"/g)].map((m) => m[1]!);
}

/** Source module of a manifest chunk, for readable tables (`src/tools/pdf/Tool.tsx`, `node_modules/...`). */
export function labelOf(manifest: ViteManifest, file: string): string {
  for (const [key, c] of Object.entries(manifest)) {
    if (c.file === file) return c.src ?? key;
  }
  return file;
}

/** A build is reusable when it is newer than every source file (mtimes in ms; no build yet → stale). */
export function isStale(buildMtime: number | undefined, sourceMtimes: Iterable<number>): boolean {
  if (buildMtime === undefined) return true;
  for (const m of sourceMtimes) if (m > buildMtime) return true;
  return false;
}

// --- Budget ---------------------------------------------------------------------------------------

export interface Budget {
  version: 1;
  /** Allowed growth over each number before a warning, in percent. */
  tolerancePercent: number;
  /** Critical path of the main entry (`index.html`), gzip bytes. */
  criticalGzip: number;
  /** Requests on the main critical path. */
  criticalRequests: number;
  /** Files in the service worker's precache list. */
  precacheFiles: number;
  /** Raw bytes of all precached files. */
  precacheBytes: number;
  /** Why the budget was last raised (one line). CI asks for a new one on every raise of a blocking metric. */
  reason?: string;
}

export interface Measured {
  criticalGzip: number;
  criticalRequests: number;
  precacheFiles: number;
  precacheBytes: number;
}

export interface BudgetLine {
  metric: keyof Measured;
  budget: number;
  limit: number;
  measured: number;
  over: boolean;
}

export const BUDGET_METRICS: readonly (keyof Measured)[] = [
  'criticalGzip',
  'criticalRequests',
  'precacheFiles',
  'precacheBytes',
];

/** Effective limit of one metric: budget + tolerance, rounded. */
export function budgetLimit(budget: Budget, metric: keyof Measured): number {
  return Math.round(budget[metric] * (1 + budget.tolerancePercent / 100));
}

/** Compares the measured numbers with the budget (limit = budget + tolerance). */
export function compareBudget(budget: Budget, measured: Measured): BudgetLine[] {
  return BUDGET_METRICS.map((metric) => {
    const limit = budgetLimit(budget, metric);
    return {
      metric,
      budget: budget[metric],
      limit,
      measured: measured[metric],
      over: measured[metric] > limit,
    };
  });
}

/** A new budget from today's numbers (keeps the tolerance of the old one). */
export function makeBudget(measured: Measured, tolerancePercent = 5): Budget {
  return { version: 1, tolerancePercent, ...measured };
}

/** PR label that accepts a raise of the bundle budget (CI). Renaming it: here and in .github/workflows/ci.yml. */
export const BUDGET_LABEL = 'bundle-budget';

/**
 * Metrics that fail CI (`--enforce`): the critical path and the precache size (what an install downloads).
 * The precache file count stays a warning.
 */
export const BLOCKING_METRICS: readonly (keyof Measured)[] = [
  'criticalGzip',
  'criticalRequests',
  'precacheBytes',
];

/** Shortest accepted `reason` for a budget raise (trimmed). */
export const MIN_REASON_LENGTH = 10;

export interface GateInput {
  /** Budget of this commit. */
  budget: Budget;
  measured: Measured;
  /** Budget of the pull request's base commit; undefined outside a pull request or when the base has none. */
  base?: Budget | undefined;
  /** The pull request carries the label {@link BUDGET_LABEL}. */
  accepted: boolean;
}

/**
 * The blocking bundle gate (CI, `check-bundle.mjs --enforce`). Returns one message per error; empty = pass.
 * - A blocking metric over its limit fails, label or not: the budget has to be raised so the build fits.
 * - A raise of a blocking metric's limit over the base budget (a higher tolerance counts too) needs the label
 *   {@link BUDGET_LABEL} and a new `reason` of at least {@link MIN_REASON_LENGTH} characters. Lowering needs neither.
 */
export function budgetGate({ budget, measured, base, accepted }: GateInput): string[] {
  // A missing or non-numeric field would give a NaN limit, and nothing is ever over NaN: fail instead.
  const invalid = (b: Budget) =>
    (['tolerancePercent', ...BLOCKING_METRICS] as const).filter((f) => !Number.isFinite(b[f]));
  const bad = invalid(budget);
  if (bad.length) return [`The bundle budget is invalid: ${bad.join(', ')} not a finite number.`];
  const badBase = base ? invalid(base) : [];
  if (badBase.length) {
    return [`The base budget is invalid: ${badBase.join(', ')} not a finite number.`];
  }
  const errors: string[] = [];
  for (const metric of BLOCKING_METRICS) {
    const limit = budgetLimit(budget, metric);
    const value = measured[metric];
    if (value > limit) {
      const excess = limit > 0 ? ((value - limit) / limit) * 100 : Infinity;
      errors.push(
        `${metric} ${formatMetric(metric, value)} is over the limit ${formatMetric(metric, limit)} (+${excess.toFixed(1)} %).`,
      );
    }
  }
  if (!base) return errors;
  const raised = BLOCKING_METRICS.filter((m) => budgetLimit(budget, m) > budgetLimit(base, m));
  if (!raised.length) return errors;
  const what = raised
    .map(
      (m) =>
        `${m} ${formatMetric(m, budgetLimit(base, m))} → ${formatMetric(m, budgetLimit(budget, m))}`,
    )
    .join(', ');
  if (!accepted) {
    errors.push(
      `The bundle budget is raised (${what}) but the pull request has no label \`${BUDGET_LABEL}\`.`,
    );
  }
  const reason = typeof budget.reason === 'string' ? budget.reason.trim() : '';
  const baseReason = typeof base.reason === 'string' ? base.reason.trim() : '';
  if (reason.length < MIN_REASON_LENGTH || reason === baseReason) {
    errors.push(
      `The bundle budget is raised (${what}) without a new \`reason\` (at least ${MIN_REASON_LENGTH} characters, different from the base budget's).`,
    );
  }
  return errors;
}

/** Files of the precache list that must stay out of it (tools, chat, password dictionaries). */
export function forbiddenInPrecache(
  precache: readonly string[],
  lazyOnline: readonly string[],
): string[] {
  const out = new Set(lazyOnline);
  return precache.filter((u) => out.has(u));
}

// --- Formatting -----------------------------------------------------------------------------------

export const kb = (n: number): string => `${(n / 1024).toFixed(1)} KB`;

export function formatTable(rows: readonly (readonly string[])[]): string {
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  return rows
    .map((r) =>
      r.map((c, i) => (i === 0 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join('  '),
    )
    .join('\n');
}

/** One metric value for messages: bytes as KB, counts as plain numbers. */
export const formatMetric = (m: keyof Measured, n: number): string =>
  m === 'criticalGzip' || m === 'precacheBytes' ? kb(n) : String(n);

export function formatBudget(lines: readonly BudgetLine[]): string {
  const fmt = formatMetric;
  return formatTable([
    ['budget', 'measured', 'limit', ''],
    ...lines.map((l) => [
      l.metric,
      fmt(l.metric, l.measured),
      fmt(l.metric, l.limit),
      l.over ? 'OVER' : 'ok',
    ]),
  ]);
}
