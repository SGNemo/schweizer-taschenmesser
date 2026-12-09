// Manual tooling (not part of `npm run e2e` / CI): an A/B of two seeded builds with e2e/perf/feel.spec.ts.
// Serves both build folders side by side (two `vite preview` cannot run at once: the second one waits on the first
// one's command lock), runs one feel run per build in turn for `rounds` rounds, then prints per scenario the median
// (min–max) of each build: ms per step for drags (`stepMed`), else `settled`; script / style / layout ms and
// layouts + style recalcs per step; React commits; forced layouts per step (with FEEL_TRACE=1). Page arrivals
// (`module-switch-*`, `arrival-*`) get a second table: first / visible50 / visible / settled (and CLS), median (min–max).
//
// Usage:
//   npm run measure:feel:ab -- <beforeDir> <afterDir> [rounds]       measure, then print the table
//   npm run measure:feel:ab -- --summary [outDir]                    print the table of earlier runs again
// Env: FEEL_ONLY, FEEL_RATE (4), FEEL_TRACE, FEEL_RENDERS, FEEL_PROFILE as for `measure:feel` (passed on);
// FEEL_PHONE (0 here), AB_OUT (node_modules/.cache/feel/ab), AB_PORTS (`4180,4181`);
// AB_ENV_BEFORE / AB_ENV_AFTER: extra env of one label only, space-separated `KEY=value` pairs.
// Build both with `npx vite build --mode e2e-seed --outDir <dir>` (the "before" one from a checkout or worktree of the
// base commit). Results: `<AB_OUT>/<before|after>-r<round>-<rate>x-desktop.json`.
// Two variants of one build (the Dev-Preview's "Seitenwechsel" setting, e2e/seed/helpers.ts `FEEL_ARRIVAL`): pass the
// same folder twice, e.g.
//   AB_ENV_BEFORE='FEEL_ARRIVAL=linear120,hold' AB_ENV_AFTER='FEEL_ARRIVAL=out60,hold' FEEL_ONLY=module-switch,arrival \
//     npm run measure:feel:ab -- <dir> <dir> 15
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = resolve(WEB, process.env.AB_OUT ?? 'node_modules/.cache/feel/ab');
const LABELS = ['before', 'after'];
/** `KEY=value KEY2=value2` → object (AB_ENV_BEFORE / AB_ENV_AFTER). */
const envOf = (text) =>
  Object.fromEntries(
    (text ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf('=');
        if (at <= 0) throw new Error(`AB_ENV_*: expected KEY=value, got "${pair}"`);
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );
const LABEL_ENV = {
  before: envOf(process.env.AB_ENV_BEFORE),
  after: envOf(process.env.AB_ENV_AFTER),
};

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain',
};

/** A static server for a built app: unknown paths get `index.html` (client-side routes). */
function serve(dir, port) {
  const root = resolve(dir);
  return new Promise((done) => {
    const server = createServer((req, res) => {
      let file = join(root, 'index.html');
      let wanted = '';
      try {
        wanted = resolve(root, '.' + decodeURIComponent((req.url ?? '/').split('?')[0]));
      } catch {
        // A malformed escape falls back to index.html.
      }
      // Only files inside the build folder; anything else (including `..`) is the app shell.
      if (wanted.startsWith(root + sep) && existsSync(wanted) && statSync(wanted).isFile())
        file = wanted;
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      createReadStream(file).pipe(res);
    });
    server.listen(port, () => done(server));
  });
}

const median = (values) => {
  const v = values.filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const fmt = (x, digits = 0) =>
  x == null ? '-' : String(Math.round(x * 10 ** digits) / 10 ** digits);

/** One row per scenario and rate: the medians of each build over its runs. */
function summary(dir) {
  const data = {};
  /** Page arrivals: per scenario and label the runs' first / visible50 / visible / settled / cls. */
  const arrivals = {};
  if (!existsSync(dir)) return console.log(`no results in ${dir}`);
  for (const f of readdirSync(dir)) {
    const m = f.match(/^(before|after)-r\d+-(\d+)x-desktop\.json$/);
    if (!m) continue;
    const j = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    for (const [name, s] of Object.entries(j.scenarios)) {
      const steps = name.startsWith('drag') ? 30 : 1;
      const forced = j.trace?.[name]?.[0]?.forcedPerStep?.layoutApp;
      if (s.visible)
        ((arrivals[`${name} ${m[2]}x`] ??= {})[m[1]] ??= []).push({
          first: s.first?.med,
          visible50: s.visible50?.med,
          visible: s.visible?.med,
          settled: s.settled?.med,
          cls: s.cls?.med,
        });
      ((data[`${name} ${m[2]}x`] ??= {})[m[1]] ??= []).push({
        v: s.stepMed?.med ?? s.settled.med,
        script: s.scriptMs.med / steps,
        style: s.styleMs.med / steps,
        layout: s.layoutMs.med / steps,
        counts: (s.layouts.med + s.styles.med) / steps,
        commits: s.commits?.med,
        forced,
      });
    }
  }
  const rows = Object.keys(data)
    .sort()
    .map((key) => {
      const row = { scenario: key };
      for (const label of LABELS) {
        const runs = data[key][label] ?? [];
        const v = runs.map((r) => r.v).sort((a, b) => a - b);
        const of = (k, d = 0) => fmt(median(runs.map((r) => r[k])), d);
        row[label] = `${fmt(median(v))} (${fmt(v[0])}–${fmt(v.at(-1))}) n${runs.length}`;
        row[`${label} script/style/layout`] =
          `${of('script', 1)}/${of('style', 1)}/${of('layout', 1)}`;
        row[`${label} counts·commits·forced`] =
          `${of('counts', 1)}·${of('commits')}·${of('forced', 1)}`;
      }
      return row;
    });
  console.table(rows);
  const keys = Object.keys(arrivals).sort();
  if (!keys.length) return;
  const cellOf = (runs, k, d = 0) => {
    const v = runs
      .map((r) => r[k])
      .filter((x) => x != null)
      .sort((a, b) => a - b);
    return v.length ? `${fmt(median(v), d)} (${fmt(v[0], d)}–${fmt(v.at(-1), d)})` : '-';
  };
  console.log('\npage arrival (ms; median (min–max) over the runs; -1 = not reached)');
  console.table(
    keys.map((key) => {
      const row = { scenario: key };
      for (const label of LABELS) {
        const runs = arrivals[key][label] ?? [];
        row[`${label} first`] = cellOf(runs, 'first');
        row[`${label} vis50`] = cellOf(runs, 'visible50');
        row[`${label} vis`] = cellOf(runs, 'visible');
        row[`${label} settled`] = cellOf(runs, 'settled');
        if (runs.some((r) => r.cls != null)) row[`${label} cls`] = cellOf(runs, 'cls', 4);
      }
      return row;
    }),
  );
}

const args = process.argv.slice(2);
if (args[0] === '--summary') {
  summary(args[1] ? resolve(args[1]) : OUT);
  process.exit(0);
}
const [before, after, roundsArg] = args;
if (
  !before ||
  !after ||
  !existsSync(join(before, 'index.html')) ||
  !existsSync(join(after, 'index.html'))
) {
  console.error(
    'usage: npm run measure:feel:ab -- <beforeDir> <afterDir> [rounds]  (two built folders)',
  );
  process.exit(2);
}
const rounds = Number(roundsArg ?? 5);
const ports = (process.env.AB_PORTS ?? '4180,4181').split(',').map(Number);
const servers = await Promise.all([serve(before, ports[0]), serve(after, ports[1])]);
let failed = 0;
for (let r = 1; r <= rounds; r++) {
  for (const [i, label] of LABELS.entries()) {
    // not spawnSync: the servers above run in this process and must keep answering
    const run = await new Promise((done) => {
      const child = spawn('npx', ['playwright', 'test', '-c', 'playwright.feel.config.ts'], {
        cwd: WEB,
        env: {
          ...process.env,
          ...LABEL_ENV[label],
          FEEL_BASE_URL: `http://localhost:${ports[i]}`,
          FEEL_RUNS: '1',
          FEEL_PHONE: process.env.FEEL_PHONE ?? '0',
          FEEL_LABEL: `${label}-r${r}`,
          FEEL_OUT: OUT,
        },
      });
      let log = '';
      child.stdout.on('data', (d) => (log += d));
      child.stderr.on('data', (d) => (log += d));
      child.on('close', (status) => done({ status, log }));
    });
    console.log(`round ${r}/${rounds} ${label}: ${run.status === 0 ? 'ok' : 'failed'}`);
    if (run.status !== 0) {
      failed++;
      console.log(run.log.trim().split('\n').slice(-30).join('\n'));
    }
  }
}
for (const s of servers) s.close();
summary(OUT);
process.exit(failed ? 1 : 0);
