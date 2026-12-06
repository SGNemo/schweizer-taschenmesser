#!/usr/bin/env node
/**
 * Output filter for the gate commands (stdin -> stdout). Shows only what a reader needs:
 * failures, warnings, errors and the summary. Passing test lines, build asset tables, npm chatter,
 * blank lines and progress noise are counted, not printed. The complete raw output is written to a log
 * file whose path is the first line, so nothing is lost.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAX_LINES = 80; // kept lines before head/tail truncation
const HEAD = 50;
const TAIL = 25;
const MAX_WIDTH = 240;
const KEEP_LOGS = 10;

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007/g;

const NOISE = [
  /^\s*$/,
  /^npm (notice|warn)/i,
  /^> \S+@\S+ /, // `> pkg@1.0.0 script`
  /^> \S/, //      `> command`
  /^\s*\(node:\d+\)/, // node experimental-warning
  /^\s*\(Use `node --trace/,
  /^\s*[-=_]{3,}\s*$/,
];

// Lines that only report success; counted per group.
const PASS = [
  ['passed tests', /^\s*(✓|√|✔)\s+(?!built in|\d+ modules)/], //                                  vitest / playwright list
  ['skipped', /^\s*(↓|-\s+\d+\s+\[|○)\s/], //                            skipped tests
  [
    'build assets',
    /^\s*\S+\.(js|mjs|css|html|svg|json|map|woff2?|png|wasm|webmanifest)\s+[\d.,]+\s*(kB|KB|B|MB)\b/,
  ],
  ['build assets', /^\s*(dist|build|dev-dist)\/\S+\s+[\d.,]+\s*(kB|KB|B|MB)\b/],
  ['progress', /^\s*(transforming|rendering chunks|computing gzip size|Running \d+ tests? using)/],
];
const OK_LINE = /^ok\s+(.+?)\s+\([\d.]+ s\)\s*$/; // scripts/check.mjs success lines

function clean(raw) {
  return raw
    .replace(ANSI, '')
    .split('\n')
    .map((l) => {
      const i = l.lastIndexOf('\r');
      return (i >= 0 ? l.slice(i + 1) : l).replace(/\s+$/, '');
    });
}

export function filter(raw) {
  const kept = [];
  const counts = new Map();
  const okNames = [];
  let prev = null;
  let dupes = 0;
  let warnFiles = 0;
  for (let line of clean(raw)) {
    if (NOISE.some((r) => r.test(line))) continue;
    const ok = OK_LINE.exec(line);
    if (ok) {
      okNames.push(ok[1]);
      continue;
    }
    const pass = PASS.find(([, r]) => r.test(line));
    if (pass) {
      counts.set(pass[0], (counts.get(pass[0]) ?? 0) + 1);
      continue;
    }
    if (/^\[warn\] \S+\.\w+$/.test(line) && ++warnFiles > 5) continue; // prettier: one line per file
    if (line.length > MAX_WIDTH) line = line.slice(0, MAX_WIDTH) + ' …';
    if (line === prev) {
      dupes++;
      continue;
    }
    prev = line;
    kept.push(line);
  }
  let shown = kept;
  let omitted = 0;
  if (kept.length > MAX_LINES) {
    omitted = kept.length - HEAD - TAIL;
    shown = [
      ...kept.slice(0, HEAD),
      `… ${omitted} lines omitted (full output in the log) …`,
      ...kept.slice(-TAIL),
    ];
  }
  const hidden = [...counts].map(([k, n]) => `${n} ${k}`);
  if (okNames.length) hidden.unshift(`passed: ${okNames.join(', ')}`);
  if (warnFiles > 5) hidden.push(`${warnFiles - 5} more prettier files (npm run format)`);
  if (dupes) hidden.push(`${dupes} repeated lines`);
  return { shown, hidden, omitted };
}

function writeLog(raw) {
  try {
    const dir = join(tmpdir(), 'claude-gate');
    mkdirSync(dir, { recursive: true });
    const old = readdirSync(dir).sort();
    for (const f of old.slice(0, Math.max(0, old.length - (KEEP_LOGS - 1))))
      rmSync(join(dir, f), { force: true });
    const path = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
    writeFileSync(path, raw);
    return path;
  } catch {
    return null;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const raw = readFileSync(0, 'utf8');
  const { shown, hidden } = filter(raw);
  const log = writeLog(raw);
  const head = [
    `[gate output filtered${hidden.length ? `; hidden: ${hidden.join(' | ')}` : ''}${log ? `; full log: ${log}` : ''}]`,
  ];
  process.stdout.write([...head, ...shown].join('\n') + '\n');
}
