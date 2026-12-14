#!/usr/bin/env node
/**
 * PreToolUse hook (Read): a file over LIMIT_BYTES is not read whole by accident. Without `limit` the read is
 * refused with a pointer to Grep / `offset`+`limit`; passing `limit` (any size) is always allowed, so working
 * on a big file stays possible. Tokens ~ bytes / 3.6.
 */
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

export const LIMIT_BYTES = 40_000;

export function decide({ file_path, limit }, cwd = process.cwd(), size = (p) => statSync(p).size) {
  if (typeof file_path !== 'string' || limit !== undefined) return null;
  let bytes;
  try {
    bytes = size(resolve(cwd, file_path));
  } catch {
    return null; // missing file etc.: let Read report it
  }
  if (bytes <= LIMIT_BYTES) return null;
  const kb = Math.round(bytes / 1000);
  return (
    `${file_path} is ${kb} KB (~${Math.round(bytes / 3600)}k tokens): do not read it whole. ` +
    `Find the part with Grep (-n), then Read with offset and limit. ` +
    `Only if you must work on the whole file, pass an explicit limit.`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.exit(0);
  }
  if (input.tool_name !== 'Read') process.exit(0);
  const reason = decide(input.tool_input ?? {}, input.cwd);
  if (!reason) process.exit(0);
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  );
}
