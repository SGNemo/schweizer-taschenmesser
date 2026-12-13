#!/usr/bin/env node
/**
 * Seed-project shards of about equal run time (CI job `e2e-seed`, part "other"; lib/seedShards.ts).
 *
 *   node scripts/e2e-seed-shard.mjs <shard> <of>      prints the spec files of that shard, one per line
 *   node scripts/e2e-seed-shard.mjs --update <report.json>
 *                                                     rewrites e2e/seed/timings.json from a Playwright JSON report
 *
 * Refresh the timings when the seed shards drift apart by more than a few minutes:
 *   PLAYWRIGHT_JSON_OUTPUT_NAME=seed.json npx playwright test --project=seed-dev \
 *     --grep-invert 'every page fits the window' --workers=2 --retries 0 --reporter=json
 *   node scripts/e2e-seed-shard.mjs --update seed.json
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitIntoShards, timingsFromReport } from './lib/seedShards.ts';

const web = fileURLToPath(new URL('..', import.meta.url));
const timingsPath = join(web, 'e2e/seed/timings.json');
const args = process.argv.slice(2);

if (args[0] === '--update') {
  if (!args[1]) {
    console.error('Usage: e2e-seed-shard.mjs --update <report.json>');
    process.exit(2);
  }
  const timings = timingsFromReport(JSON.parse(readFileSync(args[1], 'utf8')));
  writeFileSync(timingsPath, JSON.stringify(timings, null, 2) + '\n');
  console.log(`${Object.keys(timings).length} files written to ${relative(web, timingsPath)}`);
  process.exit(0);
}

const shard = Number(args[0]);
const of = Number(args[1]);
if (!Number.isInteger(shard) || !Number.isInteger(of) || shard < 1 || shard > of) {
  console.error('Usage: e2e-seed-shard.mjs <shard> <of>   (1 ≤ shard ≤ of)');
  process.exit(2);
}

// The seed project's files (playwright.config.ts: testMatch **/seed/**/*.spec.ts, without sync/ and screenshots/).
const files = readdirSync(join(web, 'e2e/seed'), { recursive: true })
  .map((f) => String(f).replaceAll('\\', '/'))
  .filter((f) => f.endsWith('.spec.ts') && !/(^|\/)(sync|screenshots)\//.test(f))
  .map((f) => `e2e/seed/${f}`);
const timings = JSON.parse(readFileSync(timingsPath, 'utf8'));
for (const file of splitIntoShards(files, timings, of)[shard - 1]) console.log(file);
