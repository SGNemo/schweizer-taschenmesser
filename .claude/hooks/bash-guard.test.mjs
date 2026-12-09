// Run: node --test .claude/hooks
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, LIMIT_BYTES, segments } from './bash-guard.mjs';

const sizes = (map) => (p) => {
  const hit = Object.entries(map).find(([k]) => p.endsWith(k));
  if (!hit) throw new Error('ENOENT');
  return hit[1];
};
const fs = sizes({ 'big.md': 246_000, 'small.md': LIMIT_BYTES, 'web/src/strings.ts': 120_000 });
const run = (cmd) => decide(cmd, '/r', fs);

test('segments split on && ; || and mark pipes and redirects', () => {
  const s = segments("cd web && cat a | head -5; echo 'a && b' > f || ls");
  assert.deepEqual(
    s.map((x) => [x.text, x.filtered]),
    [
      ['cd web', false],
      ['cat a | head -5', true],
      ["echo 'a && b' > f", true],
      ['ls', false],
    ],
  );
});

test('cat of a big file is refused, small or piped is fine', () => {
  assert.match(run('cat big.md'), /246 KB/);
  assert.equal(run('cat small.md'), null);
  assert.equal(run('cat big.md | grep -n foo'), null);
  assert.equal(run('cat missing.md'), null);
  assert.match(run('cd web && cat src/strings.ts'), /120 KB/);
});

test('head, tail and sed ranges count lines', () => {
  assert.equal(run('head -n 100 big.md'), null);
  assert.match(run('head -n 2000 big.md'), /over 400 lines/);
  assert.match(run('tail -5000 big.md'), /over 400 lines/);
  assert.equal(run("sed -n '100,300p' big.md"), null);
  assert.match(run("sed -n '1,900p' big.md"), /sed range/);
  assert.match(run("sed -n '10,$p' big.md"), /sed range/);
  assert.equal(run("sed -n '1,900p' small.md"), null);
});

test('git diff/show/log need a filter', () => {
  assert.match(run('git diff'), /--stat/);
  assert.match(run('git diff origin/develop...HEAD'), /--stat/);
  assert.equal(run('git diff --stat'), null);
  assert.equal(run('git diff -- web/src/a.ts'), null);
  assert.equal(run('git diff | head -40'), null);
  assert.match(run('git show abc123'), /--stat/);
  assert.equal(run('git show HEAD:web/package.json'), null);
  assert.match(run('git log -p'), /git log -p/);
  assert.match(run('git log'), /count/);
  assert.equal(run('git log --oneline -n 20'), null);
  assert.equal(run('git log -5'), null);
  assert.equal(run('git -C web status'), null);
});

test('reading gh api needs --jq, writes pass', () => {
  assert.match(run('gh api repos/o/r/pulls/1'), /--jq/);
  assert.match(run("gh api -X GET search/issues -f q='x'"), /--jq/);
  assert.equal(run("gh api repos/o/r/pulls/1 --jq '.state'"), null);
  assert.equal(run('gh api repos/o/r/pulls -f title=x -f head=a -f base=b'), null);
  assert.equal(run('gh api -X PUT repos/o/r/pulls/1/ccr/auto_merge -f merge_method=squash'), null);
  assert.equal(run('gh api repos/o/r/pulls/1 | jq .state'), null);
});

test('opt-out, quoting and other commands pass', () => {
  assert.equal(run('cat big.md # raw'), null);
  assert.equal(run("echo 'cat big.md'"), null);
  assert.equal(run('npm run check'), null);
  assert.equal(run(undefined), null);
});
