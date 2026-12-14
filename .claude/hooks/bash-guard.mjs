#!/usr/bin/env node
/**
 * PreToolUse hook (Bash): the Bash twin of `read-guard.mjs`. Every Bash result stays in the context and is
 * re-read on each later step, so commands that dump a lot are refused with a cheaper alternative:
 *  - `cat|less|more|nl|bat <file>` of a file over LIMIT_BYTES, `head|tail -n N` / `sed -n 'a,bp'` with more
 *    than MAX_LINES lines of such a file;
 *  - `git diff` / `git show` without `--stat`, `--name-only`, `--name-status`, `--shortstat` or a path after
 *    `--`; `git log -p` / `git log` without a count;
 *  - a reading `gh api` call without `--jq`.
 * Only segments whose output reaches the context are checked: a segment piped (`|`) or redirected (`>`) is
 * left alone. Opt out for one run: end the command with `# raw`.
 */
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

export const LIMIT_BYTES = 40_000;
export const MAX_LINES = 400;

/** Splits a command into segments on unquoted `&&`, `||`, `;` and newlines; marks piped/redirected ones. */
export function segments(command) {
  const out = [];
  let cur = '';
  let quote = null;
  let filtered = false;
  const push = () => {
    if (cur.trim()) out.push({ text: cur.trim(), filtered });
    cur = '';
    filtered = false;
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    const two = command.slice(i, i + 2);
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"') cur += command[i++];
      cur += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      cur += c;
    } else if (c === '\\') {
      cur += c + (command[++i] ?? '');
    } else if (two === '&&' || two === '||') {
      push();
      i++;
    } else if (c === ';' || c === '\n') {
      push();
    } else if (c === '|' || c === '>' || c === '<') {
      // pipe, redirect or heredoc: the output is filtered or goes elsewhere
      filtered = true;
      cur += c;
    } else if (c === '#' && /(^|\s)$/.test(cur)) {
      break; // comment
    } else {
      cur += c;
    }
  }
  push();
  return out;
}

/** Shell-like word split of one segment (quotes removed, no expansion). */
export function words(text) {
  const out = [];
  const re = /'([^']*)'|"((?:\\.|[^"\\])*)"|(\S+)/g;
  let m;
  while ((m = re.exec(text))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

const fileSize = (p) => statSync(p).size;

function bigFiles(args, cwd, size) {
  return args.filter((a) => {
    if (a.startsWith('-') || /[*?$`]/.test(a)) return false;
    try {
      return size(resolve(cwd, a)) > LIMIT_BYTES;
    } catch {
      return false;
    }
  });
}

function kb(file, cwd, size) {
  return Math.round(size(resolve(cwd, file)) / 1000);
}

const FILE_HINT =
  'Find the part with `grep -n` (or the Grep tool), then print it with `sed -n \'a,bp\'` ' +
  `(≤ ${MAX_LINES} lines) or Read with offset and limit.`;

function headTailLines(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-n' || a === '--lines') return Number(args[i + 1]);
    let m = /^(?:-n|--lines=)\+?(\d+)$/.exec(a) ?? /^-(\d+)$/.exec(a);
    if (m) return Number(m[1]);
  }
  return 10;
}

function sedLines(args) {
  if (!args.includes('-n')) return 0;
  for (const a of args) {
    const m = /^(\d+)(?:,(\d+|\$))?p$/.exec(a);
    if (m) return m[2] === undefined ? 1 : m[2] === '$' ? Infinity : Number(m[2]) - Number(m[1]) + 1;
  }
  return 0;
}

function checkGit(args) {
  const [sub, ...rest] = args;
  const has = (...flags) => rest.some((a) => flags.some((f) => a === f || a.startsWith(`${f}=`)));
  if (sub === 'diff' || sub === 'show') {
    const narrowed =
      has('--stat', '--shortstat', '--numstat', '--name-only', '--name-status', '--quiet', '--exit-code') ||
      rest.includes('--') ||
      (sub === 'show' && rest.some((a) => /^[^-].*:/.test(a))); // git show rev:path prints one file
    if (narrowed) return null;
    return (
      `\`git ${sub}\` without a filter can dump the whole change. ` +
      `Start with \`git ${sub} --stat\`, then look at one file with \`git ${sub} … -- <path>\`.`
    );
  }
  if (sub === 'log') {
    if (has('-p', '--patch', '-u')) {
      return '`git log -p` dumps every patch. Use `git log --oneline -n 20`, then `git show --stat <sha>`.';
    }
    const counted =
      has('-n', '--max-count', '--oneline', '--format', '--pretty') ||
      rest.some((a) => /^-\d+$/.test(a) || /^-n\d+$/.test(a));
    if (!counted) return '`git log` without a count prints the whole history. Use `git log --oneline -n 20`.';
  }
  return null;
}

function checkGhApi(args) {
  if (args[0] !== 'api') return null;
  const rest = args.slice(1);
  if (rest.some((a) => a === '--jq' || a === '-q' || a.startsWith('--jq=') || a === '--silent')) return null;
  const methodIdx = rest.findIndex((a) => a === '-X' || a === '--method');
  const method = methodIdx >= 0 ? String(rest[methodIdx + 1]).toUpperCase() : null;
  const sendsFields = rest.some((a) => /^(-f|-F|--field|--raw-field|--input)$/.test(a));
  const reading = method ? method === 'GET' : !sendsFields;
  if (!reading) return null;
  return (
    '`gh api` returns large JSON objects. Add `--jq` with just the fields you need, ' +
    "e.g. `--jq '.[] | {number, title, state}'` or `--jq '.check_runs[] | {name, conclusion}'`."
  );
}

/** Returns a refusal reason, or null to let the command run. */
export function decide(command, cwd = process.cwd(), size = fileSize) {
  if (typeof command !== 'string' || /#\s*raw\s*$/.test(command)) return null;
  let dir = cwd;
  for (const seg of segments(command)) {
    const w = words(seg.text);
    while (w.length && /^\w+=/.test(w[0])) w.shift(); // leading VAR=value
    const [cmd, ...args] = w;
    if (cmd === 'cd' && args[0] && !/[$`]/.test(args[0])) {
      dir = resolve(dir, args[0].replace(/^~(?=\/|$)/, process.env.HOME ?? '~'));
      continue;
    }
    if (seg.filtered || !cmd) continue;
    let reason = null;
    if (['cat', 'less', 'more', 'nl', 'bat', 'batcat'].includes(cmd)) {
      const big = bigFiles(args, dir, size);
      if (big.length) reason = `${big[0]} is ${kb(big[0], dir, size)} KB: do not print it whole. ${FILE_HINT}`;
    } else if (cmd === 'head' || cmd === 'tail') {
      const big = bigFiles(args, dir, size);
      if (big.length && headTailLines(args) > MAX_LINES) {
        reason = `${big[0]} is ${kb(big[0], dir, size)} KB and ${cmd} would print over ${MAX_LINES} lines. ${FILE_HINT}`;
      }
    } else if (cmd === 'sed') {
      const big = bigFiles(args, dir, size);
      if (big.length && sedLines(args) > MAX_LINES) {
        reason = `${big[0]} is ${kb(big[0], dir, size)} KB and the sed range is over ${MAX_LINES} lines. ${FILE_HINT}`;
      }
    } else if (cmd === 'git') {
      reason = checkGit(args.filter((a, i) => !(args[i - 1] === '-C' || a === '-C' || a === '--no-pager')));
    } else if (cmd === 'gh') {
      reason = checkGhApi(args);
    }
    if (reason) return `${reason} (Bash output stays in the context for every later step. Opt out: end the command with \`# raw\`.)`;
  }
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    process.exit(0); // never block a tool call because of a hook problem
  }
  if (input.tool_name !== 'Bash') process.exit(0);
  let reason = null;
  try {
    reason = decide(input.tool_input?.command, input.cwd);
  } catch {
    process.exit(0);
  }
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
