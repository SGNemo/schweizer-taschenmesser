#!/usr/bin/env node
/**
 * Status line: model | context % used | session cost. Reads the status JSON from stdin.
 * Every field is optional; a missing one is shown as "?" instead of failing.
 */
import { readFileSync } from 'node:fs';

let d = {};
try {
  d = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  /* an empty line is better than an error in the status bar */
}
const model = d.model?.display_name ?? d.model?.id ?? '?';
const cw = d.context_window ?? {};
let pct = cw.used_percentage;
if (pct == null && cw.context_window_size && cw.current_usage) {
  const u = cw.current_usage;
  const used =
    (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  pct = (used / cw.context_window_size) * 100;
}
const cost = d.cost?.total_cost_usd;
process.stdout.write(
  `${model} | ctx ${pct == null ? '?' : Math.round(pct) + '%'} | $${cost == null ? '?' : cost.toFixed(2)}`,
);
