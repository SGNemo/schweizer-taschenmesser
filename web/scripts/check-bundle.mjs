#!/usr/bin/env node
/**
 * Bundle report and budget. Builds the production app into `dist-bundle/` with `VITE_BUNDLE_REPORT=1` (Vite
 * manifest + per-chunk module list), then prints per entry the critical path (entry + static imports, gzip via
 * node:zlib) and the largest lazy chunks, the precache list of the service worker, and compares the numbers with
 * scripts/bundle-budget.json. Pure logic: scripts/lib/bundleReport.ts (gate: `budgetGate`).
 *
 * Locally a warning only (exit 0). On pull requests CI runs it with `--enforce` and then it blocks: the critical
 * path of the main entry (`criticalGzip`, `criticalRequests`) or the precache size (`precacheBytes`) over its limit fails, and so does a raise of those
 * limits over the base budget without the PR label `bundle-budget` and a new `reason`. Other CI events (push,
 * nightly, dispatch) only warn. The precache file count stays a warning.
 * How to fix or accept: docs/HOW-TO.md.
 *
 *   npm run check:bundle                     build + report + budget (exit 0 even when over budget)
 *   npm run check:bundle -- --no-build       report on the existing dist-bundle/
 *   npm run check:bundle -- --baseline --reason "<one line>"
 *                                            build + rewrite the budget with a reason (PRs that change the numbers
 *                                            on purpose; a raise needs the reason and the PR label in CI)
 *   npm run check:bundle -- --modules        also list the largest modules on the main critical path
 *   node scripts/check-bundle.mjs --if-stale     rebuild only when a source is newer than the last build
 *                                                (used by `npm run check`, so a repeat run takes seconds)
 *   node scripts/check-bundle.mjs --build-only   only the build (used by playwright.coldstart.config.ts)
 *   node scripts/check-bundle.mjs --dir <folder>  report on another build folder (built with VITE_BUNDLE_REPORT=1)
 *   node scripts/check-bundle.mjs --budget <path>       compare with another budget file
 *   node scripts/check-bundle.mjs --enforce             blocking (CI): exit 1 on a gate error or nothing to measure
 *   node scripts/check-bundle.mjs --base-budget <path>  budget of the PR's base commit (checks raises; missing = none)
 *   BUNDLE_BUDGET_ACCEPTED=1 node scripts/check-bundle.mjs --enforce   the PR carries the label
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  BLOCKING_METRICS,
  BUDGET_LABEL,
  MIN_REASON_LENGTH,
  budgetGate,
  budgetLimit,
  compareBudget,
  criticalPath,
  entries,
  forbiddenInPrecache,
  formatBudget,
  formatTable,
  isStale,
  kb,
  labelOf,
  lazyFiles,
  makeBudget,
  precacheUrls,
} from './lib/bundleReport.ts';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
/** Value after a flag (`--dir dist`), undefined when the flag is absent. */
const valueOf = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? (args[i + 1] ?? '') : undefined;
};
const dirArg = valueOf('--dir');
const outDir = resolve(web, dirArg ?? 'dist-bundle');
const budgetPath = resolve(web, valueOf('--budget') ?? 'scripts/bundle-budget.json');
const basePath = valueOf('--base-budget');
const reasonArg = valueOf('--reason');
const enforce = has('--enforce');
const accepted = process.env.BUNDLE_BUDGET_ACCEPTED === '1';
const onActions = Boolean(process.env.GITHUB_ACTIONS);
const raiseHint = `raise the budget on purpose with \`npm run check:bundle -- --baseline --reason "<why>"\`, commit and push scripts/bundle-budget.json and add the PR label \`${BUDGET_LABEL}\` (docs/HOW-TO.md).`;
const overHint = `Fix: make the critical path smaller, or ${raiseHint} If this change did not grow the start path, the limit was reached by earlier merges: raise the budget the same way with a reason saying so, or leave it to the maintainer.`;
const labelHint = `Fix: add the label \`${BUDGET_LABEL}\` to the pull request, then re-run the job "Web static" (labelling starts no new run; do not push to restart CI).`;
const reasonHint = `Fix: run \`npm run check:bundle -- --baseline --reason "<why>"\` with a new one-line reason (at least ${MIN_REASON_LENGTH} characters) and commit and push scripts/bundle-budget.json.`;
const setupHint =
  'Fix: the measured build has to be made with VITE_BUNDLE_REPORT=1 (check-bundle.mjs does that unless --dir/--no-build) and the budget file has to exist.';
const fileHint =
  'Fix: repair the budget file (valid JSON with a number in every field): resolve the merge conflict, or rewrite it with `npm run check:bundle -- --baseline --reason "<why>"`.';
const baseHint =
  'Fix: the budget file of the base branch is broken; it has to be fixed on develop, ask the maintainer.';
const annotate = (level, message) => {
  if (onActions)
    console.log(
      `::${level} title=Bundle budget (job Web static)::${message.replace(/\r?\n/g, ' ')}`,
    );
};

/** Prints the errors (plus GitHub annotations in Actions) and the closing hints, then exits 1. */
function fail(errors, hints) {
  for (const e of errors) {
    console.error(`ERROR: ${e}`);
    annotate('error', e);
  }
  for (const h of hints) console.error(h);
  process.exit(1);
}

/**
 * Reads a JSON file; undefined when missing. Invalid JSON: undefined with a note when `tolerant` (--baseline
 * overwrites it), else exit 1 with `--enforce` (closing `hint`) and exit 0 without.
 */
function readJson(path, { hint = fileHint, tolerant = false } = {}) {
  if (!existsSync(path)) return undefined;
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    // A budget is an object: `null`, a number or a list would read as "no limits" further down.
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      throw new Error('not an object');
    return value;
  } catch {
    const message = `${path} is not valid JSON or not a budget object (merge conflict?).`;
    if (tolerant) {
      console.log(`Note: ${message} Treated as absent and overwritten.`);
      return undefined;
    }
    if (enforce) fail([message], [hint]);
    console.error(message);
    process.exit(0);
  }
}

/** Nothing to measure: exit 1 with `--enforce`, else 0 as before. */
function nothingToMeasure(message) {
  if (enforce) fail([message], [setupHint]);
  console.error(message);
  process.exit(0);
}

/** Newest mtime of everything the build reads (app sources, shared packages, build config, lock file). */
function* sourceMtimes() {
  const walk = function* (dir) {
    if (!existsSync(dir)) return;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) yield* walk(p);
      else yield statSync(p).mtimeMs;
    }
  };
  yield* walk(join(web, 'src'));
  yield* walk(resolve(web, '../packages/vault-core/src'));
  yield* walk(resolve(web, '../packages/supporter-codes/src'));
  for (const f of [
    'index.html',
    'capture.html',
    'power.html',
    'vite.config.ts',
    'package-lock.json',
    'scripts/lib/precacheSplit.ts',
  ])
    if (existsSync(join(web, f))) yield statSync(join(web, f)).mtimeMs;
}

const builtAt = () => {
  const m = join(outDir, '.vite/manifest.json');
  return existsSync(m) ? statSync(m).mtimeMs : undefined;
};
const skipBuild = has('--no-build') || (has('--if-stale') && !isStale(builtAt(), sourceMtimes()));

if (!skipBuild && dirArg === undefined) {
  const run = spawnSync(
    'npx',
    ['vite', 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'warn'],
    {
      cwd: web,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, VITE_BUNDLE_REPORT: '1' },
    },
  );
  if (run.status !== 0) {
    console.error('Bundle build failed (see above); nothing measured.');
    process.exit(has('--build-only') || enforce ? 1 : 0);
  }
}
if (has('--build-only')) process.exit(0);

const manifestPath = join(outDir, '.vite/manifest.json');
if (!existsSync(manifestPath)) {
  nothingToMeasure(
    `No ${manifestPath}: build with VITE_BUNDLE_REPORT=1 (npm run check:bundle does that).`,
  );
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const lazyOnlinePath = join(outDir, '.vite/lazy-online.json');
const lazyOnline = existsSync(lazyOnlinePath)
  ? JSON.parse(readFileSync(lazyOnlinePath, 'utf8'))
  : [];
const modulesPath = join(outDir, '.vite/modules.json');

const sizes = new Map();
const sizeOf = (file) => {
  let s = sizes.get(file);
  if (!s) {
    const buf = readFileSync(join(outDir, file));
    s = { bytes: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
    sizes.set(file, s);
  }
  return s;
};

const paths = entries(manifest).map((e) => criticalPath(manifest, e, sizeOf));
console.log(
  'Critical path per entry (entry + static imports, what the first load needs before it runs)',
);
console.log(
  formatTable([
    ['entry', 'requests', 'raw', 'gzip'],
    ...paths.map((p) => [p.entry, String(p.requests), kb(p.bytes), kb(p.gzip)]),
  ]),
);
const main = paths.find((p) => p.entry === 'index.html') ?? paths[0];
if (!main) nothingToMeasure(`No entry in ${manifestPath}.`);
console.log(`\nLargest files on the critical path of ${main.entry}`);
console.log(
  formatTable([
    ['file', 'raw', 'gzip'],
    ...main.files.slice(0, 15).map((f) => [f.file, kb(f.bytes), kb(f.gzip)]),
  ]),
);

const lazy = lazyFiles(
  manifest,
  paths.flatMap((p) => p.files.map((f) => f.file)),
  sizeOf,
);
const online = new Set(lazyOnline);
console.log(
  `\nLazy chunks (load on demand): ${lazy.length} files, ${kb(lazy.reduce((s, f) => s + f.gzip, 0))} gzip; largest`,
);
console.log(
  formatTable([
    ['file', 'source', 'gzip', 'precache'],
    ...lazy
      .slice(0, 15)
      .map((f) => [
        f.file,
        labelOf(manifest, f.file),
        kb(f.gzip),
        online.has(f.file) ? 'no' : 'yes',
      ]),
  ]),
);

if (has('--modules') && existsSync(modulesPath)) {
  const mods = JSON.parse(readFileSync(modulesPath, 'utf8'));
  const list = main.files.flatMap((f) => (mods[f.file] ?? []).map(([id, n]) => [id, n]));
  list.sort((a, b) => b[1] - a[1]);
  console.log('\nLargest modules on the main critical path (rendered size before minify/gzip)');
  console.log(
    formatTable([['module', 'size'], ...list.slice(0, 30).map(([id, n]) => [id, kb(n)])]),
  );
}

const swPath = join(outDir, 'sw.js');
const precache = existsSync(swPath) ? precacheUrls(readFileSync(swPath, 'utf8')) : [];
const precacheBytes = precache.reduce(
  (s, u) => s + (existsSync(join(outDir, u)) ? statSync(join(outDir, u)).size : 0),
  0,
);
console.log(
  `\nPrecache: ${precache.length} files, ${kb(precacheBytes)}; online on first use: ${lazyOnline.length} files`,
);
const leaked = forbiddenInPrecache(precache, lazyOnline);
if (leaked.length)
  console.warn(`WARNING: lazy-online chunks in the precache: ${leaked.join(', ')}`);

const measured = {
  criticalGzip: main.gzip,
  criticalRequests: main.requests,
  precacheFiles: precache.length,
  precacheBytes,
};
if (has('--baseline')) {
  const old = readJson(budgetPath, { tolerant: true });
  const reason = reasonArg?.trim() || old?.reason;
  const next = makeBudget(measured, old?.tolerancePercent);
  writeFileSync(budgetPath, `${JSON.stringify(reason ? { ...next, reason } : next, null, 2)}\n`);
  console.log(`\nBundle budget written → ${budgetPath}`);
  const raised = old && BLOCKING_METRICS.some((m) => budgetLimit(next, m) > budgetLimit(old, m));
  if (raised) {
    console.log(
      `Note: this raises the critical-path limit: the pull request needs the label \`${BUDGET_LABEL}\`.`,
    );
  }
  if (!reasonArg?.trim()) {
    if (old?.reason) console.log('Note: kept the old reason.');
    if (raised) {
      console.warn(
        `WARNING: this raises the critical-path limit without \`--reason\`: CI rejects a raised budget without a new \`--reason\`. Run again with \`--reason "<why>"\` and add the PR label \`${BUDGET_LABEL}\`.`,
      );
    }
  }
  process.exit(0);
}
if (!existsSync(budgetPath)) {
  nothingToMeasure(`\nNo budget at ${budgetPath}: npm run check:bundle -- --baseline`);
}
const budget = readJson(budgetPath);
const lines = compareBudget(budget, measured);
console.log(`\n${formatBudget(lines)}`);

if (enforce) {
  const base =
    basePath === undefined ? undefined : readJson(resolve(web, basePath), { hint: baseHint });
  if (basePath !== undefined && !base) {
    console.log(`\nNote: no base budget at ${basePath}; raises of the budget are not checked.`);
  }
  const errors = budgetGate({ budget, measured, base, accepted });
  if (leaked.length || lines.some((l) => l.over && !BLOCKING_METRICS.includes(l.metric))) {
    console.warn(
      '\nWARNING: precache file count over budget or lazy-online chunks in it (warning only).',
    );
  }
  if (errors.length) {
    const blockingOver = lines.some((l) => l.over && BLOCKING_METRICS.includes(l.metric));
    const hints = [
      blockingOver && overHint,
      errors.some((e) => e.includes('`reason`')) && reasonHint,
      errors.some((e) => e.includes('no label')) && labelHint,
    ].filter(Boolean);
    if (errors.some((e) => e.startsWith('The base budget is invalid'))) hints.push(baseHint);
    if (errors.some((e) => e.startsWith('The bundle budget is invalid'))) hints.push(fileHint);
    fail(errors, hints);
  }
  console.log(
    `\nBundle budget: critical path and precache size within the limit${accepted ? ` (label \`${BUDGET_LABEL}\` set)` : ''}.`,
  );
} else if (lines.some((l) => l.over && BLOCKING_METRICS.includes(l.metric))) {
  const message = `critical path or precache size over the limit: pull requests fail in CI. Make it smaller, or ${raiseHint}`;
  console.warn(`\nWARNING: ${message}`);
  annotate('warning', message);
} else if (lines.some((l) => l.over) || leaked.length) {
  const message =
    'precache file count over budget (warning only, CI stays green). Intended? Run `npm run check:bundle -- --baseline --reason "<why>"` and commit and push scripts/bundle-budget.json (a raised critical path or precache size also needs the label).';
  console.warn(`\nWARNING: ${message}`);
  annotate('warning', message);
}
