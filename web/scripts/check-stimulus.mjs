#!/usr/bin/env node
/**
 * Stimulus budget: measures every page (e2e/screenshots/stimulus.spec.ts → inventory.json) and compares it
 * with e2e/stimulus-budget.json, strict on both sides. Outside its band → readable list and a ::warning, exit 0.
 * Pure logic: scripts/lib/stimulusBudget.ts. Switch and how to lower a budget: docs/howto/ci.md.
 * Never fails a build: STIMULUS_CHECK=off (default) does nothing, =warn measures and only warns.
 * `--baseline` ignores the switch (local rewrite tool).
 *
 *   npm run check:stimulus                       measure + compare
 *   npm run stimulus:baseline                    measure + rewrite the budget with local numbers: to look, not to
 *                                                commit (the committed numbers are the ones the CI run measured)
 *   node scripts/check-stimulus.mjs --from <inventory.json> [--baseline]    skip the measurement
 */
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compare, formatReport, makeBudget, summaryMarkdown } from './lib/stimulusBudget.ts';

const mode = process.env.STIMULUS_CHECK ?? 'off';
const warn = (what, why, fix) => {
  console.log(`::warning title=Stimulus budget::${what} Why it matters: ${why} Fix: ${fix}`);
  process.exit(0);
};

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const budgetPath = resolve(web, 'e2e/stimulus-budget.json');
const blocksPath = resolve(web, 'scripts/baselines/signature-blocks.json');
const args = process.argv.slice(2);
const baseline = args.includes('--baseline');
if (!baseline && mode !== 'warn') {
  console.log('Stimulus budget is off (set STIMULUS_CHECK=warn to measure; docs/howto/ci.md).');
  process.exit(0);
}
const fromIdx = args.indexOf('--from');
const outDir = resolve(web, process.env.STIMULUS_DIR ?? 'test-results/stimulus-check');

// Read before anything of the build or the measurement runs: what is compared is what was committed.
// (Rewriting the budget does not need the old one.)
const budget = baseline ? undefined : JSON.parse(readFileSync(budgetPath, 'utf8'));
const signatureBlocks = baseline ? undefined : JSON.parse(readFileSync(blocksPath, 'utf8')).blocks;

let inventoryPath;
if (fromIdx >= 0) {
  inventoryPath = resolve(args[fromIdx + 1] ?? '');
} else {
  mkdirSync(outDir, { recursive: true });
  // Only the measuring spec: nothing else may run in the process that writes the inventory.
  const run = spawnSync(
    'npx',
    ['playwright', 'test', '-c', 'playwright.stimulus.config.ts', 'screenshots/stimulus.spec.ts'],
    {
      cwd: web,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, STIMULUS_DIR: outDir, STIMULUS_SHOTS: '0' },
    },
  );
  if (run.status !== 0) {
    warn(
      'The stimulus measurement did not run, so nothing was compared.',
      'a view may have grown busier without anyone noticing.',
      'open the log above; if it is only the seeded build, `npm run check:stimulus` in web/ shows it locally.',
    );
  }
  inventoryPath = resolve(outDir, 'inventory.json');
}
if (!existsSync(inventoryPath) || !statSync(inventoryPath).isFile()) {
  warn(
    `No inventory at ${inventoryPath}; nothing compared.`,
    'the budget can only be checked against a measurement.',
    'run `npm run check:stimulus` in web/ (or pass --from <inventory.json>).',
  );
}
const inventory = JSON.parse(readFileSync(inventoryPath, 'utf8'));

if (baseline) {
  const fresh = makeBudget(inventory);
  writeFileSync(budgetPath, `${JSON.stringify(fresh, null, 2)}\n`);
  console.log(
    `Stimulus budget written: ${Object.keys(fresh.pages).length} page × viewport entries → e2e/stimulus-budget.json`,
  );
  process.exit(0);
}

const result = compare(budget, inventory, { signatureBlocks });
console.log(formatReport(result));
if (process.env.GITHUB_STEP_SUMMARY) {
  // The values of this run, in the form of the budget file: the only source for lowering a budget.
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryMarkdown(result, inventory, budget));
}
if (process.env.CI || args.includes('--print')) {
  console.log('\nMeasured values of this run (budget form):');
  console.log(JSON.stringify(makeBudget(inventory, budget.tolerance)));
}
if (result.violations.length) {
  warn(
    `${result.violations.length} page value(s) differ from e2e/stimulus-budget.json (list above).`,
    'a view got busier (more buttons, icons, colour) or calmer than the committed numbers; busy views cost focus.',
    'take the measured values from the job summary into e2e/stimulus-budget.json (or ignore it on purpose: this only warns).',
  );
}
