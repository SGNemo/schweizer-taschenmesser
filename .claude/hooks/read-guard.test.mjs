// Run: node --test .claude/hooks
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, LIMIT_BYTES } from './read-guard.mjs';

const size = (n) => () => n;

test('small files and explicit limits pass', () => {
  assert.equal(decide({ file_path: 'a.md' }, '/r', size(LIMIT_BYTES)), null);
  assert.equal(decide({ file_path: 'a.md', limit: 5000 }, '/r', size(10_000_000)), null);
});

test('big files without limit are refused with a hint', () => {
  const r = decide({ file_path: 'docs/MANUAL-TESTS.md' }, '/r', size(246_000));
  assert.match(r, /246 KB/);
  assert.match(r, /Grep/);
});

test('missing file is left to Read', () => {
  assert.equal(
    decide({ file_path: 'nope' }, '/r', () => {
      throw new Error('ENOENT');
    }),
    null,
  );
});
