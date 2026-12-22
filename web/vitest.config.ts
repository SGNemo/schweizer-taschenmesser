import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// One wall clock for every run, with clock changes (29 March, 25 October) and a non-UTC offset, so date
// tests behave the same on a laptop and in CI. Set before the workers start: they inherit it.
process.env.TZ = 'Europe/Berlin';

const INCLUDE = ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'];

// Sort the test files into three projects by what they need (measured 2026-12: the 811 node files
// took 314 s isolated and 49 s in shared workers; threads were no faster than isolated forks):
//   node      no DOM, no module mocks: shared workers (isolate: false), the module cache is loaded
//             once per worker; vitest.shared.setup.ts empties the database before each file
//   isolated  no DOM, but module mocks or swapped language catalogs (ISOLATE): a module registry of its own
//   jsdom     files marked `// @vitest-environment jsdom`: isolated, as before
// Forward slashes: on Windows a backslash in `include`/`exclude` would read as a glob escape.
const files = globSync(INCLUDE, { cwd: fileURLToPath(new URL('.', import.meta.url)) }).map((f) =>
  f.replaceAll('\\', '/'),
);
const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
// Module mocks, and swapping the process-wide language catalogs or loader, would leak into the next file.
const ISOLATE = /vi\.(mock|doMock|resetModules|unmock|doUnmock)\(|provideCatalog\(|setLangLoader\(/;
const JSDOM: string[] = [];
const ISOLATED: string[] = [];
for (const f of files) {
  const text = read(f);
  if (text.includes('@vitest-environment jsdom')) JSDOM.push(f);
  else if (ISOLATE.test(text)) ISOLATED.push(f);
}

export default defineConfig({
  plugins: [react({ jsxImportSource: '@/core/text/readjsx' })],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Only the Vite build resolves the real data (vite.config.ts); tests get an empty changelog.
      'virtual:changelog': fileURLToPath(
        new URL('./src/core/changelog/emptyData.ts', import.meta.url),
      ),
      'virtual:changelog-token': fileURLToPath(
        new URL('./src/core/changelog/emptyToken.ts', import.meta.url),
      ),
      zod: fileURLToPath(new URL('./node_modules/zod', import.meta.url)),
      tldts: fileURLToPath(new URL('./node_modules/tldts', import.meta.url)),
      '@nemo/vault-core': fileURLToPath(
        new URL('../packages/vault-core/src/index.ts', import.meta.url),
      ),
      '@noble/curves': fileURLToPath(new URL('./node_modules/@noble/curves', import.meta.url)),
      '@nemo/supporter-codes': fileURLToPath(
        new URL('../packages/supporter-codes/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    // Node by default: building a jsdom per file cost more than all test bodies together. A file that
    // needs a DOM starts with `// @vitest-environment jsdom` (that marker also puts it into the jsdom
    // project above); a forgotten marker fails with "document is not defined". Files that read DOM
    // globals in app code also need the marker.
    environment: 'node',
    // Projects merge arrays with this root config (extends: true), so `include` lives in each project.
    setupFiles: ['./vitest.setup.ts'],
    // Above the 10 s a `waitFor` may take (vitest.setup.ts), so a missing condition is named, not just "timed out".
    testTimeout: 30_000,
    hookTimeout: 30_000,
    css: false,
    pool: 'forks',
    // One Dexie copy for app code and dexie-react-hooks, otherwise liveQuery misses local writes.
    server: { deps: { inline: ['dexie', 'dexie-react-hooks'] } },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: INCLUDE,
          exclude: [...JSDOM, ...ISOLATED],
          isolate: false,
          setupFiles: ['./vitest.shared.setup.ts'],
        },
      },
      { extends: true, test: { name: 'isolated', include: ISOLATED } },
      { extends: true, test: { name: 'jsdom', include: JSDOM } },
    ],
  },
});
