import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const SRC = resolve(__dirname, '..');

/**
 * A CSS module imported only for its side effects (`import './x.module.css'`) is dropped from the production build:
 * the overview's picture places and its day tone were missing there (living scenes, package 4). Global CSS is a
 * plain `.css` file.
 */
it('imports no CSS module for its side effects alone', () => {
  const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) =>
    /\.tsx?$/.test(f),
  );
  const hits = files.filter((f) =>
    /^\s*import\s+['"][^'"]+\.module\.css['"]/m.test(readFileSync(resolve(SRC, f), 'utf8')),
  );
  expect(hits).toEqual([]);
});
