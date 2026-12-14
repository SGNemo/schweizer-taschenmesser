#!/usr/bin/env node
/**
 * PreToolUse hook (Bash): wrap the noisy gates (npm run check|test|e2e|build, lint, typecheck, plain
 * vitest/playwright/tsc/eslint/prettier, plus installs: npm ci|install, cargo build|test|check|clippy,
 * pip/apt install, docker build) in the output filter `gate-filter.mjs`, so only failures and the
 * summary land in the model context. Anything else, or anything with pipes/redirects/quotes/`;`, passes
 * through unchanged. The wrapped command keeps its exit code; the full output goes to a log file.
 *
 * Opt out for one run: end the command with `# raw`, or set CLAUDE_RAW_GATES=1.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ARGS = String.raw`(?:\s+[\w@./:=,+-]+)*`;
const GATE = String.raw`(?:npm(?:\s+run)?\s+(?:check|test|test:changed|e2e|e2e:[\w-]+|build|lint|typecheck|format:check|check:[\w-]+)|npm\s+(?:ci|install|i)|cargo\s+(?:build|test|check|clippy|fetch)|(?:pip3?|python3?\s+-m\s+pip)\s+install|(?:apt|apt-get)\s+(?:install|update|upgrade)|docker\s+build|npx(?:\s+--no-install)?\s+(?:vitest|playwright\s+test|tsc|eslint|prettier))${ARGS}`;
const CD = String.raw`cd\s+[\w./~-]+`;
const SEGMENT = String.raw`(?:${CD}|${GATE})`;
const WHOLE = new RegExp(String.raw`^\s*${SEGMENT}(?:\s+&&\s+${SEGMENT})*(?:\s+2>&1)?\s*$`);

export function wrap(command, filterPath) {
  if (typeof command !== 'string' || process.env.CLAUDE_RAW_GATES === '1') return null;
  if (/#\s*raw\s*$/.test(command)) return null;
  if (!WHOLE.test(command)) return null;
  if (!new RegExp(GATE).test(command)) return null; // only `cd` segments: nothing to filter
  const f = filterPath.replace(/"/g, '\\"');
  return (
    `{ export NO_COLOR=1 FORCE_COLOR=0; ${command.replace(/\s+2>&1\s*$/, '')}; } 2>&1 | node "${f}"; ` +
    `rc=\${PIPESTATUS[0]}; echo "[exit $rc]"; exit $rc`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.exit(0); // never block a tool call because of a hook problem
  }
  if (input.tool_name !== 'Bash') process.exit(0);
  const filter = join(dirname(fileURLToPath(import.meta.url)), 'gate-filter.mjs');
  const command = wrap(input.tool_input?.command, filter);
  if (!command) process.exit(0);
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'allow',
        permissionDecisionReason:
          'Gate command with filtered output (.claude/hooks/gate-filter.mjs)',
        updatedInput: { ...input.tool_input, command },
      },
    }),
  );
}
