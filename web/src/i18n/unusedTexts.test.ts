import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { findUnusedTexts, groupByArea, textPaths } from '../../scripts/lib/i18nUnused';
import { source } from '@/i18n/source';
import allow from './unused-allow.json';

/**
 * Report only, never fails: texts of the German source whose name appears nowhere in the app code.
 * Part of `npm run check:i18n` (warning). Delete such a text in German and English, or list it in
 * `unused-allow.json` when it is picked by a computed key.
 */
it('reports texts no code reads', () => {
  const root = resolve(__dirname, '../..');
  let listed: string;
  try {
    listed = execSync('git ls-files src', {
      cwd: root,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString();
  } catch {
    return; // no git checkout (source archive): nothing to report, never a failure
  }
  const files = listed
    .trim()
    .split('\n')
    .filter(
      (f) => /\.tsx?$/.test(f) && !/\.test\.|__tests__|\.d\.ts$|^src\/strings|^src\/i18n\//.test(f),
    );
  const code = files.map((f) => readFileSync(resolve(root, f), 'utf8')).join('\n');
  const unused = findUnusedTexts(textPaths(source), code, new Set(allow.allow));
  if (!unused.length) return;
  const lines = [...groupByArea(unused)].map(([area, keys]) => `  ${area}: ${keys.join(', ')}`);
  // console output is swallowed by the test runner; stderr reaches the terminal
  process.stderr.write(
    `WARNING: ${unused.length} text(s) no code reads (delete in German and English, or list in src/i18n/unused-allow.json):\n${lines.join('\n')}\n`,
  );
});
