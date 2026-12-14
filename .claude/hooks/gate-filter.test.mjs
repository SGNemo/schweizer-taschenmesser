// Run: node --test .claude/hooks
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filter } from './gate-filter.mjs';
import { wrap } from './gate-pre.mjs';

const F = '/x/gate-filter.mjs';

test('wraps the gates, keeps cd, keeps exit code', () => {
  const c = wrap('cd web && npm run check', F);
  assert.match(
    c,
    /^\{ export NO_COLOR=1 FORCE_COLOR=0; cd web && npm run check; \} 2>&1 \| node "\/x\/gate-filter\.mjs"; /,
  );
  assert.match(c, /exit \$rc$/);
});

test('wraps tests, e2e, build, single specs and args', () => {
  for (const cmd of [
    'npm test',
    'npm run test',
    'cd web && npm run e2e',
    'npm run e2e:full',
    'npx playwright test e2e/foo.spec.ts --trace off',
    'npm run e2e -- --trace off',
    'npm run build',
    'npx vitest run src/core/foo.test.ts',
    'npm run check && npm test',
    'npm run check 2>&1',
    'npm ci',
    'cd web && npm install --no-audit',
    'cargo test --workspace',
    'pip install -r requirements.txt',
    'apt-get install -y graphviz',
    'docker build -t x .',
  ])
    assert.ok(wrap(cmd, F), cmd);
});

test('leaves everything else alone', () => {
  for (const cmd of [
    'ls',
    'npm run dev',
    'npm run check | tail',
    'npm run check; rm -rf x',
    'npm run check $(whoami)',
    'npm run check "a b"',
    'npm run gen:module -- x "Y"',
    'cd web',
    'npm run check # raw',
    'git commit -m "npm run check"',
    'npm install | tail',
    'cargo run',
    'pip install x; rm -rf y',
  ])
    assert.equal(wrap(cmd, F), null, cmd);
});

test('hides passing noise, keeps failures and summaries', () => {
  const raw = [
    '> web@1.0.0 test',
    '> vitest run',
    '',
    ' \u001b[32m✓\u001b[39m src/a.test.ts (3 tests) 4ms',
    ' ✓ src/b.test.ts (3 tests) 4ms',
    ' ❯ src/c.test.ts (2 tests | 1 failed) 9ms',
    ' FAIL  src/c.test.ts > c > works',
    'AssertionError: expected 1 to be 2',
    ' Test Files  1 failed | 2 passed (3)',
    '      Tests  1 failed | 6 passed (7)',
    'npm notice New major version',
  ].join('\n');
  const { shown, hidden } = filter(raw);
  assert.deepEqual(hidden, ['2 passed tests']);
  assert.equal(shown.length, 5);
  assert.ok(shown.some((l) => l.includes('AssertionError')));
  assert.ok(!shown.some((l) => l.includes('npm notice')));
});

test('check.mjs: collapses ok lines, keeps FAIL blocks', () => {
  const raw =
    'ok   format (1.2 s)\nok   lint (9.0 s)\nFAIL typecheck app (3.1 s)\nsrc/a.ts(1,1): error TS2322: x\n\n1 check(s) failed in 9.1 s\n';
  const { shown, hidden } = filter(raw);
  assert.deepEqual(hidden, ['passed: format, lint']);
  assert.deepEqual(shown, [
    'FAIL typecheck app (3.1 s)',
    'src/a.ts(1,1): error TS2322: x',
    '1 check(s) failed in 9.1 s',
  ]);
});

test('vite build: drops asset table, keeps warnings and result', () => {
  const raw = [
    'vite v7.0.0 building for production...',
    'transforming (12) src/x.ts',
    '✓ 1200 modules transformed.',
    'dist/index.html                 1.20 kB │ gzip: 0.60 kB',
    'dist/assets/app-abc.js        512.00 kB │ gzip: 150.00 kB',
    '(!) Some chunks are larger than 500 kB',
    '✓ built in 12.3s',
  ].join('\n');
  const { shown, hidden } = filter(raw);
  assert.ok(hidden.some((h) => h.startsWith('2 build assets')));
  assert.ok(shown.some((l) => l.includes('Some chunks are larger')));
  assert.ok(shown.some((l) => l.includes('built in')));
});

test('caps long output with head and tail', () => {
  const raw = Array.from({ length: 500 }, (_, i) => `error line ${i}`).join('\n');
  const { shown, omitted } = filter(raw);
  assert.equal(omitted, 425);
  assert.equal(shown.length, 76);
  assert.equal(shown.at(-1), 'error line 499');
});

test('prettier file list is collapsed after five', () => {
  const raw = Array.from({ length: 20 }, (_, i) => `[warn] src/f${i}.ts`).join('\n');
  const { shown, hidden } = filter(raw);
  assert.equal(shown.length, 5);
  assert.deepEqual(hidden, ['15 more prettier files (npm run format)']);
});
